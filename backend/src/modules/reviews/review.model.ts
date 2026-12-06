import mongoose, { Schema, type Document } from 'mongoose';

export interface IReview extends Document {
  bookingId: mongoose.Types.ObjectId;
  bookingItemId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  rating: number;
  comment?: string;
  createdAt: Date;
}

const reviewSchema = new Schema<IReview>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String },
  },
  { timestamps: true, collection: 'reviews' }
);

export const ReviewModel = mongoose.model<IReview>('Review', reviewSchema);
