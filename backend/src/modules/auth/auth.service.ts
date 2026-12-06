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
import { BadRequestError, ForbiddenError, UnauthorizedError } from '../../utils/errors.js';
import {
  generateNumericOtp,
  hashOtp,
  hashPassword,
  hashToken,
  verifyOtpHash,
  verifyPassword,
} from '../../utils/crypto.js';
import { CustomerProfileModel } from '../customers/customerProfile.model.js';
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
    mustChangePassword: user.mustChangePassword,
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
  const otp = generateNumericOtp(6);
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
      await CustomerProfileModel.create({ userId: user._id });
    }
  } else if (user.isBlocked || !user.isActive) {
    throw new ForbiddenError('Account is suspended or blocked');
  }

  const tokens = await issueAuthTokens(user);
  return { user: mapUserToDTO(user), tokens };
}

export async function loginWithPassword(params: {
  identifier: string;
  password: string;
}): Promise<{ user: UserDTO; tokens: AuthTokens }> {
  const user = await UserModel.findOne({
    $or: [{ mobile: params.identifier }, { email: params.identifier.toLowerCase() }],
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
