import mongoose, { Schema, type Document } from 'mongoose';

export interface ICoupon extends Document {
  code: string;
  title: string;
  description?: string;
  discountType: 'PERCENT' | 'FLAT_MINOR';
  discountValue: number;
  maxDiscountMinor?: number;
  minOrderMinor: number;
  cityIds: mongoose.Types.ObjectId[];
  usageLimit: number;
  usedCount: number;
  validFrom: Date;
  validUntil: Date;
  isActive: boolean;
}

const couponSchema = new Schema<ICoupon>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    title: { type: String, required: true },
    description: { type: String },
    discountType: { type: String, enum: ['PERCENT', 'FLAT_MINOR'], required: true },
    discountValue: { type: Number, required: true, min: 0 },
    maxDiscountMinor: { type: Number, min: 0 },
    minOrderMinor: { type: Number, default: 0 },
    cityIds: [{ type: Schema.Types.ObjectId, ref: 'City' }],
    usageLimit: { type: Number, default: 1000 },
    usedCount: { type: Number, default: 0 },
    validFrom: { type: Date, required: true },
    validUntil: { type: Date, required: true },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'coupons' }
);

export const CouponModel = mongoose.model<ICoupon>('Coupon', couponSchema);
