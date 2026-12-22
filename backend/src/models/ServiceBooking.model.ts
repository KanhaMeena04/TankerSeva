import { Schema, model, type Document, type Types } from 'mongoose';

export interface ServiceBookingDocument extends Document {
  customerId: Types.ObjectId;
  providerId?: Types.ObjectId;
  categorySlug: string;
  subcategorySlug: string;
  serviceTitle: string;
  address: string;
  contactPhone: string;
  preferredDate: string;
  preferredSlot: string;
  notes?: string;
  serviceDetails: Record<string, unknown>;
  estimatedPriceMinor: number;
  status: 'PENDING' | 'ASSIGNED' | 'ACCEPTED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  createdAt: Date;
  updatedAt: Date;
}

const ServiceBookingSchema = new Schema<ServiceBookingDocument>(
  {
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    providerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    categorySlug: { type: String, required: true, index: true },
    subcategorySlug: { type: String, required: true },
    serviceTitle: { type: String, required: true },
    address: { type: String, required: true },
    contactPhone: { type: String, required: true },
    preferredDate: { type: String, required: true },
    preferredSlot: { type: String, required: true },
    notes: { type: String },
    serviceDetails: { type: Schema.Types.Mixed, default: {} },
    estimatedPriceMinor: { type: Number, required: true, min: 0, default: 0 },
    status: {
      type: String,
      enum: ['PENDING', 'ASSIGNED', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
      default: 'PENDING',
      index: true,
    },
  },
  { timestamps: true }
);

export const ServiceBookingModel = model<ServiceBookingDocument>(
  'ServiceBooking',
  ServiceBookingSchema
);
