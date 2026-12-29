import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  PERMISSIONS,
  RECURRING_SCHEDULE_STATUSES,
  USER_ROLES,
} from '@tankerseva/shared-constants';
import {
  createCustomerPlanSchema,
  createRecurringScheduleSchema,
} from '@tankerseva/shared-schemas';
import {
  authenticate,
  requireAdminPermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { getIntegrationConfig } from '../admin/settings.service.js';
import { UserModel } from '../users/user.model.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import {
  CustomerSubscriptionModel,
  CustomerSubscriptionPlanModel,
} from './customerSubscription.model.js';
import { RecurringScheduleModel } from './recurringSchedule.model.js';
import { BookingModel } from '../bookings/booking.model.js';
import { generateCode } from '../../utils/crypto.js';

export const customerSubscriptionRouter = Router();

// Public/Customer: list active customer subscription plans
customerSubscriptionRouter.get(
  '/customer-plans',
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      let plans = await CustomerSubscriptionPlanModel.find({ isActive: true })
        .sort({ priceMinor: 1 })
        .lean();
      if (plans.length === 0) {
        await CustomerSubscriptionPlanModel.insertMany([
          {
            name: 'Basic Plan',
            code: 'BASIC_FREE',
            tier: 'BASIC',
            description: 'Standard one-time tanker bookings with Gate PIN security.',
            priceMinor: 0,
            durationDays: 30,
            deliveryDiscountPercent: 0,
            platformFeeDiscountPercent: 0,
            priorityLevel: 0,
            maxSavedAddresses: 3,
            allowRecurringSchedules: false,
            benefits: ['Standard tanker booking', 'Live GPS tracking', 'Gate PIN security'],
            isActive: true,
          },
          {
            name: 'Smart Plan',
            code: 'SMART_MONTHLY',
            tier: 'SMART',
            description: 'Save 10% on delivery charges with automated recurring schedules.',
            priceMinor: 29900,
            durationDays: 30,
            deliveryDiscountPercent: 10,
            platformFeeDiscountPercent: 25,
            priorityLevel: 2,
            maxSavedAddresses: 10,
            allowRecurringSchedules: true,
            benefits: ['10% off delivery charges', 'Recurring Daily/Weekly schedules', 'Priority dispatch'],
            isActive: true,
          },
          {
            name: 'Premium Plan',
            code: 'PREMIUM_MONTHLY',
            tier: 'PREMIUM',
            description: 'Maximum savings for frequent homes, societies & priority slots.',
            priceMinor: 59900,
            durationDays: 30,
            deliveryDiscountPercent: 20,
            platformFeeDiscountPercent: 50,
            priorityLevel: 5,
            maxSavedAddresses: 25,
            allowRecurringSchedules: true,
            benefits: ['20% off delivery charges', '50% off platform fee', 'Top priority slots & support'],
            isActive: true,
          },
        ]);
        plans = await CustomerSubscriptionPlanModel.find({ isActive: true })
          .sort({ priceMinor: 1 })
          .lean();
      }
      sendSuccess(res, plans.map((p) => ({ ...p, id: String(p._id) })));
    } catch (err) {
      next(err);
    }
  }
);

// Admin: create customer subscription plan
customerSubscriptionRouter.post(
  '/customer-plans',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE),
  validateBody(createCustomerPlanSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const plan = await CustomerSubscriptionPlanModel.create(req.body);
      sendSuccess(res, { ...plan.toObject(), id: String(plan._id) }, 'Customer plan created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Customer: subscribe to a free plan (paid plans must use Cashfree endpoints below)
customerSubscriptionRouter.post(
  '/customer-subscribe',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(z.object({ planId: z.string(), autoRenew: z.boolean().default(false) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const plan = await CustomerSubscriptionPlanModel.findOne({ _id: req.body.planId, isActive: true });
      if (!plan) throw new NotFoundError('CustomerSubscriptionPlan');
      if ((plan.priceMinor ?? 0) > 0) {
        throw new BadRequestError('Paid subscription plans require Cashfree payment verification.');
      }

      await CustomerSubscriptionModel.updateMany(
        { customerId: req.actor!.userId, status: 'ACTIVE' },
        { $set: { status: 'CANCELLED' } }
      );

      const startsAt = new Date();
      const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400 * 1000);
      const subscription = await CustomerSubscriptionModel.create({
        customerId: req.actor!.userId,
        planId: plan._id,
        planSnapshotName: plan.name,
        tier: plan.tier,
        status: 'ACTIVE',
        startsAt,
        expiresAt,
        deliveryDiscountPercent: plan.deliveryDiscountPercent,
        platformFeeDiscountPercent: plan.platformFeeDiscountPercent,
        priorityLevel: plan.priorityLevel,
        allowRecurringSchedules: plan.allowRecurringSchedules,
        autoRenew: req.body.autoRenew,
      });

      sendSuccess(
        res,
        { subscription: { ...subscription.toObject(), id: String(subscription._id) } },
        'Subscribed to customer plan',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// Customer: Create Cashfree Payment Order for Paid Subscription Plan
customerSubscriptionRouter.post(
  '/customer-create-payment-order',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(z.object({ planId: z.string(), autoRenew: z.boolean().default(true) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const plan = await CustomerSubscriptionPlanModel.findOne({ _id: req.body.planId, isActive: true });
      if (!plan) throw new NotFoundError('CustomerSubscriptionPlan');
      if ((plan.priceMinor ?? 0) <= 0) {
        throw new BadRequestError('Free plans do not require payment.');
      }

      const cfg = await getIntegrationConfig();
      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
        throw new BadRequestError('Cashfree gateway credentials are not configured.');
      }

      const user = await UserModel.findById(req.actor!.userId).select('name mobile email').lean();
      const orderId = `CSUB_${String(req.actor!.userId).slice(-6)}_${Date.now()}`;
      const cfBase =
        cfg.cashfreeEnv === 'sandbox'
          ? 'https://sandbox.cashfree.com/pg/orders'
          : 'https://api.cashfree.com/pg/orders';

      const cfRes = await fetch(cfBase, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
        },
        body: JSON.stringify({
          order_id: orderId,
          order_amount: Number((plan.priceMinor / 100).toFixed(2)),
          order_currency: 'INR',
          customer_details: {
            customer_id: String(req.actor!.userId),
            customer_name: user?.name || 'Customer',
            customer_email: user?.email || 'customer@tankerseva.in',
            customer_phone: (user?.mobile || '+919999999999').replace(/^\+91/, ''),
          },
          order_note: `Customer Subscription: ${plan.name}`,
        }),
      });

      if (!cfRes.ok) {
        const errText = await cfRes.text();
        throw new BadRequestError(`Cashfree error (${cfRes.status}): ${errText}`);
      }
      const cfData = (await cfRes.json()) as { payment_session_id?: string };
      if (!cfData.payment_session_id) {
        throw new BadRequestError('Cashfree did not return a payment session ID.');
      }

      sendSuccess(res, {
        orderId,
        paymentSessionId: cfData.payment_session_id,
        cashfreeEnv: cfg.cashfreeEnv,
        amountMinor: plan.priceMinor,
        planId: String(plan._id),
      });
    } catch (err) {
      next(err);
    }
  }
);

// Customer: Verify Cashfree Payment & Activate Paid Subscription
customerSubscriptionRouter.post(
  '/customer-verify-payment',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(z.object({ orderId: z.string().min(4), planId: z.string(), autoRenew: z.boolean().default(true) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const plan = await CustomerSubscriptionPlanModel.findOne({ _id: req.body.planId, isActive: true });
      if (!plan) throw new NotFoundError('CustomerSubscriptionPlan');

      const cfg = await getIntegrationConfig();
      if (!cfg.cashfreeAppId || !cfg.cashfreeSecretKey) {
        throw new BadRequestError('Cashfree credentials missing.');
      }

      const cfBase =
        cfg.cashfreeEnv === 'sandbox'
          ? `https://sandbox.cashfree.com/pg/orders/${encodeURIComponent(req.body.orderId)}`
          : `https://api.cashfree.com/pg/orders/${encodeURIComponent(req.body.orderId)}`;

      const cfRes = await fetch(cfBase, {
        headers: {
          'x-client-id': cfg.cashfreeAppId,
          'x-client-secret': cfg.cashfreeSecretKey,
          'x-api-version': '2023-08-01',
        },
      });
      if (!cfRes.ok) throw new BadRequestError('Could not verify Cashfree subscription order');
      const cfData = (await cfRes.json()) as { order_status?: string };
      if (cfData.order_status !== 'PAID') {
        throw new BadRequestError(`Payment not completed yet (status: ${cfData.order_status || 'PENDING'}).`);
      }

      await CustomerSubscriptionModel.updateMany(
        { customerId: req.actor!.userId, status: 'ACTIVE' },
        { $set: { status: 'CANCELLED' } }
      );

      const startsAt = new Date();
      const expiresAt = new Date(startsAt.getTime() + plan.durationDays * 86400 * 1000);
      const subscription = await CustomerSubscriptionModel.create({
        customerId: req.actor!.userId,
        planId: plan._id,
        planSnapshotName: plan.name,
        tier: plan.tier,
        status: 'ACTIVE',
        startsAt,
        expiresAt,
        deliveryDiscountPercent: plan.deliveryDiscountPercent,
        platformFeeDiscountPercent: plan.platformFeeDiscountPercent,
        priorityLevel: plan.priorityLevel,
        allowRecurringSchedules: plan.allowRecurringSchedules,
        autoRenew: req.body.autoRenew,
      });

      sendSuccess(
        res,
        { subscription: { ...subscription.toObject(), id: String(subscription._id) } },
        'Payment verified & subscription activated!',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// Customer: my active subscription
customerSubscriptionRouter.get(
  '/customer-me',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const sub = await CustomerSubscriptionModel.findOne({
        customerId: req.actor!.userId,
        status: 'ACTIVE',
      })
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(res, sub ? { ...sub, id: String(sub._id) } : null);
    } catch (err) {
      next(err);
    }
  }
);

// Customer: list recurring schedules
customerSubscriptionRouter.get(
  '/recurring',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const schedules = await RecurringScheduleModel.find({ customerId: req.actor!.userId })
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(res, schedules.map((s) => ({ ...s, id: String(s._id) })));
    } catch (err) {
      next(err);
    }
  }
);

// Customer: create recurring schedule
customerSubscriptionRouter.post(
  '/recurring',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(createRecurringScheduleSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const startDate = new Date(req.body.startDate);
      const schedule = await RecurringScheduleModel.create({
        customerId: req.actor!.userId,
        cityId: req.body.cityId,
        addressId: req.body.addressId,
        capacityLiters: req.body.capacityLiters,
        variant: req.body.variant,
        frequency: req.body.frequency,
        daysOfWeek: req.body.daysOfWeek,
        preferredTimeSlot: req.body.preferredTimeSlot,
        startDate,
        endDate: req.body.endDate ? new Date(req.body.endDate) : undefined,
        totalDeliveriesPlanned: req.body.totalDeliveriesPlanned,
        paymentMethod: req.body.paymentMethod,
        specialInstructions: req.body.specialInstructions,
        nextRunAt: startDate,
        status: RECURRING_SCHEDULE_STATUSES.ACTIVE,
      });

      sendSuccess(res, { ...schedule.toObject(), id: String(schedule._id) }, 'Recurring schedule created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Customer: pause / resume / cancel recurring schedule
customerSubscriptionRouter.patch(
  '/recurring/:id/status',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(
    z.object({
      status: z.enum([
        RECURRING_SCHEDULE_STATUSES.ACTIVE,
        RECURRING_SCHEDULE_STATUSES.PAUSED,
        RECURRING_SCHEDULE_STATUSES.CANCELLED,
      ]),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await RecurringScheduleModel.findOneAndUpdate(
        { _id: req.params.id, customerId: req.actor!.userId },
        { $set: { status: req.body.status } },
        { new: true }
      );
      if (!updated) throw new NotFoundError('RecurringSchedule');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'Schedule updated');
    } catch (err) {
      next(err);
    }
  }
);

// Generate next child booking from recurring schedule
customerSubscriptionRouter.post(
  '/recurring/:id/generate-next',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const schedule = await RecurringScheduleModel.findOne({
        _id: req.params.id,
        customerId: req.actor!.userId,
        status: RECURRING_SCHEDULE_STATUSES.ACTIVE,
      });
      if (!schedule) throw new NotFoundError('RecurringSchedule');

      const childBooking = await BookingModel.create({
        bookingCode: generateCode('REC'),
        customerId: schedule.customerId,
        cityId: schedule.cityId,
        bookingType: 'SCHEDULED',
        scheduledDate: schedule.nextRunAt ?? new Date(),
        scheduledSlotLabel: schedule.preferredTimeSlot,
        deliveryAddress: {
          label: 'Recurring Delivery',
          houseOrFlat: 'Scheduled Site',
          cityId: schedule.cityId,
          location: { type: 'Point', coordinates: [77.5946, 12.9716] },
          contactName: 'Customer',
          contactMobile: '+919999999999',
        },
        totalAmountMinor: 150000,
        advanceAmountMinor: 37500,
        remainingAmountMinor: 112500,
        pricing: {
          subtotalMinor: 150000,
          discountMinor: 0,
          gstMinor: 0,
          totalAmountMinor: 150000,
          advancePercent: 25,
          advanceAmountMinor: 37500,
          balanceAmountMinor: 112500,
        },
        paymentCollectionMethod: schedule.paymentMethod,
        status: 'CONFIRMED',
      });

      const nextRun = new Date(schedule.nextRunAt ?? new Date());
      nextRun.setDate(nextRun.getDate() + (schedule.frequency === 'WEEKLY' ? 7 : schedule.frequency === 'ALTERNATE_DAYS' ? 2 : 1));
      schedule.deliveriesGenerated += 1;
      schedule.lastGeneratedAt = new Date();
      schedule.lastGeneratedBookingId = childBooking._id;
      schedule.nextRunAt = nextRun;
      await schedule.save();

      sendSuccess(
        res,
        {
          bookingId: String(childBooking._id),
          bookingCode: childBooking.bookingCode,
          deliveriesGenerated: schedule.deliveriesGenerated,
        },
        'Recurring child booking generated',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// Admin: edit/toggle customer subscription plan
customerSubscriptionRouter.patch(
  '/customer-plans/:id',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE),
  validateBody(createCustomerPlanSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await CustomerSubscriptionPlanModel.findByIdAndUpdate(
        req.params.id,
        { $set: req.body },
        { new: true }
      );
      if (!updated) throw new NotFoundError('CustomerSubscriptionPlan');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'Customer plan updated');
    } catch (err) {
      next(err);
    }
  }
);

customerSubscriptionRouter.delete(
  '/customer-plans/:id',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUBSCRIPTIONS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const deleted = await CustomerSubscriptionPlanModel.findByIdAndDelete(req.params.id);
      if (!deleted) throw new NotFoundError('CustomerSubscriptionPlan');
      sendSuccess(res, { deletedId: String(req.params.id) }, 'Customer plan deleted');
    } catch (err) {
      next(err);
    }
  }
);

// Admin: recurring schedule job visibility & execution logs
customerSubscriptionRouter.get(
  '/admin/recurring-jobs',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SUBSCRIPTIONS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const jobs = await RecurringScheduleModel.find()
        .sort({ nextRunAt: 1 })
        .limit(100)
        .lean();
      sendSuccess(res, jobs.map((j) => ({ ...j, id: String(j._id) })));
    } catch (err) {
      next(err);
    }
  }
);
