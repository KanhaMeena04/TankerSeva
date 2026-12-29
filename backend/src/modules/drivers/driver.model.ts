import mongoose, { Schema, type Document } from 'mongoose';
import { DEFAULT_DRIVER_PERMISSIONS, type DriverPermissionKey } from '@tankerseva/shared-constants';

export type IDriverPermissions = Record<DriverPermissionKey, boolean>;

export interface IDriver extends Document {
  userId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  name: string;
  mobile: string;
  photoFileKey?: string;
  aadhaarPhotoFileKey?: string;
  licenceNumber: string;
  licenceExpiryAt?: Date;
  address?: string;
  assignedTankerId?: mongoose.Types.ObjectId;
  permissions: IDriverPermissions;
  totalDeliveriesCompleted: number;
  onTimeDeliveries: number;
  onTimeBonusMinor: number;
  isActive: boolean;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const driverSchema = new Schema<IDriver>(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    name: { type: String, required: true, trim: true },
    mobile: { type: String, required: true, trim: true },
    photoFileKey: { type: String },
    aadhaarPhotoFileKey: { type: String },
    licenceNumber: { type: String, default: 'PENDING_LICENCE', trim: true },
    licenceExpiryAt: { type: Date },
    address: { type: String },
    assignedTankerId: { type: Schema.Types.ObjectId, ref: 'Tanker' },
    permissions: {
      viewAssignedBookings: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.viewAssignedBookings },
      viewCustomerName: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.viewCustomerName },
      viewCustomerMobile: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.viewCustomerMobile },
      viewDeliveryAddress: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.viewDeliveryAddress },
      useNavigation: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.useNavigation },
      updateBookingStatus: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.updateBookingStatus },
      viewPaymentCollection: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.viewPaymentCollection },
      confirmPaymentCollection: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.confirmPaymentCollection },
      uploadDeliveryProof: { type: Boolean, default: DEFAULT_DRIVER_PERMISSIONS.uploadDeliveryProof },
    },
    totalDeliveriesCompleted: { type: Number, default: 0, min: 0 },
    onTimeDeliveries: { type: Number, default: 0, min: 0 },
    onTimeBonusMinor: { type: Number, default: 0, min: 0 },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'drivers' }
);

driverSchema.index({ supplierId: 1, mobile: 1 }, { unique: true });

export const DriverModel = mongoose.model<IDriver>('Driver', driverSchema);
