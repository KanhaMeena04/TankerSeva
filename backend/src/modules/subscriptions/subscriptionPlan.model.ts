import mongoose, { Schema, type Document } from 'mongoose';
import {
  SUBSCRIPTION_DURATIONS,
  type SubscriptionDuration,
} from '@tankerseva/shared-constants';

export interface ISubscriptionPlan extends Document {
  name: string;
  code: string;
  description?: string;
  priceMinor: number;
  duration: SubscriptionDuration;
  durationDays: number;
  commissionPercent: number;
  monthlyBookingQuota: number;
  zeroCommissionQuota: number;
  priorityBoost: number;
  cityIds: mongoose.Types.ObjectId[];
  eligibleTankerCapacities: number[];
  gracePeriodDays: number;
  autoRenewSupported: boolean;
  consumeQuotaOnCompletedOnly: boolean;
  benefits: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const subscriptionPlanSchema = new Schema<ISubscriptionPlan>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    description: { type: String },
    priceMinor: { type: Number, required: true, min: 0 },
    duration: { type: String, enum: Object.values(SUBSCRIPTION_DURATIONS), required: true },
    durationDays: { type: Number, required: true, min: 1 },
    commissionPercent: { type: Number, required: true, min: 0, max: 50 },
    monthlyBookingQuota: { type: Number, default: 0, min: 0 },
    zeroCommissionQuota: { type: Number, default: 0, min: 0 },
    priorityBoost: { type: Number, default: 0, min: 0 },
    cityIds: [{ type: Schema.Types.ObjectId, ref: 'City' }],
    eligibleTankerCapacities: [{ type: Number }],
    gracePeriodDays: { type: Number, default: 3 },
    autoRenewSupported: { type: Boolean, default: true },
    consumeQuotaOnCompletedOnly: { type: Boolean, default: true },
    benefits: [{ type: String }],
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'subscription_plans' }
);

export const SubscriptionPlanModel = mongoose.model<ISubscriptionPlan>(
  'SubscriptionPlan',
  subscriptionPlanSchema
);
