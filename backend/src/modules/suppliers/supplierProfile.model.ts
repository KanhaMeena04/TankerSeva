import mongoose, { Schema, type Document } from 'mongoose';
import {
  SUPPLIER_AVAILABILITY,
  SUPPLIER_TYPES,
  SUPPLIER_VERIFICATION_STATUSES,
  type SupplierAvailability,
  type SupplierType,
  type SupplierVerificationStatus,
} from '@tankerseva/shared-constants';

export interface ISupplierProfile extends Document {
  userId: mongoose.Types.ObjectId;
  supplierType: SupplierType;
  ownerName: string;
  mobile: string;
  email?: string;
  residentialAddress?: string;
  city?: string;
  state?: string;
  pincode?: string;
  ownerPhotoFileKey?: string;
  aadhaarEncrypted?: string;
  aadhaarMasked?: string;
  aadhaarPhotoFileKey?: string;
  panPhotoFileKey?: string;
  businessName: string;
  businessType: string;
  businessAddress: string;
  cityId: mongoose.Types.ObjectId;
  zoneIds: mongoose.Types.ObjectId[];
  serviceLocation: {
    type: 'Point';
    coordinates: [number, number];
  };
  panEncrypted: string;
  panMasked: string;
  gstNumber?: string;
  bankDetails?: {
    accountHolderName: string;
    bankName: string;
    accountNumberEncrypted: string;
    accountNumberMasked: string;
    ifscCode: string;
    upiId?: string;
  };
  verificationStatus: SupplierVerificationStatus;
  verificationNotes?: string;
  verifiedBy?: mongoose.Types.ObjectId;
  verifiedAt?: Date;
  availability: SupplierAvailability;
  reliabilityScore: number;
  acceptanceRate: number;
  cancellationRate: number;
  onTimeRate: number;
  activeBookingLoad: number;
  totalOffersReceived: number;
  totalOffersAccepted: number;
  totalCompletedDeliveries: number;
  customCommissionPercent?: number;
  onboardingMode: 'SELF' | 'ADMIN';
  referralCode?: string;
  referredBySupplierId?: mongoose.Types.ObjectId;
  referredByCode?: string;
  referralCount: number;
  referralEarningsMinor: number;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const supplierProfileSchema = new Schema<ISupplierProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    supplierType: {
      type: String,
      enum: Object.values(SUPPLIER_TYPES),
      default: SUPPLIER_TYPES.INDIVIDUAL_OWNER,
      index: true,
    },
    ownerName: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true },
    residentialAddress: { type: String },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
    ownerPhotoFileKey: { type: String },
    aadhaarEncrypted: { type: String, select: false },
    aadhaarMasked: { type: String },
    aadhaarPhotoFileKey: { type: String },
    panPhotoFileKey: { type: String },
    businessName: { type: String, required: true, trim: true },
    businessType: { type: String, default: 'PROPRIETORSHIP' },
    businessAddress: { type: String, required: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    zoneIds: [{ type: Schema.Types.ObjectId, ref: 'ServiceZone', index: true }],
    serviceLocation: {
      type: { type: String, enum: ['Point'], default: 'Point', required: true },
      coordinates: { type: [Number], required: true },
    },
    panEncrypted: { type: String, required: true, select: false },
    panMasked: { type: String, required: true },
    gstNumber: { type: String },
    bankDetails: {
      accountHolderName: { type: String, default: '' },
      bankName: { type: String, default: '' },
      accountNumberEncrypted: { type: String, select: false, default: '' },
      accountNumberMasked: { type: String, default: '' },
      ifscCode: { type: String, default: '' },
      upiId: { type: String },
    },
    verificationStatus: {
      type: String,
      enum: Object.values(SUPPLIER_VERIFICATION_STATUSES),
      default: SUPPLIER_VERIFICATION_STATUSES.PENDING_VERIFICATION,
      index: true,
    },
    verificationNotes: { type: String },
    verifiedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    verifiedAt: { type: Date },
    availability: {
      type: String,
      enum: Object.values(SUPPLIER_AVAILABILITY),
      default: SUPPLIER_AVAILABILITY.OFFLINE,
      index: true,
    },
    reliabilityScore: { type: Number, default: 85, min: 0, max: 100 },
    acceptanceRate: { type: Number, default: 100, min: 0, max: 100 },
    cancellationRate: { type: Number, default: 0, min: 0, max: 100 },
    onTimeRate: { type: Number, default: 100, min: 0, max: 100 },
    activeBookingLoad: { type: Number, default: 0, min: 0 },
    totalOffersReceived: { type: Number, default: 0 },
    totalOffersAccepted: { type: Number, default: 0 },
    totalCompletedDeliveries: { type: Number, default: 0 },
    referralCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true, index: true },
    referredBySupplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', index: true },
    referredByCode: { type: String, trim: true, uppercase: true },
    referralCount: { type: Number, default: 0 },
    referralEarningsMinor: { type: Number, default: 0 },
    customCommissionPercent: { type: Number, min: 0, max: 50 },
    onboardingMode: { type: String, enum: ['SELF', 'ADMIN'], default: 'SELF' },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'supplier_profiles' }
);

supplierProfileSchema.index({ serviceLocation: '2dsphere' });
supplierProfileSchema.index({ cityId: 1, verificationStatus: 1, availability: 1 });

export const SupplierProfileModel = mongoose.model<ISupplierProfile>(
  'SupplierProfile',
  supplierProfileSchema
);
