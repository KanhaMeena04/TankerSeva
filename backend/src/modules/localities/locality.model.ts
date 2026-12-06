import mongoose, { Schema, type Document } from 'mongoose';

export interface ILocality extends Document {
  cityId: mongoose.Types.ObjectId;
  zoneId: mongoose.Types.ObjectId;
  name: string;
  pincode?: string;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const localitySchema = new Schema<ILocality>(
  {
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'ServiceZone', required: true, index: true },
    name: { type: String, required: true, trim: true },
    pincode: { type: String, trim: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: { type: [Number], required: true },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'localities' }
);

localitySchema.index({ cityId: 1, name: 1 }, { unique: true });
localitySchema.index({ location: '2dsphere' });

export const LocalityModel = mongoose.model<ILocality>('Locality', localitySchema);
