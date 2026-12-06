import mongoose, { Schema, type Document } from 'mongoose';
import {
  PAYMENT_PROVIDERS,
  PAYMENT_PURPOSES,
  PAYMENT_STATUSES,
  type PaymentProvider,
  type PaymentPurpose,
  type PaymentStatus,
} from '@tankerseva/shared-constants';

export interface IPaymentTransaction extends Document {
  bookingId?: mongoose.Types.ObjectId;
  bookingItemId?: mongoose.Types.ObjectId;
  subscriptionId?: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  provider: PaymentProvider;
  purpose: PaymentPurpose;
  status: PaymentStatus;
  amountMinor: number;
  currency: string;
  gatewayOrderId?: string;
  gatewayPaymentId?: string;
  gatewaySignature?: string;
  webhookEventId?: string;
  idempotencyKey: string;
  metadata?: Record<string, unknown>;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentTransactionSchema = new Schema<IPaymentTransaction>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', index: true },
    subscriptionId: { type: Schema.Types.ObjectId, ref: 'SupplierSubscription', index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    provider: { type: String, enum: Object.values(PAYMENT_PROVIDERS), required: true },
    purpose: { type: String, enum: Object.values(PAYMENT_PURPOSES), required: true },
    status: {
      type: String,
      enum: Object.values(PAYMENT_STATUSES),
      default: PAYMENT_STATUSES.CREATED,
      index: true,
    },
    amountMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    gatewayOrderId: { type: String, index: true },
    gatewayPaymentId: { type: String, sparse: true, unique: true },
    gatewaySignature: { type: String },
    webhookEventId: { type: String, sparse: true, unique: true },
    idempotencyKey: { type: String, required: true, unique: true },
    metadata: { type: Schema.Types.Mixed },
    verifiedAt: { type: Date },
  },
  { timestamps: true, collection: 'payment_transactions' }
);

export const PaymentTransactionModel = mongoose.model<IPaymentTransaction>(
  'PaymentTransaction',
  paymentTransactionSchema
);
