import mongoose, { Schema, type Document } from 'mongoose';

export interface IServiceZone extends Document {
  cityId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  state?: string;
  district?: string;
  village?: string;
  pincode?: string;
  baseFeeMinor?: number;
  minOrderMinor?: number;
  peakSurgeMinor?: number;
  isActive: boolean;
  center: {
    type: 'Point';
    coordinates: [number, number];
  };
  geofencePolygon?: {
    type: 'Polygon';
    coordinates: number[][][];
  };
  radiusKm: number;
  maxBookingsPerSlot: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const serviceZoneSchema = new Schema<IServiceZone>(
  {
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    name: { type: String, required: true, trim: true },
    code: { type: String, required: true, uppercase: true, trim: true },
    state: { type: String, trim: true },
    district: { type: String, trim: true },
    village: { type: String, trim: true },
    pincode: { type: String, trim: true },
    baseFeeMinor: { type: Number, default: 0, min: 0 },
    minOrderMinor: { type: Number, default: 0, min: 0 },
    peakSurgeMinor: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true, index: true },
    center: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: { type: [Number], required: true },
    },
    geofencePolygon: {
      type: { type: String, enum: ['Polygon'] },
      coordinates: { type: [[[Number]]] },
    },
    radiusKm: { type: Number, default: 10 },
    maxBookingsPerSlot: { type: Number, default: 50 },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'service_zones' }
);

serviceZoneSchema.index({ cityId: 1, code: 1 }, { unique: true });
serviceZoneSchema.index({ center: '2dsphere' });

export const ServiceZoneModel = mongoose.model<IServiceZone>('ServiceZone', serviceZoneSchema);
