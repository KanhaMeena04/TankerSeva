import os from 'node:os';
import { RECURRING_SCHEDULE_STATUSES } from '@tankerseva/shared-constants';
import { logger } from '../../config/logger.js';
import { generateCode } from '../../utils/crypto.js';
import { BookingModel } from '../bookings/booking.model.js';
import { RecurringScheduleModel, type IRecurringSchedule } from './recurringSchedule.model.js';

const WORKER_ID = `${os.hostname()}-${process.pid}`;
const LOCK_TTL_MS = 2 * 60 * 1000; // 2 minutes atomic lock

function computeNextRunDate(current: Date, frequency: string): Date {
  const next = new Date(current);
  switch (frequency) {
    case 'ALTERNATE_DAYS':
      next.setDate(next.getDate() + 2);
      break;
    case 'WEEKLY':
      next.setDate(next.getDate() + 7);
      break;
    case 'MONTHLY':
      next.setMonth(next.getMonth() + 1);
      break;
    case 'DAILY':
    default:
      next.setDate(next.getDate() + 1);
      break;
  }
  return next;
}

export async function processSingleRecurringSchedule(
  schedule: IRecurringSchedule
): Promise<{ status: 'SUCCESS' | 'SKIPPED' | 'FAILED'; bookingId?: string; message?: string }> {
  const now = new Date();

  if (schedule.status !== RECURRING_SCHEDULE_STATUSES.ACTIVE) {
    return { status: 'SKIPPED', message: `Schedule status is ${schedule.status}` };
  }

  if (schedule.endDate && schedule.endDate.getTime() < now.getTime()) {
    schedule.status = RECURRING_SCHEDULE_STATUSES.COMPLETED;
    schedule.processingLockUntil = undefined;
    schedule.lockOwner = undefined;
    await schedule.save();
    return { status: 'SKIPPED', message: 'Schedule reached endDate' };
  }

  if (
    schedule.totalDeliveriesPlanned &&
    schedule.deliveriesGenerated >= schedule.totalDeliveriesPlanned
  ) {
    schedule.status = RECURRING_SCHEDULE_STATUSES.COMPLETED;
    schedule.processingLockUntil = undefined;
    schedule.lockOwner = undefined;
    await schedule.save();
    return { status: 'SKIPPED', message: 'Planned deliveries completed' };
  }

  try {
    const runDate = schedule.nextRunAt ?? now;
    const idempotencyKey = `rec_${String(schedule._id)}_${runDate.toISOString().slice(0, 10)}`;

    const existingBooking = await BookingModel.findOne({ idempotencyKey }).lean();
    if (existingBooking) {
      schedule.nextRunAt = computeNextRunDate(runDate, schedule.frequency);
      schedule.processingLockUntil = undefined;
      schedule.lockOwner = undefined;
      schedule.executionLogs.push({
        runAt: now,
        status: 'SKIPPED',
        bookingId: existingBooking._id,
        message: 'Duplicate prevented by idempotencyKey',
      });
      await schedule.save();
      return { status: 'SKIPPED', bookingId: String(existingBooking._id), message: 'Idempotent skip' };
    }

    const childBooking = await BookingModel.create({
      bookingCode: generateCode('REC'),
      idempotencyKey,
      customerId: schedule.customerId,
      cityId: schedule.cityId,
      bookingType: 'SCHEDULED',
      scheduledDate: runDate,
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

    schedule.deliveriesGenerated += 1;
    schedule.lastGeneratedAt = now;
    schedule.lastGeneratedBookingId = childBooking._id;
    schedule.nextRunAt = computeNextRunDate(runDate, schedule.frequency);
    schedule.retryCount = 0;
    schedule.lastError = undefined;
    schedule.processingLockUntil = undefined;
    schedule.lockOwner = undefined;
    schedule.executionLogs.push({
      runAt: now,
      status: 'SUCCESS',
      bookingId: childBooking._id,
      message: `Generated ${childBooking.bookingCode}`,
    });
    await schedule.save();

    return { status: 'SUCCESS', bookingId: String(childBooking._id) };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown worker error';
    schedule.retryCount += 1;
    schedule.lastError = message;
    schedule.processingLockUntil = undefined;
    schedule.lockOwner = undefined;
    schedule.executionLogs.push({
      runAt: now,
      status: 'FAILED',
      message,
    });
    await schedule.save();
    return { status: 'FAILED', message };
  }
}

export async function runDueRecurringSchedules(limit = 20): Promise<number> {
  let processed = 0;
  for (let i = 0; i < limit; i++) {
    const now = new Date();
    const lockUntil = new Date(now.getTime() + LOCK_TTL_MS);

    const locked = await RecurringScheduleModel.findOneAndUpdate(
      {
        status: RECURRING_SCHEDULE_STATUSES.ACTIVE,
        nextRunAt: { $lte: now },
        $or: [
          { processingLockUntil: { $exists: false } },
          { processingLockUntil: { $lte: now } },
        ],
      },
      {
        $set: {
          processingLockUntil: lockUntil,
          lockOwner: WORKER_ID,
        },
      },
      { new: true }
    );

    if (!locked) break;
    await processSingleRecurringSchedule(locked);
    processed += 1;
  }
  return processed;
}

let workerTimer: NodeJS.Timeout | null = null;

export function startRecurringScheduleWorker(intervalMs = 60_000): void {
  if (workerTimer) return;
  workerTimer = setInterval(() => {
    void runDueRecurringSchedules().catch((err) => {
      logger.error({ err }, 'Recurring schedule worker tick failed');
    });
  }, intervalMs);
  logger.info({ workerId: WORKER_ID, intervalMs }, 'Recurring schedule background worker started');
}

export function stopRecurringScheduleWorker(): void {
  if (workerTimer) {
    clearInterval(workerTimer);
    workerTimer = null;
  }
}
