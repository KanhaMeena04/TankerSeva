import mongoose, { Schema, type Document } from 'mongoose';

export interface IRefund extends Document {
  bookingId: mongoose.Types.ObjectId;
  bookingItemId?: mongoose.Types.ObjectId;
  paymentTransactionId: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  amountMinor: number;
  reason: string;
  status: 'PENDING' | 'PROCESSED' | 'FAILED';
  gatewayRefundId?: string;
  idempotencyKey: string;
  processedByUserId?: mongoose.Types.ObjectId;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const refundSchema = new Schema<IRefund>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem' },
    paymentTransactionId: {
      type: Schema.Types.ObjectId,
      ref: 'PaymentTransaction',
      required: true,
      index: true,
    },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    amountMinor: { type: Number, required: true, min: 1 },
    reason: { type: String, required: true },
    status: { type: String, enum: ['PENDING', 'PROCESSED', 'FAILED'], default: 'PENDING' },
    gatewayRefundId: { type: String },
    idempotencyKey: { type: String, required: true, unique: true },
    processedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    processedAt: { type: Date },
  },
  { timestamps: true, collection: 'refunds' }
);

export const RefundModel = mongoose.model<IRefund>('Refund', refundSchema);
