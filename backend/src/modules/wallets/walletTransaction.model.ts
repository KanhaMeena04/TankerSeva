import mongoose, { Schema, type Document } from 'mongoose';
import {
  WALLET_TRANSACTION_TYPES,
  type WalletTransactionType,
} from '@tankerseva/shared-constants';

export interface IWalletTransaction extends Document {
  walletId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  bookingId?: mongoose.Types.ObjectId;
  bookingItemId?: mongoose.Types.ObjectId;
  settlementId?: mongoose.Types.ObjectId;
  transactionType: WalletTransactionType;
  direction: 'CREDIT' | 'DEBIT';
  bucket: 'PENDING' | 'AVAILABLE' | 'ON_HOLD' | 'SETTLED';
  amountMinor: number;
  referenceId: string;
  description: string;
  settlementStatus: 'N/A' | 'PENDING' | 'SETTLED';
  createdByUserId?: mongoose.Types.ObjectId;
  createdAt: Date;
}

const walletTransactionSchema = new Schema<IWalletTransaction>(
  {
    walletId: { type: Schema.Types.ObjectId, ref: 'WalletAccount', required: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', index: true },
    bookingItemId: { type: Schema.Types.ObjectId, ref: 'BookingItem', index: true },
    settlementId: { type: Schema.Types.ObjectId, ref: 'Settlement', index: true },
    transactionType: {
      type: String,
      enum: Object.values(WALLET_TRANSACTION_TYPES),
      required: true,
    },
    direction: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
    bucket: { type: String, enum: ['PENDING', 'AVAILABLE', 'ON_HOLD', 'SETTLED'], required: true },
    amountMinor: { type: Number, required: true, min: 0 },
    referenceId: { type: String, required: true, unique: true },
    description: { type: String, required: true },
    settlementStatus: { type: String, enum: ['N/A', 'PENDING', 'SETTLED'], default: 'N/A' },
    createdByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: { createdAt: true, updatedAt: false }, collection: 'wallet_transactions' }
);

export const WalletTransactionModel = mongoose.model<IWalletTransaction>(
  'WalletTransaction',
  walletTransactionSchema
);
