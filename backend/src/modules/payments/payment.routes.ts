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
import { env } from '../../config/env.js';
import { createSignedFileToken, verifySignedFileToken } from '../../services/storage.service.js';
import { BookingModel } from '../bookings/booking.model.js';
import { UserModel } from '../users/user.model.js';
import { BadRequestError, NotFoundError, UnauthorizedError } from '../../utils/errors.js';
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
      const txs = await PaymentTransactionModel.find({
        userId: req.actor!.userId,
        status: { $in: ['CAPTURED', 'REFUNDED', 'PARTIALLY_REFUNDED'] },
      })
        .sort({ createdAt: -1 })
        .lean();

      const bookingIds = Array.from(
        new Set(txs.map((t) => (t.bookingId ? String(t.bookingId) : '')).filter(Boolean))
      );
      const bookings =
        bookingIds.length > 0
          ? await BookingModel.find({ _id: { $in: bookingIds } })
              .select('bookingCode waterCategory totalAmountMinor advancePaidMinor remainingPaidMinor deliveryAddress')
              .lean()
          : [];
      const bookingMap = new Map(bookings.map((b) => [String(b._id), b]));

      sendSuccess(
        res,
        txs.map((t) => {
          const bk = t.bookingId ? bookingMap.get(String(t.bookingId)) : undefined;
          const token = createSignedFileToken(String(t._id));
          return {
            ...t,
            id: String(t._id),
            invoiceNumber: `INV-${String(t._id).slice(-6).toUpperCase()}`,
            invoiceUrl: `/api/${env.API_VERSION}/payments/invoice/${token}`,
            booking: bk
              ? {
                  id: String(bk._id),
                  bookingCode: bk.bookingCode,
                  waterCategory: bk.waterCategory,
                  totalAmountMinor: bk.totalAmountMinor,
                  advancePaidMinor: bk.advancePaidMinor,
                  remainingPaidMinor: bk.remainingPaidMinor,
                  addressLine: [
                    bk.deliveryAddress?.houseOrFlat,
                    bk.deliveryAddress?.localityName,
                    bk.deliveryAddress?.pincode,
                  ]
                    .filter(Boolean)
                    .join(', '),
                }
              : null,
          };
        })
      );
    } catch (err) {
      next(err);
    }
  }
);

paymentRouter.get('/payments/invoice/:token', async (req: Request, res: Response, next: NextFunction) => {
  try {
    const txId = verifySignedFileToken(String(req.params.token));
    if (!txId) throw new UnauthorizedError('Invalid or expired invoice link');
    const tx = await PaymentTransactionModel.findById(txId).lean();
    if (!tx) throw new NotFoundError('Payment transaction');

    const [user, booking] = await Promise.all([
      UserModel.findById(tx.userId).select('name mobile email').lean(),
      tx.bookingId ? BookingModel.findById(tx.bookingId).lean() : Promise.resolve(null),
    ]);

    const invoiceNo = `INV-${String(tx._id).slice(-6).toUpperCase()}`;
    const paidInr = (tx.amountMinor / 100).toFixed(2);
    const totalInr = booking ? (booking.totalAmountMinor / 100).toFixed(2) : paidInr;
    const paidAt = new Date(tx.verifiedAt || tx.createdAt).toLocaleString('en-IN');
    const addr = booking
      ? [
          booking.deliveryAddress?.houseOrFlat,
          booking.deliveryAddress?.localityName,
          booking.deliveryAddress?.pincode,
        ]
          .filter(Boolean)
          .join(', ')
      : '-';

    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(`<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>TankerSeva Invoice ${invoiceNo}</title>
<style>
  body { font-family: Arial, sans-serif; background: #F7F5EE; margin: 0; padding: 20px; color: #123456; }
  .card { max-width: 680px; margin: 0 auto; background: #fff; border-radius: 16px; padding: 24px; box-shadow: 0 6px 24px rgba(0,0,0,0.08); }
  .head { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #F5A623; padding-bottom: 14px; }
  .brand { font-size: 22px; font-weight: 900; color: #123456; }
  .badge { background: #D8F5F0; color: #009F9A; padding: 6px 12px; border-radius: 999px; font-weight: 800; font-size: 12px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 18px 0; font-size: 13px; }
  .box { background: #F8FAFC; padding: 12px; border-radius: 10px; border: 1px solid #E2E8F0; }
  .lbl { font-size: 11px; color: #64748B; font-weight: 700; text-transform: uppercase; }
  .val { font-size: 14px; font-weight: 700; margin-top: 3px; }
  table { width: 100%; border-collapse: collapse; margin-top: 12px; font-size: 14px; }
  th, td { padding: 10px; border-bottom: 1px solid #E2E8F0; text-align: left; }
  th { background: #F1F5F9; font-size: 12px; text-transform: uppercase; }
  .print-btn { margin-top: 18px; background: #123456; color: #fff; border: none; padding: 12px 20px; border-radius: 10px; font-weight: 800; cursor: pointer; width: 100%; font-size: 14px; }
  @media print { .print-btn { display: none; } body { background: #fff; padding: 0; } .card { box-shadow: none; } }
</style>
</head>
<body>
  <div class="card">
    <div class="head">
      <div>
        <div class="brand">TankerSeva</div>
        <div style="font-size:12px;color:#64748B;">Payment Receipt &amp; Tax Invoice</div>
      </div>
      <div class="badge">${esc(tx.status)}</div>
    </div>
    <div class="grid">
      <div class="box"><div class="lbl">Invoice Number</div><div class="val">${esc(invoiceNo)}</div></div>
      <div class="box"><div class="lbl">Date &amp; Time</div><div class="val">${esc(paidAt)}</div></div>
      <div class="box"><div class="lbl">Customer</div><div class="val">${esc(user?.name || 'Customer')} (${esc(user?.mobile || '-')})</div></div>
      <div class="box"><div class="lbl">Booking Code</div><div class="val">${esc(booking?.bookingCode || '-')}</div></div>
    </div>
    <div class="box" style="margin-bottom:14px;">
      <div class="lbl">Delivery Address</div>
      <div class="val" style="font-size:13px;">${esc(addr)}</div>
    </div>
    <table>
      <thead><tr><th>Description</th><th>Gateway Ref</th><th>Amount</th></tr></thead>
      <tbody>
        <tr>
          <td>Water Tanker (${booking ? esc(booking.waterCategory || 'Supply') : 'Supply'}) - ${esc(tx.purpose)}</td>
          <td>${esc(tx.gatewayOrderId || String(tx._id).slice(-8))}</td>
          <td><strong>₹${paidInr}</strong></td>
        </tr>
        <tr>
          <td colspan="2"><strong>Total Booking Value</strong></td>
          <td>₹${totalInr}</td>
        </tr>
      </tbody>
    </table>
    <button class="print-btn" onclick="window.print()">Download / Print PDF</button>
  </div>
</body>
</html>`);
  } catch (err) {
    next(err);
  }
});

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
