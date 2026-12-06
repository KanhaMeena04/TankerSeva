import { BOOKING_STATUSES, BOOKING_TYPES } from '@tankerseva/shared-constants';
import { BadRequestError } from '../../utils/errors.js';
import { BookingModel } from '../bookings/booking.model.js';
import { ScheduledSlotConfigModel, type ISlotTemplate } from './slotConfig.model.js';

const DEFAULT_SLOTS: ISlotTemplate[] = [
  { code: 'MORNING_1', label: '6 AM – 8 AM', startHour: 6, endHour: 8, maxCapacity: 25, isActive: true },
  { code: 'MORNING_2', label: '8 AM – 10 AM', startHour: 8, endHour: 10, maxCapacity: 30, isActive: true },
  { code: 'MORNING_3', label: '10 AM – 12 PM', startHour: 10, endHour: 12, maxCapacity: 30, isActive: true },
  { code: 'AFTERNOON_1', label: '12 PM – 2 PM', startHour: 12, endHour: 14, maxCapacity: 25, isActive: true },
  { code: 'AFTERNOON_2', label: '2 PM – 4 PM', startHour: 14, endHour: 16, maxCapacity: 25, isActive: true },
  { code: 'EVENING_1', label: '4 PM – 6 PM', startHour: 16, endHour: 18, maxCapacity: 30, isActive: true },
  { code: 'EVENING_2', label: '6 PM – 8 PM', startHour: 18, endHour: 20, maxCapacity: 20, isActive: true },
];

export interface AvailableSlotDTO {
  code: string;
  label: string;
  startHour: number;
  endHour: number;
  maxCapacity: number;
  bookedCount: number;
  remainingCapacity: number;
  available: boolean;
}

export async function getCityAvailableSlots(
  cityId: string,
  dateStr: string,
  zoneId?: string
): Promise<AvailableSlotDTO[]> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
    throw new BadRequestError('Date must be in YYYY-MM-DD format');
  }

  const config =
    (zoneId
      ? await ScheduledSlotConfigModel.findOne({ cityId, zoneId, isActive: true }).lean()
      : null) ?? (await ScheduledSlotConfigModel.findOne({ cityId, zoneId: { $exists: false }, isActive: true }).lean());

  if (config?.blackoutDates.includes(dateStr)) {
    return [];
  }

  const slots = config?.slots?.length ? config.slots : DEFAULT_SLOTS;
  const cutoffMinutes = config?.cutoffMinutesBeforeSlot ?? 120;
  const now = new Date();

  const existingCounts = await BookingModel.aggregate<{ _id: string; count: number }>([
    {
      $match: {
        cityId: new (await import('mongoose')).default.Types.ObjectId(cityId),
        bookingType: BOOKING_TYPES.SCHEDULED,
        scheduledDate: dateStr,
        status: { $ne: BOOKING_STATUSES.CANCELLED },
      },
    },
    { $group: { _id: '$scheduledSlotCode', count: { $sum: 1 } } },
  ]);

  const countMap = new Map(existingCounts.map((c) => [c._id, c.count]));

  return slots
    .filter((s) => s.isActive)
    .map((slot) => {
      const bookedCount = countMap.get(slot.code) ?? 0;
      const remainingCapacity = Math.max(0, slot.maxCapacity - bookedCount);
      const slotStart = new Date(`${dateStr}T${String(slot.startHour).padStart(2, '0')}:00:00`);
      const cutoffLimit = new Date(slotStart.getTime() - cutoffMinutes * 60 * 1000);
      const withinCutoff = now.getTime() <= cutoffLimit.getTime();
      return {
        code: slot.code,
        label: slot.label,
        startHour: slot.startHour,
        endHour: slot.endHour,
        maxCapacity: slot.maxCapacity,
        bookedCount,
        remainingCapacity,
        available: remainingCapacity > 0 && withinCutoff,
      };
    });
}
