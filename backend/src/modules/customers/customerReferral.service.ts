import mongoose from 'mongoose';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { getPlatformBusinessConfig } from '../admin/settings.service.js';
import { CustomerProfileModel } from './customerProfile.model.js';
import { CustomerWalletTxnModel } from './customerWalletTxn.model.js';

export async function generateUniqueCustomerCode(name: string, mobile: string): Promise<string> {
  const cleanName = name.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const namePart = (cleanName || 'USR').slice(0, 3).padEnd(3, 'X');
  const digits = mobile.replace(/\D/g, '');
  const mobilePart = (digits.slice(-4) || '0000').padStart(4, '0');
  const base = `TS${namePart}${mobilePart}`;

  if (!(await CustomerProfileModel.exists({ customerCode: base }))) {
    return base;
  }
  for (let i = 1; i <= 99; i += 1) {
    const candidate = `${base}${i}`;
    if (!(await CustomerProfileModel.exists({ customerCode: candidate }))) {
      return candidate;
    }
  }
  return `${base}${Date.now().toString(36).toUpperCase().slice(-3)}`;
}

export async function ensureCustomerCode(
  userId: string | mongoose.Types.ObjectId,
  name: string,
  mobile: string
): Promise<string> {
  const profile = await CustomerProfileModel.findOne({ userId });
  if (profile?.customerCode) return profile.customerCode;
  const code = await generateUniqueCustomerCode(name, mobile);
  await CustomerProfileModel.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId }, $set: { customerCode: code } },
    { upsert: true }
  );
  return code;
}

export async function generateUniqueCustomerReferralCode(): Promise<string> {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 12; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `TSC${suffix}`;
    const exists = await CustomerProfileModel.exists({ referralCode: candidate });
    if (!exists) return candidate;
  }
  return `TSC${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

export async function ensureCustomerReferralCode(
  userId: string | mongoose.Types.ObjectId
): Promise<string> {
  const profile = await CustomerProfileModel.findOne({ userId });
  if (profile?.referralCode) return profile.referralCode;
  const code = await generateUniqueCustomerReferralCode();
  await CustomerProfileModel.findOneAndUpdate(
    { userId },
    { $setOnInsert: { userId }, $set: { referralCode: code } },
    { upsert: true }
  );
  return code;
}

export async function applyCustomerReferralCode(params: {
  userId: string;
  referralCode: string;
}): Promise<{ applied: boolean; welcomeRewardMinor: number; walletBalanceMinor: number }> {
  const cleanCode = params.referralCode.trim().toUpperCase();
  if (!cleanCode) {
    throw new BadRequestError('Referral code is required');
  }

  const config = await getPlatformBusinessConfig();
  if (config.customerReferralEnabled === false) {
    throw new BadRequestError('Customer referral program is currently paused');
  }

  const [myProfile, referrerProfile] = await Promise.all([
    CustomerProfileModel.findOne({ userId: params.userId }),
    CustomerProfileModel.findOne({ referralCode: cleanCode }),
  ]);

  if (!referrerProfile) {
    throw new NotFoundError('Referral code');
  }
  if (String(referrerProfile.userId) === String(params.userId)) {
    throw new BadRequestError('You cannot use your own referral code');
  }
  if (myProfile?.referredByUserId) {
    throw new BadRequestError('Referral code has already been applied to your account');
  }

  const welcomeRewardMinor = Math.max(0, Number(config.customerReferralWelcomeRewardMinor ?? 5000));
  const referrerRewardMinor = Math.max(0, Number(config.customerReferralReferrerRewardMinor ?? 5000));

  const updatedMine = await CustomerProfileModel.findOneAndUpdate(
    { userId: params.userId, referredByUserId: { $exists: false } },
    {
      $setOnInsert: { userId: params.userId },
      $set: {
        referredByUserId: referrerProfile.userId,
        referredByCode: cleanCode,
      },
      $inc: { walletBalanceMinor: welcomeRewardMinor },
    },
    { upsert: true, new: true }
  );

  if (!updatedMine) {
    throw new BadRequestError('Referral code has already been applied');
  }

  if (welcomeRewardMinor > 0) {
    await CustomerWalletTxnModel.create({
      userId: params.userId,
      type: 'CREDIT',
      category: 'REFERRAL_WELCOME',
      amountMinor: welcomeRewardMinor,
      balanceAfterMinor: updatedMine.walletBalanceMinor ?? welcomeRewardMinor,
      description: `Referral welcome bonus (used code ${cleanCode})`,
    });
  }

  if (referrerRewardMinor > 0) {
    const updatedReferrer = await CustomerProfileModel.findOneAndUpdate(
      { userId: referrerProfile.userId },
      {
        $inc: {
          walletBalanceMinor: referrerRewardMinor,
          referralEarningsMinor: referrerRewardMinor,
          referralCount: 1,
        },
      },
      { new: true }
    );
    await CustomerWalletTxnModel.create({
      userId: referrerProfile.userId,
      type: 'CREDIT',
      category: 'REFERRAL_BONUS',
      amountMinor: referrerRewardMinor,
      balanceAfterMinor: updatedReferrer?.walletBalanceMinor ?? referrerRewardMinor,
      description: `Referral reward for inviting a friend (${cleanCode})`,
    });
  } else {
    await CustomerProfileModel.findOneAndUpdate(
      { userId: referrerProfile.userId },
      { $inc: { referralCount: 1 } }
    );
  }

  return {
    applied: true,
    welcomeRewardMinor,
    walletBalanceMinor: updatedMine.walletBalanceMinor ?? 0,
  };
}
