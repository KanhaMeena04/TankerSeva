import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import {
  ROLE_DEFAULT_PERMISSIONS,
  USER_ROLES,
  type Permission,
  type SupportedLanguage,
  type UserRole,
} from '@tankerseva/shared-constants';
import type { AuthTokens, UserDTO } from '@tankerseva/shared-types';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { BadRequestError, ConflictError, ForbiddenError, UnauthorizedError } from '../../utils/errors.js';
import { sendSecurityEmail, sendSmsOtp } from '../../services/messaging.service.js';
import {
  generateNumericOtp,
  hashOtp,
  hashPassword,
  hashToken,
  verifyOtpHash,
  verifyPassword,
} from '../../utils/crypto.js';
import { CustomerProfileModel } from '../customers/customerProfile.model.js';
import {
  applyCustomerReferralCode,
  ensureCustomerReferralCode,
  generateUniqueCustomerCode,
  generateUniqueCustomerReferralCode,
} from '../customers/customerReferral.service.js';
import { UserModel, type IUser } from '../users/user.model.js';
import { OtpSessionModel } from './otpSession.model.js';
import { RefreshTokenModel } from './refreshToken.model.js';

function parseDurationSeconds(duration: string, fallbackSeconds: number): number {
  const match = /^(\d+)([smhd])$/.exec(duration.trim());
  if (!match) return fallbackSeconds;
  const amount = Number(match[1]);
  const unit = match[2];
  const multipliers: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
  return amount * (multipliers[unit] ?? 1);
}

export function mapUserToDTO(user: IUser): UserDTO {
  const defaultPerms = ROLE_DEFAULT_PERMISSIONS[user.role] ?? [];
  const permissions = Array.from(new Set([...defaultPerms, ...(user.customPermissions ?? [])])) as Permission[];
  return {
    id: String(user._id),
    mobile: user.mobile,
    email: user.email,
    name: user.name,
    role: user.role,
    permissions,
    assignedCityIds: (user.assignedCityIds ?? []).map((id) => String(id)),
    language: user.language,
    isActive: user.isActive,
    isBlocked: user.isBlocked,
    mustChangePassword: Boolean(user.mustChangePassword || user.mustChangePin),
    createdAt: user.createdAt.toISOString(),
  };
}

async function issueAuthTokens(user: IUser, familyId?: string): Promise<AuthTokens> {
  const accessExpiresSeconds = parseDurationSeconds(env.JWT_ACCESS_EXPIRES_IN, 900);
  const refreshExpiresSeconds = parseDurationSeconds(env.JWT_REFRESH_EXPIRES_IN, 2592000);

  const accessToken = jwt.sign(
    {
      sub: String(user._id),
      role: user.role,
      tokenVersion: user.tokenVersion,
    },
    env.JWT_ACCESS_SECRET,
    { expiresIn: accessExpiresSeconds }
  );

  const rawRefresh = crypto.randomBytes(48).toString('hex');
  const tokenFamily = familyId ?? crypto.randomUUID();
  const refreshToken = `${tokenFamily}.${rawRefresh}`;

  await RefreshTokenModel.create({
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    familyId: tokenFamily,
    expiresAt: new Date(Date.now() + refreshExpiresSeconds * 1000),
  });

  return {
    accessToken,
    refreshToken,
    expiresInSeconds: accessExpiresSeconds,
  };
}

export async function requestOtp(params: {
  mobile: string;
  role: UserRole;
  purpose: 'LOGIN' | 'REGISTER' | 'PASSWORD_RESET';
}): Promise<{ expiresInSeconds: number; devOtp?: string }> {
  if (params.purpose === 'REGISTER') {
    const existing = await UserModel.findOne({
      mobile: params.mobile,
      role: params.role,
      isDeleted: false,
    });
    if (existing) {
      throw new ConflictError('Mobile number is already registered. Please login instead.');
    }
  }

  const isReviewerAccount =
    env.PLAY_REVIEW_ACCESS_ENABLED &&
    ((params.mobile === '+919999000111' && params.role === USER_ROLES.CUSTOMER) ||
      (params.mobile === '+919999000222' && params.role === USER_ROLES.SUPPLIER_OWNER));
  const otp = isReviewerAccount ? '123456' : generateNumericOtp(6);
  const subject = `${params.mobile}:${params.role}`;
  const otpHash = hashOtp(otp, subject);

  await OtpSessionModel.create({
    mobile: params.mobile,
    role: params.role,
    purpose: params.purpose,
    otpHash,
    maxAttempts: env.OTP_MAX_ATTEMPTS,
    expiresAt: new Date(Date.now() + env.OTP_EXPIRY_SECONDS * 1000),
  });

  if (isReviewerAccount) {
    logger.info({ mobile: params.mobile, role: params.role }, 'Play Store reviewer OTP session issued');
  } else {
    await sendSmsOtp(params.mobile, otp);
  }
  logger.info({ mobile: params.mobile, role: params.role }, 'OTP generated and queued for SMS');

  return {
    expiresInSeconds: env.OTP_EXPIRY_SECONDS,
    ...(env.NODE_ENV === 'development' || env.NODE_ENV === 'test' ? { devOtp: otp } : {}),
  };
}

export async function verifyOtpAndAuthenticate(params: {
  mobile: string;
  otp: string;
  role: UserRole;
  name?: string;
  language?: SupportedLanguage;
  referralCode?: string;
}): Promise<{ user: UserDTO; tokens: AuthTokens }> {
  const session = await OtpSessionModel.findOne({
    mobile: params.mobile,
    role: params.role,
    consumedAt: { $exists: false },
  }).sort({ createdAt: -1 });

  if (!session || session.expiresAt.getTime() < Date.now()) {
    throw new UnauthorizedError('OTP has expired or was not requested');
  }

  if (session.attempts >= session.maxAttempts) {
    throw new UnauthorizedError('Maximum OTP verification attempts exceeded');
  }

  const subject = `${params.mobile}:${params.role}`;
  const valid = verifyOtpHash(params.otp, subject, session.otpHash);

  if (!valid) {
    session.attempts += 1;
    await session.save();
    throw new UnauthorizedError('Invalid OTP');
  }

  session.consumedAt = new Date();
  await session.save();

  let user = await UserModel.findOne({
    mobile: params.mobile,
    role: params.role,
    isDeleted: false,
  });

  if (!user) {
    if (params.role === USER_ROLES.DRIVER) {
      throw new ForbiddenError('Driver account must be created by a verified supplier');
    }

    user = await UserModel.create({
      mobile: params.mobile,
      name: params.name ?? (params.role === USER_ROLES.CUSTOMER ? 'Customer' : 'Supplier Owner'),
      role: params.role,
      language: params.language ?? 'en',
    });

    if (params.role === USER_ROLES.CUSTOMER) {
      const [referralCode, customerCode] = await Promise.all([
        generateUniqueCustomerReferralCode(),
        generateUniqueCustomerCode(user.name, user.mobile),
      ]);
      await CustomerProfileModel.create({ userId: user._id, referralCode, customerCode });
      if (params.referralCode?.trim()) {
        await applyCustomerReferralCode({
          userId: String(user._id),
          referralCode: params.referralCode,
        }).catch(() => {});
      }
    }
  } else if (user.isBlocked || !user.isActive) {
    throw new ForbiddenError('Account is suspended or blocked');
  } else if (params.role === USER_ROLES.CUSTOMER) {
    const incomingName = params.name?.trim();
    if (incomingName && incomingName.toLowerCase() !== 'customer' && user.name !== incomingName) {
      user.name = incomingName;
      await user.save();
    }

    await Promise.all([
      ensureCustomerReferralCode(user._id),
      (async () => {
        const prof = await CustomerProfileModel.findOne({ userId: user._id })
          .select('customerCode')
          .lean();
        if (
          !prof?.customerCode ||
          (prof.customerCode.startsWith('TSCUS') && user.name.trim().toLowerCase() !== 'customer')
        ) {
          const nextCode = await generateUniqueCustomerCode(user.name, user.mobile);
          await CustomerProfileModel.updateOne(
            { userId: user._id },
            { $set: { customerCode: nextCode } }
          );
        }
      })(),
    ]).catch(() => {});
  }

  const tokens = await issueAuthTokens(user);
  return { user: mapUserToDTO(user), tokens };
}

export async function loginWithPassword(params: {
  identifier: string;
  password: string;
}): Promise<{ user: UserDTO; tokens: AuthTokens }> {
  const identifier = params.identifier.trim();
  const email = identifier.toLowerCase();
  const digits = identifier.replace(/\D/g, '');
  const mobileCandidates = [identifier];

  if (/^\d{10}$/.test(digits)) {
    mobileCandidates.push(`+91${digits}`);
  } else if (/^91\d{10}$/.test(digits)) {
    mobileCandidates.push(`+${digits}`);
  } else if (/^\+91\d{10}$/.test(identifier)) {
    mobileCandidates.push(digits);
  }

  const user = await UserModel.findOne({
    $or: [
      { mobile: { $in: [...new Set(mobileCandidates)] } },
      ...(identifier.includes('@') ? [{ email }] : []),
    ],
    isDeleted: false,
  }).select('+passwordHash');

  if (!user || !user.passwordHash) {
    throw new UnauthorizedError('Invalid credentials');
  }

  if (user.isBlocked || !user.isActive) {
    throw new ForbiddenError('Account is suspended or blocked');
  }

  const matched = await verifyPassword(params.password, user.passwordHash);
  if (!matched) {
    throw new UnauthorizedError('Invalid credentials');
  }

  const tokens = await issueAuthTokens(user);
  return { user: mapUserToDTO(user), tokens };
}

export async function registerSupplierWithPin(params: {
  name: string;
  mobile: string;
  pin: string;
  email?: string;
}): Promise<{ user: UserDTO; tokens: AuthTokens }> {
  const existing = await UserModel.findOne({
    mobile: params.mobile,
    role: USER_ROLES.SUPPLIER_OWNER,
    isDeleted: false,
  });

  if (existing) {
    throw new ConflictError('Supplier account already exists for this mobile. Please login.');
  }

  if (params.email) {
    const emailConflict = await UserModel.findOne({
      email: params.email.toLowerCase(),
      isDeleted: false,
    });
    if (emailConflict) {
      throw new ConflictError('This email is already registered with another account.');
    }
  }

  const loginPinHash = await hashPassword(params.pin);
  const user = await UserModel.create({
    mobile: params.mobile,
    email: params.email?.toLowerCase(),
    name: params.name,
    role: USER_ROLES.SUPPLIER_OWNER,
    loginPinHash,
    passwordHash: loginPinHash,
    language: 'en',
  });

  if (params.email) {
    await sendSecurityEmail({
      toEmail: params.email.toLowerCase(),
      toName: params.name,
      subject: 'TankerSeva Partner Account Created',
      htmlContent: `<p>Hi ${params.name},</p><p>Your TankerSeva Partner account for <strong>${params.mobile}</strong> has been created with a 4-digit security PIN.</p><p>Please complete your business &amp; KYC onboarding in the app. Admin approval is required before receiving bookings.</p>`,
    });
  }

  const tokens = await issueAuthTokens(user);
  return { user: mapUserToDTO(user), tokens };
}

export async function loginWithPin(params: {
  mobile: string;
  pin: string;
  role: UserRole;
}): Promise<{ user: UserDTO; tokens: AuthTokens }> {
  const raw = params.mobile.trim();
  const digits = raw.replace(/\D/g, '');
  const mobileCandidates = new Set<string>([raw]);
  if (/^\d{10}$/.test(digits)) {
    mobileCandidates.add(`+91${digits}`);
    mobileCandidates.add(`91${digits}`);
    mobileCandidates.add(digits);
  } else if (/^91\d{10}$/.test(digits)) {
    mobileCandidates.add(`+${digits}`);
    mobileCandidates.add(digits.slice(2));
  }

  const user = await UserModel.findOne({
    mobile: { $in: [...mobileCandidates] },
    role: params.role,
    isDeleted: false,
  }).select('+loginPinHash +passwordHash');

  if (!user) {
    throw new UnauthorizedError('Invalid mobile number or 4-digit PIN');
  }

  if (user.isBlocked || !user.isActive) {
    throw new ForbiddenError('Account is suspended or blocked');
  }

  if (user.pinLockedUntil && user.pinLockedUntil.getTime() > Date.now()) {
    const minsLeft = Math.ceil((user.pinLockedUntil.getTime() - Date.now()) / 60000);
    throw new ForbiddenError(`Too many failed PIN attempts. Try again in ${minsLeft} minute(s).`);
  }

  const hashToCheck = user.loginPinHash ?? user.passwordHash;
  if (!hashToCheck) {
    throw new UnauthorizedError('4-digit PIN is not set for this account. Please use OTP login.');
  }

  const matched = await verifyPassword(params.pin, hashToCheck);
  if (!matched) {
    user.pinFailedAttempts = (user.pinFailedAttempts ?? 0) + 1;
    if (user.pinFailedAttempts >= 5) {
      user.pinLockedUntil = new Date(Date.now() + 15 * 60 * 1000);
      user.pinFailedAttempts = 0;
    }
    await user.save();
    throw new UnauthorizedError('Invalid mobile number or 4-digit PIN');
  }

  if (user.pinFailedAttempts > 0 || user.pinLockedUntil) {
    user.pinFailedAttempts = 0;
    user.pinLockedUntil = undefined;
    await user.save();
  }

  const tokens = await issueAuthTokens(user);
  return { user: mapUserToDTO(user), tokens };
}

export async function changeUserPin(params: {
  userId: string;
  currentPin?: string;
  newPin: string;
}): Promise<void> {
  const user = await UserModel.findById(params.userId).select('+loginPinHash +passwordHash');
  if (!user) throw new UnauthorizedError('User not found');

  const existingHash = user.loginPinHash ?? user.passwordHash;
  if (existingHash && !user.mustChangePin) {
    if (!params.currentPin) {
      throw new BadRequestError('Current PIN is required');
    }
    const ok = await verifyPassword(params.currentPin, existingHash);
    if (!ok) throw new UnauthorizedError('Current PIN is incorrect');
  }

  const newHash = await hashPassword(params.newPin);
  user.loginPinHash = newHash;
  user.mustChangePin = false;
  user.pinFailedAttempts = 0;
  user.pinLockedUntil = undefined;
  user.tokenVersion += 1;
  await user.save();
}

export async function resetPinWithOtp(params: {
  mobile: string;
  otp: string;
  role: UserRole;
  newPin: string;
}): Promise<{ user: UserDTO; tokens: AuthTokens }> {
  const session = await OtpSessionModel.findOne({
    mobile: params.mobile,
    role: params.role,
    consumedAt: { $exists: false },
  }).sort({ createdAt: -1 });

  if (!session || session.expiresAt.getTime() < Date.now()) {
    throw new UnauthorizedError('OTP has expired or was not requested');
  }

  if (session.attempts >= session.maxAttempts) {
    throw new UnauthorizedError('Maximum OTP verification attempts exceeded');
  }

  const subject = `${params.mobile}:${params.role}`;
  const valid = verifyOtpHash(params.otp, subject, session.otpHash);

  if (!valid) {
    session.attempts += 1;
    await session.save();
    throw new UnauthorizedError('Invalid OTP');
  }

  const user = await UserModel.findOne({
    mobile: params.mobile,
    role: params.role,
    isDeleted: false,
  }).select('+loginPinHash +passwordHash');

  if (!user) {
    throw new UnauthorizedError('No account found with this mobile number and role');
  }

  session.consumedAt = new Date();
  await session.save();

  const newHash = await hashPassword(params.newPin);
  user.loginPinHash = newHash;
  user.mustChangePin = false;
  user.pinFailedAttempts = 0;
  user.pinLockedUntil = undefined;
  user.tokenVersion += 1;
  await user.save();

  const tokens = await issueAuthTokens(user);
  return { user: mapUserToDTO(user), tokens };
}

export async function rotateRefreshToken(rawRefreshToken: string): Promise<AuthTokens> {
  const tokenHash = hashToken(rawRefreshToken);
  const existing = await RefreshTokenModel.findOne({ tokenHash });

  if (!existing) {
    throw new UnauthorizedError('Invalid refresh token');
  }

  if (existing.revokedAt) {
    // Possible token theft/reuse: revoke entire token family
    await RefreshTokenModel.updateMany(
      { familyId: existing.familyId, revokedAt: { $exists: false } },
      { $set: { revokedAt: new Date() } }
    );
    throw new UnauthorizedError('Refresh token reuse detected. Session revoked.');
  }

  if (existing.expiresAt.getTime() < Date.now()) {
    throw new UnauthorizedError('Refresh token expired');
  }

  const user = await UserModel.findById(existing.userId);
  if (!user || user.isDeleted || !user.isActive || user.isBlocked) {
    throw new UnauthorizedError('User is inactive');
  }

  const newTokens = await issueAuthTokens(user, existing.familyId);
  existing.revokedAt = new Date();
  existing.replacedByHash = hashToken(newTokens.refreshToken);
  await existing.save();

  return newTokens;
}

export async function revokeSession(userId: string, refreshToken?: string): Promise<void> {
  if (refreshToken) {
    await RefreshTokenModel.updateOne(
      { tokenHash: hashToken(refreshToken) },
      { $set: { revokedAt: new Date() } }
    );
    return;
  }
  await RefreshTokenModel.updateMany(
    { userId, revokedAt: { $exists: false } },
    { $set: { revokedAt: new Date() } }
  );
  await UserModel.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } });
}

export async function changeUserPassword(params: {
  userId: string;
  currentPassword?: string;
  newPassword: string;
}): Promise<void> {
  const user = await UserModel.findById(params.userId).select('+passwordHash');
  if (!user) throw new UnauthorizedError('User not found');

  if (user.passwordHash && !user.mustChangePassword) {
    if (!params.currentPassword) {
      throw new BadRequestError('Current password is required');
    }
    const ok = await verifyPassword(params.currentPassword, user.passwordHash);
    if (!ok) throw new UnauthorizedError('Current password is incorrect');
  }

  user.passwordHash = await hashPassword(params.newPassword);
  user.mustChangePassword = false;
  user.tokenVersion += 1;
  await user.save();
}

export async function checkMobileRegistered(params: {
  mobile: string;
  role: UserRole;
}): Promise<{ registered: boolean }> {
  const raw = params.mobile.trim();
  const digits = raw.replace(/\D/g, '');
  const candidates = new Set<string>([raw]);
  if (/^\d{10}$/.test(digits)) {
    candidates.add(`+91${digits}`);
    candidates.add(`91${digits}`);
    candidates.add(digits);
  } else if (/^91\d{10}$/.test(digits)) {
    candidates.add(`+${digits}`);
    candidates.add(digits.slice(2));
  }

  const existing = await UserModel.findOne({
    mobile: { $in: [...candidates] },
    role: params.role,
    isDeleted: false,
  })
    .select('_id')
    .lean();

  return { registered: Boolean(existing) };
}
