import mongoose, { Schema, type Document } from 'mongoose';
import {
  B2B_CONTRACT_STATUSES,
  B2B_QUOTATION_STATUSES,
  B2B_WATER_CATEGORIES,
  type B2BBusinessCategory,
  type B2BContractStatus,
  type B2BOrderType,
  type B2BQuotationStatus,
  type B2BWaterCategory,
} from '@tankerseva/shared-constants';

export interface IB2BEnquiry extends Document {
  enquiryCode: string;
  customerId: mongoose.Types.ObjectId;
  businessName: string;
  businessCategory: B2BBusinessCategory;
  orderType: B2BOrderType;
  contactPerson: string;
  mobile: string;
  email?: string;
  gstin?: string;
  primaryLocation: string;
  additionalSitesCount: number;
  waterCategory: B2BWaterCategory;
  dailyWaterLiters: number;
  monthlyWaterLiters: number;
  requiredTankerCapacity: number;
  dailyTankerCount: number;
  preferredDeliveryTime: string;
  supplyFrequency: string;
  contractDurationMonths: number;
  currentSupplierInfo?: string;
  existingRateMinor?: number;
  specialRequirements?: string;
  status: B2BContractStatus;
  adminNotes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const b2bEnquirySchema = new Schema<IB2BEnquiry>(
  {
    enquiryCode: { type: String, required: true, unique: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessName: { type: String, required: true, trim: true },
    businessCategory: { type: String, required: true },
    orderType: { type: String, required: true },
    contactPerson: { type: String, required: true },
    mobile: { type: String, required: true },
    email: { type: String },
    gstin: { type: String },
    primaryLocation: { type: String, required: true },
    additionalSitesCount: { type: Number, default: 0 },
    waterCategory: {
      type: String,
      enum: Object.values(B2B_WATER_CATEGORIES),
      required: true,
    },
    dailyWaterLiters: { type: Number, required: true },
    monthlyWaterLiters: { type: Number, required: true },
    requiredTankerCapacity: { type: Number, required: true },
    dailyTankerCount: { type: Number, required: true },
    preferredDeliveryTime: { type: String, required: true },
    supplyFrequency: { type: String, required: true },
    contractDurationMonths: { type: Number, default: 1 },
    currentSupplierInfo: { type: String },
    existingRateMinor: { type: Number },
    specialRequirements: { type: String },
    status: {
      type: String,
      enum: Object.values(B2B_CONTRACT_STATUSES),
      default: B2B_CONTRACT_STATUSES.ENQUIRY_SUBMITTED,
      index: true,
    },
    adminNotes: { type: String },
  },
  { timestamps: true, collection: 'b2b_enquiries' }
);

export const B2BEnquiryModel = mongoose.model<IB2BEnquiry>('B2BEnquiry', b2bEnquirySchema);

export interface IB2BQuotation extends Document {
  quotationCode: string;
  enquiryId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  waterCategory: B2BWaterCategory;
  tankerCapacityLiters: number;
  dailyTankerCount: number;
  deliveryScheduleLabel: string;
  perTankerPriceMinor: number;
  deliveryChargeMinor: number;
  taxPercent: number;
  monthlyEstimateMinor: number;
  contractDurationMonths: number;
  paymentTerms: string;
  serviceLevelTerms: string;
  backupSupplierArrangement?: string;
  agreementPdfFileKey?: string;
  agreementPdfUrl?: string;
  agreementPdfName?: string;
  validUntil: Date;
  status: B2BQuotationStatus;
  customerRemarks?: string;
  createdBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const b2bQuotationSchema = new Schema<IB2BQuotation>(
  {
    quotationCode: { type: String, required: true, unique: true },
    enquiryId: { type: Schema.Types.ObjectId, ref: 'B2BEnquiry', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    waterCategory: { type: String, enum: Object.values(B2B_WATER_CATEGORIES), required: true },
    tankerCapacityLiters: { type: Number, required: true },
    dailyTankerCount: { type: Number, required: true },
    deliveryScheduleLabel: { type: String, required: true },
    perTankerPriceMinor: { type: Number, required: true },
    deliveryChargeMinor: { type: Number, default: 0 },
    taxPercent: { type: Number, default: 0 },
    monthlyEstimateMinor: { type: Number, required: true },
    contractDurationMonths: { type: Number, required: true },
    paymentTerms: { type: String, required: true },
    serviceLevelTerms: { type: String, required: true },
    backupSupplierArrangement: { type: String },
    agreementPdfFileKey: { type: String },
    agreementPdfUrl: { type: String },
    agreementPdfName: { type: String },
    validUntil: { type: Date, required: true },
    status: {
      type: String,
      enum: Object.values(B2B_QUOTATION_STATUSES),
      default: B2B_QUOTATION_STATUSES.SENT,
      index: true,
    },
    customerRemarks: { type: String },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true, collection: 'b2b_quotations' }
);

export const B2BQuotationModel = mongoose.model<IB2BQuotation>('B2BQuotation', b2bQuotationSchema);

export interface IB2BContract extends Document {
  contractNumber: string;
  enquiryId?: mongoose.Types.ObjectId;
  quotationId?: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  businessName: string;
  waterCategory: B2BWaterCategory;
  tankerCapacityLiters: number;
  dailyTankerCount: number;
  perTankerPriceMinor: number;
  monthlyEstimateMinor: number;
  allocatedSupplierIds: mongoose.Types.ObjectId[];
  startDate: Date;
  endDate: Date;
  status: B2BContractStatus;
  deliveriesCompleted: number;
  advancePercent: number;
  advanceRequiredMinor: number;
  advancePaidMinor: number;
  advancePaidAt?: Date;
  detailsUnlocked: boolean;
  agreementPdfFileKey?: string;
  agreementPdfUrl?: string;
  agreementPdfName?: string;
  managerName?: string;
  managerMobile?: string;
  deliveryTimeWindow?: string;
  trackingStatus?: string;
  notes?: string;
  createdAt: Date;
  updatedAt: Date;
}

const b2bContractSchema = new Schema<IB2BContract>(
  {
    contractNumber: { type: String, required: true, unique: true },
    enquiryId: { type: Schema.Types.ObjectId, ref: 'B2BEnquiry' },
    quotationId: { type: Schema.Types.ObjectId, ref: 'B2BQuotation' },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessName: { type: String, required: true },
    waterCategory: { type: String, enum: Object.values(B2B_WATER_CATEGORIES), required: true },
    tankerCapacityLiters: { type: Number, required: true },
    dailyTankerCount: { type: Number, required: true },
    perTankerPriceMinor: { type: Number, required: true },
    monthlyEstimateMinor: { type: Number, required: true },
    allocatedSupplierIds: [{ type: Schema.Types.ObjectId, ref: 'SupplierProfile' }],
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    status: {
      type: String,
      enum: Object.values(B2B_CONTRACT_STATUSES),
      default: B2B_CONTRACT_STATUSES.ACTIVE,
      index: true,
    },
    deliveriesCompleted: { type: Number, default: 0 },
    advancePercent: { type: Number, default: 20 },
    advanceRequiredMinor: { type: Number, default: 0 },
    advancePaidMinor: { type: Number, default: 0 },
    advancePaidAt: { type: Date },
    detailsUnlocked: { type: Boolean, default: false },
    agreementPdfFileKey: { type: String },
    agreementPdfUrl: { type: String },
    agreementPdfName: { type: String },
    managerName: { type: String },
    managerMobile: { type: String },
    deliveryTimeWindow: { type: String },
    trackingStatus: { type: String },
    notes: { type: String },
  },
  { timestamps: true, collection: 'b2b_contracts' }
);

export const B2BContractModel = mongoose.model<IB2BContract>('B2BContract', b2bContractSchema);

export interface IB2BInvoice extends Document {
  invoiceNumber: string;
  contractId: mongoose.Types.ObjectId;
  customerId: mongoose.Types.ObjectId;
  businessName: string;
  billingPeriodLabel: string;
  totalDeliveries: number;
  subtotalMinor: number;
  taxMinor: number;
  totalAmountMinor: number;
  status: 'PENDING' | 'PAID' | 'OVERDUE';
  dueDate: Date;
  paidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const b2bInvoiceSchema = new Schema<IB2BInvoice>(
  {
    invoiceNumber: { type: String, required: true, unique: true },
    contractId: { type: Schema.Types.ObjectId, ref: 'B2BContract', required: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    businessName: { type: String, required: true },
    billingPeriodLabel: { type: String, required: true },
    totalDeliveries: { type: Number, default: 0 },
    subtotalMinor: { type: Number, required: true },
    taxMinor: { type: Number, default: 0 },
    totalAmountMinor: { type: Number, required: true },
    status: { type: String, enum: ['PENDING', 'PAID', 'OVERDUE'], default: 'PENDING', index: true },
    dueDate: { type: Date, required: true },
    paidAt: { type: Date },
  },
  { timestamps: true, collection: 'b2b_invoices' }
);

export const B2BInvoiceModel = mongoose.model<IB2BInvoice>('B2BInvoice', b2bInvoiceSchema);
