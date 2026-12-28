import mongoose, { Schema, type Document } from 'mongoose';

export interface ICmsContent extends Document {
  type: 'BANNER' | 'FAQ' | 'POLICY' | 'HOMEPAGE_SECTION';
  slug: string;
  title: string;
  subtitle?: string;
  body: string;
  imageUrl?: string;
  targetPlatform?: 'BOTH' | 'CUSTOMER_APP' | 'CUSTOMER_WEB';
  cityIds: mongoose.Types.ObjectId[];
  language: 'en' | 'hi';
  sortOrder: number;
  isActive: boolean;
}

const cmsContentSchema = new Schema<ICmsContent>(
  {
    type: {
      type: String,
      enum: ['BANNER', 'FAQ', 'POLICY', 'HOMEPAGE_SECTION'],
      required: true,
      index: true,
    },
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    subtitle: { type: String },
    body: { type: String, required: true },
    imageUrl: { type: String },
    targetPlatform: { type: String, enum: ['BOTH', 'CUSTOMER_APP', 'CUSTOMER_WEB'], default: 'BOTH' },
    cityIds: [{ type: Schema.Types.ObjectId, ref: 'City' }],
    language: { type: String, enum: ['en', 'hi'], default: 'en' },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true, index: true },
  },
  { timestamps: true, collection: 'cms_contents' }
);

export const CmsContentModel = mongoose.model<ICmsContent>('CmsContent', cmsContentSchema);
