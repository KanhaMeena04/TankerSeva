import mongoose, { Schema, type Document } from 'mongoose';

export interface ISystemSetting extends Document {
  key: string;
  value: unknown;
  category: 'PAYMENT' | 'BOOKING' | 'ALLOCATION' | 'SCHEDULING' | 'VERIFICATION' | 'GENERAL';
  description?: string;
  updatedBy?: mongoose.Types.ObjectId;
}

const systemSettingSchema = new Schema<ISystemSetting>(
  {
    key: { type: String, required: true, unique: true, index: true },
    value: { type: Schema.Types.Mixed, required: true },
    category: {
      type: String,
      enum: ['PAYMENT', 'BOOKING', 'ALLOCATION', 'SCHEDULING', 'VERIFICATION', 'GENERAL'],
      default: 'GENERAL',
    },
    description: { type: String },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'system_settings' }
);

export const SystemSettingModel = mongoose.model<ISystemSetting>(
  'SystemSetting',
  systemSettingSchema
);
