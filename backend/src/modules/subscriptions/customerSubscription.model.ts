import mongoose, { Schema, type Document } from 'mongoose';
import {
  CUSTOMER_PLAN_TIERS,
  type CustomerPlanTier,
} from '@tankerseva/shared-constants';

export interface ICustomerSubscriptionPlan extends Document {
  name: string;
  code: string;
  tier: CustomerPlanTier;
  description?: string;
  priceMinor: number;
  durationDays: number;
  deliveryDiscountPercent: number;
  platformFeeDiscountPercent: number;
  priorityLevel: number;
  maxSavedAddresses: number;
  allowRecurringSchedules: boolean;
  benefits: string[];
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const customerSubscriptionPlanSchema = new Schema<ICustomerSubscriptionPlan>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    tier: {
      type: String,
      enum: Object.values(CUSTOMER_PLAN_TIERS),
      required: true,
      index: true,
    },
    description: { type: String },
    priceMinor: { type: Number, required: true, min: 0 },
    durationDays: { type: Number, required: true, min: 1 },
    deliveryDiscountPercent: { type: Number, default: 0, min: 0, max: 100 },
    platformFeeDiscountPercent: { type: Number, default: 0, min: 0, max: 100 },
    priorityLevel: { type: Number, default: 0, min: 0, max: 10 },
    maxSavedAddresses: { type: Number, default: 5, min: 1 },
    allowRecurringSchedules: { type: Boolean, default: false },
    benefits: [{ type: String }],
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'customer_subscription_plans' }
);

export const CustomerSubscriptionPlanModel = mongoose.model<ICustomerSubscriptionPlan>(
  'CustomerSubscriptionPlan',
  customerSubscriptionPlanSchema
);

export interface ICustomerSubscription extends Document {
  customerId: mongoose.Types.ObjectId;
  planId: mongoose.Types.ObjectId;
  planSnapshotName: string;
  tier: CustomerPlanTier;
  status: 'ACTIVE' | 'PAUSED' | 'CANCELLED' | 'EXPIRED';
  startsAt: Date;
  expiresAt: Date;
  deliveryDiscountPercent: number;
  platformFeeDiscountPercent: number;
  priorityLevel: number;
  allowRecurringSchedules: boolean;
  autoRenew: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const customerSubscriptionSchema = new Schema<ICustomerSubscription>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    planId: { type: Schema.Types.ObjectId, ref: 'CustomerSubscriptionPlan', required: true },
    planSnapshotName: { type: String, required: true },
    tier: { type: String, enum: Object.values(CUSTOMER_PLAN_TIERS), required: true },
    status: {
      type: String,
      enum: ['ACTIVE', 'PAUSED', 'CANCELLED', 'EXPIRED'],
      default: 'ACTIVE',
      index: true,
    },
    startsAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    deliveryDiscountPercent: { type: Number, default: 0 },
    platformFeeDiscountPercent: { type: Number, default: 0 },
    priorityLevel: { type: Number, default: 0 },
    allowRecurringSchedules: { type: Boolean, default: false },
    autoRenew: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'customer_subscriptions' }
);

export const CustomerSubscriptionModel = mongoose.model<ICustomerSubscription>(
  'CustomerSubscription',
  customerSubscriptionSchema
);
