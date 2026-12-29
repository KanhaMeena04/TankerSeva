import { z } from 'zod';
import {
  BOOKING_TYPES,
  COLLECTION_METHODS,
  ITEM_WATER_CATEGORIES,
  TANKER_CAPACITY_LITERS,
  TANKER_VARIANTS,
  WATER_CATEGORIES,
} from '@tankerseva/shared-constants';
import { geoPointSchema, mobileSchema, objectIdSchema } from './auth.js';

export const deliveryAddressSchema = z.object({
  label: z.string().trim().min(1).max(40).default('Home'),
  houseOrFlat: z.string().trim().min(1).max(120),
  societyOrBuilding: z.string().trim().max(120).optional(),
  street: z.string().trim().max(160).optional(),
  landmark: z.string().trim().max(160).optional(),
  localityName: z.string().trim().max(120).optional(),
  cityId: objectIdSchema,
  zoneId: objectIdSchema.optional(),
  pincode: z.string().trim().max(12).optional(),
  location: geoPointSchema,
  contactName: z.string().trim().min(2).max(80),
  contactMobile: mobileSchema,
  deliveryInstructions: z.string().trim().max(400).optional(),
  parkingRestrictions: z.string().trim().max(250).optional(),
});

export const capacityLitersSchema = z
  .number()
  .int()
  .refine(
    (val) => (TANKER_CAPACITY_LITERS as readonly number[]).includes(val) || val >= 1000,
    'Invalid tanker capacity'
  );

export const bookingItemRequirementSchema = z.object({
  waterCategory: z
    .enum([
      ITEM_WATER_CATEGORIES.STANDARD,
      ITEM_WATER_CATEGORIES.DRINKING,
      ITEM_WATER_CATEGORIES.NON_DRINKING,
    ])
    .optional()
    .default(ITEM_WATER_CATEGORIES.STANDARD),
  capacityLiters: capacityLitersSchema,
  variant: z
    .enum([TANKER_VARIANTS.FULL, TANKER_VARIANTS.HALF])
    .optional()
    .default(TANKER_VARIANTS.FULL),
  quantity: z.number().int().min(1).max(10).optional().default(1),
});

export const priceQuoteRequestSchema = z.object({
  cityId: objectIdSchema,
  zoneId: objectIdSchema.optional(),
  bookingType: z.enum([BOOKING_TYPES.INSTANT, BOOKING_TYPES.SCHEDULED]),
  waterCategory: z
    .enum([
      WATER_CATEGORIES.STANDARD,
      WATER_CATEGORIES.DRINKING,
      WATER_CATEGORIES.NON_DRINKING,
      WATER_CATEGORIES.BOTH,
    ])
    .optional()
    .default(WATER_CATEGORIES.STANDARD),
  items: z.array(bookingItemRequirementSchema).min(1).max(10),
  deliveryLocation: geoPointSchema,
  scheduledDate: z.string().optional(),
  scheduledSlotCode: z.string().optional(),
  couponCode: z.string().trim().max(32).optional(),
  isUrgent: z.boolean().optional().default(false),
});

export const createBookingSchema = priceQuoteRequestSchema.extend({
  deliveryAddress: deliveryAddressSchema,
  notes: z.string().trim().max(400).optional(),
  useWallet: z.boolean().optional(),
});

export const verifyDeliveryOtpSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, 'Delivery OTP must be 4 digits'),
  location: geoPointSchema,
  photoFileKey: z.string().trim().optional(),
  notes: z.string().trim().max(300).optional(),
  directCollection: z
    .object({
      method: z.enum([COLLECTION_METHODS.DIRECT_CASH, COLLECTION_METHODS.DIRECT_UPI]),
      amountMinor: z.number().int().positive().optional(),
      upiReference: z.string().trim().max(120).optional(),
    })
    .optional(),
});

export const recordDirectCollectionSchema = z.object({
  bookingItemId: objectIdSchema,
  method: z.enum([COLLECTION_METHODS.DIRECT_CASH, COLLECTION_METHODS.DIRECT_UPI]),
  amountMinor: z.number().int().positive(),
  upiReference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(250).optional(),
});

export const cancelBookingSchema = z.object({
  reason: z.string().trim().min(3).max(300),
  bookingItemId: objectIdSchema.optional(),
});

export const createReviewSchema = z.object({
  bookingId: objectIdSchema,
  bookingItemId: objectIdSchema,
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(600).optional(),
});
