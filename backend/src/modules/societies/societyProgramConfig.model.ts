import mongoose, { Schema, type Document } from 'mongoose';

export interface ISocietyProgramPackage {
  id: string;
  code: string;
  name: string;
  badge?: string;
  recommendedFor: string;
  capacityLiters: number;
  deliveriesPerWeek: number;
  tankersPerDelivery: number;
  discountPercent: number;
  description: string;
  highlights: string[];
  isActive: boolean;
}

export interface ISocietyProgramConfig extends Document {
  code: string;
  heroBadge: string;
  heroTitle: string;
  heroSubtitle: string;
  approvalPolicyTitle: string;
  approvalPolicyDescription: string;
  societyDiscountPercent: number;
  allowedCapacitiesLiters: number[];
  deliveriesPerWeekOptions: number[];
  tankersPerDeliveryOptions: number[];
  timeWindows: string[];
  features: Array<{
    icon: string;
    title: string;
    desc: string;
  }>;
  workflowSteps: Array<{
    stepNumber: number;
    title: string;
    description: string;
  }>;
  packages: ISocietyProgramPackage[];
  createdAt: Date;
  updatedAt: Date;
}

const societyProgramConfigSchema = new Schema<ISocietyProgramConfig>(
  {
    code: { type: String, required: true, unique: true, default: 'DEFAULT' },
    heroBadge: { type: String, required: true },
    heroTitle: { type: String, required: true },
    heroSubtitle: { type: String, required: true },
    approvalPolicyTitle: { type: String, required: true },
    approvalPolicyDescription: { type: String, required: true },
    societyDiscountPercent: { type: Number, default: 10, min: 0, max: 50 },
    allowedCapacitiesLiters: { type: [Number], default: [3000, 6000, 10000] },
    deliveriesPerWeekOptions: { type: [Number], default: [1, 2, 3, 4, 5, 6, 7] },
    tankersPerDeliveryOptions: { type: [Number], default: [1, 2, 3, 4, 5] },
    timeWindows: { type: [String], default: [] },
    features: [
      {
        _id: false,
        icon: { type: String, required: true },
        title: { type: String, required: true },
        desc: { type: String, required: true },
      },
    ],
    workflowSteps: [
      {
        _id: false,
        stepNumber: { type: Number, required: true },
        title: { type: String, required: true },
        description: { type: String, required: true },
      },
    ],
    packages: [
      {
        _id: false,
        id: { type: String, required: true },
        code: { type: String, required: true },
        name: { type: String, required: true },
        badge: { type: String },
        recommendedFor: { type: String, required: true },
        capacityLiters: { type: Number, required: true },
        deliveriesPerWeek: { type: Number, required: true },
        tankersPerDelivery: { type: Number, required: true },
        discountPercent: { type: Number, default: 10 },
        description: { type: String, required: true },
        highlights: { type: [String], default: [] },
        isActive: { type: Boolean, default: true },
      },
    ],
  },
  { timestamps: true, collection: 'society_program_configs' }
);

export const SocietyProgramConfigModel = mongoose.model<ISocietyProgramConfig>(
  'SocietyProgramConfig',
  societyProgramConfigSchema
);

export const DEFAULT_SOCIETY_PROGRAM_DATA = {
  code: 'DEFAULT',
  heroBadge: 'Apartments, Gated Communities & Associations',
  heroTitle: 'Built for facility managers & societies',
  heroSubtitle:
    'Reliable bulk water supply with verified tankers, priority scheduled slots, gate OTP security, and consolidated monthly GST billing.',
  approvalPolicyTitle: 'Admin-Verified Priority Allocation Workflow',
  approvalPolicyDescription:
    'Society plan requests are NEVER sent directly to open supplier broadcast. TankerSeva Operations reviews your society address, sump capacity, and authorised signatory, locks your recurring priority slots, and assigns dedicated verified fleet partners with consolidated GST invoicing.',
  societyDiscountPercent: 10,
  allowedCapacitiesLiters: [3000, 6000, 10000],
  deliveriesPerWeekOptions: [1, 2, 3, 4, 5, 6, 7],
  tankersPerDeliveryOptions: [1, 2, 3, 4, 5],
  timeWindows: [
    'Early Morning (6:00 AM - 9:00 AM)',
    'Morning (9:00 AM - 12:00 PM)',
    'Afternoon (12:00 PM - 4:00 PM)',
    'Evening (4:00 PM - 8:00 PM)',
    'Night (8:00 PM - 11:00 PM)',
  ],
  features: [
    {
      icon: 'repeat',
      title: 'Recurring schedules',
      desc: 'Choose weekly days and time windows once. Priority deliveries repeat reliably.',
    },
    {
      icon: 'layers',
      title: 'Multiple tankers per slot',
      desc: 'Dispatch 2, 3 or more tankers in the same slot so large society sumps fill quickly.',
    },
    {
      icon: 'file',
      title: 'One monthly GST invoice',
      desc: 'No per-tanker cash friction. Your association receives one consolidated GST invoice.',
    },
    {
      icon: 'sun',
      title: 'Summer priority allocation',
      desc: 'Reserved society contract slots stay protected even during peak summer surges.',
    },
    {
      icon: 'shield',
      title: 'Gate PIN & security log',
      desc: 'Drivers verify your booking ID & 4-digit Gate PIN at entry for complete security.',
    },
    {
      icon: 'headphones',
      title: 'Dedicated ops coordinator',
      desc: 'Admin-approved society accounts get a direct phone & WhatsApp operations escalation desk.',
    },
  ],
  workflowSteps: [
    {
      stepNumber: 1,
      title: 'Configure Plan & Submit Society Details',
      description:
        'Select your city, tanker size (3,000 L / 6,000 L / 10,000 L), weekly schedule, and submit society address + authorised contact details.',
    },
    {
      stepNumber: 2,
      title: 'Admin Verification & Priority Slot Lock',
      description:
        'TankerSeva Admin verifies society credentials and locks dedicated verified fleet partners — requests are held for Admin approval, not open-broadcast.',
    },
    {
      stepNumber: 3,
      title: 'Priority Dispatch & Monthly GST Billing',
      description:
        'Scheduled tankers arrive in your locked window with live GPS tracking, 4-digit Gate PIN verification, and monthly consolidated GST invoicing.',
    },
  ],
  packages: [
    {
      id: 'pkg-villa-cluster',
      code: 'SOCIETY_STARTER_6KL',
      name: 'Villa & Small Society Plan',
      badge: 'STARTER',
      recommendedFor: '15–40 Flats / Row Houses',
      capacityLiters: 6000,
      deliveriesPerWeek: 3,
      tankersPerDelivery: 1,
      discountPercent: 8,
      description: 'Ideal for boutique apartments and gated villa lanes needing steady weekly water.',
      highlights: ['6,000 L verified tankers', '3 priority slots / week', '8% contract savings', 'Gate PIN & GPS tracking'],
      isActive: true,
    },
    {
      id: 'pkg-highrise-priority',
      code: 'SOCIETY_PRIORITY_10KL',
      name: 'High-Rise Society Priority Plan',
      badge: 'MOST POPULAR',
      recommendedFor: '50–200 Flats / Apartments',
      capacityLiters: 10000,
      deliveriesPerWeek: 5,
      tankersPerDelivery: 2,
      discountPercent: 12,
      description: 'Dedicated high-volume supply with dual tankers per slot and summer slot protection.',
      highlights: ['10,000 L bulk tankers', '2 tankers per slot · 5x/week', '12% priority contract savings', 'Monthly consolidated GST invoice'],
      isActive: true,
    },
    {
      id: 'pkg-campus-bulk',
      code: 'SOCIETY_ENTERPRISE_10KL',
      name: 'Township & Commercial Bulk Plan',
      badge: 'ENTERPRISE',
      recommendedFor: '200+ Flats / Hostels / Campuses',
      capacityLiters: 10000,
      deliveriesPerWeek: 7,
      tankersPerDelivery: 3,
      discountPercent: 15,
      description: 'Daily guaranteed multi-tanker dispatch with dedicated fleet standby & coordinator.',
      highlights: ['10,000 L daily multi-tanker supply', '3 tankers per slot · 7 days/week', '15% bulk contract savings', 'Dedicated operations manager'],
      isActive: true,
    },
  ],
};

export async function getOrCreateSocietyProgramConfig(): Promise<ISocietyProgramConfig> {
  const existing = await SocietyProgramConfigModel.findOne({ code: 'DEFAULT' });
  if (existing) return existing;
  return SocietyProgramConfigModel.create(DEFAULT_SOCIETY_PROGRAM_DATA);
}
