import mongoose, { Schema, type Document } from 'mongoose';
import { COLLECTION_METHODS, type CollectionMethod } from '@tankerseva/shared-constants';

export interface ICashCollection extends Document {
  bookingId: mongoose.Types.ObjectId;
  bookingItemId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  collectedByUserId: mongoose.Types.ObjectId;
  method: CollectionMethod;
  amountMinor: number;
  upiReference?: string;
  notes?: string;
  reconciliationStatus: 'PENDING' | 'RECONCILED' | 'DISPUTED';
  reconciledAt?: Date;
  createdAt: Date;
}

const cashCollectionSchema = new Schema<ICashCollection>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', required: true, unique: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    collectedByUserId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    method: {
      type: String,
      enum: [COLLECTION_METHODS.DIRECT_CASH, COLLECTION_METHODS.DIRECT_UPI],
      required: true,
    },
    amountMinor: { type: Number, required: true, min: 0 },
    upiReference: { type: String },
    notes: { type: String },
    reconciliationStatus: {
      type: String,
      enum: ['PENDING', 'RECONCILED', 'DISPUTED'],
      default: 'PENDING',
      index: true,
    },
    reconciledAt: { type: Date },
  },
  { timestamps: true, collection: 'cash_collections' }
);

export const CashCollectionModel = mongoose.model<ICashCollection>(
  'CashCollection',
  cashCollectionSchema
);
