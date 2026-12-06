import mongoose, { Schema, type Document } from 'mongoose';

export interface ISlotTemplate {
  code: string;
  label: string;
  startHour: number;
  endHour: number;
  maxCapacity: number;
  isActive: boolean;
}

export interface IScheduledSlotConfig extends Document {
  cityId: mongoose.Types.ObjectId;
  zoneId?: mongoose.Types.ObjectId;
  cutoffMinutesBeforeSlot: number;
  blackoutDates: string[]; // YYYY-MM-DD
  slots: ISlotTemplate[];
  isActive: boolean;
}

const slotTemplateSchema = new Schema<ISlotTemplate>(
  {
    code: { type: String, required: true },
    label: { type: String, required: true },
    startHour: { type: Number, required: true, min: 0, max: 23 },
    endHour: { type: Number, required: true, min: 1, max: 24 },
    maxCapacity: { type: Number, default: 50 },
    isActive: { type: Boolean, default: true },
  },
  { _id: false }
);

const scheduledSlotConfigSchema = new Schema<IScheduledSlotConfig>(
  {
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    zoneId: { type: Schema.Types.ObjectId, ref: 'ServiceZone', index: true },
    cutoffMinutesBeforeSlot: { type: Number, default: 120 },
    blackoutDates: [{ type: String }],
    slots: [slotTemplateSchema],
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, collection: 'scheduled_slot_configs' }
);

scheduledSlotConfigSchema.index({ cityId: 1, zoneId: 1 }, { unique: true });

export const ScheduledSlotConfigModel = mongoose.model<IScheduledSlotConfig>(
  'ScheduledSlotConfig',
  scheduledSlotConfigSchema
);
