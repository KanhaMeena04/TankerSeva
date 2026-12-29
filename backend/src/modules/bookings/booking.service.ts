import mongoose from 'mongoose';
import {
  BOOKING_ITEM_STATUSES,
  BOOKING_STATUSES,
  BOOKING_TYPES,
  NOTIFICATION_EVENTS,
  TANKER_STATUSES,
  USER_ROLES,
  WATER_CATEGORIES,
  type BookingType,
  type ItemWaterCategory,
  type TankerVariant,
  type WaterCategory,
} from '@tankerseva/shared-constants';
import type { BookingDTO, BookingItemDTO } from '@tankerseva/shared-types';
import type { AuthenticatedActor } from '../../middlewares/auth.js';
import { assertCityScope } from '../../middlewares/auth.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { generateCode, generateNumericOtp, hashOtp } from '../../utils/crypto.js';
import { dispatchNextSupplierOffer } from '../allocations/allocation.service.js';
import { BookingAssignmentModel } from '../allocations/bookingAssignment.model.js';
import { CouponModel } from '../coupons/coupon.model.js';
import { CustomerProfileModel } from '../customers/customerProfile.model.js';
import { CustomerWalletTxnModel } from '../customers/customerWalletTxn.model.js';
import { DriverModel } from '../drivers/driver.model.js';
import { dispatchNotification } from '../notifications/notification.service.js';
import { calculateBookingQuote } from '../pricing/pricing.service.js';
import { getCityAvailableSlots } from '../scheduling/scheduling.service.js';
import { SupplierProfileModel } from '../suppliers/supplierProfile.model.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { BookingModel, type IBooking } from './booking.model.js';
import { BookingItemModel } from './bookingItem.model.js';
import { BookingStatusLogModel } from './bookingStatusLog.model.js';

export async function serializeBooking(
  booking: IBooking,
  actor?: AuthenticatedActor
): Promise<BookingDTO> {
  const items = await BookingItemModel.find({ bookingId: booking._id })
    .sort({ waterCategory: 1, createdAt: 1 })
    .lean();
  const now = Date.now();

  const supplierIds = items
    .map((i) => i.assignedSupplierId)
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));
  const tankerIds = items
    .map((i) => i.assignedTankerId)
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));
  const driverIds = items
    .map((i) => i.assignedDriverId)
    .filter((id): id is mongoose.Types.ObjectId => Boolean(id));

  const [suppliers, tankers, drivers] = await Promise.all([
    supplierIds.length ? SupplierProfileModel.find({ _id: { $in: supplierIds } }).lean() : [],
    tankerIds.length ? TankerModel.find({ _id: { $in: tankerIds } }).lean() : [],
    driverIds.length ? DriverModel.find({ _id: { $in: driverIds } }).lean() : [],
  ]);

  const supplierMap = new Map(suppliers.map((s) => [String(s._id), s]));
  const tankerMap = new Map(tankers.map((t) => [String(t._id), t]));
  const driverMap = new Map(drivers.map((d) => [String(d._id), d]));

  const isPrivileged =
    actor &&
    actor.role !== USER_ROLES.CUSTOMER;

  const serializedItems: BookingItemDTO[] = await Promise.all(
    items.map(async (item) => {
      const visibleAfter = item.supplierVisibleToCustomerAt?.getTime() ?? 0;
      const supplierDetailsVisible =
        Boolean(item.assignedSupplierId) && (Boolean(isPrivileged) || now >= visibleAfter);

      const sup = item.assignedSupplierId ? supplierMap.get(String(item.assignedSupplierId)) : undefined;
      const tnk = item.assignedTankerId ? tankerMap.get(String(item.assignedTankerId)) : undefined;
      const drv = item.assignedDriverId ? driverMap.get(String(item.assignedDriverId)) : undefined;

      let deliveryOtp: string | undefined;
      if (actor?.role === USER_ROLES.CUSTOMER && String(booking.customerId) === actor.userId) {
        const otpRow = await BookingItemModel.findById(item._id)
          .select('+deliveryOtpPlainForCustomer')
          .lean();
        deliveryOtp = otpRow?.deliveryOtpPlainForCustomer;
      }

      return {
        id: String(item._id),
        bookingId: String(item.bookingId),
        waterCategory: item.waterCategory,
        capacityLiters: item.capacityLiters,
        variant: item.variant ?? 'FULL',
        status: item.status,
        pricing: {
          ...item.pricing,
          pricingRuleId: item.pricing.pricingRuleId ? String(item.pricing.pricingRuleId) : undefined,
        },
        assignedSupplierId: supplierDetailsVisible && item.assignedSupplierId ? String(item.assignedSupplierId) : undefined,
        assignedTankerId: supplierDetailsVisible && item.assignedTankerId ? String(item.assignedTankerId) : undefined,
        assignedDriverId: supplierDetailsVisible && item.assignedDriverId ? String(item.assignedDriverId) : undefined,
        supplierVisibleToCustomerAt: item.supplierVisibleToCustomerAt?.toISOString(),
        supplierDetailsVisible,
        supplierSnapshot:
          supplierDetailsVisible && sup
            ? {
                businessName: sup.businessName,
                ownerName: sup.ownerName,
                mobile: sup.mobile,
                vehicleNumber: tnk?.vehicleNumber ?? 'Assigned',
                driverName: drv?.name,
                driverMobile: drv?.mobile,
              }
            : undefined,
        deliveryOtp,
        estimatedArrivalMinutes: item.estimatedArrivalMinutes,
        deliveredAt: item.deliveredAt?.toISOString(),
        remainingPaymentStatus: item.remainingPaymentStatus,
        remainingCollectionMethod: item.remainingCollectionMethod,
      };
    })
  );

  return {
    id: String(booking._id),
    bookingCode: booking.bookingCode,
    customerId: String(booking.customerId),
    cityId: String(booking.cityId),
    zoneId: booking.zoneId ? String(booking.zoneId) : undefined,
    bookingType: booking.bookingType,
    waterCategory: booking.waterCategory,
    status: booking.status,
    scheduledDate: booking.scheduledDate,
    scheduledSlotCode: booking.scheduledSlotCode,
    scheduledSlotLabel: booking.scheduledSlotLabel,
    deliveryAddress: {
      ...booking.deliveryAddress,
      cityId: String(booking.deliveryAddress.cityId),
      zoneId: booking.deliveryAddress.zoneId ? String(booking.deliveryAddress.zoneId) : undefined,
    },
    totalAmountMinor: booking.totalAmountMinor,
    advanceAmountMinor: booking.advanceAmountMinor,
    remainingAmountMinor: booking.remainingAmountMinor,
    advancePaidMinor: booking.advancePaidMinor,
    remainingPaidMinor: booking.remainingPaidMinor,
    couponCode: booking.couponCode,
    items: serializedItems,
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString(),
  };
}

export async function createBooking(params: {
  customerId: string;
  cityId: string;
  zoneId?: string;
  bookingType: BookingType;
  waterCategory?: WaterCategory;
  items: Array<{
    waterCategory?: ItemWaterCategory;
    capacityLiters: number;
    variant?: TankerVariant;
    quantity?: number;
  }>;
  deliveryAddress: IBooking['deliveryAddress'];
  scheduledDate?: string;
  scheduledSlotCode?: string;
  couponCode?: string;
  isUrgent?: boolean;
  notes?: string;
  useWallet?: boolean;
  idempotencyKey?: string;
  isManualAdminBooking?: boolean;
  createdByAdminId?: string;
}): Promise<BookingDTO> {
  if (params.idempotencyKey) {
    const existing = await BookingModel.findOne({ idempotencyKey: params.idempotencyKey });
    if (existing) {
      return serializeBooking(existing);
    }
  }

  const effectiveWaterCategory: WaterCategory = params.waterCategory ?? WATER_CATEGORIES.STANDARD;

  let scheduledSlotLabel: string | undefined;
  let scheduledSlotStartAt: Date | undefined;
  if (params.bookingType === BOOKING_TYPES.SCHEDULED) {
    if (!params.scheduledDate || !params.scheduledSlotCode) {
      throw new BadRequestError('Scheduled bookings require date and time slot');
    }
    const slots = await getCityAvailableSlots(params.cityId, params.scheduledDate, params.zoneId);
    const chosen = slots.find((s) => s.code === params.scheduledSlotCode);
    if (!chosen || !chosen.available) {
      throw new BadRequestError('Selected delivery slot is unavailable or past cutoff time');
    }
    scheduledSlotLabel = chosen.label;
    scheduledSlotStartAt = new Date(
      `${params.scheduledDate}T${String(chosen.startHour).padStart(2, '0')}:00:00`
    );
  }

  const quote = await calculateBookingQuote({
    cityId: params.cityId,
    zoneId: params.zoneId,
    bookingType: params.bookingType,
    items: params.items,
    deliveryCoordinates: params.deliveryAddress.location.coordinates,
    couponCode: params.couponCode,
    isUrgent: params.isUrgent,
  });

  let walletUsedMinor = 0;
  let updatedWalletBalanceMinor = 0;
  if (params.useWallet && quote.totalMinor > 0) {
    const profile = await CustomerProfileModel.findOne({ userId: params.customerId }).lean();
    const available = Math.max(0, Number(profile?.walletBalanceMinor ?? 0));
    if (available > 0) {
      const toDeduct = Math.min(available, quote.totalMinor);
      const updatedProfile = await CustomerProfileModel.findOneAndUpdate(
        { userId: params.customerId, walletBalanceMinor: { $gte: toDeduct } },
        { $inc: { walletBalanceMinor: -toDeduct } },
        { new: true }
      );
      if (updatedProfile) {
        walletUsedMinor = toDeduct;
        updatedWalletBalanceMinor = updatedProfile.walletBalanceMinor ?? 0;
      }
    }
  }

  const finalTotalMinor = Math.max(0, quote.totalMinor - walletUsedMinor);
  const finalAdvanceMinor = Math.max(0, quote.advanceAmountMinor - walletUsedMinor);
  const finalRemainingMinor = Math.max(0, finalTotalMinor - finalAdvanceMinor);

  const booking = await BookingModel.create({
    bookingCode: generateCode('TSB'),
    customerId: params.customerId,
    cityId: params.cityId,
    zoneId: params.zoneId,
    bookingType: params.bookingType,
    waterCategory: effectiveWaterCategory,
    status: BOOKING_STATUSES.PAYMENT_PENDING,
    scheduledDate: params.scheduledDate,
    scheduledSlotCode: params.scheduledSlotCode,
    scheduledSlotLabel,
    scheduledSlotStartAt,
    deliveryAddress: params.deliveryAddress,
    totalAmountMinor: finalTotalMinor,
    advanceAmountMinor: finalAdvanceMinor,
    remainingAmountMinor: finalRemainingMinor,
    discountMinor: quote.discountMinor,
    walletUsedMinor,
    couponCode: params.couponCode?.toUpperCase(),
    isManualAdminBooking: Boolean(params.isManualAdminBooking),
    createdByAdminId: params.createdByAdminId,
    notes: params.notes,
    idempotencyKey: params.idempotencyKey,
  });

  if (walletUsedMinor > 0) {
    await CustomerWalletTxnModel.create({
      userId: params.customerId,
      type: 'DEBIT',
      category: 'BOOKING_USAGE',
      amountMinor: walletUsedMinor,
      balanceAfterMinor: updatedWalletBalanceMinor,
      bookingId: booking._id,
      description: `Wallet balance applied to booking ${booking.bookingCode}`,
    }).catch(() => {});
  }

  await Promise.all(
    quote.items.map((qItem) =>
      BookingItemModel.create({
        bookingId: booking._id,
        customerId: params.customerId,
        cityId: params.cityId,
        zoneId: params.zoneId,
        waterCategory: qItem.waterCategory,
        capacityLiters: qItem.capacityLiters,
        variant: qItem.variant,
        status: BOOKING_ITEM_STATUSES.PENDING_PAYMENT,
        pricing: qItem.breakdown,
      })
    )
  );

  if (params.couponCode) {
    await CouponModel.updateOne(
      { code: params.couponCode.toUpperCase() },
      { $inc: { usedCount: 1 } }
    );
  }

  await CustomerProfileModel.updateOne(
    { userId: params.customerId },
    { $inc: { totalBookingsCount: 1 } }
  );

  await BookingStatusLogModel.create({
    bookingId: booking._id,
    toStatus: BOOKING_STATUSES.PAYMENT_PENDING,
    actorUserId: params.customerId,
    notes: 'Booking created awaiting advance payment',
  });

  return serializeBooking(booking);
}

export async function confirmBookingAfterAdvancePayment(
  bookingId: string,
  paidMinor: number
): Promise<IBooking> {
  const booking = await BookingModel.findById(bookingId);
  if (!booking) throw new NotFoundError('Booking');

  if (booking.status !== BOOKING_STATUSES.PAYMENT_PENDING) {
    return booking;
  }

  booking.advancePaidMinor += paidMinor;
  booking.status = BOOKING_STATUSES.CONFIRMED;
  await booking.save();

  let customerProfile = await CustomerProfileModel.findOne({ userId: booking.customerId });
  if (!customerProfile) {
    customerProfile = await CustomerProfileModel.create({
      userId: booking.customerId,
      fixedDeliveryPin: generateNumericOtp(4),
    });
  } else if (!customerProfile.fixedDeliveryPin) {
    customerProfile.fixedDeliveryPin = generateNumericOtp(4);
    await customerProfile.save();
  }
  const fixedPin = customerProfile.fixedDeliveryPin;

  const items = await BookingItemModel.find({ bookingId: booking._id });
  for (const item of items) {
    item.status = BOOKING_ITEM_STATUSES.CONFIRMED;
    item.deliveryOtpHash = hashOtp(fixedPin, String(item._id));
    item.deliveryOtpPlainForCustomer = fixedPin;
    item.deliveryOtpExpiresAt = new Date(Date.now() + 30 * 24 * 3600 * 1000);
    item.deliveryOtpAttempts = 0;
    await item.save();
  }

  await BookingStatusLogModel.create({
    bookingId: booking._id,
    fromStatus: BOOKING_STATUSES.PAYMENT_PENDING,
    toStatus: BOOKING_STATUSES.CONFIRMED,
    notes: 'Advance payment verified',
  });

  await dispatchNotification({
    userId: String(booking.customerId),
    event: NOTIFICATION_EVENTS.BOOKING_CONFIRMED,
    title: 'Booking Confirmed',
    body: `Your booking ${booking.bookingCode} is confirmed.`,
    data: { bookingId: String(booking._id), bookingCode: booking.bookingCode },
  });

  // Trigger instant allocation for each independent item
  if (booking.bookingType === BOOKING_TYPES.INSTANT) {
    for (const item of items) {
      await dispatchNextSupplierOffer(String(item._id));
    }
  }

  return booking;
}

export async function getBookingByIdForActor(
  bookingId: string,
  actor: AuthenticatedActor
): Promise<BookingDTO> {
  const booking = await BookingModel.findById(bookingId);
  if (!booking) throw new NotFoundError('Booking');

  if (actor.role === USER_ROLES.CUSTOMER && String(booking.customerId) !== actor.userId) {
    throw new ForbiddenError('Access denied to this booking');
  }

  if (actor.role === USER_ROLES.CITY_ADMIN) {
    assertCityScope(actor, String(booking.cityId));
  }

  if (actor.role === USER_ROLES.SUPPLIER_OWNER || actor.role === USER_ROLES.SUPPLIER_STAFF) {
    const hasItem = await BookingItemModel.exists({
      bookingId: booking._id,
      assignedSupplierId: actor.supplierId,
    });
    const hasOffer = await BookingAssignmentModel.exists({
      bookingId: booking._id,
      supplierId: actor.supplierId,
    });
    if (!hasItem && !hasOffer) {
      throw new ForbiddenError('Booking is not assigned or offered to your account');
    }
  }

  if (actor.role === USER_ROLES.DRIVER) {
    const hasItem = await BookingItemModel.exists({
      bookingId: booking._id,
      assignedDriverId: actor.driverId,
    });
    if (!hasItem) {
      throw new ForbiddenError('Trip is not assigned to this driver');
    }
  }

  return serializeBooking(booking, actor);
}

export async function cancelBooking(params: {
  bookingId: string;
  actor: AuthenticatedActor;
  reason: string;
  bookingItemId?: string;
}): Promise<BookingDTO> {
  const booking = await BookingModel.findById(params.bookingId);
  if (!booking) throw new NotFoundError('Booking');

  if (params.actor.role === USER_ROLES.CUSTOMER && String(booking.customerId) !== params.actor.userId) {
    throw new ForbiddenError('Cannot cancel another customer booking');
  }
  if (params.actor.role === USER_ROLES.CITY_ADMIN) {
    assertCityScope(params.actor, String(booking.cityId));
  }

  const itemQuery: Record<string, unknown> = { bookingId: booking._id };
  if (params.bookingItemId) {
    itemQuery._id = params.bookingItemId;
  }

  const items = await BookingItemModel.find(itemQuery);
  for (const item of items) {
    if (
      item.status === BOOKING_ITEM_STATUSES.DELIVERED ||
      item.status === BOOKING_ITEM_STATUSES.COMPLETED
    ) {
      throw new BadRequestError('Cannot cancel an already delivered booking item');
    }

    if (item.assignedTankerId) {
      await TankerModel.updateOne(
        { _id: item.assignedTankerId },
        { $set: { status: TANKER_STATUSES.AVAILABLE }, $unset: { currentBookingItemId: 1 } }
      );
    }
    if (item.assignedSupplierId) {
      await SupplierProfileModel.updateOne(
        { _id: item.assignedSupplierId, activeBookingLoad: { $gt: 0 } },
        { $inc: { activeBookingLoad: -1 } }
      );
    }
    await BookingAssignmentModel.updateMany(
      { bookingItemId: item._id, status: 'OFFERED' },
      { $set: { status: 'CANCELLED', respondedAt: new Date() } }
    );

    item.status = BOOKING_ITEM_STATUSES.CANCELLED;
    await item.save();
  }

  const allItems = await BookingItemModel.find({ bookingId: booking._id }).lean();
  const allCancelled = allItems.every((i) => i.status === BOOKING_ITEM_STATUSES.CANCELLED);
  if (allCancelled) {
    booking.status = BOOKING_STATUSES.CANCELLED;
    booking.cancellationReason = params.reason;
    booking.cancelledAt = new Date();
    await booking.save();
  }

  await BookingStatusLogModel.create({
    bookingId: booking._id,
    toStatus: BOOKING_STATUSES.CANCELLED,
    actorUserId: new mongoose.Types.ObjectId(params.actor.userId),
    actorRole: params.actor.role,
    notes: params.reason,
  });

  await dispatchNotification({
    userId: String(booking.customerId),
    event: NOTIFICATION_EVENTS.BOOKING_CANCELLED,
    title: 'Booking Cancelled',
    body: `Booking ${booking.bookingCode} has been cancelled. Reason: ${params.reason}`,
    data: { bookingId: String(booking._id) },
  });

  return serializeBooking(booking, params.actor);
}

/**
 * Re-evaluates parent booking status after any item changes status (supports Both-water independent items).
 */
export async function syncParentBookingStatus(bookingId: string): Promise<void> {
  const items = await BookingItemModel.find({ bookingId }).lean();
  if (items.length === 0) return;

  const statuses = items.map((i) => i.status);
  let nextParentStatus: IBooking['status'] = BOOKING_STATUSES.CONFIRMED;

  if (statuses.every((s) => s === BOOKING_ITEM_STATUSES.COMPLETED)) {
    nextParentStatus = BOOKING_STATUSES.COMPLETED;
  } else if (statuses.every((s) => s === BOOKING_ITEM_STATUSES.DELIVERED || s === BOOKING_ITEM_STATUSES.COMPLETED)) {
    nextParentStatus = BOOKING_STATUSES.DELIVERED;
  } else if (statuses.every((s) => s === BOOKING_ITEM_STATUSES.CANCELLED)) {
    nextParentStatus = BOOKING_STATUSES.CANCELLED;
  } else if (
    statuses.some((s) => s === BOOKING_ITEM_STATUSES.COMPLETED || s === BOOKING_ITEM_STATUSES.DELIVERED) &&
    statuses.some(
      (s) =>
        s !== BOOKING_ITEM_STATUSES.COMPLETED &&
        s !== BOOKING_ITEM_STATUSES.DELIVERED
    )
  ) {
    nextParentStatus = BOOKING_STATUSES.PARTIALLY_COMPLETED;
  } else if (statuses.some((s) => s === BOOKING_ITEM_STATUSES.TRIP_STARTED || s === BOOKING_ITEM_STATUSES.APPROACHING)) {
    nextParentStatus = BOOKING_STATUSES.IN_TRANSIT;
  } else if (statuses.some((s) => s === BOOKING_ITEM_STATUSES.ARRIVED)) {
    nextParentStatus = BOOKING_STATUSES.ARRIVED;
  } else if (statuses.some((s) => s === BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED)) {
    nextParentStatus = BOOKING_STATUSES.DRIVER_ASSIGNED;
  } else if (statuses.some((s) => s === BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED)) {
    nextParentStatus = BOOKING_STATUSES.SUPPLIER_ASSIGNED;
  }

  await BookingModel.updateOne({ _id: bookingId }, { $set: { status: nextParentStatus } });
}
