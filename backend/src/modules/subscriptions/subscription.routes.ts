import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import { PAYMENT_PROVIDERS, PAYMENT_STATUSES, PERMISSIONS, USER_ROLES } from '@tankerseva/shared-constants';
import { createSubscriptionPlanSchema, objectIdSchema } from '@tankerseva/shared-schemas';
import { env } from '../../config/env.js';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  authenticate,
  requireAdminPermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { getIntegrationConfig } from '../admin/settings.service.js';
import { PaymentTransactionModel } from '../payments/paymentTransaction.model.js';
import { UserModel } from '../users/user.model.js';
import { SubscriptionPlanModel } from './subscriptionPlan.model.js';
import { SupplierSubscriptionModel } from './supplierSubscription.model.js';
import { SubscriptionUsageModel } from './subscriptionUsage.model.js';
import { customerSubscriptionRouter } from './customerSubscription.routes.js';

export const subscriptionRouter = Router();
subscriptionRouter.use(customerSubscriptionRouter);

subscriptionRouter.get('/plans', async (_req: Request, res: Response, next: NextFunction) => {
  try {
    const plans = await SubscriptionPlanModel.find({ isActive: true }).sort({ priceMinor: 1 }).lean();
    sendSuccess(
      res,
      plans.map((p) => ({ ...p, id: String(p._id), cityIds: p.cityIds.map(String) }))
    );
  } catch (err) {
    next(err);
  }
});

subscriptionRouter.post(
  '/plans',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE),
  validateBody(createSubscriptionPlanSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const plan = await SubscriptionPlanModel.create(req.body);
      await recordAuditLog({
        actor: req.actor,
        action: 'CREATE_SUBSCRIPTION_PLAN',
        resourceType: 'SubscriptionPlan',
        resourceId: String(plan._id),
        afterState: req.body,
      });
      sendSuccess(res, { ...plan.toObject(), id: String(plan._id) }, 'Subscription plan created', 201);
    } catch (err) {
      next(err);
    }
  }
);

subscriptionRouter.patch(
  '/plans/:id',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE),
  validateBody(createSubscriptionPlanSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await SubscriptionPlanModel.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true }
      );
      if (!updated) throw new NotFoundError('SubscriptionPlan');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'Supplier plan updated');
    } catch (err) {
      next(err);
    }
  }
);

subscriptionRouter.delete(
  '/plans/:id',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const deleted = await SubscriptionPlanModel.findByIdAndDelete(req.params.id);
      if (!deleted) throw new NotFoundError('SubscriptionPlan');
      sendSuccess(res, { deletedId: String(req.params.id) }, 'Supplier plan deleted');
    } catch (err) {
      next(err);
    }
  }
);

subscriptionRouter.post(
  '/create-payment-order',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(z.object({ planId: objectIdSchema })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor!.supplierId) throw new BadRequestError('Supplier profile required');
      const plan = await SubscriptionPlanModel.findOne({ _id: req.body.planId, isActive: true });
      if (!plan) throw new NotFoundError('Subscription plan');
      if (plan.priceMinor <= 0) {
        throw new BadRequestError('Free plan does not require payment');
      }

      const cfg = await getIntegrationConfig();
      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
        throw new BadRequestError('Cashfree payment gateway is not configured in Admin settings');
      }

      const user = await UserModel.findById(req.actor!.userId).lean();
      const cleanPhone = (user?.mobile || '9999999999').replace(/[^\d]/g, '').slice(-10) || '9999999999';
      const gatewayOrderId = `cf_sub_${String(req.actor!.supplierId).slice(-6)}_${Date.now()}`;
      const cfBase =
        cfg.cashfreeEnv === 'sandbox'
          ? 'https://sandbox.cashfree.com/pg/orders'
          : 'https://api.cashfree.com/pg/orders';
      const returnBase =
        cfg.cashfreeEnv === 'production' && !env.PUBLIC_WEB_URL.startsWith('https://')
          ? 'https://tankerseva.onrender.com'
          : env.PUBLIC_WEB_URL;

      const cfRes = await fetch(cfBase, {
        method: 'POST',
        headers: {
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          order_id: gatewayOrderId,
          order_amount: Number((plan.priceMinor / 100).toFixed(2)),
          order_currency: 'INR',
          customer_details: {
            customer_id: String(req.actor!.userId),
            customer_name: user?.name || 'Supplier Partner',
            customer_phone: cleanPhone,
            customer_email: user?.email || 'partner@tankerseva.in',
          },
          order_meta: {
            return_url: `${returnBase}/supplier-subscription?order_id={order_id}`,
          },
          order_note: `TankerSeva Partner Plan: ${plan.name}`,
        }),
      });

      const cfJson = (await cfRes.json().catch(() => ({}))) as {
        payment_session_id?: string;
        message?: string;
      };
      if (!cfRes.ok || !cfJson.payment_session_id) {
        throw new BadRequestError(cfJson.message || 'Cashfree order creation failed');
      }

      const tx = await PaymentTransactionModel.create({
        userId: req.actor!.userId,
        provider: PAYMENT_PROVIDERS.CASHFREE,
        purpose: 'SUBSCRIPTION',
        amountMinor: plan.priceMinor,
        currency: 'INR',
        status: PAYMENT_STATUSES.CREATED,
        gatewayOrderId,
        idempotencyKey: `sub-${String(req.actor!.supplierId)}-${gatewayOrderId}`,
      });

      sendSuccess(
        res,
        {
          transactionId: String(tx._id),
          gatewayOrderId,
          paymentSessionId: cfJson.payment_session_id,
          cashfreeEnv: cfg.cashfreeEnv,
          amountMinor: plan.priceMinor,
        },
        'Cashfree subscription payment order created',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

subscriptionRouter.post(
  '/verify-payment',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(
    z.object({
      planId: objectIdSchema,
      transactionId: objectIdSchema,
      autoRenew: z.boolean().default(false),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor!.supplierId) throw new BadRequestError('Supplier profile required');
      const plan = await SubscriptionPlanModel.findOne({ _id: req.body.planId, isActive: true });
      if (!plan) throw new NotFoundError('Subscription plan');

      const tx = await PaymentTransactionModel.findOne({
        _id: req.body.transactionId,
        userId: req.actor!.userId,
      });
      if (!tx || !tx.gatewayOrderId) throw new NotFoundError('Subscription payment transaction');

      if (tx.status !== PAYMENT_STATUSES.CAPTURED) {
        const cfg = await getIntegrationConfig();
        if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
          throw new BadRequestError('Cashfree credentials missing');
        }
        const cfUrl =
          cfg.cashfreeEnv === 'sandbox'
            ? `https://sandbox.cashfree.com/pg/orders/${tx.gatewayOrderId}`
            : `https://api.cashfree.com/pg/orders/${tx.gatewayOrderId}`;
        const cfRes = await fetch(cfUrl, {
          headers: {
            'x-client-id': cfg.cashfreeAppId,
            'x-client-secret': cfg.cashfreeSecretKey,
            'x-api-version': '2023-08-01',
          },
        });
        const cfData = (await cfRes.json().catch(() => ({}))) as { order_status?: string };
        if (!cfRes.ok || cfData.order_status !== 'PAID') {
          throw new BadRequestError(
            `Payment not completed yet (Cashfree status: ${cfData.order_status || 'PENDING'}).`
          );
        }
        tx.status = PAYMENT_STATUSES.CAPTURED;
        await tx.save();
      }

      const startsAt = new Date();
      const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400 * 1000);
      const graceEndsAt = new Date(expiresAt.getTime() + plan.gracePeriodDays * 86400 * 1000);

      await SupplierSubscriptionModel.updateMany(
        { supplierId: req.actor!.supplierId, status: { $in: ['ACTIVE', 'GRACE_PERIOD'] } },
        { $set: { status: 'CANCELLED' } }
      );

      const subscription = await SupplierSubscriptionModel.create({
        supplierId: req.actor!.supplierId,
        planId: plan._id,
        planSnapshotName: plan.name,
        status: 'ACTIVE',
        startsAt,
        expiresAt,
        graceEndsAt,
        zeroCommissionQuotaTotal: plan.zeroCommissionQuota,
        zeroCommissionQuotaUsed: 0,
        commissionPercent: plan.commissionPercent,
        priorityBoost: plan.priorityBoost,
        eligibleTankerCapacities: plan.eligibleTankerCapacities,
        autoRenew: req.body.autoRenew,
      });

      sendSuccess(
        res,
        { subscription: { ...subscription.toObject(), id: String(subscription._id) } },
        'Payment verified & subscription activated',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

subscriptionRouter.post(
  '/subscribe',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(z.object({ planId: objectIdSchema, autoRenew: z.boolean().default(false) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor!.supplierId) throw new BadRequestError('Supplier profile required');
      const plan = await SubscriptionPlanModel.findOne({ _id: req.body.planId, isActive: true });
      if (!plan) throw new NotFoundError('Subscription plan');
      if (plan.priceMinor > 0) {
        throw new BadRequestError('Paid subscription plans require Cashfree payment verification');
      }

      const startsAt = new Date();
      const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400 * 1000);
      const graceEndsAt = new Date(expiresAt.getTime() + plan.gracePeriodDays * 86400 * 1000);

      // Cancel previous active subscriptions before activating new plan
      await SupplierSubscriptionModel.updateMany(
        { supplierId: req.actor!.supplierId, status: { $in: ['ACTIVE', 'GRACE_PERIOD'] } },
        { $set: { status: 'CANCELLED' } }
      );

      const subscription = await SupplierSubscriptionModel.create({
        supplierId: req.actor!.supplierId,
        planId: plan._id,
        planSnapshotName: plan.name,
        status: 'ACTIVE',
        startsAt,
        expiresAt,
        graceEndsAt,
        zeroCommissionQuotaTotal: plan.zeroCommissionQuota,
        zeroCommissionQuotaUsed: 0,
        commissionPercent: plan.commissionPercent,
        priorityBoost: plan.priorityBoost,
        eligibleTankerCapacities: plan.eligibleTankerCapacities,
        autoRenew: req.body.autoRenew,
      });

      sendSuccess(
        res,
        { subscription: { ...subscription.toObject(), id: String(subscription._id) } },
        'Subscribed successfully',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

subscriptionRouter.get(
  '/me',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const subscription = await SupplierSubscriptionModel.findOne({
        supplierId: req.actor!.supplierId,
      })
        .sort({ createdAt: -1 })
        .lean();

      const usage = subscription
        ? await SubscriptionUsageModel.find({ supplierSubscriptionId: subscription._id })
            .sort({ consumedAt: -1 })
            .lean()
        : [];

      sendSuccess(res, {
        subscription: subscription ? { ...subscription, id: String(subscription._id) } : null,
        usage,
      });
    } catch (err) {
      next(err);
    }
  }
);
