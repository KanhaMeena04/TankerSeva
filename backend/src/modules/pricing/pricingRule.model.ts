import mongoose, { Schema, type Document } from 'mongoose';
import { ITEM_WATER_CATEGORIES, type ItemWaterCategory } from '@tankerseva/shared-constants';

export interface IPricingRule extends Document {
  cityId: mongoose.Types.ObjectId;
  zoneId?: mongoose.Types.ObjectId;
  waterCategory: ItemWaterCategory;
  capacityLiters: number;
  basePriceMinor: number;
  perKmChargeMinor: number;
  freeDistanceKm: number;
  platformFeeMinor: number;
  otherChargesMinor: number;
  peakMultiplier: number;
  effectiveFrom: Date;
  effectiveTo?: Date;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const pricingRuleSchema = new Schema<IPricingRule>(
  {
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'ServiceZone', index: true },
    waterCategory: {
      type: String,
      enum: Object.values(ITEM_WATER_CATEGORIES),
      required: true,
    },
    capacityLiters: { type: Number, required: true },
    basePriceMinor: { type: Number, required: true, min: 0 },
    perKmChargeMinor: { type: Number, default: 0, min: 0 },
    freeDistanceKm: { type: Number, default: 5, min: 0 },
    platformFeeMinor: { type: Number, default: 0, min: 0 },
    otherChargesMinor: { type: Number, default: 0, min: 0 },
    peakMultiplier: { type: Number, default: 1, min: 1 },
    effectiveFrom: { type: Date, required: true },
    effectiveTo: { type: Date },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'pricing_rules' }
);

pricingRuleSchema.index({ cityId: 1, zoneId: 1, waterCategory: 1, capacityLiters: 1, isActive: 1 });

export const PricingRuleModel = mongoose.model<IPricingRule>('PricingRule', pricingRuleSchema);
