import mongoose, { Schema, type Document } from 'mongoose';
import { ITEM_WATER_CATEGORIES, type ItemWaterCategory } from '@tankerseva/shared-constants';

export interface ICity extends Document {
  name: string;
  code: string;
  state: string;
  country: string;
  isActive: boolean;
  center: {
    type: 'Point';
    coordinates: [number, number];
  };
  defaultDeliveryRadiusKm: number;
  instantAdvancePercent?: number;
  scheduledAdvancePercent?: number;
  supplierCommissionPercent?: number;
  platformFeePercent?: number;
  taxPercent?: number;
  platformFeeEnabled: boolean;
  gstEnabled: boolean;
  distanceChargeEnabled: boolean;
  quickBidPlatformFeeEnabled: boolean;
  quickBidDistanceChargeEnabled: boolean;
  enabledWaterCategories: ItemWaterCategory[];
  enabledCapacitiesLiters: number[];
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const citySchema = new Schema<ICity>(
  {
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    state: { type: String, required: true, trim: true },
    country: { type: String, required: true, default: 'India' },
    isActive: { type: Boolean, default: true, index: true },
    center: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: { type: [Number], required: true },
    },
    defaultDeliveryRadiusKm: { type: Number, default: 25 },
    instantAdvancePercent: { type: Number, min: 0, max: 100 },
    scheduledAdvancePercent: { type: Number, min: 0, max: 100 },
    supplierCommissionPercent: { type: Number, min: 0, max: 50 },
    platformFeePercent: { type: Number, min: 0, max: 30 },
    taxPercent: { type: Number, min: 0, max: 30 },
    platformFeeEnabled: { type: Boolean, default: true },
    gstEnabled: { type: Boolean, default: true },
    distanceChargeEnabled: { type: Boolean, default: true },
    quickBidPlatformFeeEnabled: { type: Boolean, default: false },
    quickBidDistanceChargeEnabled: { type: Boolean, default: false },
    enabledWaterCategories: {
      type: [String],
      enum: Object.values(ITEM_WATER_CATEGORIES),
      default: ['STANDARD'],
    },
    enabledCapacitiesLiters: {
      type: [Number],
      default: [3000, 6000, 10000],
    },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'cities' }
);

citySchema.index({ center: '2dsphere' });

export const CityModel = mongoose.model<ICity>('City', citySchema);
