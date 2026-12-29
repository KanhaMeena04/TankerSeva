import mongoose, { Schema, type Document } from 'mongoose';
import {
  COMMISSION_BILLING_MODELS,
  type CommissionBillingModel,
} from '@tankerseva/shared-constants';

export interface ICommercialPolicy extends Document {
  key: string;
  billingModel: CommissionBillingModel;
  defaultCommissionPercent: number;
  defaultFixedFeeMinor: number;
  driverOnTimeBonusEnabled: boolean;
  driverOnTimeBonusMinor: number;
  urgentDispatchEnabled: boolean;
  urgentDispatchFeeMinor: number;
  backhaulEnabled: boolean;
  backhaulRadiusKm: number;
  priorityEarlyAccessSeconds: number;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const commercialPolicySchema = new Schema<ICommercialPolicy>(
  {
    key: { type: String, required: true, unique: true, default: 'GLOBAL' },
    billingModel: {
      type: String,
      enum: Object.values(COMMISSION_BILLING_MODELS),
      default: COMMISSION_BILLING_MODELS.PERCENT_COMMISSION,
    },
    defaultCommissionPercent: { type: Number, default: 10, min: 0, max: 50 },
    defaultFixedFeeMinor: { type: Number, default: 0, min: 0 },
    driverOnTimeBonusEnabled: { type: Boolean, default: true },
    driverOnTimeBonusMinor: { type: Number, default: 2500, min: 0 },
    urgentDispatchEnabled: { type: Boolean, default: true },
    urgentDispatchFeeMinor: { type: Number, default: 15000, min: 0 },
    backhaulEnabled: { type: Boolean, default: true },
    backhaulRadiusKm: { type: Number, default: 3, min: 0.5, max: 25 },
    priorityEarlyAccessSeconds: { type: Number, default: 30, min: 0, max: 300 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'commercial_policies' }
);

export const CommercialPolicyModel = mongoose.model<ICommercialPolicy>(
  'CommercialPolicy',
  commercialPolicySchema
);
