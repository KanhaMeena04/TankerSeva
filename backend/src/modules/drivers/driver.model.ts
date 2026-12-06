import mongoose, { Schema, type Document } from 'mongoose';

export interface IDriver extends Document {
  userId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  name: string;
  mobile: string;
  photoFileKey?: string;
  licenceNumber: string;
  licenceExpiryAt?: Date;
  address?: string;
  assignedTankerId?: mongoose.Types.ObjectId;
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
    licenceNumber: { type: String, required: true, trim: true },
    licenceExpiryAt: { type: Date },
    address: { type: String },
    assignedTankerId: { type: Schema.Types.ObjectId, ref: 'Tanker' },
    isActive: { type: Boolean, default: true },
    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true, collection: 'drivers' }
);

driverSchema.index({ supplierId: 1, mobile: 1 }, { unique: true });

export const DriverModel = mongoose.model<IDriver>('Driver', driverSchema);
