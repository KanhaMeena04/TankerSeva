import mongoose, { Schema, type Document } from 'mongoose';
import {
  BOOKING_STATUSES,
  BOOKING_TYPES,
  WATER_CATEGORIES,
  type BookingStatus,
  type BookingType,
  type WaterCategory,
} from '@tankerseva/shared-constants';

export interface IBooking extends Document {
  bookingCode: string;
  customerId: mongoose.Types.ObjectId;
  cityId: mongoose.Types.ObjectId;
  zoneId?: mongoose.Types.ObjectId;
  bookingType: BookingType;
  waterCategory: WaterCategory;
  status: BookingStatus;
  scheduledDate?: string;
  scheduledSlotCode?: string;
  scheduledSlotLabel?: string;
  scheduledSlotStartAt?: Date;
  deliveryAddress: {
    label: string;
    houseOrFlat: string;
    societyOrBuilding?: string;
    street?: string;
    landmark?: string;
    localityName?: string;
    cityId: mongoose.Types.ObjectId;
    zoneId?: mongoose.Types.ObjectId;
    pincode?: string;
    location: {
      type: 'Point';
      coordinates: [number, number];
    };
    contactName: string;
    contactMobile: string;
    deliveryInstructions?: string;
    parkingRestrictions?: string;
  };
  totalAmountMinor: number;
  advanceAmountMinor: number;
  remainingAmountMinor: number;
  advancePaidMinor: number;
  remainingPaidMinor: number;
  couponCode?: string;
  discountMinor: number;
  walletUsedMinor: number;
  isManualAdminBooking: boolean;
  createdByAdminId?: mongoose.Types.ObjectId;
  openForSupplierBidding?: boolean;
  customBidRateMinor?: number;
  bidTargetLocality?: string;
  notes?: string;
  cancellationReason?: string;
  cancelledAt?: Date;
  idempotencyKey?: string;
  createdAt: Date;
  updatedAt: Date;
}

const bookingSchema = new Schema<IBooking>(
  {
    bookingCode: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'ServiceZone', index: true },
    bookingType: { type: String, enum: Object.values(BOOKING_TYPES), required: true, index: true },
    waterCategory: {
      type: String,
      enum: Object.values(WATER_CATEGORIES),
      default: WATER_CATEGORIES.STANDARD,
      index: true,
    },
    status: {
      type: String,
      enum: Object.values(BOOKING_STATUSES),
      default: BOOKING_STATUSES.PAYMENT_PENDING,
      index: true,
    },
    scheduledDate: { type: String, index: true },
    scheduledSlotCode: { type: String },
    scheduledSlotLabel: { type: String },
    scheduledSlotStartAt: { type: Date, index: true },
    deliveryAddress: {
      label: { type: String, required: true },
      houseOrFlat: { type: String, required: true },
      societyOrBuilding: { type: String },
      street: { type: String },
      landmark: { type: String },
      localityName: { type: String },
      cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
      zoneId: { type: Schema.Types.ObjectId, ref: 'ServiceZone' },
      pincode: { type: String },
      location: {
        type: { type: String, enum: ['Point'], default: 'Point', required: true },
        coordinates: { type: [Number], required: true },
      },
      contactName: { type: String, required: true },
      contactMobile: { type: String, required: true },
      deliveryInstructions: { type: String },
      parkingRestrictions: { type: String },
    },
    totalAmountMinor: { type: Number, required: true, min: 0 },
    advanceAmountMinor: { type: Number, required: true, min: 0 },
    remainingAmountMinor: { type: Number, required: true, min: 0 },
    advancePaidMinor: { type: Number, default: 0, min: 0 },
    remainingPaidMinor: { type: Number, default: 0, min: 0 },
    couponCode: { type: String },
    discountMinor: { type: Number, default: 0, min: 0 },
    walletUsedMinor: { type: Number, default: 0, min: 0 },
    isManualAdminBooking: { type: Boolean, default: false },
    createdByAdminId: { type: Schema.Types.ObjectId, ref: 'User' },
    openForSupplierBidding: { type: Boolean, default: false, index: true },
    customBidRateMinor: { type: Number, min: 0 },
    bidTargetLocality: { type: String },
    notes: { type: String },
    cancellationReason: { type: String },
    cancelledAt: { type: Date },
    idempotencyKey: { type: String, sparse: true, unique: true },
  },
  { timestamps: true, collection: 'bookings' }
);

bookingSchema.index({ cityId: 1, status: 1, createdAt: -1 });
bookingSchema.index({ 'deliveryAddress.location': '2dsphere' });

export const BookingModel = mongoose.model<IBooking>('Booking', bookingSchema);
