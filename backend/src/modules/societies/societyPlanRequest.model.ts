import mongoose, { Schema, type Document } from 'mongoose';

export type SocietyPlanStatus = 'PENDING_APPROVAL' | 'APPROVED' | 'REJECTED';

export interface ISocietyPlanRequest extends Document {
  requestCode: string;
  customerId: mongoose.Types.ObjectId;
  cityId: mongoose.Types.ObjectId;
  cityName: string;
  societyName: string;
  registrationOrGstin?: string;
  totalFlatsOrUnits?: number;
  fullAddress: string;
  localityName?: string;
  pincode?: string;
  gateInstructions?: string;
  authorisedPersonName: string;
  authorisedDesignation?: string;
  authorisedPersonMobile: string;
  contactPersonName: string;
  contactPersonMobile: string;
  deliveriesPerWeek: number;
  capacityLiters: number;
  tankersPerDelivery: number;
  preferredTimeWindow: string;
  monthlyTrips: number;
  estimatedMonthlyMinor: number;
  priorityTier: 'PRIORITY_SOCIETY';
  directSupplierDispatch: boolean;
  status: SocietyPlanStatus;
  adminReviewNotes?: string;
  reviewedBy?: mongoose.Types.ObjectId;
  reviewedAt?: Date;
  notes?: string;
  agreementStatus?: 'NONE' | 'PENDING_SIGNATURE' | 'SIGNED';
  agreementTitle?: string;
  agreementBody?: string;
  agreementUrl?: string;
  agreementSentAt?: Date;
  agreementSignedAt?: Date;
  agreementSignedByName?: string;
  assignedSupplierId?: mongoose.Types.ObjectId;
  assignedSupplierName?: string;
  assignedSupplierMobile?: string;
  assignedAt?: Date;
  pushedToBid?: boolean;
  pushedToBidAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const societyPlanRequestSchema = new Schema<ISocietyPlanRequest>(
  {
    requestCode: { type: String, required: true, unique: true, index: true },
    customerId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    cityId: { type: Schema.Types.ObjectId, ref: 'City', required: true, index: true },
    cityName: { type: String, required: true },
    societyName: { type: String, required: true, trim: true },
    registrationOrGstin: { type: String, trim: true },
    totalFlatsOrUnits: { type: Number },
    fullAddress: { type: String, required: true, trim: true },
    localityName: { type: String, trim: true },
    pincode: { type: String, trim: true },
    gateInstructions: { type: String, trim: true },
    authorisedPersonName: { type: String, required: true, trim: true },
    authorisedDesignation: { type: String, trim: true },
    authorisedPersonMobile: { type: String, required: true, trim: true },
    contactPersonName: { type: String, required: true, trim: true },
    contactPersonMobile: { type: String, required: true, trim: true },
    deliveriesPerWeek: { type: Number, required: true, min: 1, max: 7 },
    capacityLiters: { type: Number, required: true, min: 1000 },
    tankersPerDelivery: { type: Number, required: true, min: 1, max: 10 },
    preferredTimeWindow: { type: String, required: true, trim: true },
    monthlyTrips: { type: Number, required: true },
    estimatedMonthlyMinor: { type: Number, required: true },
    priorityTier: { type: String, enum: ['PRIORITY_SOCIETY'], default: 'PRIORITY_SOCIETY' },
    // Explicit safeguard: Society plans go only to Admin review, never direct supplier broadcast
    directSupplierDispatch: { type: Boolean, default: false },
    status: {
      type: String,
      enum: ['PENDING_APPROVAL', 'APPROVED', 'REJECTED'],
      default: 'PENDING_APPROVAL',
      index: true,
    },
    adminReviewNotes: { type: String, trim: true },
    reviewedBy: { type: Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: { type: Date },
    notes: { type: String, trim: true },
    agreementStatus: {
      type: String,
      enum: ['NONE', 'PENDING_SIGNATURE', 'SIGNED'],
      default: 'NONE',
    },
    agreementTitle: { type: String, trim: true },
    agreementBody: { type: String },
    agreementUrl: { type: String, trim: true },
    agreementSentAt: { type: Date },
    agreementSignedAt: { type: Date },
    agreementSignedByName: { type: String, trim: true },
    assignedSupplierId: { type: Schema.Types.ObjectId, ref: 'SupplierProfile' },
    assignedSupplierName: { type: String, trim: true },
    assignedSupplierMobile: { type: String, trim: true },
    assignedAt: { type: Date },
    pushedToBid: { type: Boolean, default: false },
    pushedToBidAt: { type: Date },
  },
  { timestamps: true, collection: 'society_plan_requests' }
);

export const SocietyPlanRequestModel = mongoose.model<ISocietyPlanRequest>(
  'SocietyPlanRequest',
  societyPlanRequestSchema
);
