import mongoose, { Schema, type Document } from 'mongoose';
import { SETTLEMENT_STATUSES, type SettlementStatus } from '@tankerseva/shared-constants';

export interface ISettlement extends Document {
  batchCode: string;
  supplierId: mongoose.Types.ObjectId;
  periodStart: Date;
  periodEnd: Date;
  bookingItemIds: mongoose.Types.ObjectId[];
  grossBookingMinor: number;
  commissionMinor: number;
  premiumExemptionMinor: number;
  directCollectionOffsetMinor: number;
  refundAdjustmentMinor: number;
  netPayableMinor: number;
  status: SettlementStatus;
  payoutReference?: string;
  failureReason?: string;
  processedByUserId?: mongoose.Types.ObjectId;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const settlementSchema = new Schema<ISettlement>(
  {
    batchCode: { type: String, required: true, unique: true, index: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    periodStart: { type: Date, required: true },
    periodEnd: { type: Date, required: true },
    bookingItemIds: [{ type: Schema.Types.ObjectId, ref: 'BookingItem' }],
    grossBookingMinor: { type: Number, required: true },
    commissionMinor: { type: Number, required: true },
    premiumExemptionMinor: { type: Number, default: 0 },
    directCollectionOffsetMinor: { type: Number, default: 0 },
    refundAdjustmentMinor: { type: Number, default: 0 },
    netPayableMinor: { type: Number, required: true },
    status: {
      type: String,
      enum: Object.values(SETTLEMENT_STATUSES),
      default: SETTLEMENT_STATUSES.PENDING,
      index: true,
    },
    payoutReference: { type: String },
    failureReason: { type: String },
    processedByUserId: { type: Schema.Types.ObjectId, ref: 'User' },
    processedAt: { type: Date },
  },
  { timestamps: true, collection: 'settlements' }
);

export const SettlementModel = mongoose.model<ISettlement>('Settlement', settlementSchema);
