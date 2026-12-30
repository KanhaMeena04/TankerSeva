import mongoose, { Schema, type Document } from 'mongoose';
import {
  BOOKING_ITEM_STATUSES,
  COLLECTION_METHODS,
  ITEM_WATER_CATEGORIES,
  type BookingItemStatus,
  type CollectionMethod,
  type ItemWaterCategory,
} from '@tankerseva/shared-constants';

export interface IBookingItem extends Document {
  bookingId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  cityId: mongoose.Types.ObjectId;
  zoneId?: mongoose.Types.ObjectId;
  waterCategory: ItemWaterCategory;
  capacityLiters: number;
  variant: 'FULL' | 'HALF';
  status: BookingItemStatus;
  pricing: {
    basePriceMinor: number;
    deliveryChargeMinor?: number;
    distanceChargeMinor: number;
    peakSurchargeMinor: number;
    platformFeeMinor: number;
    otherChargesMinor: number;
    discountMinor: number;
    taxMinor: number;
    totalMinor: number;
    advancePercent: number;
    advanceAmountMinor: number;
    remainingAmountMinor: number;
    currency: string;
    pricingRuleId?: mongoose.Types.ObjectId;
  };
  assignedSupplierId?: mongoose.Types.ObjectId;
  assignedTankerId?: mongoose.Types.ObjectId;
  assignedDriverId?: mongoose.Types.ObjectId;
  supplierVisibleToCustomerAt?: Date;
  deliveryOtpHash?: string;
  deliveryOtpPlainForCustomer?: string;
  deliveryOtpExpiresAt?: Date;
  deliveryOtpAttempts: number;
  estimatedArrivalMinutes?: number;
  tripStartedAt?: Date;
  deliveredAt?: Date;
  completedAt?: Date;
  remainingPaymentStatus: 'PENDING' | 'PAID';
  remainingCollectionMethod?: CollectionMethod;
  commissionPercentApplied?: number;
  commissionMinor?: number;
  supplierNetEarningMinor?: number;
  zeroCommissionApplied: boolean;
  hiddenBySupplier?: boolean;
  subscriptionIdUsed?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const bookingItemSchema = new Schema<IBookingItem>(
  {
    bookingId: { type: Schema.Types.ObjectId, ref: 'Booking', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'ServiceZone' },
    waterCategory: {
      type: String,
      enum: Object.values(ITEM_WATER_CATEGORIES),
      default: ITEM_WATER_CATEGORIES.STANDARD,
    },
    capacityLiters: { type: Number, required: true },
    variant: {
      type: String,
      enum: ['FULL', 'HALF'],
      default: 'FULL',
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_ITEM_STATUSES),
      default: BOOKING_ITEM_STATUSES.PENDING_PAYMENT,
      index: true,
    },
    pricing: {
      basePriceMinor: { type: Number, required: true },
      deliveryChargeMinor: { type: Number, default: 0 },
      distanceChargeMinor: { type: Number, default: 0 },
      peakSurchargeMinor: { type: Number, default: 0 },
      platformFeeMinor: { type: Number, default: 0 },
      otherChargesMinor: { type: Number, default: 0 },
      discountMinor: { type: Number, default: 0 },
      taxMinor: { type: Number, default: 0 },
      totalMinor: { type: Number, required: true },
      advancePercent: { type: Number, required: true },
      advanceAmountMinor: { type: Number, required: true },
      remainingAmountMinor: { type: Number, required: true },
      currency: { type: String, default: 'INR' },
      pricingRuleId: { type: Schema.Types.ObjectId, ref: 'PricingRule' },
    },
    assignedSupplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', index: true },
    assignedTankerId: { type: Schema.Types.ObjectId, ref: 'Tanker', index: true },
    assignedDriverId: { type: Schema.Types.ObjectId, ref: 'Driver', index: true },
    supplierVisibleToCustomerAt: { type: Date },
    deliveryOtpHash: { type: String, select: false },
    deliveryOtpPlainForCustomer: { type: String, select: false },
    deliveryOtpExpiresAt: { type: Date },
    deliveryOtpAttempts: { type: Number, default: 0 },
    estimatedArrivalMinutes: { type: Number },
    tripStartedAt: { type: Date },
    deliveredAt: { type: Date },
    completedAt: { type: Date },
    remainingPaymentStatus: { type: String, enum: ['PENDING', 'PAID'], default: 'PENDING' },
    remainingCollectionMethod: { type: String, enum: Object.values(COLLECTION_METHODS) },
    commissionPercentApplied: { type: Number },
    commissionMinor: { type: Number },
    supplierNetEarningMinor: { type: Number },
    zeroCommissionApplied: { type: Boolean, default: false },
    hiddenBySupplier: { type: Boolean, default: false },
    subscriptionIdUsed: { type: Schema.Types.ObjectId, ref: 'SupplierSubscription' },
  },
  { timestamps: true, collection: 'booking_items' }
);

bookingItemSchema.index({ assignedSupplierId: 1, status: 1 });
bookingItemSchema.index({ assignedDriverId: 1, status: 1 });

export const BookingItemModel = mongoose.model<IBookingItem>('BookingItem', bookingItemSchema);
