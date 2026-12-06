import mongoose, { Schema, type Document } from 'mongoose';

export interface IWalletAccount extends Document {
  supplierId: mongoose.Types.ObjectId;
  pendingBalanceMinor: number;
  availableBalanceMinor: number;
  onHoldBalanceMinor: number;
  settledTotalMinor: number;
  directCashPendingReconciliationMinor: number;
  currency: string;
  createdAt: Date;
  updatedAt: Date;
}

const walletAccountSchema = new Schema<IWalletAccount>(
  {
    supplierId: {
      type: Schema.Types.ObjectId,
      ref: 'SupplierProfile',
      required: true,
      unique: true,
    },
    pendingBalanceMinor: { type: Number, default: 0 },
    availableBalanceMinor: { type: Number, default: 0 },
    onHoldBalanceMinor: { type: Number, default: 0 },
    settledTotalMinor: { type: Number, default: 0 },
    directCashPendingReconciliationMinor: { type: Number, default: 0 },
    currency: { type: String, default: 'INR' },
  },
  { timestamps: true, collection: 'wallet_accounts' }
);

export const WalletAccountModel = mongoose.model<IWalletAccount>(
  'WalletAccount',
  walletAccountSchema
);
