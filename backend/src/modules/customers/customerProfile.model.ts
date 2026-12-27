import mongoose, { Schema, type Document } from 'mongoose';
import {
  CUSTOMER_ACCOUNT_TYPES,
  type B2BBusinessCategory,
  type CustomerAccountType,
} from '@tankerseva/shared-constants';
import { generateNumericOtp } from '../../utils/crypto.js';

export interface IBusinessSite {
  _id: mongoose.Types.ObjectId;
  label: string;
  siteManagerName: string;
  siteManagerMobile: string;
  address: string;
  cityId: mongoose.Types.ObjectId;
  pincode?: string;
  dailyTankerRequirement?: number;
  preferredCapacityLiters?: number;
  isDefault: boolean;
}

export interface ISavedAddress {
  _id: mongoose.Types.ObjectId;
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
  isDefault: boolean;
}

export interface ICustomerProfile extends Document {
  userId: mongoose.Types.ObjectId;
  accountType: CustomerAccountType;
  businessProfile?: {
    businessName?: string;
    businessCategory?: B2BBusinessCategory;
    contactPerson?: string;
    email?: string;
    gstin?: string;
    businessAddress?: string;
    billingDetails?: string;
  };
  businessSites: IBusinessSite[];
  defaultCityId?: mongoose.Types.ObjectId;
  fixedDeliveryPin: string;
  customerCode?: string;
  avatarUrl?: string;
  referralCode?: string;
  referredByUserId?: mongoose.Types.ObjectId;
  referredByCode?: string;
  walletBalanceMinor: number;
  referralEarningsMinor: number;
  referralCount: number;
  savedAddresses: ISavedAddress[];
  totalBookingsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const savedAddressSchema = new Schema<ISavedAddress>(
  {
    label: { type: String, required: true, default: 'Home' },
    houseOrFlat: { type: String, required: true },
    societyOrBuilding: { type: String },
    street: { type: String },
    landmark: { type: String },
    localityName: { type: String },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'ServiceZone' },
    pincode: { type: String },
    location: {
      type: {
        type: String,
        enum: ['Point'],
        default: 'Point',
        required: true,
      },
      coordinates: {
        type: [Number],
        required: true,
      },
    },
    contactName: { type: String, required: true },
    contactMobile: { type: String, required: true },
    deliveryInstructions: { type: String },
    parkingRestrictions: { type: String },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const businessSiteSchema = new Schema<IBusinessSite>(
  {
    label: { type: String, required: true },
    siteManagerName: { type: String, required: true },
    siteManagerMobile: { type: String, required: true },
    address: { type: String, required: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true },
    pincode: { type: String },
    dailyTankerRequirement: { type: Number },
    preferredCapacityLiters: { type: Number },
    isDefault: { type: Boolean, default: false },
  },
  { _id: true }
);

const customerProfileSchema = new Schema<ICustomerProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    accountType: {
      type: String,
      enum: Object.values(CUSTOMER_ACCOUNT_TYPES),
      default: CUSTOMER_ACCOUNT_TYPES.RESIDENTIAL,
      index: true,
    },
    businessProfile: {
      businessName: { type: String },
      businessCategory: { type: String },
      contactPerson: { type: String },
      email: { type: String },
      gstin: { type: String },
      businessAddress: { type: String },
      billingDetails: { type: String },
    },
    businessSites: [businessSiteSchema],
    defaultCityId: { type: Schema.Types.ObjectId, ref: 'City' },
    fixedDeliveryPin: { type: String, default: () => generateNumericOtp(4) },
    customerCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true, index: true },
    avatarUrl: { type: String, trim: true },
    referralCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true, index: true },
    referredByUserId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    referredByCode: { type: String, uppercase: true, trim: true },
    walletBalanceMinor: { type: Number, default: 0, min: 0 },
    referralEarningsMinor: { type: Number, default: 0, min: 0 },
    referralCount: { type: Number, default: 0, min: 0 },
    savedAddresses: [savedAddressSchema],
    totalBookingsCount: { type: Number, default: 0 },
  },
  { timestamps: true, collection: 'customer_profiles' }
);

customerProfileSchema.index({ 'savedAddresses.location': '2dsphere' });

export const CustomerProfileModel = mongoose.model<ICustomerProfile>(
  'CustomerProfile',
  customerProfileSchema
);
