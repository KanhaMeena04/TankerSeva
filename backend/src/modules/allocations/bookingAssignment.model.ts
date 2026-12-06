import mongoose, { Schema, type Document } from 'mongoose';
import { ASSIGNMENT_STATUSES, type AssignmentStatus } from '@tankerseva/shared-constants';

export interface IBookingAssignment extends Document {
  bookingId: mongoose.Types.ObjectId;
  bookingItemId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  tankerId?: mongoose.Types.ObjectId;
  driverId?: mongoose.Types.ObjectId;
  mode: 'AUTOMATIC' | 'MANUAL';
  status: AssignmentStatus;
  offeredAt: Date;
  expiresAt?: Date;
  respondedAt?: Date;
  rejectionReason?: string;
  score: number;
  assignedByAdminId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const bookingAssignmentSchema = new Schema<IBookingAssignment>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    tankerId: { type: Schema.Types.ObjectId, ref: 'Tanker' },
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver' },
    mode: { type: String, enum: ['AUTOMATIC', 'MANUAL'], required: true },
    status: {
      type: String,
      enum: Object.values(ASSIGNMENT_STATUSES),
      default: ASSIGNMENT_STATUSES.OFFERED,
      index: true,
    },
    offeredAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, index: true },
    respondedAt: { type: Date },
    rejectionReason: { type: String },
    score: { type: Number, default: 0 },
    assignedByAdminId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'booking_assignments' }
);

bookingAssignmentSchema.index({ bookingItemId: 1, supplierId: 1, status: 1 });

export const BookingAssignmentModel = mongoose.model<IBookingAssignment>(
  'BookingAssignment',
  bookingAssignmentSchema
);
