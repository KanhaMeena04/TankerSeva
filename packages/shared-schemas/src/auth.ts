import { z } from 'zod';
import { SUPPORTED_LANGUAGES, USER_ROLES } from '@tankerseva/shared-constants';

export const mobileSchema = z
  .string()
  .trim()
  .regex(/^\+?[1-9]\d{9,14}$/, 'Enter a valid mobile number with country code or 10 digits');

export const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-f\d]{24}$/i, 'Invalid identifier format');

export const geoPointSchema = z.object({
  type: z.literal('Point').default('Point'),
  coordinates: z.tuple([
    z.number().min(-180).max(180), // longitude
    z.number().min(-90).max(90), // latitude
  ]),
});

export const requestOtpSchema = z.object({
  mobile: mobileSchema,
  purpose: z.enum(['LOGIN', 'REGISTER', 'PASSWORD_RESET']).default('LOGIN'),
  role: z
    .enum([USER_ROLES.CUSTOMER, USER_ROLES.SUPPLIER_OWNER, USER_ROLES.DRIVER])
    .default(USER_ROLES.CUSTOMER),
});

export const verifyOtpSchema = z.object({
  mobile: mobileSchema,
  otp: z.string().trim().regex(/^\d{4,6}$/, 'OTP must be 4 to 6 digits'),
  role: z
    .enum([USER_ROLES.CUSTOMER, USER_ROLES.SUPPLIER_OWNER, USER_ROLES.DRIVER])
    .default(USER_ROLES.CUSTOMER),
  name: z.string().trim().min(2).max(100).optional(),
  language: z.enum(SUPPORTED_LANGUAGES).optional(),
  referralCode: z.string().trim().max(24).optional(),
});

export const passwordLoginSchema = z.object({
  identifier: z.string().trim().min(3, 'Mobile or email is required'),
  password: z.string().min(6, 'Password must be at least 6 characters'),
});

export const pinLoginSchema = z.object({
  mobile: mobileSchema,
  pin: z.string().trim().regex(/^\d{4}$/, 'PIN must be 4 digits'),
  role: z
    .enum([USER_ROLES.CUSTOMER, USER_ROLES.SUPPLIER_OWNER, USER_ROLES.DRIVER])
    .default(USER_ROLES.SUPPLIER_OWNER),
});

export const supplierPinRegisterSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  mobile: mobileSchema,
  pin: z.string().trim().regex(/^\d{4}$/, 'Set a 4-digit login PIN'),
  email: z.string().trim().email().optional(),
});

export const refreshTokenSchema = z.object({
  refreshToken: z.string().min(20),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(6).optional(),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Must contain an uppercase letter')
    .regex(/[0-9]/, 'Must contain a number'),
});
