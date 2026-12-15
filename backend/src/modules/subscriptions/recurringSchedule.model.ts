import mongoose, { Schema, type Document } from 'mongoose';
import {
  RECURRING_FREQUENCIES,
  RECURRING_SCHEDULE_STATUSES,
  type RecurringFrequency,
  type RecurringScheduleStatus,
} from '@tankerseva/shared-constants';

export interface IRecurringSchedule extends Document {
  customerId: mongoose.Types.ObjectId;
  subscriptionId?: mongoose.Types.ObjectId;
  cityId: mongoose.Types.ObjectId;
  addressId?: mongoose.Types.ObjectId;
  capacityLiters: number;
  variant: 'HALF' | 'FULL';
  frequency: RecurringFrequency;
  daysOfWeek?: number[];
  preferredTimeSlot: string;
  startDate: Date;
  endDate?: Date;
  totalDeliveriesPlanned?: number;
  deliveriesGenerated: number;
  paymentMethod: 'ONLINE_GATEWAY' | 'CASH_ON_DELIVERY';
  specialInstructions?: string;
  status: RecurringScheduleStatus;
  nextRunAt?: Date;
  lastGeneratedAt?: Date;
  lastGeneratedBookingId?: mongoose.Types.ObjectId;
  processingLockUntil?: Date;
  lockOwner?: string;
  retryCount: number;
  lastError?: string;
  executionLogs: Array<{
    runAt: Date;
    status: 'SUCCESS' | 'FAILED' | 'SKIPPED';
    bookingId?: mongoose.Types.ObjectId;
    message?: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const recurringScheduleSchema = new Schema<IRecurringSchedule>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    subscriptionId: { type: Schema.Types.ObjectId, ref: 'CustomerSubscription' },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    addressId: { type: Schema.Types.ObjectId },
    capacityLiters: { type: Number, required: true },
    variant: { type: String, enum: ['HALF', 'FULL'], default: 'FULL' },
    frequency: {
      type: String,
      enum: Object.values(RECURRING_FREQUENCIES),
      required: true,
    },
    daysOfWeek: [{ type: Number, min: 0, max: 6 }],
    preferredTimeSlot: { type: String, required: true },
    startDate: { type: Date, required: true },
    endDate: { type: Date },
    totalDeliveriesPlanned: { type: Number },
    deliveriesGenerated: { type: Number, default: 0 },
    paymentMethod: {
      type: String,
      enum: ['ONLINE_GATEWAY', 'CASH_ON_DELIVERY'],
      default: 'CASH_ON_DELIVERY',
    },
    specialInstructions: { type: String },
    status: {
      type: String,
      enum: Object.values(RECURRING_SCHEDULE_STATUSES),
      default: RECURRING_SCHEDULE_STATUSES.ACTIVE,
      index: true,
    },
    nextRunAt: { type: Date, index: true },
    lastGeneratedAt: { type: Date },
    lastGeneratedBookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
    processingLockUntil: { type: Date, index: true },
    lockOwner: { type: String },
    retryCount: { type: Number, default: 0 },
    lastError: { type: String },
    executionLogs: [
      {
        runAt: { type: Date, default: Date.now },
        status: { type: String, enum: ['SUCCESS', 'FAILED', 'SKIPPED'] },
        bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
        message: { type: String },
      },
    ],
  },
  { timestamps: true, collection: 'recurring_schedules' }
);

export const RecurringScheduleModel = mongoose.model<IRecurringSchedule>(
  'RecurringSchedule',
  recurringScheduleSchema
);
