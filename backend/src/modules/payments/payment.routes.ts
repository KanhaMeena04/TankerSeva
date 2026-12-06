import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { PAYMENT_PURPOSES, PERMISSIONS, USER_ROLES } from '@tankerseva/shared-constants';
import { objectIdSchema, recordDirectCollectionSchema } from '@tankerseva/shared-schemas';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  authenticate,
  requireAdminPermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { BadRequestError, UnauthorizedError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { PaymentTransactionModel } from './paymentTransaction.model.js';
import {
  createPaymentOrder,
  initiateRefund,
  recordDirectSupplierCollection,
  verifyCashfreeOrder,
  verifyGatewayPayment,
  verifyWebhookHmac,
} from './payment.service.js';

export const paymentRouter = Router();

const createOrderSchema = z.object({
  bookingId: objectIdSchema,
  bookingItemId: objectIdSchema.optional(),
  purpose: z.enum([PAYMENT_PURPOSES.ADVANCE, PAYMENT_PURPOSES.BALANCE]),
});

const verifyPaymentSchema = z.object({
  transactionId: objectIdSchema,
  gatewayOrderId: z.string().min(4),
  gatewayPaymentId: z.string().min(4),
  gatewaySignature: z.string().min(8),
});

paymentRouter.post(
  '/payments/create-order',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(createOrderSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const idempotencyKey = req.header('Idempotency-Key') ?? `${req.actor!.userId}:${req.body.bookingId}:${req.body.purpose}:${Date.now()}`;
      const result = await createPaymentOrder({
        userId: req.actor!.userId,
        bookingId: req.body.bookingId,
        bookingItemId: req.body.bookingItemId,
        purpose: req.body.purpose,
        idempotencyKey,
      });
      sendSuccess(res, result, 'Payment order created', 201);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/verify',
  authenticate,
  validateBody(verifyPaymentSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await verifyGatewayPayment(req.body);
      sendSuccess(res, result, 'Payment verified successfully');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/cashfree/verify',
  authenticate,
  validateBody(z.object({ transactionId: objectIdSchema })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await verifyCashfreeOrder(req.body.transactionId);
      sendSuccess(res, result, 'Cashfree payment verified successfully');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/payments/sandbox-complete',
  authenticate,
  validateBody(z.object({ transactionId: objectIdSchema })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { env } = await import('../../config/env.js');
      if (env.NODE_ENV === 'production' && !env.RAZORPAY_KEY_ID.includes('placeholder')) {
        throw new BadRequestError('Sandbox payment completion is disabled in live production mode');
      }
      const tx = await PaymentTransactionModel.findById(req.body.transactionId);
      if (!tx || String(tx.userId) !== req.actor!.userId) {
        throw new BadRequestError('Payment transaction not found');
      }
      const { computeGatewaySignature } = await import('./payment.service.js');
      const gatewayPaymentId = `pay_sandbox_${Date.now().toString(36)}`;
      const gatewaySignature = computeGatewaySignature(tx.gatewayOrderId ?? '', gatewayPaymentId);
      const result = await verifyGatewayPayment({
        transactionId: String(tx._id),
        gatewayOrderId: tx.gatewayOrderId ?? '',
        gatewayPaymentId,
        gatewaySignature,
      });
      sendSuccess(res, result, 'Sandbox payment verified and confirmed');
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post('/payments/webhook', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const signature = req.header('x-razorpay-signature') ?? req.header('x-webhook-signature') ?? '';
    const rawBody = JSON.stringify(req.body);
    if (!signature || !verifyWebhookHmac(rawBody, signature)) {
      throw new UnauthorizedError('Invalid payment webhook signature');
    }

    const eventId = req.body?.event_id ?? req.header('x-razorpay-event-id');
    if (eventId) {
      const duplicate = await PaymentTransactionModel.exists({ webhookEventId: eventId });
      if (duplicate) {
        sendSuccess(res, { processed: true, idempotent: true });
        return;
      }
    }

    const orderId = req.body?.payload?.payment?.entity?.order_id;
    const paymentId = req.body?.payload?.payment?.entity?.id;
    if (orderId && paymentId) {
      const tx = await PaymentTransactionModel.findOne({ gatewayOrderId: orderId });
      if (tx && tx.status !== 'CAPTURED') {
        tx.status = 'CAPTURED';
        tx.gatewayPaymentId = paymentId;
        tx.webhookEventId = eventId;
        tx.verifiedAt = new Date();
        await tx.save();
      }
    }

    sendSuccess(res, { processed: true });
  } catch (err) {
    next(err);
  }
});

paymentRouter.get(
  '/payments/my',
  authenticate,
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const txs = await PaymentTransactionModel.find({ userId: req.actor!.userId })
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(
        res,
        txs.map((t) => ({ ...t, id: String(t._id) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/collections/direct',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF, USER_ROLES.DRIVER),
  validateBody(recordDirectCollectionSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor!.supplierId) {
        throw new BadRequestError('Supplier context required for direct collection');
      }
      const record = await recordDirectSupplierCollection({
        bookingItemId: req.body.bookingItemId,
        supplierId: req.actor!.supplierId,
        collectedByUserId: req.actor!.userId,
        method: req.body.method,
        amountMinor: req.body.amountMinor,
        upiReference: req.body.upiReference,
        notes: req.body.notes,
      });
      sendSuccess(res, { recorded: true, collection: record }, 'Direct collection recorded', 201);
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.post(
  '/refunds',
  authenticate,
  requireAdminPermissions(PERMISSIONS.PAYMENTS_REFUND),
  validateBody(
    z.object({
      bookingId: objectIdSchema,
      amountMinor: z.number().int().positive(),
      reason: z.string().trim().min(3).max(300),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const idempotencyKey =
        req.header('Idempotency-Key') ?? `refund:${req.body.bookingId}:${req.body.amountMinor}`;
      const refund = await initiateRefund({
        bookingId: req.body.bookingId,
        amountMinor: req.body.amountMinor,
        reason: req.body.reason,
        adminUserId: req.actor!.userId,
        idempotencyKey,
      });
      await recordAuditLog({
        actor: req.actor,
        action: 'INITIATE_REFUND',
        resourceType: 'Refund',
        resourceId: String(refund._id),
        afterState: req.body,
      });
      sendSuccess(res, refund, 'Refund processed', 201);
    } catch (err) {
      next(err);
    }
  }
);
