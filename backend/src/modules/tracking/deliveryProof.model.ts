import mongoose, { Schema, type Document } from 'mongoose';

export interface IDeliveryProof extends Document {
  bookingId: mongoose.Types.ObjectId;
  bookingItemId: mongoose.Types.ObjectId;
  verifiedByUserId: mongoose.Types.ObjectId;
  verifiedByRole: string;
  otpVerifiedAt: Date;
  location: {
    type: 'Point';
    coordinates: [number, number];
  };
  photoFileKey?: string;
  notes?: string;
}

const deliveryProofSchema = new Schema<IDeliveryProof>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', required: true, unique: true },
    verifiedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    verifiedByRole: { type: String, required: true },
    otpVerifiedAt: { type: Date, default: Date.now },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: { type: [Number], required: true },
    },
    photoFileKey: { type: String },
    notes: { type: String },
  },
  { timestamps: true, collection: 'delivery_proofs' }
);

export const DeliveryProofModel = mongoose.model<IDeliveryProof>(
  'DeliveryProof',
  deliveryProofSchema
);
