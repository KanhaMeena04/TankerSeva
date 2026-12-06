import mongoose, { Schema, type Document } from 'mongoose';
import { DOCUMENT_TYPES, type DocumentType } from '@tankerseva/shared-constants';

export interface ISupplierDocument extends Document {
  supplierId: mongoose.Types.ObjectId;
  tankerId?: mongoose.Types.ObjectId;
  driverId?: mongoose.Types.ObjectId;
  documentType: DocumentType;
  documentNumber?: string;
  fileKey: string;
  expiryDate?: Date;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED' | 'EXPIRED';
  rejectionReason?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const supplierDocumentSchema = new Schema<ISupplierDocument>(
  {
    supplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile', required: true, index: true },
    tankerId: { type: Schema.Types.ObjectId, ref: 'Tanker', index: true },
    driverId: { type: Schema.Types.ObjectId, ref: 'Driver', index: true },
    documentType: { type: String, enum: Object.values(DOCUMENT_TYPES), required: true },
    documentNumber: { type: String },
    fileKey: { type: String, required: true },
    expiryDate: { type: Date, index: true },
    status: {
      type: String,
      enum: ['PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED'],
      default: 'PENDING',
      index: true,
    },
    rejectionReason: { type: String },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
  },
  { timestamps: true, collection: 'supplier_documents' }
);

export const SupplierDocumentModel = mongoose.model<ISupplierDocument>(
  'SupplierDocument',
  supplierDocumentSchema
);
