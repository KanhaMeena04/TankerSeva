import mongoose, { Schema, type Document } from 'mongoose';
import {
  SUPPORTED_LANGUAGES,
  USER_ROLES,
  type Permission,
  type SupportedLanguage,
  type UserRole,
} from '@tankerseva/shared-constants';

export interface IUser extends Document {
  mobile: string;
  email?: string;
  name: string;
  passwordHash?: string;
  loginPinHash?: string;
  role: UserRole;
  customPermissions: Permission[];
  assignedCityIds: mongoose.Types.ObjectId[];
  supplierId?: mongoose.Types.ObjectId;
  driverId?: mongoose.Types.ObjectId;
  language: SupportedLanguage;
  fcmTokens: string[];
  notificationPrefs: {
    push: boolean;
    sms: boolean;
    email: boolean;
    whatsapp: boolean;
  };
  isActive: boolean;
  isBlocked: boolean;
  mustChangePassword: boolean;
  mustChangePin: boolean;
  pinFailedAttempts: number;
  pinLockedUntil?: Date;
  tokenVersion: number;
  deletionRequestedAt?: Date;
  deletionReason?: string;
  isDeleted: boolean;
  deletedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    mobile: { type: String, required: true, trim: true, index: true },
    email: { type: String, trim: true, lowercase: true, sparse: true },
    name: { type: String, required: true, trim: true },
    passwordHash: { type: String, select: false },
    loginPinHash: { type: String, select: false },
    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
      index: true,
    },
    customPermissions: [{ type: String }],
    assignedCityIds: [{ type: Schema.Types.ObjectId, ref: 'City' }],
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile' },
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver' },
    language: { type: String, enum: SUPPORTED_LANGUAGES, default: 'en' },
    fcmTokens: [{ type: String }],
    notificationPrefs: {
      push: { type: Boolean, default: true },
      sms: { type: Boolean, default: true },
      email: { type: Boolean, default: true },
      whatsapp: { type: Boolean, default: false },
    },
    isActive: { type: Boolean, default: true },
    isBlocked: { type: Boolean, default: false },
    mustChangePassword: { type: Boolean, default: false },
    mustChangePin: { type: Boolean, default: false },
    pinFailedAttempts: { type: Number, default: 0 },
    pinLockedUntil: { type: Date },
    tokenVersion: { type: Number, default: 0 },
    deletionRequestedAt: { type: Date },
    deletionReason: { type: String },
    isDeleted: { type: Boolean, default: false, index: true },
    deletedAt: { type: Date },
  },
  {
    timestamps: true,
    collection: 'users',
  }
);

userSchema.index({ mobile: 1, role: 1 }, { unique: true, partialFilterExpression: { isDeleted: false } });

export const UserModel = mongoose.model<IUser>('User', userSchema);
