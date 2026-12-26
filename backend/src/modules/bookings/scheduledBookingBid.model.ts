import mongoose, { Schema, type Document } from 'mongoose';

export type ScheduledBidStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

export interface IScheduledBookingBid extends Document {
  bookingId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  cityId: mongoose.Types.ObjectId;
  proposedRateMinor: number;
  tankerCount: number;
  tankerAvailability?: string;
  deliveryCommitment?: string;
  notes?: string;
  status: ScheduledBidStatus;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const scheduledBookingBidSchema = new Schema<IScheduledBookingBid>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    supplierId: {
      type: Schema.Types.ObjectId,
      ref: 'SupplierProfile',
      required: true,
      index: true,
    },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    proposedRateMinor: { type: Number, required: true, min: 100 },
    tankerCount: { type: Number, default: 1, min: 1 },
    tankerAvailability: { type: String, trim: true },
    deliveryCommitment: { type: String, trim: true },
    notes: { type: String, trim: true },
    status: {
      type: String,
      enum: ['PENDING', 'APPROVED', 'REJECTED'],
      default: 'PENDING',
      index: true,
    },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
  },
  { timestamps: true, collection: 'scheduled_booking_bids' }
);

scheduledBookingBidSchema.index({ bookingId: 1, supplierId: 1 }, { unique: true });

export const ScheduledBookingBidModel = mongoose.model<IScheduledBookingBid>(
  'ScheduledBookingBid',
  scheduledBookingBidSchema
);
