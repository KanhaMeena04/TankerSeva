import mongoose, { Schema, type Document } from 'mongoose';

export interface IBookingStatusLog extends Document {
  bookingId: mongoose.Types.ObjectId;
  bookingItemId?: mongoose.Types.ObjectId;
  fromStatus?: string;
  toStatus: string;
  actorUserId?: mongoose.Types.ObjectId;
  actorRole?: string;
  notes?: string;
  createdAt: Date;
}

const bookingStatusLogSchema = new Schema<IBookingStatusLog>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', index: true },
    fromStatus: { type: String },
    toStatus: { type: String, required: true },
    actorUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorRole: { type: String },
    notes: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'booking_status_logs' }
);

export const BookingStatusLogModel = mongoose.model<IBookingStatusLog>(
  'BookingStatusLog',
  bookingStatusLogSchema
);
