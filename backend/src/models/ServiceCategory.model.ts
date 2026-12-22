import { Schema, model, type Document } from 'mongoose';

export interface ServiceSubcategoryItem {
  slug: string;
  title: string;
  description: string;
  startingPriceMinor: number;
  durationLabel?: string;
  bookingMode: 'INSTANT' | 'SCHEDULED' | 'ENQUIRY' | 'AMC';
  routeHint?: string;
  isActive: boolean;
}

export interface ServiceCategoryDocument extends Document {
  slug: string;
  name: string;
  description: string;
  icon: string;
  color: string;
  bg: string;
  displayOrder: number;
  isActive: boolean;
  subcategories: ServiceSubcategoryItem[];
  createdAt: Date;
  updatedAt: Date;
}

const ServiceSubcategorySchema = new Schema<ServiceSubcategoryItem>(
  {
    slug: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    startingPriceMinor: { type: Number, required: true, min: 0, default: 0 },
    durationLabel: { type: String, trim: true },
    bookingMode: {
      type: String,
      enum: ['INSTANT', 'SCHEDULED', 'ENQUIRY', 'AMC'],
      default: 'SCHEDULED',
    },
    routeHint: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const ServiceCategorySchema = new Schema<ServiceCategoryDocument>(
  {
    slug: { type: String, required: true, unique: true, trim: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    icon: { type: String, default: 'water-outline' },
    color: { type: String, default: '#0878C9' },
    bg: { type: String, default: '#E0F2FE' },
    displayOrder: { type: Number, default: 0, index: true },
    isActive: { type: Boolean, default: true, index: true },
    subcategories: { type: [ServiceSubcategorySchema], default: [] },
  },
  { timestamps: true }
);

export const ServiceCategoryModel = model<ServiceCategoryDocument>(
  'ServiceCategory',
  ServiceCategorySchema
);
