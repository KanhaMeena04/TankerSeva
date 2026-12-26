import mongoose, { Schema, type Document } from 'mongoose';

export interface ICustomerReview extends Document {
  bookingItemId: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  supplierId?: mongoose.Types.ObjectId;
  customerId?: mongoose.Types.ObjectId;
  createdByUserId: mongoose.Types.ObjectId;
  rating: number;
  comment?: string;
  createdAt: Date;
  updatedAt: Date;
}

const customerReviewSchema = new Schema<ICustomerReview>(
  {
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, maxlength: 500 },
  },
  { timestamps: true, collection: 'customer_reviews' }
);

customerReviewSchema.index({ bookingItemId: 1, createdByUserId: 1 }, { unique: true });

export const CustomerReviewModel = mongoose.model<ICustomerReview>(
  'CustomerReview',
  customerReviewSchema
);
