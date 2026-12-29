import { z } from 'zod';
import {
  B2B_BUSINESS_CATEGORIES,
  B2B_CONTRACT_STATUSES,
  B2B_ORDER_TYPES,
  B2B_WATER_CATEGORIES,
  COMMISSION_BILLING_MODELS,
  CUSTOMER_ACCOUNT_TYPES,
  CUSTOMER_PLAN_TIERS,
  RECURRING_FREQUENCIES,
  SUPPLIER_TYPES,
} from '@tankerseva/shared-constants';

const objectIdSchema = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ID format');

export const driverPermissionsSchema = z.object({
  viewAssignedBookings: z.boolean().default(true),
  viewCustomerName: z.boolean().default(true),
  viewCustomerMobile: z.boolean().default(false),
  viewDeliveryAddress: z.boolean().default(true),
  useNavigation: z.boolean().default(true),
  updateBookingStatus: z.boolean().default(true),
  viewPaymentCollection: z.boolean().default(true),
  confirmPaymentCollection: z.boolean().default(true),
  uploadDeliveryProof: z.boolean().default(true),
});

export const supplierTankerInputSchema = z.object({
  vehicleNumber: z.string().trim().min(4).max(20),
  capacityLiters: z.number().int().min(500).max(50000),
  vehicleCategory: z.string().trim().min(2).max(40).default('TRACTOR_TANKER'),
  supportsHalfTanker: z.boolean().default(false),
  dailyAvailability: z.boolean().default(true),
  availableTimeSlots: z.array(z.string().trim().min(1)).default(['06:00-10:00', '10:00-14:00', '14:00-18:00', '18:00-22:00']),
  photoKeys: z.array(z.string()).default([]),
});

export const supplierRegisterV2Schema = z.object({
  supplierType: z.enum([SUPPLIER_TYPES.INDIVIDUAL_OWNER, SUPPLIER_TYPES.MULTIPLE_TANKER_OWNER]),
  ownerName: z.string().trim().min(2).max(120),
  businessName: z.string().trim().min(2).max(160).optional(),
  address: z.string().trim().min(5).max(300),
  city: z.string().trim().min(2).max(80),
  cityId: objectIdSchema,
  state: z.string().trim().min(2).max(80),
  pincode: z.string().trim().regex(/^\d{6}$/, 'PIN code must be 6 digits'),
  aadhaarNumber: z.string().trim().regex(/^\d{12}$/, 'Aadhaar must be 12 digits'),
  panNumber: z.string().trim().regex(/^[A-Z]{5}\d{4}[A-Z]$/i, 'Invalid PAN format'),
  ownerPhotoFileKey: z.string().optional(),
  aadhaarPhotoFileKey: z.string().optional(),
  panPhotoFileKey: z.string().optional(),
  tankers: z.array(supplierTankerInputSchema).min(1),
});

export const createDriverV2Schema = z.object({
  name: z.string().trim().min(2).max(100),
  mobile: z.string().trim().regex(/^\+?[1-9]\d{9,14}$/, 'Valid mobile required'),
  pin: z.string().trim().regex(/^\d{4}$/, '4-digit PIN required'),
  photoFileKey: z.string().optional(),
  assignedTankerId: objectIdSchema.optional(),
  permissions: driverPermissionsSchema.optional(),
  isActive: z.boolean().default(true),
});

export const updateDriverV2Schema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  photoFileKey: z.string().optional(),
  assignedTankerId: objectIdSchema.nullable().optional(),
  permissions: driverPermissionsSchema.partial().optional(),
  isActive: z.boolean().optional(),
  newPin: z.string().trim().regex(/^\d{4}$/).optional(),
});

export const createCustomerPlanSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(30).toUpperCase(),
  tier: z.enum([CUSTOMER_PLAN_TIERS.BASIC, CUSTOMER_PLAN_TIERS.SMART, CUSTOMER_PLAN_TIERS.PREMIUM]),
  description: z.string().trim().max(400).optional(),
  priceMinor: z.number().int().min(0),
  durationDays: z.number().int().min(1).max(365),
  deliveryDiscountPercent: z.number().min(0).max(100).default(0),
  platformFeeDiscountPercent: z.number().min(0).max(100).default(0),
  priorityLevel: z.number().int().min(0).max(10).default(0),
  maxSavedAddresses: z.number().int().min(1).max(50).default(5),
  allowRecurringSchedules: z.boolean().default(false),
  benefits: z.array(z.string()).default([]),
  isActive: z.boolean().default(true),
});

export const createRecurringScheduleSchema = z.object({
  cityId: objectIdSchema,
  addressId: objectIdSchema.optional(),
  capacityLiters: z.number().int().min(500).max(50000),
  variant: z.enum(['HALF', 'FULL']).default('FULL'),
  frequency: z.enum([
    RECURRING_FREQUENCIES.DAILY,
    RECURRING_FREQUENCIES.ALTERNATE_DAYS,
    RECURRING_FREQUENCIES.WEEKLY,
    RECURRING_FREQUENCIES.MULTIPLE_DAYS_WEEK,
    RECURRING_FREQUENCIES.MONTHLY,
    RECURRING_FREQUENCIES.CUSTOM,
  ]),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional(),
  preferredTimeSlot: z.string().trim().min(2).max(60),
  startDate: z.string().min(8),
  endDate: z.string().optional(),
  totalDeliveriesPlanned: z.number().int().min(1).max(365).optional(),
  paymentMethod: z.enum(['ONLINE_GATEWAY', 'CASH_ON_DELIVERY']).default('CASH_ON_DELIVERY'),
  specialInstructions: z.string().trim().max(300).optional(),
});

export const businessProfileUpdateSchema = z.object({
  accountType: z.enum([CUSTOMER_ACCOUNT_TYPES.RESIDENTIAL, CUSTOMER_ACCOUNT_TYPES.BUSINESS]),
  businessName: z.string().trim().min(2).max(160).optional(),
  businessCategory: z.enum(B2B_BUSINESS_CATEGORIES).optional(),
  contactPerson: z.string().trim().min(2).max(100).optional(),
  email: z.string().email().optional(),
  gstin: z.string().trim().max(20).optional(),
  businessAddress: z.string().trim().max(300).optional(),
  billingDetails: z.string().trim().max(300).optional(),
});

export const businessSiteSchema = z.object({
  label: z.string().trim().min(2).max(100),
  siteManagerName: z.string().trim().min(2).max(100),
  siteManagerMobile: z.string().trim().min(10).max(16),
  address: z.string().trim().min(5).max(300),
  cityId: objectIdSchema,
  pincode: z.string().trim().max(10).optional(),
  dailyTankerRequirement: z.number().int().min(1).max(200).optional(),
  preferredCapacityLiters: z.number().int().min(500).max(50000).optional(),
  isDefault: z.boolean().default(false),
});

export const createB2BEnquirySchema = z.object({
  businessName: z.string().trim().min(2).max(160),
  businessCategory: z.enum(B2B_BUSINESS_CATEGORIES),
  orderType: z.enum([
    B2B_ORDER_TYPES.ONE_TIME_BULK,
    B2B_ORDER_TYPES.SCHEDULED_BULK,
    B2B_ORDER_TYPES.MONTHLY_CONTRACT,
    B2B_ORDER_TYPES.ANNUAL_CONTRACT,
    B2B_ORDER_TYPES.MULTI_SITE_CONTRACT,
    B2B_ORDER_TYPES.PROJECT_BASED,
  ]),
  contactPerson: z.string().trim().min(2).max(100),
  mobile: z.string().trim().min(10).max(16),
  email: z.string().email().optional(),
  gstin: z.string().trim().max(20).optional(),
  primaryLocation: z.string().trim().min(3).max(300),
  additionalSitesCount: z.number().int().min(0).max(200).default(0),
  waterCategory: z.enum([
    B2B_WATER_CATEGORIES.POTABLE,
    B2B_WATER_CATEGORIES.GENERAL_UTILITY,
    B2B_WATER_CATEGORIES.CONSTRUCTION,
    B2B_WATER_CATEGORIES.INDUSTRIAL,
    B2B_WATER_CATEGORIES.OTHER,
  ]),
  dailyWaterLiters: z.number().int().min(500).max(5000000),
  monthlyWaterLiters: z.number().int().min(1000).max(150000000),
  requiredTankerCapacity: z.number().int().min(500).max(50000),
  dailyTankerCount: z.number().int().min(1).max(500),
  preferredDeliveryTime: z.string().trim().min(2).max(80),
  supplyFrequency: z.string().trim().min(2).max(80),
  contractDurationMonths: z.number().int().min(1).max(60).default(1),
  currentSupplierInfo: z.string().trim().max(200).optional(),
  existingRateMinor: z.number().int().min(0).optional(),
  specialRequirements: z.string().trim().max(600).optional(),
});

export const createB2BQuotationSchema = z.object({
  enquiryId: objectIdSchema,
  waterCategory: z.enum([
    B2B_WATER_CATEGORIES.POTABLE,
    B2B_WATER_CATEGORIES.GENERAL_UTILITY,
    B2B_WATER_CATEGORIES.CONSTRUCTION,
    B2B_WATER_CATEGORIES.INDUSTRIAL,
    B2B_WATER_CATEGORIES.OTHER,
  ]),
  tankerCapacityLiters: z.number().int().min(500).max(50000),
  dailyTankerCount: z.number().int().min(1).max(500),
  deliveryScheduleLabel: z.string().trim().min(2).max(120),
  perTankerPriceMinor: z.number().int().min(100),
  deliveryChargeMinor: z.number().int().min(0).default(0),
  taxPercent: z.number().min(0).max(28).default(0),
  monthlyEstimateMinor: z.number().int().min(100),
  contractDurationMonths: z.number().int().min(1).max(60),
  paymentTerms: z.string().trim().min(2).max(300),
  serviceLevelTerms: z.string().trim().min(2).max(500),
  backupSupplierArrangement: z.string().trim().max(300).optional(),
  agreementPdfFileKey: z.string().trim().max(500).optional(),
  agreementPdfUrl: z.string().trim().max(1000).optional(),
  agreementPdfName: z.string().trim().max(240).optional(),
  validUntil: z.string().min(8),
});

export const updateB2BContractStatusSchema = z.object({
  status: z.enum([
    B2B_CONTRACT_STATUSES.DRAFT,
    B2B_CONTRACT_STATUSES.ENQUIRY_SUBMITTED,
    B2B_CONTRACT_STATUSES.UNDER_REVIEW,
    B2B_CONTRACT_STATUSES.QUOTATION_SENT,
    B2B_CONTRACT_STATUSES.NEGOTIATION,
    B2B_CONTRACT_STATUSES.ACCEPTED,
    B2B_CONTRACT_STATUSES.PENDING_AGREEMENT,
    B2B_CONTRACT_STATUSES.ACTIVE,
    B2B_CONTRACT_STATUSES.PAUSED,
    B2B_CONTRACT_STATUSES.COMPLETED,
    B2B_CONTRACT_STATUSES.CANCELLED,
    B2B_CONTRACT_STATUSES.EXPIRED,
  ]),
  allocatedSupplierIds: z.array(objectIdSchema).optional(),
  managerName: z.string().trim().max(100).optional(),
  managerMobile: z.string().trim().max(20).optional(),
  deliveryTimeWindow: z.string().trim().max(80).optional(),
  trackingStatus: z.string().trim().max(60).optional(),
  notes: z.string().trim().max(400).optional(),
});

export const commercialPolicyUpdateSchema = z.object({
  billingModel: z.enum([
    COMMISSION_BILLING_MODELS.PERCENT_COMMISSION,
    COMMISSION_BILLING_MODELS.FIXED_BOOKING_FEE,
    COMMISSION_BILLING_MODELS.SUBSCRIPTION_REDUCED_FEE,
    COMMISSION_BILLING_MODELS.NEGOTIATED_CONTRACT,
  ]),
  defaultCommissionPercent: z.number().min(0).max(50).optional(),
  defaultFixedFeeMinor: z.number().int().min(0).optional(),
  driverOnTimeBonusEnabled: z.boolean().optional(),
  driverOnTimeBonusMinor: z.number().int().min(0).max(100000).optional(),
  urgentDispatchEnabled: z.boolean().optional(),
  urgentDispatchFeeMinor: z.number().int().min(0).max(200000).optional(),
  backhaulEnabled: z.boolean().optional(),
  backhaulRadiusKm: z.number().min(0.5).max(25).optional(),
  priorityEarlyAccessSeconds: z.number().int().min(0).max(300).optional(),
});
