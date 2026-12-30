import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { BOOKING_STATUSES, SUPPLIER_VERIFICATION_STATUSES, USER_ROLES } from '@tankerseva/shared-constants';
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
  dispatchNextSupplierOffer,
  rejectSupplierOffer,
} from '../allocations/allocation.service.js';
import { BookingAssignmentModel } from '../allocations/bookingAssignment.model.js';
import { BookingModel } from './booking.model.js';
import { BookingItemModel } from './bookingItem.model.js';
import { ScheduledBookingBidModel } from './scheduledBookingBid.model.js';
import { CityModel } from '../cities/city.model.js';
import { CustomerProfileModel } from '../customers/customerProfile.model.js';
import { PricingRuleModel } from '../pricing/pricingRule.model.js';
import { SupplierProfileModel } from '../suppliers/supplierProfile.model.js';
import { UserModel } from '../users/user.model.js';
import { generateCode, generateNumericOtp, hashOtp } from '../../utils/crypto.js';
import { calculateDistanceKm } from '../../utils/geo.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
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
        useWallet: Boolean(req.body.useWallet),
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
      if (!req.actor?.supplierId) {
        sendSuccess(res, []);
        return;
      }
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        sendSuccess(res, []);
        return;
      }

      const offers = await BookingAssignmentModel.find({
        supplierId: req.actor.supplierId,
        status: 'OFFERED',
      })
        .populate('bookingItemId')
        .populate('bookingId')
        .sort({ createdAt: -1 })
        .lean();

      const validOffers = offers.filter((o) => {
        const bk = o.bookingId as unknown as { status?: string } | null;
        const item = o.bookingItemId as unknown as { status?: string } | null;
        return (
          Boolean(bk && item) &&
          bk?.status !== 'CANCELLED' &&
          bk?.status !== 'COMPLETED' &&
          item?.status !== 'CANCELLED' &&
          item?.status !== 'COMPLETED'
        );
      });

      sendSuccess(res, validOffers);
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
      if (!req.actor?.supplierId) {
        sendSuccess(res, []);
        return;
      }
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        sendSuccess(res, []);
        return;
      }

      const filter: Record<string, unknown> = { assignedSupplierId: req.actor.supplierId };
      if (req.query.includeHidden !== 'true') {
        filter.hiddenBySupplier = { $ne: true };
      }
      if (typeof req.query.status === 'string' && req.query.status) {
        filter.status = req.query.status;
      }
      const items = await BookingItemModel.find(filter)
        .populate(
          'bookingId',
          'bookingCode bookingType status advancePaidMinor paymentCollectionMethod scheduledDate scheduledSlotLabel deliveryAddress customerId'
        )
        .sort({ createdAt: -1 })
        .lean();

      const paidItems = items.filter((i) => {
        const b = i.bookingId as unknown as { status?: string } | null;
        return b && b.status !== 'PAYMENT_PENDING';
      });

      sendSuccess(
        res,
        paidItems.map((i) => ({
          ...i,
          id: String(i._id),
          bookingId: String(i.bookingId?._id ?? i.bookingId),
          booking: i.bookingId,
        }))
      );
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.patch(
  '/supplier/items/:itemId/hide',
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(z.object({ hidden: z.boolean().default(true) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await BookingItemModel.findOneAndUpdate(
        { _id: req.params.itemId, assignedSupplierId: req.actor!.supplierId },
        { $set: { hiddenBySupplier: req.body.hidden } },
        { new: true }
      );
      if (!updated) throw new NotFoundError('BookingItem');
      sendSuccess(
        res,
        { id: String(updated._id), hiddenBySupplier: Boolean(updated.hiddenBySupplier) },
        req.body.hidden ? 'Booking hidden from history' : 'Booking restored to history'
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

bookingRouter.get(
  '/supplier/scheduled-opportunities',
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor?.supplierId) {
        sendSuccess(res, []);
        return;
      }
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('cityId verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        sendSuccess(res, []);
        return;
      }

      const twoHoursFromNow = new Date(Date.now() + 2 * 3600 * 1000);
      const filter: Record<string, unknown> = {
        bookingType: 'SCHEDULED',
        openForSupplierBidding: true,
        status: { $in: ['CONFIRMED', 'ALLOCATING', 'ESCALATED'] },
        $and: [
          {
            $or: [{ advancePaidMinor: { $gt: 0 } }, { paymentCollectionMethod: 'CASH_ON_DELIVERY' }],
          },
          {
            $or: [
              { scheduledSlotStartAt: { $exists: false } },
              { scheduledSlotStartAt: null },
              { scheduledSlotStartAt: { $gt: twoHoursFromNow } },
            ],
          },
        ],
      };
      if (supplier.cityId) {
        filter.cityId = supplier.cityId;
      }

      const bookings = await BookingModel.find(filter).sort({ createdAt: -1 }).limit(40).lean();
      const bookingIds = bookings.map((b) => b._id);

      const [items, myBids] = await Promise.all([
        BookingItemModel.find({ bookingId: { $in: bookingIds } }).lean(),
        supplier?._id
          ? ScheduledBookingBidModel.find({
              bookingId: { $in: bookingIds },
              supplierId: supplier._id,
            }).lean()
          : [],
      ]);

      const itemsByBooking = new Map<string, typeof items>();
      for (const it of items) {
        const k = String(it.bookingId);
        const arr = itemsByBooking.get(k) ?? [];
        arr.push(it);
        itemsByBooking.set(k, arr);
      }
      const myBidMap = new Map(myBids.map((b) => [String(b.bookingId), b]));

      sendSuccess(
        res,
        bookings.map((b) => {
          const bid = myBidMap.get(String(b._id));
          const bItems = itemsByBooking.get(String(b._id)) ?? [];
          const primaryItem = bItems[0];
          const addr = b.deliveryAddress;
          const location = [addr?.localityName, addr?.street, addr?.societyOrBuilding]
            .filter(Boolean)
            .join(', ');
          return {
            id: String(b._id),
            bookingCode: b.bookingCode,
            waterCategory: b.waterCategory,
            scheduledDate: b.scheduledDate,
            scheduledSlotLabel: b.scheduledSlotLabel,
            location: location || addr?.houseOrFlat || 'City Area',
            capacityLiters: primaryItem?.capacityLiters ?? 10000,
            tankersCount: Math.max(1, bItems.length),
            expectedRateMinor: b.customBidRateMinor || b.totalAmountMinor || primaryItem?.pricing?.totalMinor || 150000,
            targetLocality: b.bidTargetLocality || undefined,
            alreadyBid: Boolean(bid),
            myBidStatus: bid?.status,
            status: b.status,
            myBid: bid
              ? {
                  id: String(bid._id),
                  proposedRateMinor: bid.proposedRateMinor,
                  status: bid.status,
                  notes: bid.notes,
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

bookingRouter.post(
  '/supplier/scheduled-opportunities/:bookingId/bid',
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(
    z.object({
      proposedRateMinor: z.number().int().min(100),
      tankerCount: z.number().int().min(1).optional(),
      tankerAvailability: z.string().trim().max(120).optional(),
      deliveryCommitment: z.string().trim().max(120).optional(),
      notes: z.string().trim().max(300).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor?.supplierId) throw new NotFoundError('SupplierProfile');
      const supplier = await SupplierProfileModel.findById(req.actor.supplierId)
        .select('verificationStatus')
        .lean();
      if (!supplier || supplier.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        throw new NotFoundError('Approved SupplierProfile required before placing bids');
      }
      const booking = await BookingModel.findById(req.params.bookingId).lean();
      if (!booking || booking.status === 'PAYMENT_PENDING' || booking.status === 'CANCELLED') {
        throw new NotFoundError('Paid active scheduled booking');
      }
      if (
        booking.scheduledSlotStartAt &&
        new Date(booking.scheduledSlotStartAt).getTime() - Date.now() <= 2 * 3600 * 1000
      ) {
        throw new BadRequestError('Bidding closed (within 2 hours of delivery slot)');
      }

      const bid = await ScheduledBookingBidModel.findOneAndUpdate(
        { bookingId: booking._id, supplierId: req.actor.supplierId },
        {
          $set: {
            cityId: booking.cityId,
            proposedRateMinor: req.body.proposedRateMinor,
            tankerCount: req.body.tankerCount ?? 1,
            tankerAvailability: req.body.tankerAvailability,
            deliveryCommitment: req.body.deliveryCommitment,
            notes: req.body.notes,
            status: 'PENDING',
          },
        },
        { upsert: true, new: true }
      );

      sendSuccess(
        res,
        {
          id: String(bid._id),
          bookingId: String(booking._id),
          bookingCode: booking.bookingCode,
          proposedRateMinor: bid.proposedRateMinor,
          status: bid.status,
        },
        'Bid submitted for scheduled booking',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

bookingRouter.get(
  '/nearby-suppliers',
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cityIdParam = typeof req.query.cityId === 'string' ? req.query.cityId : undefined;
      const filter: Record<string, unknown> = {
        verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
        availability: { $ne: 'OFFLINE' },
      };
      if (cityIdParam) filter.cityId = cityIdParam;

      const rows = await SupplierProfileModel.find(filter)
        .select('_id businessName ownerName supplierType availability')
        .sort({ reliabilityScore: -1 })
        .limit(25)
        .lean();

      sendSuccess(
        res,
        rows.map((s) => ({
          id: String(s._id),
          name: s.businessName || s.ownerName || 'Verified Tanker Partner',
          supplierType: s.supplierType,
          availability: s.availability,
        })),
        'Nearby verified suppliers'
      );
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

bookingRouter.delete(
  '/:id',
  requireRoles(USER_ROLES.CUSTOMER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await BookingModel.findOne({
        _id: req.params.id,
        customerId: req.actor!.userId,
      });
      if (!booking) throw new NotFoundError('Booking');
      await BookingItemModel.deleteMany({ bookingId: booking._id });
      await BookingModel.deleteOne({ _id: booking._id });
      sendSuccess(res, { deleted: true, id: String(booking._id) }, 'Booking deleted');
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
      cityId: objectIdSchema.optional(),
      coordinates: z.tuple([z.number(), z.number()]).optional(),
      bookFor: z.enum(['SELF', 'OTHER']).optional(),
      recipientName: z.string().trim().max(100).optional(),
      recipientPhone: z.string().trim().max(20).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const [city, customerUser] = await Promise.all([
        req.body.cityId
          ? CityModel.findById(req.body.cityId)
          : CityModel.findOne({ isActive: true, isDeleted: false }),
        UserModel.findById(req.actor!.userId).select('name mobile').lean(),
      ]);
      if (!city) {
        sendSuccess(res, { bookingCode: generateCode('BID') }, 'Quick bid queued', 201);
        return;
      }

      const contactName =
        req.body.bookFor === 'OTHER' && req.body.recipientName
          ? req.body.recipientName
          : customerUser?.name || 'Customer';
      const contactMobile =
        req.body.bookFor === 'OTHER' && req.body.recipientPhone
          ? req.body.recipientPhone
          : customerUser?.mobile || '+919999999999';
      const coords =
        req.body.coordinates ?? (city.center?.coordinates as [number, number]) ?? [75.8577, 22.7196];

      // Ensure permanent 4-digit customer Gate PIN
      let custProfile = await CustomerProfileModel.findOne({ userId: req.actor!.userId });
      let gatePin = custProfile?.fixedDeliveryPin;
      if (!gatePin) {
        gatePin = generateNumericOtp(4);
        if (custProfile) {
          custProfile.fixedDeliveryPin = gatePin;
          await custProfile.save();
        } else {
          custProfile = await CustomerProfileModel.create({
            userId: req.actor!.userId,
            fixedDeliveryPin: gatePin,
          });
        }
      }

      // Apply Admin-configured Quick Bid Distance Charge & Platform Fee if enabled on City
      let distanceChargeMinor = 0;
      let platformFeeMinor = 0;
      const rule = await PricingRuleModel.findOne({
        cityId: city._id,
        capacityLiters: req.body.capacityLiters,
        isActive: true,
      })
        .sort({ updatedAt: -1 })
        .lean();

      if (city.quickBidDistanceChargeEnabled && rule && city.center?.coordinates) {
        const distKm = calculateDistanceKm(city.center.coordinates, coords);
        const extraKm = Math.max(0, Math.round(distKm - (rule.freeDistanceKm ?? 0)));
        distanceChargeMinor = extraKm * (rule.perKmChargeMinor ?? 0);
      }

      if (city.quickBidPlatformFeeEnabled) {
        if ((city.platformFeePercent ?? 0) > 0) {
          platformFeeMinor = Math.round(req.body.offeredPriceMinor * ((city.platformFeePercent ?? 0) / 100));
        } else if ((rule?.platformFeeMinor ?? 0) > 0) {
          platformFeeMinor = rule!.platformFeeMinor;
        }
      }

      const offeredMinor = req.body.offeredPriceMinor;
      const totalAmountMinor = offeredMinor + distanceChargeMinor + platformFeeMinor;
      // Quick Bid is Cash/UPI on Delivery with 0% online advance
      const advanceAmountMinor = 0;
      const remainingAmountMinor = totalAmountMinor;
      const commPct = city.supplierCommissionPercent ?? 10;
      const commissionMinor = Math.round(offeredMinor * (commPct / 100));

      const booking = await BookingModel.create({
        bookingCode: generateCode('BID'),
        customerId: req.actor!.userId,
        cityId: city._id,
        bookingType: 'INSTANT',
        deliveryAddress: {
          label: 'Quick Bid',
          houseOrFlat: req.body.address,
          cityId: city._id,
          location: { type: 'Point', coordinates: coords },
          contactName,
          contactMobile,
        },
        totalAmountMinor,
        advanceAmountMinor,
        remainingAmountMinor,
        pricing: {
          subtotalMinor: offeredMinor,
          discountMinor: 0,
          gstMinor: 0,
          otherChargesMinor: distanceChargeMinor + platformFeeMinor,
          totalAmountMinor,
          advancePercent: 0,
          advanceAmountMinor,
          balanceAmountMinor: remainingAmountMinor,
        },
        paymentCollectionMethod: 'CASH_ON_DELIVERY',
        status: BOOKING_STATUSES.ALLOCATING,
        notes: `Quick Bid Offer: ₹${Math.round(offeredMinor / 100)}`,
      });

      const item = await BookingItemModel.create({
        bookingId: booking._id,
        customerId: booking.customerId,
        cityId: booking.cityId,
        waterCategory: 'STANDARD',
        capacityLiters: req.body.capacityLiters,
        quantity: 1,
        status: 'ALLOCATING',
        deliveryOtpHash: 'pending',
        deliveryOtpPlainForCustomer: gatePin,
        pricing: {
          basePriceMinor: offeredMinor,
          distanceChargeMinor,
          surgeMultiplier: 1,
          discountMinor: 0,
          gstMinor: 0,
          totalMinor: totalAmountMinor,
          advancePercent: 0,
          advanceAmountMinor,
          remainingAmountMinor,
          commissionPercent: commPct,
          commissionMinor,
          supplierEarningMinor: offeredMinor - commissionMinor,
        },
      });

      item.deliveryOtpHash = hashOtp(gatePin, String(item._id));
      await item.save();

      await dispatchNextSupplierOffer(String(item._id)).catch(() => {});

      // Fetch nearby verified suppliers in the city (names & type ONLY — no phone numbers)
      const nearbyRows = await SupplierProfileModel.find({
        cityId: city._id,
        verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
        availability: { $ne: 'OFFLINE' },
      })
        .select('_id businessName ownerName supplierType availability')
        .sort({ reliabilityScore: -1 })
        .limit(20)
        .lean();

      const nearbySuppliers = nearbyRows.map((s) => ({
        id: String(s._id),
        name: s.businessName || s.ownerName || 'Verified Tanker Partner',
        supplierType: s.supplierType,
        availability: s.availability,
      }));

      sendSuccess(
        res,
        {
          id: String(booking._id),
          bookingCode: booking.bookingCode,
          nearbySuppliers,
        },
        'Quick bid broadcast to nearby tankers',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);
