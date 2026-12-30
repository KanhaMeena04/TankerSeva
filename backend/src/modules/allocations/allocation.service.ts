import crypto from 'node:crypto';
import mongoose from 'mongoose';
import {
  ASSIGNMENT_STATUSES,
  BOOKING_ITEM_STATUSES,
  BOOKING_STATUSES,
  NOTIFICATION_EVENTS,
  SOCKET_EVENTS,
  SUPPLIER_AVAILABILITY,
  SUPPLIER_VERIFICATION_STATUSES,
  TANKER_STATUSES,
} from '@tankerseva/shared-constants';
import { acquireDistributedLock, releaseDistributedLock } from '../../config/redis.js';
import { logger } from '../../config/logger.js';
import { scheduleDelayedTask, cancelDelayedTask } from '../../queues/queueManager.js';
import { emitToBooking, emitToSupplier } from '../../sockets/socketServer.js';
import { BadRequestError, ConflictError, NotFoundError } from '../../utils/errors.js';
import { calculateDistanceKm } from '../../utils/geo.js';
import { getPlatformBusinessConfig } from '../admin/settings.service.js';
import { BookingModel } from '../bookings/booking.model.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { BookingStatusLogModel } from '../bookings/bookingStatusLog.model.js';
import { DriverModel } from '../drivers/driver.model.js';
import { dispatchNotification } from '../notifications/notification.service.js';
import { SupplierSubscriptionModel } from '../subscriptions/supplierSubscription.model.js';
import { SupplierProfileModel } from '../suppliers/supplierProfile.model.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { CommercialPolicyModel } from '../pricing/commercialPolicy.model.js';
import { BookingAssignmentModel } from './bookingAssignment.model.js';

export const ACTIVE_DRIVER_ITEM_STATUSES = [
  BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED,
  BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED,
  BOOKING_ITEM_STATUSES.TRIP_STARTED,
  BOOKING_ITEM_STATUSES.APPROACHING,
  BOOKING_ITEM_STATUSES.ARRIVED,
] as const;

async function assertDriverHasNoActiveBooking(driverId: string, excludeBookingItemId?: string) {
  const query: Record<string, unknown> = {
    assignedDriverId: new mongoose.Types.ObjectId(driverId),
    status: { $in: ACTIVE_DRIVER_ITEM_STATUSES },
  };
  if (excludeBookingItemId) {
    query._id = { $ne: new mongoose.Types.ObjectId(excludeBookingItemId) };
  }
  const activeTrip = await BookingItemModel.findOne(query).select('_id status').lean();
  if (activeTrip) {
    throw new ConflictError(
      'This driver already has an active booking and cannot take another until the active delivery is completed or cancelled'
    );
  }
}

export interface RankedSupplierCandidate {
  supplierId: string;
  supplierUserId: string;
  businessName: string;
  tankerId: string;
  vehicleNumber: string;
  driverId?: string;
  distanceKm: number;
  score: number;
}

/**
 * Finds and ranks all strictly eligible suppliers & available tankers for a booking item.
 * Never assigns an ineligible supplier.
 */
export async function findEligibleSupplierCandidates(
  bookingItemId: string,
  excludeSupplierIds: string[] = []
): Promise<RankedSupplierCandidate[]> {
  const item = await BookingItemModel.findById(bookingItemId).lean();
  if (!item) throw new NotFoundError('Booking item');
  const booking = await BookingModel.findById(item.bookingId).lean();
  if (!booking) throw new NotFoundError('Booking');

  const supplierQuery: Record<string, unknown> = {
    cityId: item.cityId,
    verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
    availability: SUPPLIER_AVAILABILITY.ONLINE,
    isActive: true,
    isDeleted: false,
  };

  if (item.zoneId) {
    supplierQuery.zoneIds = item.zoneId;
  }

  if (excludeSupplierIds.length > 0) {
    supplierQuery._id = {
      $nin: excludeSupplierIds.map((id) => new mongoose.Types.ObjectId(id)),
    };
  }

  let eligibleSuppliers = await SupplierProfileModel.find(supplierQuery).lean();
  if (eligibleSuppliers.length === 0 && item.zoneId) {
    // Fallback to all approved & online suppliers in the city if zone-specific match is empty
    const cityFallbackQuery = { ...supplierQuery };
    delete cityFallbackQuery.zoneIds;
    eligibleSuppliers = await SupplierProfileModel.find(cityFallbackQuery).lean();
  }
  if (eligibleSuppliers.length === 0) return [];

  const supplierIds = eligibleSuppliers.map((s) => s._id);
  const now = new Date();

  // Auto-heal any tanker stuck in ASSIGNED with no active booking item
  const activeTankerIds = await BookingItemModel.distinct('assignedTankerId', {
    assignedSupplierId: { $in: supplierIds },
    assignedTankerId: { $exists: true },
    status: {
      $in: [
        BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED,
        BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED,
        BOOKING_ITEM_STATUSES.TRIP_STARTED,
        BOOKING_ITEM_STATUSES.ARRIVED,
      ],
    },
  });
  await TankerModel.updateMany(
    {
      supplierId: { $in: supplierIds },
      status: TANKER_STATUSES.ASSIGNED,
      _id: { $nin: activeTankerIds },
      isDeleted: false,
    },
    { $set: { status: TANKER_STATUSES.AVAILABLE }, $unset: { currentBookingItemId: 1 } }
  );

  const [availableTankers, activeSubs, busyDriverIds, arrivingItems, globalPolicy, activeIndividualSupplierIds] = await Promise.all([
    TankerModel.find({
      supplierId: { $in: supplierIds },
      cityId: item.cityId,
      capacityLiters: item.capacityLiters,
      status: TANKER_STATUSES.AVAILABLE,
      documentsVerified: true,
      isDeleted: false,
      $and: [
        {
          $or: [{ insuranceExpiryAt: { $exists: false } }, { insuranceExpiryAt: { $gt: now } }],
        },
        {
          $or: [{ fitnessExpiryAt: { $exists: false } }, { fitnessExpiryAt: { $gt: now } }],
        },
        {
          $or: [{ permitExpiryAt: { $exists: false } }, { permitExpiryAt: { $gt: now } }],
        },
      ],
    }).lean(),
    SupplierSubscriptionModel.find({
      supplierId: { $in: supplierIds },
      status: { $in: ['ACTIVE', 'GRACE_PERIOD'] },
      expiresAt: { $gte: now },
    }).lean(),
    BookingItemModel.distinct('assignedDriverId', {
      status: { $in: ACTIVE_DRIVER_ITEM_STATUSES },
      assignedDriverId: { $exists: true },
    }),
    BookingItemModel.find({
      assignedSupplierId: { $in: supplierIds },
      status: BOOKING_ITEM_STATUSES.ARRIVED,
    })
      .populate('bookingId', 'deliveryAddress.location')
      .lean(),
    CommercialPolicyModel.findOne({ key: 'GLOBAL' }).lean(),
    BookingItemModel.distinct('assignedSupplierId', {
      assignedSupplierId: { $in: supplierIds },
      status: {
        $in: [
          BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED,
          BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED,
          BOOKING_ITEM_STATUSES.TRIP_STARTED,
          BOOKING_ITEM_STATUSES.ARRIVED,
        ],
      },
    }),
  ]);
  const busyIndividualSet = new Set(activeIndividualSupplierIds.map((id) => String(id)));

  const busyDriverSet = new Set(busyDriverIds.map((id) => String(id)));

  const tankersBySupplier = new Map<string, (typeof availableTankers)[number][]>();
  for (const tanker of availableTankers) {
    // Skip tankers whose default assigned driver is currently engaged on another active delivery
    if (tanker.assignedDriverId && busyDriverSet.has(String(tanker.assignedDriverId))) {
      continue;
    }
    const key = String(tanker.supplierId);
    const list = tankersBySupplier.get(key) ?? [];
    list.push(tanker);
    tankersBySupplier.set(key, list);
  }

  const subBoostBySupplier = new Map<string, number>(
    activeSubs.map((sub) => [String(sub.supplierId), sub.priorityBoost ?? 0])
  );

  const deliveryCoords = booking.deliveryAddress.location.coordinates as [number, number];
  const backhaulSuppliers = new Set<string>();
  const backhaulEnabled = globalPolicy?.backhaulEnabled ?? true;
  const backhaulRadiusKm = globalPolicy?.backhaulRadiusKm ?? 3;
  if (backhaulEnabled) {
    for (const arrItem of arrivingItems) {
      const arrBooking = arrItem.bookingId as unknown as {
        deliveryAddress?: { location?: { coordinates?: [number, number] } };
      } | null;
      const arrCoords = arrBooking?.deliveryAddress?.location?.coordinates;
      if (arrCoords && calculateDistanceKm(arrCoords, deliveryCoords) <= backhaulRadiusKm) {
        if (arrItem.assignedSupplierId) backhaulSuppliers.add(String(arrItem.assignedSupplierId));
      }
    }
  }
  const candidates: RankedSupplierCandidate[] = [];

  for (const supplier of eligibleSuppliers) {
    if (
      supplier.supplierType === 'INDIVIDUAL_OWNER' &&
      busyIndividualSet.has(String(supplier._id))
    ) {
      continue;
    }
    const tankers = tankersBySupplier.get(String(supplier._id));
    if (!tankers || tankers.length === 0) continue;

    const chosenTanker = tankers[0];
    const distanceKm = calculateDistanceKm(
      supplier.serviceLocation.coordinates as [number, number],
      deliveryCoords
    );

    const proximityScore = Math.max(0, 40 - distanceKm * 1.5);
    const reliabilityComponent = supplier.reliabilityScore * 0.25;
    const acceptanceComponent = supplier.acceptanceRate * 0.15;
    const onTimeComponent = supplier.onTimeRate * 0.1;
    const cancellationPenalty = supplier.cancellationRate * 0.2;
    const loadPenalty = supplier.activeBookingLoad * 3;
    const subscriptionPriority = (subBoostBySupplier.get(String(supplier._id)) ?? 0) * 0.2;
    const backhaulBoost = backhaulSuppliers.has(String(supplier._id)) ? 30 : 0;

    const totalScore = Math.round(
      (proximityScore +
        reliabilityComponent +
        acceptanceComponent +
        onTimeComponent +
        subscriptionPriority +
        backhaulBoost -
        cancellationPenalty -
        loadPenalty) *
        100
    ) / 100;

    candidates.push({
      supplierId: String(supplier._id),
      supplierUserId: String(supplier.userId),
      businessName: supplier.businessName,
      tankerId: String(chosenTanker._id),
      vehicleNumber: chosenTanker.vehicleNumber,
      driverId: chosenTanker.assignedDriverId ? String(chosenTanker.assignedDriverId) : undefined,
      distanceKm,
      score: totalScore,
    });
  }

  const sorted = candidates.sort((a, b) => b.score - a.score);
  const earlyAccessMs = (globalPolicy?.priorityEarlyAccessSeconds ?? 30) * 1000;
  const itemAgeMs = Date.now() - new Date(item.createdAt).getTime();
  if (earlyAccessMs > 0 && itemAgeMs < earlyAccessMs) {
    const priorityOnly = sorted.filter((c) => (subBoostBySupplier.get(c.supplierId) ?? 0) > 0);
    if (priorityOnly.length > 0) return priorityOnly;
  }
  return sorted;
}

/**
 * Initiates or continues automatic supplier offer dispatch for an instant booking item.
 */
export async function dispatchNextSupplierOffer(bookingItemId: string): Promise<{
  offered: boolean;
  supplierId?: string;
  escalated?: boolean;
}> {
  const item = await BookingItemModel.findById(bookingItemId);
  if (!item) throw new NotFoundError('Booking item');

  const parentBooking = await BookingModel.findById(item.bookingId).select('status').lean();
  if (!parentBooking || parentBooking.status === BOOKING_STATUSES.PAYMENT_PENDING || parentBooking.status === BOOKING_STATUSES.CANCELLED) {
    return { offered: false };
  }

  if (
    item.status !== BOOKING_ITEM_STATUSES.CONFIRMED &&
    item.status !== BOOKING_ITEM_STATUSES.ALLOCATING
  ) {
    return { offered: false };
  }

  const priorAssignments = await BookingAssignmentModel.find({ bookingItemId }).lean();
  const excludedSupplierIds = priorAssignments.map((a) => String(a.supplierId));

  const candidates = await findEligibleSupplierCandidates(bookingItemId, excludedSupplierIds);
  if (candidates.length === 0) {
    item.status = BOOKING_ITEM_STATUSES.ESCALATED;
    await item.save();

    await BookingModel.updateOne(
      { _id: item.bookingId, status: { $ne: BOOKING_STATUSES.CANCELLED } },
      { $set: { status: BOOKING_STATUSES.ESCALATED } }
    );

    await BookingStatusLogModel.create({
      bookingId: item.bookingId,
      bookingItemId: item._id,
      toStatus: BOOKING_ITEM_STATUSES.ESCALATED,
      notes: 'No eligible supplier available; escalated to operations team',
    });

    return { offered: false, escalated: true };
  }

  const best = candidates[0];
  const config = await getPlatformBusinessConfig();
  const expiresAt = new Date(Date.now() + config.supplierResponseTimeoutSeconds * 1000);

  if (item.status === BOOKING_ITEM_STATUSES.CONFIRMED) {
    item.status = BOOKING_ITEM_STATUSES.ALLOCATING;
    await item.save();
  }

  const assignment = await BookingAssignmentModel.create({
    bookingId: item.bookingId,
    bookingItemId: item._id,
    supplierId: best.supplierId,
    tankerId: best.tankerId,
    driverId: best.driverId,
    mode: 'AUTOMATIC',
    status: ASSIGNMENT_STATUSES.OFFERED,
    offeredAt: new Date(),
    expiresAt,
    score: best.score,
  });

  await SupplierProfileModel.updateOne(
    { _id: best.supplierId },
    { $inc: { totalOffersReceived: 1 } }
  );

  emitToSupplier(best.supplierId, SOCKET_EVENTS.SUPPLIER_OFFER_RECEIVED, {
    assignmentId: String(assignment._id),
    bookingId: String(item.bookingId),
    bookingItemId: String(item._id),
    waterCategory: item.waterCategory,
    capacityLiters: item.capacityLiters,
    expiresAt: expiresAt.toISOString(),
  });

  await dispatchNotification({
    userId: best.supplierUserId,
    event: NOTIFICATION_EVENTS.SUPPLIER_REQUEST,
    title: 'New Water Tanker Request',
    body: `${item.capacityLiters}L ${item.waterCategory} tanker requested (${best.distanceKm} km away)`,
    data: { bookingItemId: String(item._id), assignmentId: String(assignment._id) },
  });

  // Schedule timeout handler to reassign automatically if supplier does not respond
  scheduleDelayedTask(
    `offer-timeout:${String(assignment._id)}`,
    config.supplierResponseTimeoutSeconds * 1000,
    async () => {
      await handleSupplierOfferTimeout(String(assignment._id));
    }
  );

  return { offered: true, supplierId: best.supplierId };
}

export async function handleSupplierOfferTimeout(assignmentId: string): Promise<void> {
  const assignment = await BookingAssignmentModel.findOneAndUpdate(
    { _id: assignmentId, status: ASSIGNMENT_STATUSES.OFFERED },
    { $set: { status: ASSIGNMENT_STATUSES.TIMED_OUT, respondedAt: new Date() } },
    { new: true }
  );
  if (!assignment) return;

  emitToSupplier(String(assignment.supplierId), SOCKET_EVENTS.SUPPLIER_OFFER_EXPIRED, {
    assignmentId: String(assignment._id),
    bookingItemId: String(assignment.bookingItemId),
  });

  await dispatchNextSupplierOffer(String(assignment.bookingItemId));
}

/**
 * Atomically locks booking item + tanker for the accepting supplier.
 * Prevents race conditions and duplicate allocations across concurrent suppliers.
 */
export async function acceptSupplierOffer(params: {
  bookingItemId: string;
  supplierId: string;
  tankerId: string;
  driverId?: string;
  estimatedArrivalMinutes?: number;
  actorUserId: string;
}) {
  const lockKey = `lock:allocation:item:${params.bookingItemId}`;
  const lockToken = crypto.randomUUID();
  const acquired = await acquireDistributedLock(lockKey, lockToken, 15);
  if (!acquired) {
    throw new ConflictError('Booking allocation is currently being processed by another request');
  }

  try {
    const supplier = await SupplierProfileModel.findOne({
      _id: params.supplierId,
      verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
      isActive: true,
      isDeleted: false,
    });
    if (!supplier) {
      throw new BadRequestError('Supplier is not approved or active');
    }

    if (supplier.supplierType === 'INDIVIDUAL_OWNER') {
      const activeCount = await BookingItemModel.countDocuments({
        assignedSupplierId: supplier._id,
        status: {
          $in: [
            BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED,
            BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED,
            BOOKING_ITEM_STATUSES.TRIP_STARTED,
            BOOKING_ITEM_STATUSES.ARRIVED,
          ],
        },
      });
      if (activeCount > 0) {
        throw new ConflictError(
          'Individual tanker owners can handle only 1 active booking at a time. Complete your current trip first.'
        );
      }
    }

    const itemCheck = await BookingItemModel.findById(params.bookingItemId);
    if (!itemCheck) throw new NotFoundError('Booking item');

    const tankerPreview = await TankerModel.findOne({
      _id: params.tankerId,
      supplierId: params.supplierId,
    }).lean();
    const resolvedDriverId = params.driverId ?? (tankerPreview?.assignedDriverId ? String(tankerPreview.assignedDriverId) : undefined);
    if (resolvedDriverId) {
      await assertDriverHasNoActiveBooking(resolvedDriverId, params.bookingItemId);
    }

    // Auto-heal this tanker if it was stuck in ASSIGNED without an active booking item
    const activeOnTanker = await BookingItemModel.exists({
      assignedTankerId: params.tankerId,
      status: {
        $in: [
          BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED,
          BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED,
          BOOKING_ITEM_STATUSES.TRIP_STARTED,
          BOOKING_ITEM_STATUSES.ARRIVED,
        ],
      },
    });
    if (!activeOnTanker) {
      await TankerModel.updateOne(
        { _id: params.tankerId, supplierId: params.supplierId, status: TANKER_STATUSES.ASSIGNED },
        { $set: { status: TANKER_STATUSES.AVAILABLE }, $unset: { currentBookingItemId: 1 } }
      );
    }

    // Lock tanker atomically first
    const tanker = await TankerModel.findOneAndUpdate(
      {
        _id: params.tankerId,
        supplierId: params.supplierId,
        capacityLiters: itemCheck.capacityLiters,
        waterEligibility: itemCheck.waterCategory,
        status: TANKER_STATUSES.AVAILABLE,
        documentsVerified: true,
        isDeleted: false,
      },
      {
        $set: {
          status: TANKER_STATUSES.ASSIGNED,
          currentBookingItemId: itemCheck._id,
        },
      },
      { new: true }
    );

    if (!tanker) {
      throw new ConflictError('Selected tanker is unavailable or ineligible for this booking');
    }

    const nextStatus = resolvedDriverId
      ? BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED
      : BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED;

    // Atomically lock booking item only if not already assigned
    const lockedItem = await BookingItemModel.findOneAndUpdate(
      {
        _id: params.bookingItemId,
        status: { $in: [BOOKING_ITEM_STATUSES.CONFIRMED, BOOKING_ITEM_STATUSES.ALLOCATING] },
        assignedSupplierId: { $exists: false },
      },
      {
        $set: {
          status: nextStatus,
          assignedSupplierId: supplier._id,
          assignedTankerId: tanker._id,
          ...(resolvedDriverId ? { assignedDriverId: new mongoose.Types.ObjectId(resolvedDriverId) } : {}),
          ...(params.estimatedArrivalMinutes ? { estimatedArrivalMinutes: params.estimatedArrivalMinutes } : {}),
        },
      },
      { new: true }
    );

    if (!lockedItem) {
      // Rollback tanker status
      await TankerModel.updateOne(
        { _id: tanker._id },
        { $set: { status: TANKER_STATUSES.AVAILABLE }, $unset: { currentBookingItemId: 1 } }
      );
      throw new ConflictError('Booking has already been assigned to another supplier');
    }

    // Mark winning offer accepted & cancel other pending offers
    const acceptedOffer = await BookingAssignmentModel.findOneAndUpdate(
      {
        bookingItemId: lockedItem._id,
        supplierId: supplier._id,
        status: ASSIGNMENT_STATUSES.OFFERED,
      },
      {
        $set: {
          status: ASSIGNMENT_STATUSES.ACCEPTED,
          tankerId: tanker._id,
          driverId: lockedItem.assignedDriverId,
          respondedAt: new Date(),
        },
      },
      { new: true }
    );

    if (acceptedOffer) {
      cancelDelayedTask(`offer-timeout:${String(acceptedOffer._id)}`);
    }

    await BookingAssignmentModel.updateMany(
      {
        bookingItemId: lockedItem._id,
        supplierId: { $ne: supplier._id },
        status: ASSIGNMENT_STATUSES.OFFERED,
      },
      { $set: { status: ASSIGNMENT_STATUSES.CANCELLED, respondedAt: new Date() } }
    );

    await SupplierProfileModel.updateOne(
      { _id: supplier._id },
      { $inc: { totalOffersAccepted: 1, activeBookingLoad: 1 } }
    );

    await BookingModel.updateOne(
      { _id: lockedItem.bookingId },
      { $set: { status: BOOKING_STATUSES.SUPPLIER_ASSIGNED } }
    );

    await BookingStatusLogModel.create({
      bookingId: lockedItem.bookingId,
      bookingItemId: lockedItem._id,
      fromStatus: itemCheck.status,
      toStatus: lockedItem.status,
      actorUserId: params.actorUserId,
      notes: `Accepted by supplier ${supplier.businessName} with tanker ${tanker.vehicleNumber}`,
    });

    emitToBooking(String(lockedItem.bookingId), SOCKET_EVENTS.BOOKING_STATUS_UPDATED, {
      bookingId: String(lockedItem.bookingId),
      bookingItemId: String(lockedItem._id),
      status: lockedItem.status,
    });

    await dispatchNotification({
      userId: String(lockedItem.customerId),
      event: NOTIFICATION_EVENTS.SUPPLIER_ACCEPTED,
      title: 'Tanker Assigned',
      body: `${supplier.businessName} accepted your ${lockedItem.capacityLiters}L water tanker booking.`,
      data: { bookingId: String(lockedItem.bookingId), bookingItemId: String(lockedItem._id) },
    });

    return lockedItem;
  } finally {
    await releaseDistributedLock(lockKey, lockToken);
  }
}

export async function rejectSupplierOffer(params: {
  bookingItemId: string;
  supplierId: string;
  reason: string;
}): Promise<void> {
  const assignment = await BookingAssignmentModel.findOneAndUpdate(
    {
      bookingItemId: params.bookingItemId,
      supplierId: params.supplierId,
      status: ASSIGNMENT_STATUSES.OFFERED,
    },
    {
      $set: {
        status: ASSIGNMENT_STATUSES.REJECTED,
        rejectionReason: params.reason,
        respondedAt: new Date(),
      },
    },
    { new: true }
  );

  if (!assignment) {
    throw new NotFoundError('Pending booking offer');
  }

  cancelDelayedTask(`offer-timeout:${String(assignment._id)}`);
  logger.info(
    { bookingItemId: params.bookingItemId, supplierId: params.supplierId },
    'Supplier rejected offer; dispatching next eligible supplier'
  );
  await dispatchNextSupplierOffer(params.bookingItemId);
}

/**
 * Manual admin allocation (for scheduled bookings or escalations / reassignments).
 */
export async function manualAllocateSupplier(params: {
  bookingItemId: string;
  supplierId: string;
  tankerId: string;
  driverId?: string;
  adminUserId: string;
}) {
  const item = await BookingItemModel.findById(params.bookingItemId);
  if (!item) throw new NotFoundError('Booking item');
  const booking = await BookingModel.findById(item.bookingId);
  if (!booking) throw new NotFoundError('Booking');

  const supplier = await SupplierProfileModel.findOne({
    _id: params.supplierId,
    cityId: item.cityId,
    verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
    isActive: true,
    isDeleted: false,
  });
  if (!supplier) {
    throw new BadRequestError('Supplier must be approved, active, and in the booking city');
  }

  if (params.driverId) {
    await assertDriverHasNoActiveBooking(params.driverId, params.bookingItemId);
  }

  // Release previously assigned tanker if reassigning
  if (item.assignedTankerId) {
    await TankerModel.updateOne(
      { _id: item.assignedTankerId },
      { $set: { status: TANKER_STATUSES.AVAILABLE }, $unset: { currentBookingItemId: 1 } }
    );
    if (item.assignedSupplierId) {
      await SupplierProfileModel.updateOne(
        { _id: item.assignedSupplierId, activeBookingLoad: { $gt: 0 } },
        { $inc: { activeBookingLoad: -1 } }
      );
    }
    await BookingAssignmentModel.updateMany(
      { bookingItemId: item._id, status: ASSIGNMENT_STATUSES.ACCEPTED },
      { $set: { status: ASSIGNMENT_STATUSES.REASSIGNED } }
    );
  }

  const tanker = await TankerModel.findOneAndUpdate(
    {
      _id: params.tankerId,
      supplierId: params.supplierId,
      capacityLiters: item.capacityLiters,
      waterEligibility: item.waterCategory,
      status: TANKER_STATUSES.AVAILABLE,
      documentsVerified: true,
      isDeleted: false,
    },
    { $set: { status: TANKER_STATUSES.ASSIGNED, currentBookingItemId: item._id } },
    { new: true }
  );
  if (!tanker) {
    throw new ConflictError('Tanker is not available or does not match capacity/water category');
  }

  const config = await getPlatformBusinessConfig();
  let visibleAt = new Date();
  if (booking.bookingType === 'SCHEDULED' && booking.scheduledSlotStartAt) {
    visibleAt = new Date(
      booking.scheduledSlotStartAt.getTime() - config.scheduledVisibilityMinutes * 60 * 1000
    );
  }

  item.assignedSupplierId = supplier._id;
  item.assignedTankerId = tanker._id;
  item.assignedDriverId = params.driverId
    ? new mongoose.Types.ObjectId(params.driverId)
    : tanker.assignedDriverId;
  item.supplierVisibleToCustomerAt = visibleAt;
  item.status = item.assignedDriverId
    ? BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED
    : BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED;
  await item.save();

  await BookingAssignmentModel.create({
    bookingId: booking._id,
    bookingItemId: item._id,
    supplierId: supplier._id,
    tankerId: tanker._id,
    driverId: item.assignedDriverId,
    mode: 'MANUAL',
    status: ASSIGNMENT_STATUSES.ACCEPTED,
    offeredAt: new Date(),
    respondedAt: new Date(),
    assignedByAdminId: new mongoose.Types.ObjectId(params.adminUserId),
    score: 100,
  });

  await SupplierProfileModel.updateOne({ _id: supplier._id }, { $inc: { activeBookingLoad: 1 } });

  booking.status = BOOKING_STATUSES.SUPPLIER_ASSIGNED;
  await booking.save();

  await BookingStatusLogModel.create({
    bookingId: booking._id,
    bookingItemId: item._id,
    toStatus: item.status,
    actorUserId: new mongoose.Types.ObjectId(params.adminUserId),
    notes: `Manually allocated to ${supplier.businessName}`,
  });

  await dispatchNotification({
    userId: String(supplier.userId),
    event: NOTIFICATION_EVENTS.SUPPLIER_REQUEST,
    title: 'Booking Assigned by Operations',
    body: `Booking ${booking.bookingCode} (${item.capacityLiters}L ${item.waterCategory}) assigned to your fleet.`,
    data: { bookingId: String(booking._id), bookingItemId: String(item._id) },
  });

  return item;
}

export async function assignDriverToBookingItem(params: {
  bookingItemId: string;
  supplierId: string;
  driverId: string;
  actorUserId: string;
}) {
  const item = await BookingItemModel.findById(params.bookingItemId);
  if (!item) throw new NotFoundError('Booking item');
  if (String(item.assignedSupplierId) !== params.supplierId) {
    throw new ConflictError('Booking item does not belong to this supplier');
  }
  const driver = await DriverModel.findOne({
    _id: params.driverId,
    supplierId: params.supplierId,
    isActive: true,
    isDeleted: false,
  });
  if (!driver) throw new NotFoundError('Active driver');

  await assertDriverHasNoActiveBooking(params.driverId, params.bookingItemId);

  item.assignedDriverId = driver._id;
  if (item.status === BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED) {
    item.status = BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED;
  }
  await item.save();

  await dispatchNotification({
    userId: String(driver.userId),
    event: NOTIFICATION_EVENTS.DRIVER_ASSIGNED,
    title: 'New Delivery Assigned',
    body: `You have been assigned a ${item.capacityLiters}L ${item.waterCategory} tanker delivery.`,
    data: { bookingId: String(item.bookingId), bookingItemId: String(item._id) },
  });

  return item;
}
