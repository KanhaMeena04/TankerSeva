import mongoose, { Schema, type Document } from 'mongoose';

export type CustomerWalletTxnType = 'CREDIT' | 'DEBIT';
export type CustomerWalletTxnCategory =
  | 'REFERRAL_BONUS'
  | 'REFERRAL_WELCOME'
  | 'BOOKING_USAGE'
  | 'ADMIN_ADJUSTMENT';

export interface ICustomerWalletTxn extends Document {
  userId: mongoose.Types.ObjectId;
  type: CustomerWalletTxnType;
  category: CustomerWalletTxnCategory;
  amountMinor: number;
  balanceAfterMinor: number;
  description: string;
  bookingId?: mongoose.Types.ObjectId;
  adminUserId?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const customerWalletTxnSchema = new Schema<ICustomerWalletTxn>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['CREDIT', 'DEBIT'], required: true },
    category: {
      type: String,
      enum: ['REFERRAL_BONUS', 'REFERRAL_WELCOME', 'BOOKING_USAGE', 'ADMIN_ADJUSTMENT'],
      required: true,
    },
    amountMinor: { type: Number, required: true, min: 1 },
    balanceAfterMinor: { type: Number, required: true, min: 0 },
    description: { type: String, required: true, trim: true },
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking' },
    adminUserId: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'customer_wallet_transactions' }
);

export const CustomerWalletTxnModel = mongoose.model<ICustomerWalletTxn>(
  'CustomerWalletTxn',
  customerWalletTxnSchema
);
