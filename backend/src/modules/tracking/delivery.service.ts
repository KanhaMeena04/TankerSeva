import mongoose from 'mongoose';
import {
  BOOKING_ITEM_STATUSES,
  NOTIFICATION_EVENTS,
  SOCKET_EVENTS,
  TANKER_STATUSES,
  USER_ROLES,
} from '@tankerseva/shared-constants';
import { env } from '../../config/env.js';
import { emitToBooking } from '../../sockets/socketServer.js';
import { BadRequestError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { generateNumericOtp, hashOtp, verifyOtpHash } from '../../utils/crypto.js';
import { calculateDistanceKm } from '../../utils/geo.js';
import type { AuthenticatedActor } from '../../middlewares/auth.js';
import { BookingModel } from '../bookings/booking.model.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { BookingStatusLogModel } from '../bookings/bookingStatusLog.model.js';
import { syncParentBookingStatus } from '../bookings/booking.service.js';
import { dispatchNotification } from '../notifications/notification.service.js';
import { recordDirectSupplierCollection } from '../payments/payment.service.js';
import { SupplierProfileModel } from '../suppliers/supplierProfile.model.js';
import { DriverModel } from '../drivers/driver.model.js';
import { CommercialPolicyModel } from '../pricing/commercialPolicy.model.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { settleItemToSupplierWallet } from '../wallets/wallet.service.js';
import { DeliveryProofModel } from './deliveryProof.model.js';
import { DeliveryTrackingModel } from './deliveryTracking.model.js';

function assertActorOwnsDeliveryItem(
  item: { assignedSupplierId?: mongoose.Types.ObjectId; assignedDriverId?: mongoose.Types.ObjectId },
  actor: AuthenticatedActor
) {
  if (actor.role === USER_ROLES.DRIVER) {
    if (!item.assignedDriverId || String(item.assignedDriverId) !== actor.driverId) {
      throw new ForbiddenError('Trip is not assigned to this driver');
    }
    return;
  }
  if (actor.role === USER_ROLES.SUPPLIER_OWNER || actor.role === USER_ROLES.SUPPLIER_STAFF) {
    if (!item.assignedSupplierId || String(item.assignedSupplierId) !== actor.supplierId) {
      throw new ForbiddenError('Booking item does not belong to this supplier');
    }
    return;
  }
  throw new ForbiddenError('Only assigned supplier or driver can perform delivery actions');
}

export async function startDeliveryTrip(
  bookingItemId: string,
  actor: AuthenticatedActor,
  estimatedArrivalMinutes?: number
) {
  const item = await BookingItemModel.findById(bookingItemId).select('+deliveryOtpHash +deliveryOtpPlainForCustomer');
  if (!item) throw new NotFoundError('Booking item');
  assertActorOwnsDeliveryItem(item, actor);

  if (
    item.status !== BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED &&
    item.status !== BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED
  ) {
    throw new BadRequestError(`Cannot start trip from status ${item.status}`);
  }

  let otp = item.deliveryOtpPlainForCustomer;
  if (!item.deliveryOtpHash || !otp) {
    otp = generateNumericOtp(4);
    item.deliveryOtpHash = hashOtp(otp, String(item._id));
    item.deliveryOtpPlainForCustomer = otp;
  }
  item.deliveryOtpExpiresAt = new Date(Date.now() + env.DELIVERY_OTP_EXPIRY_SECONDS * 1000);
  item.deliveryOtpAttempts = 0;
  if (estimatedArrivalMinutes) {
    item.estimatedArrivalMinutes = estimatedArrivalMinutes;
  }
  item.status = BOOKING_ITEM_STATUSES.TRIP_STARTED;
  item.tripStartedAt = new Date();
  await item.save();

  if (item.assignedTankerId) {
    await TankerModel.updateOne(
      { _id: item.assignedTankerId },
      { $set: { status: TANKER_STATUSES.IN_TRANSIT } }
    );
  }

  await BookingStatusLogModel.create({
    bookingId: item.bookingId,
    bookingItemId: item._id,
    toStatus: BOOKING_ITEM_STATUSES.TRIP_STARTED,
    actorUserId: new mongoose.Types.ObjectId(actor.userId),
    actorRole: actor.role,
    notes: 'Delivery trip started; live GPS tracking activated',
  });

  await syncParentBookingStatus(String(item.bookingId));

  emitToBooking(String(item.bookingId), SOCKET_EVENTS.BOOKING_STATUS_UPDATED, {
    bookingId: String(item.bookingId),
    bookingItemId: String(item._id),
    status: item.status,
  });

  await dispatchNotification({
    userId: String(item.customerId),
    event: NOTIFICATION_EVENTS.TRIP_STARTED,
    title: 'Tanker On The Way',
    body: `Your water tanker trip has started. Delivery OTP: ${otp}`,
    data: { bookingId: String(item.bookingId), bookingItemId: String(item._id), deliveryOtp: otp },
  });

  return item;
}

export async function updateActiveDeliveryStatus(
  bookingItemId: string,
  status: 'APPROACHING' | 'ARRIVED',
  actor: AuthenticatedActor
) {
  const item = await BookingItemModel.findById(bookingItemId);
  if (!item) throw new NotFoundError('Booking item');
  assertActorOwnsDeliveryItem(item, actor);

  if (
    item.status !== BOOKING_ITEM_STATUSES.TRIP_STARTED &&
    item.status !== BOOKING_ITEM_STATUSES.APPROACHING
  ) {
    throw new BadRequestError(`Cannot transition to ${status} from ${item.status}`);
  }

  item.status = status;
  await item.save();
  await syncParentBookingStatus(String(item.bookingId));

  emitToBooking(String(item.bookingId), SOCKET_EVENTS.BOOKING_STATUS_UPDATED, {
    bookingId: String(item.bookingId),
    bookingItemId: String(item._id),
    status: item.status,
  });

  if (status === 'APPROACHING') {
    await dispatchNotification({
      userId: String(item.customerId),
      event: NOTIFICATION_EVENTS.APPROACHING_CUSTOMER,
      title: 'Tanker Approaching',
      body: 'Your water tanker is approaching your delivery location.',
      data: { bookingId: String(item.bookingId), bookingItemId: String(item._id) },
    });
  }

  return item;
}

export async function recordGpsPing(params: {
  bookingItemId: string;
  actor: AuthenticatedActor;
  coordinates: [number, number];
  heading?: number;
  speedKmh?: number;
}) {
  const item = await BookingItemModel.findById(params.bookingItemId);
  if (!item) throw new NotFoundError('Booking item');
  assertActorOwnsDeliveryItem(item, params.actor);

  const activeTripStatuses: string[] = [
    BOOKING_ITEM_STATUSES.TRIP_STARTED,
    BOOKING_ITEM_STATUSES.APPROACHING,
    BOOKING_ITEM_STATUSES.ARRIVED,
  ];
  if (!activeTripStatuses.includes(item.status)) {
    throw new BadRequestError('GPS tracking is permitted only during active trips');
  }

  const booking = await BookingModel.findById(item.bookingId).lean();
  let etaMinutes: number | undefined;
  if (booking) {
    const distKm = calculateDistanceKm(
      params.coordinates,
      booking.deliveryAddress.location.coordinates as [number, number]
    );
    const effectiveSpeed = params.speedKmh && params.speedKmh > 5 ? params.speedKmh : 25;
    etaMinutes = Math.max(1, Math.round((distKm / effectiveSpeed) * 60));
  }

  const point = await DeliveryTrackingModel.create({
    bookingId: item.bookingId,
    bookingItemId: item._id,
    supplierId: item.assignedSupplierId,
    driverId: item.assignedDriverId,
    location: { type: 'Point', coordinates: params.coordinates },
    heading: params.heading,
    speedKmh: params.speedKmh,
    etaMinutes,
  });

  if (item.assignedTankerId) {
    await TankerModel.updateOne(
      { _id: item.assignedTankerId },
      { $set: { currentLocation: { type: 'Point', coordinates: params.coordinates } } }
    );
  }

  emitToBooking(String(item.bookingId), SOCKET_EVENTS.DRIVER_LOCATION_BROADCAST, {
    bookingId: String(item.bookingId),
    bookingItemId: String(item._id),
    location: point.location,
    heading: point.heading,
    speedKmh: point.speedKmh,
    etaMinutes,
    recordedAt: point.recordedAt.toISOString(),
  });

  return point;
}

export async function verifyDeliveryOtpAndComplete(params: {
  bookingItemId: string;
  otp: string;
  location: { type: 'Point'; coordinates: [number, number] };
  photoFileKey?: string;
  notes?: string;
  directCollection?: {
    method: 'DIRECT_CASH' | 'DIRECT_UPI';
    amountMinor?: number;
    upiReference?: string;
  };
  actor: AuthenticatedActor;
}) {
  const item = await BookingItemModel.findById(params.bookingItemId).select('+deliveryOtpHash');
  if (!item) throw new NotFoundError('Booking item');
  assertActorOwnsDeliveryItem(item, params.actor);

  const allowedStatuses: string[] = [
    BOOKING_ITEM_STATUSES.TRIP_STARTED,
    BOOKING_ITEM_STATUSES.APPROACHING,
    BOOKING_ITEM_STATUSES.ARRIVED,
  ];
  if (!allowedStatuses.includes(item.status)) {
    throw new BadRequestError(`Cannot verify delivery OTP in status ${item.status}`);
  }

  if (!item.deliveryOtpHash || !item.deliveryOtpExpiresAt) {
    throw new BadRequestError('Delivery OTP has not been initialized');
  }
  if (item.deliveryOtpExpiresAt.getTime() < Date.now()) {
    throw new BadRequestError('Delivery OTP has expired');
  }
  if (item.deliveryOtpAttempts >= env.DELIVERY_OTP_MAX_ATTEMPTS) {
    throw new BadRequestError('Maximum delivery OTP verification attempts exceeded');
  }

  const valid = verifyOtpHash(params.otp, String(item._id), item.deliveryOtpHash);
  if (!valid) {
    item.deliveryOtpAttempts += 1;
    await item.save();
    throw new BadRequestError('Invalid delivery OTP');
  }

  // Enforce remaining balance collection BEFORE delivery OTP completion
  if (item.remainingPaymentStatus !== 'PAID') {
    if (params.directCollection && item.assignedSupplierId) {
      await recordDirectSupplierCollection({
        bookingItemId: String(item._id),
        supplierId: String(item.assignedSupplierId),
        collectedByUserId: params.actor.userId,
        method: params.directCollection.method,
        amountMinor: params.directCollection.amountMinor ?? item.pricing.remainingAmountMinor,
        upiReference: params.directCollection.upiReference,
      });
      item.remainingPaymentStatus = 'PAID';
      item.remainingCollectionMethod = params.directCollection.method;
    } else {
      throw new BadRequestError(
        'Collect remaining payment (Online, Cash, or Direct UPI) before completing delivery with OTP'
      );
    }
  }

  await DeliveryProofModel.create({
    bookingId: item.bookingId,
    bookingItemId: item._id,
    verifiedByUserId: new mongoose.Types.ObjectId(params.actor.userId),
    verifiedByRole: params.actor.role,
    location: params.location,
    photoFileKey: params.photoFileKey,
    notes: params.notes,
  });

  item.status = BOOKING_ITEM_STATUSES.DELIVERED;
  item.deliveredAt = new Date();
  item.deliveryOtpPlainForCustomer = undefined;
  await item.save();

  if (item.assignedTankerId) {
    await TankerModel.updateOne(
      { _id: item.assignedTankerId },
      { $set: { status: TANKER_STATUSES.AVAILABLE }, $unset: { currentBookingItemId: 1 } }
    );
  }

  if (item.assignedDriverId) {
    const policy = await CommercialPolicyModel.findOne({ key: 'GLOBAL' }).lean();
    const bonusEnabled = policy?.driverOnTimeBonusEnabled ?? true;
    const bonusMinor = bonusEnabled ? (policy?.driverOnTimeBonusMinor ?? 2500) : 0;
    const etaLimitMs = ((item.estimatedArrivalMinutes ?? 45) + 5) * 60 * 1000;
    const refStart = item.tripStartedAt ?? item.createdAt;
    const elapsedMs = Date.now() - new Date(refStart).getTime();
    const isOnTime = elapsedMs <= etaLimitMs;
    await DriverModel.updateOne(
      { _id: item.assignedDriverId },
      {
        $inc: {
          totalDeliveriesCompleted: 1,
          ...(isOnTime
            ? {
                onTimeDeliveries: 1,
                ...(bonusMinor > 0 ? { onTimeBonusMinor: bonusMinor } : {}),
              }
            : {}),
        },
      }
    );
  }
  if (item.assignedSupplierId) {
    await SupplierProfileModel.updateOne(
      { _id: item.assignedSupplierId, activeBookingLoad: { $gt: 0 } },
      { $inc: { activeBookingLoad: -1 } }
    );
  }

  await BookingStatusLogModel.create({
    bookingId: item.bookingId,
    bookingItemId: item._id,
    toStatus: BOOKING_ITEM_STATUSES.DELIVERED,
    actorUserId: new mongoose.Types.ObjectId(params.actor.userId),
    actorRole: params.actor.role,
    notes: 'Delivery verified via 4-digit OTP',
  });

  if (item.remainingPaymentStatus === 'PAID') {
    await settleItemToSupplierWallet(String(item._id));
  } else {
    await syncParentBookingStatus(String(item.bookingId));
  }

  emitToBooking(String(item.bookingId), SOCKET_EVENTS.BOOKING_STATUS_UPDATED, {
    bookingId: String(item.bookingId),
    bookingItemId: String(item._id),
    status: item.status,
  });

  await dispatchNotification({
    userId: String(item.customerId),
    event: NOTIFICATION_EVENTS.DELIVERY_COMPLETED,
    title: 'Water Tanker Delivered',
    body: 'Your water tanker delivery has been verified and completed.',
    data: { bookingId: String(item.bookingId), bookingItemId: String(item._id) },
  });

  return BookingItemModel.findById(item._id);
}
