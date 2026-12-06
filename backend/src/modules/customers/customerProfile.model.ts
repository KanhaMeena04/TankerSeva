import mongoose, { Schema, type Document } from 'mongoose';
import { generateNumericOtp } from '../../utils/crypto.js';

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
  defaultCityId?: mongoose.Types.ObjectId;
  fixedDeliveryPin: string;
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

const customerProfileSchema = new Schema<ICustomerProfile>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    defaultCityId: { type: Schema.Types.ObjectId, ref: 'City' },
    fixedDeliveryPin: { type: String, default: () => generateNumericOtp(4) },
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
