import { z } from 'zod';
import {
  ITEM_WATER_CATEGORIES,
  SUBSCRIPTION_DURATIONS,
  SUPPLIER_AVAILABILITY,
  SUPPLIER_VERIFICATION_STATUSES,
  TANKER_STATUSES,
} from '@tankerseva/shared-constants';
import { geoPointSchema, mobileSchema, objectIdSchema } from './auth.js';

export const supplierOnboardingSchema = z.object({
  supplierType: z.enum(['INDIVIDUAL_OWNER', 'MULTIPLE_TANKER_OWNER']).optional(),
  ownerName: z.string().trim().min(2).max(100),
  mobile: mobileSchema,
  email: z.string().trim().email().optional(),
  residentialAddress: z.string().trim().min(5).max(300).optional(),
  businessName: z.string().trim().min(2).max(140),
  businessType: z.string().trim().min(2).max(60).default('PROPRIETORSHIP'),
  businessAddress: z.string().trim().min(5).max(300),
  cityId: objectIdSchema,
  zoneIds: z.array(objectIdSchema).default([]),
  customZoneName: z.string().trim().max(120).optional(),
  serviceLocation: geoPointSchema,
  panNumber: z
    .string()
    .trim()
    .regex(/^[A-Z]{5}[0-9]{4}[A-Z]{1}$/, 'Invalid PAN format')
    .optional(),
  aadhaarNumber: z.string().trim().min(6).max(30).optional(),
  gstNumber: z.string().trim().max(20).optional(),
  loginPin: z.string().trim().regex(/^\d{4}$/, 'PIN must be 4 digits').optional(),
  referralCode: z.string().trim().max(32).optional(),
  ownerPhotoFileKey: z.string().trim().max(500).optional(),
  aadhaarPhotoFileKey: z.string().trim().max(500).optional(),
  panPhotoFileKey: z.string().trim().max(500).optional(),
  bankDetails: z.object({
    accountHolderName: z.string().trim().min(2).max(120),
    bankName: z.string().trim().min(2).max(120),
    accountNumber: z.string().trim().min(6).max(24),
    ifscCode: z.string().trim().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code'),
    upiId: z.string().trim().max(100).optional(),
  }),
});

export const createTankerSchema = z.object({
  cityId: objectIdSchema,
  vehicleNumber: z.string().trim().min(5).max(20).toUpperCase(),
  vehicleCategory: z.string().trim().min(2).max(50).default('WATER_TANKER'),
  capacityLiters: z.number().int().min(1000).max(50000),
  waterEligibility: z
    .array(
      z.enum([
        ITEM_WATER_CATEGORIES.STANDARD,
        ITEM_WATER_CATEGORIES.DRINKING,
        ITEM_WATER_CATEGORIES.NON_DRINKING,
      ])
    )
    .min(1)
    .optional()
    .default([ITEM_WATER_CATEGORIES.STANDARD]),
  rcNumber: z.string().trim().min(4).max(40).optional(),
  insuranceExpiryAt: z.string().optional(),
  fitnessExpiryAt: z.string().optional(),
  permitExpiryAt: z.string().optional(),
  photoKeys: z.array(z.string().trim().max(500)).max(6).optional(),
});

export const updateTankerStatusSchema = z.object({
  status: z.enum([
    TANKER_STATUSES.AVAILABLE,
    TANKER_STATUSES.ASSIGNED,
    TANKER_STATUSES.IN_TRANSIT,
    TANKER_STATUSES.UNDER_MAINTENANCE,
    TANKER_STATUSES.INACTIVE,
  ]),
});

export const updateSupplierAvailabilitySchema = z.object({
  availability: z.enum([
    SUPPLIER_AVAILABILITY.ONLINE,
    SUPPLIER_AVAILABILITY.OFFLINE,
    SUPPLIER_AVAILABILITY.BUSY,
    SUPPLIER_AVAILABILITY.TEMPORARILY_UNAVAILABLE,
  ]),
});

export const createDriverSchema = z
  .object({
    name: z.string().trim().min(2).max(100),
    mobile: mobileSchema,
    licenceNumber: z.string().trim().min(5).max(40).optional(),
    aadhaarPhotoFileKey: z.string().trim().max(500).optional(),
    licenceExpiryAt: z.string().optional(),
    address: z.string().trim().max(300).optional(),
    assignedTankerId: objectIdSchema.optional(),
    temporaryPin: z.string().trim().regex(/^\d{4,6}$/).optional(),
  })
  .refine((d) => Boolean(d.licenceNumber?.trim() || d.aadhaarPhotoFileKey?.trim()), {
    message: 'Either Driving Licence Number or Aadhaar Card Photo is required.',
  });

export const verifySupplierActionSchema = z.object({
  verificationStatus: z.enum([
    SUPPLIER_VERIFICATION_STATUSES.PENDING_VERIFICATION,
    SUPPLIER_VERIFICATION_STATUSES.UNDER_REVIEW,
    SUPPLIER_VERIFICATION_STATUSES.CORRECTION_REQUIRED,
    SUPPLIER_VERIFICATION_STATUSES.APPROVED,
    SUPPLIER_VERIFICATION_STATUSES.REJECTED,
    SUPPLIER_VERIFICATION_STATUSES.SUSPENDED,
  ]),
  notes: z.string().trim().max(500).optional(),
});

export const createCitySchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(10).toUpperCase(),
  state: z.string().trim().min(2).max(80),
  country: z.string().trim().min(2).max(60).default('India'),
  center: geoPointSchema,
  defaultDeliveryRadiusKm: z.number().min(1).max(150).default(25),
  instantAdvancePercent: z.number().min(0).max(100).optional(),
  scheduledAdvancePercent: z.number().min(0).max(100).optional(),
  supplierCommissionPercent: z.number().min(0).max(50).optional(),
  platformFeePercent: z.number().min(0).max(30).optional(),
  taxPercent: z.number().min(0).max(30).optional(),
  platformFeeEnabled: z.boolean().optional(),
  gstEnabled: z.boolean().optional(),
  distanceChargeEnabled: z.boolean().optional(),
  quickBidPlatformFeeEnabled: z.boolean().optional(),
  quickBidDistanceChargeEnabled: z.boolean().optional(),
  enabledWaterCategories: z
    .array(
      z.enum([
        ITEM_WATER_CATEGORIES.STANDARD,
        ITEM_WATER_CATEGORIES.DRINKING,
        ITEM_WATER_CATEGORIES.NON_DRINKING,
      ])
    )
    .default(['STANDARD']),
  enabledCapacitiesLiters: z.array(z.number().int().positive()).default([3000, 6000, 10000]),
});

export const createZoneSchema = z.object({
  cityId: objectIdSchema,
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(24).toUpperCase(),
  state: z.string().trim().max(80).optional(),
  district: z.string().trim().max(80).optional(),
  village: z.string().trim().max(200).optional(),
  pincode: z.string().trim().max(12).optional(),
  baseFeeMinor: z.number().int().min(0).optional(),
  minOrderMinor: z.number().int().min(0).optional(),
  peakSurgeMinor: z.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  center: geoPointSchema,
  radiusKm: z.number().min(1).max(150).default(25),
  maxBookingsPerSlot: z.number().int().min(1).max(5000).default(50),
  geofencePolygon: z
    .object({
      type: z.literal('Polygon').default('Polygon'),
      coordinates: z.array(z.array(z.tuple([z.number(), z.number()])).min(4)).min(1),
    })
    .optional(),
});

export const createPricingRuleSchema = z.object({
  cityId: objectIdSchema,
  zoneId: objectIdSchema.optional(),
  waterCategory: z
    .enum([
      ITEM_WATER_CATEGORIES.STANDARD,
      ITEM_WATER_CATEGORIES.DRINKING,
      ITEM_WATER_CATEGORIES.NON_DRINKING,
    ])
    .optional()
    .default(ITEM_WATER_CATEGORIES.STANDARD),
  capacityLiters: z.number().int().positive(),
  title: z.string().trim().max(120).optional(),
  subtitle: z.string().trim().max(200).optional(),
  description: z.string().trim().max(500).optional(),
  badge: z.string().trim().max(40).optional(),
  imageUrl: z.string().trim().max(500).optional(),
  deliveryTimeLabel: z.string().trim().max(80).optional(),
  supportsHalfTanker: z.boolean().optional(),
  halfBasePriceMinor: z.number().int().nonnegative().optional(),
  basePriceMinor: z.number().int().nonnegative(),
  deliveryChargeMinor: z.number().int().nonnegative().default(0),
  perKmChargeMinor: z.number().int().nonnegative().default(0),
  freeDistanceKm: z.number().min(0).max(100).default(5),
  platformFeeMinor: z.number().int().nonnegative().default(0),
  otherChargesMinor: z.number().int().nonnegative().default(0),
  peakMultiplier: z.number().min(1).max(5).default(1),
  peakHourChargeMinor: z.number().int().nonnegative().default(0),
  peakHoursLabel: z.string().trim().max(120).optional(),
  isPeakHoursActive: z.boolean().optional().default(false),
  sortOrder: z.number().int().optional().default(0),
  isActive: z.boolean().optional().default(true),
  effectiveFrom: z.string(),
  effectiveTo: z.string().optional(),
});

export const createSubscriptionPlanSchema = z.object({
  name: z.string().trim().min(2).max(80),
  code: z.string().trim().min(2).max(30).toUpperCase(),
  description: z.string().trim().max(300).optional(),
  priceMinor: z.number().int().nonnegative(),
  duration: z.enum([
    SUBSCRIPTION_DURATIONS.MONTHLY,
    SUBSCRIPTION_DURATIONS.QUARTERLY,
    SUBSCRIPTION_DURATIONS.YEARLY,
  ]),
  durationDays: z.number().int().min(1).max(1095),
  commissionPercent: z.number().min(0).max(50),
  monthlyBookingQuota: z.number().int().nonnegative(),
  zeroCommissionQuota: z.number().int().nonnegative(),
  priorityBoost: z.number().min(0).max(100).default(0),
  cityIds: z.array(objectIdSchema).default([]),
  eligibleTankerCapacities: z.array(z.number().int().positive()).default([]),
  gracePeriodDays: z.number().int().min(0).max(60).default(3),
  autoRenewSupported: z.boolean().default(true),
  benefits: z.array(z.string().trim().min(1)).default([]),
});
