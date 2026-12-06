import mongoose, { Schema, type Document } from 'mongoose';

export interface ISupplierSubscription extends Document {
  supplierId: mongoose.Types.ObjectId;
  planId: mongoose.Types.ObjectId;
  planSnapshotName: string;
  status: 'ACTIVE' | 'EXPIRED' | 'GRACE_PERIOD' | 'CANCELLED' | 'PENDING_PAYMENT';
  startsAt: Date;
  expiresAt: Date;
  graceEndsAt: Date;
  zeroCommissionQuotaTotal: number;
  zeroCommissionQuotaUsed: number;
  commissionPercent: number;
  priorityBoost: number;
  eligibleTankerCapacities: number[];
  autoRenew: boolean;
  paymentTransactionId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const supplierSubscriptionSchema = new Schema<ISupplierSubscription>(
  {
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    planId: { type: Schema.Types.ObjectId, ref: 'SubscriptionPlan', required: true },
    planSnapshotName: { type: String, required: true },
    status: {
      type: String,
      enum: ['ACTIVE', 'EXPIRED', 'GRACE_PERIOD', 'CANCELLED', 'PENDING_PAYMENT'],
      default: 'ACTIVE',
      index: true,
    },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, index: true },
    graceEndsAt: { type: Date, required: true },
    zeroCommissionQuotaTotal: { type: Number, default: 0 },
    zeroCommissionQuotaUsed: { type: Number, default: 0 },
    commissionPercent: { type: Number, required: true },
    priorityBoost: { type: Number, default: 0 },
    eligibleTankerCapacities: [{ type: Number }],
    autoRenew: { type: Boolean, default: false },
    paymentTransactionId: { type: Schema.Types.ObjectId, ref: 'PaymentTransaction' },
  },
  { timestamps: true, collection: 'supplier_subscriptions' }
);

export const SupplierSubscriptionModel = mongoose.model<ISupplierSubscription>(
  'SupplierSubscription',
  supplierSubscriptionSchema
);
