import mongoose, { Schema, type Document } from 'mongoose';

export interface ISubscriptionUsage extends Document {
  supplierSubscriptionId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  bookingId: mongoose.Types.ObjectId;
  bookingItemId: mongoose.Types.ObjectId;
  quotaUnitsConsumed: number;
  commissionSavedMinor: number;
  consumedAt: Date;
}

const subscriptionUsageSchema = new Schema<ISubscriptionUsage>(
  {
    supplierSubscriptionId: {
      type: Schema.Types.ObjectId,
      ref: 'SupplierSubscription',
      required: true,
      index: true,
    },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', required: true, unique: true },
    quotaUnitsConsumed: { type: Number, default: 1 },
    commissionSavedMinor: { type: Number, default: 0 },
    consumedAt: { type: Date, default: Date.now },
  },
  { timestamps: true, collection: 'subscription_usage' }
);

export const SubscriptionUsageModel = mongoose.model<ISubscriptionUsage>(
  'SubscriptionUsage',
  subscriptionUsageSchema
);
