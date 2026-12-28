import mongoose, { Schema, type Document } from 'mongoose';

export interface ICustomAgreement extends Document {
  templateType: 'B2B' | 'SUPPLIER' | 'SOCIETY' | 'BID';
  targetType: 'GENERAL' | 'SOCIETY' | 'B2B_ENQUIRY' | 'SUPPLIER' | 'BID';
  targetId?: string;
  targetLabel?: string;
  title: string;
  partyName: string;
  partyPhone: string;
  effectiveDate: string;
  body: string;
  attachmentUrl?: string;
  createdBy?: string;
}

const customAgreementSchema = new Schema<ICustomAgreement>(
  {
    templateType: { type: String, enum: ['B2B', 'SUPPLIER', 'SOCIETY', 'BID'], default: 'B2B' },
    targetType: {
      type: String,
      enum: ['GENERAL', 'SOCIETY', 'B2B_ENQUIRY', 'SUPPLIER', 'BID'],
      default: 'GENERAL',
      index: true,
    },
    targetId: { type: String, index: true },
    targetLabel: { type: String },
    title: { type: String, required: true },
    partyName: { type: String, default: '' },
    partyPhone: { type: String, default: '' },
    effectiveDate: { type: String, required: true },
    body: { type: String, required: true },
    attachmentUrl: { type: String },
    createdBy: { type: String },
  },
  { timestamps: true, collection: 'custom_agreements' }
);

export const CustomAgreementModel = mongoose.model<ICustomAgreement>(
  'CustomAgreement',
  customAgreementSchema
);
