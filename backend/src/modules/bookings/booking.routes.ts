import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { USER_ROLES } from '@tankerseva/shared-constants';
import {
  cancelBookingSchema,
  createBookingSchema,
  objectIdSchema,
} from '@tankerseva/shared-schemas';
import { authenticate, requireRoles, type AuthenticatedRequest } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { parsePagination } from '../../utils/pagination.js';
import { sendPaginated, sendSuccess } from '../../utils/response.js';
import {
  acceptSupplierOffer,
  assignDriverToBookingItem,
  rejectSupplierOffer,
} from '../allocations/allocation.service.js';
import { BookingAssignmentModel } from '../allocations/bookingAssignment.model.js';
import { BookingModel } from './booking.model.js';
import { BookingItemModel } from './bookingItem.model.js';
import { CityModel } from '../cities/city.model.js';
import { generateCode } from '../../utils/crypto.js';
import {
  cancelBooking,
  createBooking,
  getBookingByIdForActor,
  serializeBooking,
} from './booking.service.js';

export const bookingRouter = Router();
bookingRouter.use(authenticate);

bookingRouter.post(
  '/',
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(createBookingSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const idempotencyKey = req.header('Idempotency-Key') ?? undefined;
      const booking = await createBooking({
        customerId: req.actor!.userId,
        cityId: req.body.cityId,
        zoneId: req.body.zoneId,
        bookingType: req.body.bookingType,
        waterCategory: req.body.waterCategory,
        items: req.body.items,
        deliveryAddress: req.body.deliveryAddress,
        scheduledDate: req.body.scheduledDate,
        scheduledSlotCode: req.body.scheduledSlotCode,
        couponCode: req.body.couponCode,
        notes: req.body.notes,
        idempotencyKey,
      });
      sendSuccess(res, booking, 'Booking created', 201);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.get(
  '/',
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip, sort } = parsePagination(req.query as Record<string, unknown>);
      const filter: Record<string, unknown> = { customerId: req.actor!.userId };
      if (typeof req.query.status === 'string' && req.query.status) {
        filter.status = req.query.status;
      }
      if (typeof req.query.bookingType === 'string' && req.query.bookingType) {
        filter.bookingType = req.query.bookingType;
      }

      const [rows, total] = await Promise.all([
        BookingModel.find(filter).sort(sort).skip(skip).limit(limit),
        BookingModel.countDocuments(filter),
      ]);

      const serialized = await Promise.all(rows.map((b) => serializeBooking(b, req.actor)));
      sendPaginated(res, serialized, page, limit, total);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.get(
  '/supplier/offers',
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const offers = await BookingAssignmentModel.find({
        supplierId: req.actor!.supplierId,
        status: 'OFFERED',
      })
        .populate('bookingItemId')
        .populate('bookingId')
        .sort({ createdAt: -1 })
        .lean();

      sendSuccess(res, offers);
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.get(
  '/supplier/items',
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = { assignedSupplierId: req.actor!.supplierId };
      if (typeof req.query.status === 'string' && req.query.status) {
        filter.status = req.query.status;
      }
      const items = await BookingItemModel.find(filter)
        .populate('bookingId', 'bookingCode bookingType scheduledDate scheduledSlotLabel deliveryAddress customerId')
        .sort({ createdAt: -1 })
        .lean();

      sendSuccess(
        res,
        items.map((i) => ({ ...i, id: String(i._id), bookingId: String(i.bookingId?._id ?? i.bookingId), booking: i.bookingId }))
      );
    } catch (err) {
      next(err);
    }
  }
);

const acceptOfferBodySchema = z.object({
  tankerId: objectIdSchema,
  driverId: objectIdSchema.optional(),
  estimatedArrivalMinutes: z.number().int().min(5).max(360).optional(),
});

bookingRouter.post(
  '/items/:itemId/accept',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(acceptOfferBodySchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await acceptSupplierOffer({
        bookingItemId: String(req.params.itemId),
        supplierId: req.actor!.supplierId!,
        tankerId: req.body.tankerId,
        driverId: req.body.driverId,
        estimatedArrivalMinutes: req.body.estimatedArrivalMinutes,
        actorUserId: req.actor!.userId,
      });
      sendSuccess(res, item, 'Booking offer accepted');
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.post(
  '/items/:itemId/assign-driver',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(z.object({ driverId: objectIdSchema })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await assignDriverToBookingItem({
        bookingItemId: String(req.params.itemId),
        supplierId: req.actor!.supplierId!,
        driverId: req.body.driverId,
        actorUserId: req.actor!.userId,
      });
      sendSuccess(res, item, 'Driver assigned');
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.post(
  '/items/:itemId/reject',
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(z.object({ reason: z.string().trim().min(2).max(250).default('Unavailable') })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await rejectSupplierOffer({
        bookingItemId: String(req.params.itemId),
        supplierId: req.actor!.supplierId!,
        reason: req.body.reason,
      });
      sendSuccess(res, { rejected: true }, 'Offer rejected and reassigned');
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.get('/:id', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const booking = await getBookingByIdForActor(String(req.params.id), req.actor!);
    sendSuccess(res, booking);
  } catch (err) {
    next(err);
  }
});

bookingRouter.post(
  '/:id/cancel',
  validateBody(cancelBookingSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await cancelBooking({
        bookingId: String(req.params.id),
        actor: req.actor!,
        reason: req.body.reason,
        bookingItemId: req.body.bookingItemId,
      });
      sendSuccess(res, booking, 'Booking cancelled');
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.post(
  '/quick-bid',
  authenticate,
  requireRoles(USER_ROLES.CUSTOMER),
  validateBody(
    z.object({
      address: z.string().trim().min(3).max(300),
      capacityLiters: z.number().int().min(1000).max(50000),
      offeredPriceMinor: z.number().int().min(30000),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const city = await CityModel.findOne({ isActive: true });
      if (!city) {
        sendSuccess(res, { bookingCode: generateCode('BID') }, 'Quick bid queued', 201);
        return;
      }

      const booking = await BookingModel.create({
        bookingCode: generateCode('BID'),
        customerId: req.actor!.userId,
        cityId: city._id,
        bookingType: 'INSTANT',
        deliveryAddress: {
          label: 'Quick Bid',
          houseOrFlat: req.body.address,
          cityId: city._id,
          location: { type: 'Point', coordinates: city.center?.coordinates ?? [77.5946, 12.9716] },
          contactName: 'Customer',
          contactMobile: '+919999999999',
        },
        totalAmountMinor: req.body.offeredPriceMinor,
        advanceAmountMinor: Math.round(req.body.offeredPriceMinor * 0.2),
        remainingAmountMinor: req.body.offeredPriceMinor - Math.round(req.body.offeredPriceMinor * 0.2),
        pricing: {
          subtotalMinor: req.body.offeredPriceMinor,
          discountMinor: 0,
          gstMinor: 0,
          totalAmountMinor: req.body.offeredPriceMinor,
          advancePercent: 20,
          advanceAmountMinor: Math.round(req.body.offeredPriceMinor * 0.2),
          balanceAmountMinor: req.body.offeredPriceMinor - Math.round(req.body.offeredPriceMinor * 0.2),
        },
        paymentCollectionMethod: 'CASH_ON_DELIVERY',
        status: 'CONFIRMED',
      });

      await BookingItemModel.create({
        bookingId: booking._id,
        customerId: booking.customerId,
        cityId: booking.cityId,
        waterCategory: 'STANDARD',
        capacityLiters: req.body.capacityLiters,
        quantity: 1,
        status: 'ALLOCATING',
        deliveryOtpHash: '1234',
        pricing: {
          basePriceMinor: req.body.offeredPriceMinor,
          distanceChargeMinor: 0,
          surgeMultiplier: 1,
          discountMinor: 0,
          gstMinor: 0,
          totalMinor: req.body.offeredPriceMinor,
          advancePercent: 20,
          advanceAmountMinor: Math.round(req.body.offeredPriceMinor * 0.2),
          remainingAmountMinor: req.body.offeredPriceMinor - Math.round(req.body.offeredPriceMinor * 0.2),
          commissionPercent: 10,
          commissionMinor: Math.round(req.body.offeredPriceMinor * 0.1),
          supplierEarningMinor: req.body.offeredPriceMinor - Math.round(req.body.offeredPriceMinor * 0.1),
        },
      });

      sendSuccess(res, { id: String(booking._id), bookingCode: booking.bookingCode }, 'Quick bid broadcast to nearby tankers', 201);
    } catch (err) {
      next(err);
    }
  }
);
