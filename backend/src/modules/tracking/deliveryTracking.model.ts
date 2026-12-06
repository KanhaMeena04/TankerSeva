import mongoose, { Schema, type Document } from 'mongoose';

export interface IDeliveryTracking extends Document {
  bookingId: mongoose.Types.ObjectId;
  bookingItemId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  driverId?: mongoose.Types.ObjectId;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  heading?: number;
  speedKmh?: number;
  etaMinutes?: number;
  recordedAt: Date;
}

const deliveryTrackingSchema = new Schema<IDeliveryTracking>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true },
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver' },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: { type: [Number], required: true },
    },
    heading: { type: Number },
    speedKmh: { type: Number },
    etaMinutes: { type: Number },
    recordedAt: { type: Date, default: Date.now },
  },
  { collection: 'delivery_tracking' }
);

deliveryTrackingSchema.index({ bookingItemId: 1, recordedAt: -1 });
deliveryTrackingSchema.index({ location: '2dsphere' });
// Retention TTL: 90 days
deliveryTrackingSchema.index({ recordedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export const DeliveryTrackingModel = mongoose.model<IDeliveryTracking>(
  'DeliveryTracking',
  deliveryTrackingSchema
);
