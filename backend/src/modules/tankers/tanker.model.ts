import mongoose, { Schema, type Document } from 'mongoose';
import {
  ITEM_WATER_CATEGORIES,
  TANKER_STATUSES,
  type ItemWaterCategory,
  type TankerStatus,
} from '@tankerseva/shared-constants';

export interface ITanker extends Document {
  supplierId: mongoose.Types.ObjectId;
  cityId: mongoose.Types.ObjectId;
  vehicleNumber: string;
  vehicleCategory: string;
  capacityLiters: number;
  supportsHalfTanker: boolean;
  dailyAvailability: boolean;
  availableTimeSlots: string[];
  waterEligibility: ItemWaterCategory[];
  waterSourceType?: 'RO_PURIFIED' | 'BOREWELL' | 'MUNICIPAL' | 'FILTERED';
  tdsLevelPpm?: number;
  tdsCertificateUrl?: string;
  rcNumber?: string;
  insuranceExpiryAt?: Date;
  fitnessExpiryAt?: Date;
  permitExpiryAt?: Date;
  photoKeys: string[];
  documentsVerified: boolean;
  status: TankerStatus;
  assignedDriverId?: mongoose.Types.ObjectId;
  currentBookingItemId?: mongoose.Types.ObjectId;
  currentLocation?: {
    type: 'Point';
    coordinates: [number, number];
  };
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const tankerSchema = new Schema<ITanker>(
  {
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    vehicleNumber: { type: String, required: true, unique: true, uppercase: true, trim: true },
    vehicleCategory: { type: String, default: 'WATER_TANKER' },
    capacityLiters: { type: Number, required: true, index: true },
    supportsHalfTanker: { type: Boolean, default: false },
    dailyAvailability: { type: Boolean, default: true },
    availableTimeSlots: {
      type: [String],
      default: ['06:00-10:00', '10:00-14:00', '14:00-18:00', '18:00-22:00'],
    },
    waterEligibility: {
      type: [String],
      enum: Object.values(ITEM_WATER_CATEGORIES),
      default: [ITEM_WATER_CATEGORIES.STANDARD],
    },
    waterSourceType: {
      type: String,
      enum: ['RO_PURIFIED', 'BOREWELL', 'MUNICIPAL', 'FILTERED'],
      default: 'FILTERED',
    },
    tdsLevelPpm: { type: Number, min: 0, max: 5000 },
    tdsCertificateUrl: { type: String },
    rcNumber: { type: String },
    insuranceExpiryAt: { type: Date },
    fitnessExpiryAt: { type: Date },
    permitExpiryAt: { type: Date },
    photoKeys: [{ type: String }],
    documentsVerified: { type: Boolean, default: true },
    status: {
      type: String,
      enum: Object.values(TANKER_STATUSES),
      default: TANKER_STATUSES.AVAILABLE,
      index: true,
    },
    assignedDriverId: { type: Schema.Types.ObjectId, ref: 'Driver' },
    currentBookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem' },
    currentLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number] },
    },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'tankers' }
);

tankerSchema.index({ supplierId: 1, status: 1, capacityLiters: 1 });

export const TankerModel = mongoose.model<ITanker>('Tanker', tankerSchema);
