import mongoose from 'mongoose';
import {
  BOOKING_ITEM_STATUSES,
  SUPPLIER_AVAILABILITY,
  SUPPLIER_VERIFICATION_STATUSES,
  USER_ROLES,
  type SupplierVerificationStatus,
} from '@tankerseva/shared-constants';
import { env } from '../../config/env.js';
import { createSignedFileToken } from '../../services/storage.service.js';
import { encryptSensitiveField, generateCode, hashPassword } from '../../utils/crypto.js';
import { ConflictError, NotFoundError } from '../../utils/errors.js';
import { sendSecurityEmail } from '../../services/messaging.service.js';
import { getPlatformBusinessConfig } from '../admin/settings.service.js';
import { DriverModel } from '../drivers/driver.model.js';
import { SupplierDocumentModel } from './supplierDocument.model.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { UserModel } from '../users/user.model.js';
import { WalletAccountModel } from '../wallets/walletAccount.model.js';
import { WalletTransactionModel } from '../wallets/walletTransaction.model.js';
import { SupplierProfileModel } from './supplierProfile.model.js';

export async function generateUniqueReferralCode(): Promise<string> {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 10; attempt += 1) {
    let suffix = '';
    for (let i = 0; i < 6; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
    const candidate = `TS${suffix}`;
    const exists = await SupplierProfileModel.exists({ referralCode: candidate });
    if (!exists) return candidate;
  }
  return `TS${Date.now().toString(36).toUpperCase().slice(-6)}`;
}

function maskPan(pan: string): string {
  return `${pan.slice(0, 2)}XXXXX${pan.slice(-3)}`;
}

function maskAccountNumber(acc: string): string {
  return `XXXX${acc.slice(-4)}`;
}

function maskAadhaarOrId(val: string): string {
  const clean = val.trim();
  if (clean.length <= 4) return clean;
  return `XXXX-XXXX-${clean.slice(-4)}`;
}

export async function onboardSupplier(params: {
  userId?: string;
  onboardingMode: 'SELF' | 'ADMIN';
  supplierType?: 'INDIVIDUAL_OWNER' | 'MULTIPLE_TANKER_OWNER';
  ownerName: string;
  mobile: string;
  email?: string;
  residentialAddress?: string;
  businessName: string;
  businessType: string;
  businessAddress: string;
  cityId: string;
  zoneIds: string[];
  serviceLocation: { type: 'Point'; coordinates: [number, number] };
  panNumber?: string;
  aadhaarNumber?: string;
  gstNumber?: string;
  bankDetails: {
    accountHolderName: string;
    bankName: string;
    accountNumber: string;
    ifscCode: string;
    upiId?: string;
  };
  temporaryPassword?: string;
  loginPin?: string;
  referralCode?: string;
  ownerPhotoFileKey?: string;
  aadhaarPhotoFileKey?: string;
  panPhotoFileKey?: string;
  autoApproved?: boolean;
}) {
  let user = params.userId
    ? await UserModel.findById(params.userId)
    : await UserModel.findOne({ mobile: params.mobile, role: USER_ROLES.SUPPLIER_OWNER, isDeleted: false });

  if (params.email) {
    const emailConflict = await UserModel.findOne({
      email: params.email.toLowerCase(),
      isDeleted: false,
      ...(user ? { _id: { $ne: user._id } } : {}),
    });
    if (emailConflict) {
      throw new ConflictError('This email is already registered with another account.');
    }
  }

  const mobileLast4 = params.mobile.replace(/\D/g, '').slice(-4);
  const resolvedPin =
    params.loginPin?.trim() ||
    (params.onboardingMode === 'ADMIN' && mobileLast4.length === 4 ? mobileLast4 : undefined);

  if (!user) {
    const tempPass = resolvedPin ?? params.temporaryPassword ?? generateCode('TS');
    const hashed = await hashPassword(tempPass);
    user = await UserModel.create({
      mobile: params.mobile,
      email: params.email,
      name: params.ownerName,
      role: USER_ROLES.SUPPLIER_OWNER,
      passwordHash: hashed,
      loginPinHash: resolvedPin ? hashed : undefined,
      mustChangePassword: params.onboardingMode === 'ADMIN' && !resolvedPin,
    });
  } else if (resolvedPin) {
    const pinHash = await hashPassword(resolvedPin);
    user.loginPinHash = pinHash;
    await user.save();
  }

  const existingProfile = await SupplierProfileModel.findOne({ userId: user._id });
  if (existingProfile) {
    throw new ConflictError('Supplier profile already exists for this account');
  }

  const config = await getPlatformBusinessConfig();
  let initialStatus: SupplierVerificationStatus =
    params.onboardingMode === 'ADMIN'
      ? SUPPLIER_VERIFICATION_STATUSES.APPROVED
      : SUPPLIER_VERIFICATION_STATUSES.PENDING_VERIFICATION;

  if (params.onboardingMode === 'SELF' && params.autoApproved && config.autoApproveSuppliers) {
    initialStatus = SUPPLIER_VERIFICATION_STATUSES.APPROVED;
  }

  const newReferralCode = await generateUniqueReferralCode();
  const inputReferralCode = params.referralCode?.trim().toUpperCase();
  const referrerProfile = inputReferralCode
    ? await SupplierProfileModel.findOne({ referralCode: inputReferralCode, isDeleted: false })
    : null;

  const profile = await SupplierProfileModel.create({
    userId: user._id,
    referralCode: newReferralCode,
    ...(referrerProfile
      ? {
          referredBySupplierId: referrerProfile._id,
          referredByCode: inputReferralCode,
        }
      : {}),
    supplierType:
      params.supplierType ??
      (params.businessType === 'FLEET' ? 'MULTIPLE_TANKER_OWNER' : 'INDIVIDUAL_OWNER'),
    ownerName: params.ownerName,
    mobile: params.mobile,
    email: params.email,
    residentialAddress: params.residentialAddress,
    businessName: params.businessName,
    businessType: params.businessType,
    businessAddress: params.businessAddress,
    cityId: new mongoose.Types.ObjectId(params.cityId),
    zoneIds: params.zoneIds.map((id) => new mongoose.Types.ObjectId(id)),
    serviceLocation: params.serviceLocation,
    ...(params.panNumber?.trim()
      ? {
          panEncrypted: encryptSensitiveField(params.panNumber.trim().toUpperCase()),
          panMasked: maskPan(params.panNumber.trim().toUpperCase()),
        }
      : {}),
    ...(params.aadhaarNumber?.trim()
      ? {
          aadhaarEncrypted: encryptSensitiveField(params.aadhaarNumber.trim()),
          aadhaarMasked: maskAadhaarOrId(params.aadhaarNumber.trim()),
        }
      : {}),
    ...(params.ownerPhotoFileKey?.trim()
      ? { ownerPhotoFileKey: params.ownerPhotoFileKey.trim() }
      : {}),
    ...(params.aadhaarPhotoFileKey?.trim()
      ? { aadhaarPhotoFileKey: params.aadhaarPhotoFileKey.trim() }
      : {}),
    ...(params.panPhotoFileKey?.trim()
      ? { panPhotoFileKey: params.panPhotoFileKey.trim() }
      : {}),
    gstNumber: params.gstNumber,
    bankDetails: {
      accountHolderName: params.bankDetails.accountHolderName,
      bankName: params.bankDetails.bankName,
      accountNumberEncrypted: encryptSensitiveField(params.bankDetails.accountNumber),
      accountNumberMasked: maskAccountNumber(params.bankDetails.accountNumber),
      ifscCode: params.bankDetails.ifscCode.toUpperCase(),
      upiId: params.bankDetails.upiId,
    },
    verificationStatus: initialStatus,
    availability:
      initialStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED
        ? SUPPLIER_AVAILABILITY.ONLINE
        : SUPPLIER_AVAILABILITY.OFFLINE,
    onboardingMode: params.onboardingMode,
    verifiedAt: initialStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED ? new Date() : undefined,
  });

  user.supplierId = profile._id;
  user.name = params.ownerName;

  if (params.email) {
    void sendSecurityEmail({
      toEmail: params.email.toLowerCase(),
      toName: params.ownerName,
      subject:
        initialStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED
          ? 'TankerSeva Partner Approved — Ready for Dispatch'
          : 'TankerSeva Partner Onboarding Submitted',
      htmlContent: `<p>Hi ${params.ownerName},</p><p>Your supplier profile for <strong>${params.businessName}</strong> has been created with status: <strong>${initialStatus}</strong>.</p>`,
    });
  }
  if (params.email) user.email = params.email;
  await user.save();

  const newWallet = await WalletAccountModel.create({ supplierId: profile._id });

  // Dynamic referral reward credit to both referrer and new supplier
  if (referrerProfile) {
    const cfgAny = config as unknown as {
      referralReferrerRewardMinor?: number;
      referralRefereeRewardMinor?: number;
    };
    const referrerRewardMinor = cfgAny.referralReferrerRewardMinor ?? 50000; // default ₹500
    const refereeRewardMinor = cfgAny.referralRefereeRewardMinor ?? 25000; // default ₹250

    if (refereeRewardMinor > 0) {
      newWallet.availableBalanceMinor += refereeRewardMinor;
      await newWallet.save();
      await WalletTransactionModel.create({
        walletId: newWallet._id,
        supplierId: profile._id,
        type: 'CREDIT',
        category: 'REFERRAL_BONUS',
        amountMinor: refereeRewardMinor,
        balanceAfterMinor: newWallet.availableBalanceMinor,
        description: `Referral welcome bonus (used code ${inputReferralCode})`,
      }).catch(() => {});
    }

    if (referrerRewardMinor > 0) {
      const refWallet = await WalletAccountModel.findOneAndUpdate(
        { supplierId: referrerProfile._id },
        {
          $inc: {
            availableBalanceMinor: referrerRewardMinor,
          },
        },
        { new: true, upsert: true }
      );
      if (refWallet) {
        await WalletTransactionModel.create({
          walletId: refWallet._id,
          supplierId: referrerProfile._id,
          type: 'CREDIT',
          category: 'REFERRAL_BONUS',
          amountMinor: referrerRewardMinor,
          balanceAfterMinor: refWallet.availableBalanceMinor,
          description: `Referral bonus: ${params.businessName} joined using your code`,
        }).catch(() => {});
      }
      await SupplierProfileModel.findByIdAndUpdate(referrerProfile._id, {
        $inc: {
          referralCount: 1,
          referralEarningsMinor: referrerRewardMinor,
        },
      });
    }
  }

  return { profile, userId: String(user._id) };
}

export async function createDriverAccount(params: {
  supplierId: string;
  name: string;
  mobile: string;
  licenceNumber?: string;
  aadhaarPhotoFileKey?: string;
  licenceExpiryAt?: string;
  address?: string;
  assignedTankerId?: string;
  temporaryPin?: string;
}) {
  const digits = params.mobile.replace(/\D/g, '');
  const normalizedMobile =
    digits.length === 10
      ? `+91${digits}`
      : digits.length === 12 && digits.startsWith('91')
      ? `+${digits}`
      : params.mobile.trim();

  const existing = await UserModel.findOne({
    mobile: { $in: [params.mobile.trim(), normalizedMobile, digits, digits.slice(-10)] },
    role: USER_ROLES.DRIVER,
    isDeleted: false,
  });
  if (existing) {
    throw new ConflictError('A driver with this mobile number already exists');
  }

  const fallback4 = digits.slice(-4).length === 4 ? digits.slice(-4) : '1234';
  const pin = params.temporaryPin?.trim() || fallback4;
  const hashedPin = await hashPassword(pin);
  const user = await UserModel.create({
    mobile: normalizedMobile,
    name: params.name,
    role: USER_ROLES.DRIVER,
    supplierId: new mongoose.Types.ObjectId(params.supplierId),
    passwordHash: hashedPin,
    loginPinHash: hashedPin,
    mustChangePassword: false,
  });

  const driver = await DriverModel.create({
    userId: user._id,
    supplierId: new mongoose.Types.ObjectId(params.supplierId),
    name: params.name,
    mobile: normalizedMobile,
    licenceNumber: params.licenceNumber?.trim() || 'PENDING_LICENCE',
    aadhaarPhotoFileKey: params.aadhaarPhotoFileKey?.trim() || undefined,
    licenceExpiryAt: params.licenceExpiryAt ? new Date(params.licenceExpiryAt) : undefined,
    address: params.address,
    assignedTankerId: params.assignedTankerId
      ? new mongoose.Types.ObjectId(params.assignedTankerId)
      : undefined,
  });

  if (params.aadhaarPhotoFileKey?.trim()) {
    void SupplierDocumentModel.create({
      supplierId: new mongoose.Types.ObjectId(params.supplierId),
      driverId: driver._id,
      documentType: 'DRIVER_AADHAAR',
      documentNumber: params.licenceNumber?.trim() || undefined,
      fileKey: params.aadhaarPhotoFileKey.trim(),
    }).catch(() => {});
  }

  user.driverId = driver._id;
  await user.save();

  if (params.assignedTankerId) {
    await TankerModel.updateOne(
      { _id: params.assignedTankerId, supplierId: params.supplierId },
      { $set: { assignedDriverId: driver._id } }
    );
  }

  return driver;
}

export async function getSupplierDashboardMetrics(supplierId: string): Promise<{
  profile: Record<string, unknown>;
  metrics: {
    todayBookings: number;
    newRequests: number;
    acceptedBookings: number;
    scheduledBookings: number;
    activeTrips: number;
    completedBookings: number;
    totalEarningsMinor: number;
  };
  wallet: Record<string, unknown>;
  subscription?: Record<string, unknown>;
}> {
  const { BookingItemModel } = await import('../bookings/bookingItem.model.js');
  const { BookingAssignmentModel } = await import('../allocations/bookingAssignment.model.js');
  const { SupplierSubscriptionModel } = await import('../subscriptions/supplierSubscription.model.js');

  const profile = await SupplierProfileModel.findById(supplierId).lean();
  if (!profile) throw new NotFoundError('Supplier profile');

  const startOfDay = new Date();
  startOfDay.setHours(0, 0, 0, 0);

  const [
    todayBookings,
    newRequests,
    acceptedBookings,
    scheduledBookings,
    activeTrips,
    completedBookings,
    wallet,
    subscription,
  ] = await Promise.all([
    BookingItemModel.countDocuments({
      assignedSupplierId: supplierId,
      createdAt: { $gte: startOfDay },
    }),
    BookingAssignmentModel.countDocuments({ supplierId, status: 'OFFERED' }),
    BookingItemModel.countDocuments({
      assignedSupplierId: supplierId,
      status: { $in: [BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED, BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED] },
    }),
    BookingItemModel.countDocuments({
      assignedSupplierId: supplierId,
      supplierVisibleToCustomerAt: { $gt: new Date() },
    }),
    BookingItemModel.countDocuments({
      assignedSupplierId: supplierId,
      status: {
        $in: [
          BOOKING_ITEM_STATUSES.TRIP_STARTED,
          BOOKING_ITEM_STATUSES.APPROACHING,
          BOOKING_ITEM_STATUSES.ARRIVED,
        ],
      },
    }),
    BookingItemModel.countDocuments({
      assignedSupplierId: supplierId,
      status: BOOKING_ITEM_STATUSES.COMPLETED,
    }),
    WalletAccountModel.findOne({ supplierId }).lean(),
    SupplierSubscriptionModel.findOne({
      supplierId,
      status: { $in: ['ACTIVE', 'GRACE_PERIOD'] },
    })
      .sort({ createdAt: -1 })
      .lean(),
  ]);

  const totalEarningsMinor =
    (wallet?.availableBalanceMinor ?? 0) +
    (wallet?.pendingBalanceMinor ?? 0) +
    (wallet?.settledTotalMinor ?? 0);

  const ownerPhotoUrl = profile.ownerPhotoFileKey
    ? /^https?:\/\//i.test(profile.ownerPhotoFileKey)
      ? profile.ownerPhotoFileKey
      : `/api/${env.API_VERSION}/uploads/file/${createSignedFileToken(profile.ownerPhotoFileKey)}`
    : undefined;

  return {
    profile: {
      ...profile,
      id: String(profile._id),
      cityId: String(profile.cityId),
      ownerPhotoUrl,
      profilePhotoUrl: ownerPhotoUrl,
    },
    metrics: {
      todayBookings,
      newRequests,
      acceptedBookings,
      scheduledBookings,
      activeTrips,
      completedBookings,
      totalEarningsMinor,
    },
    wallet: wallet ?? {
      supplierId,
      pendingBalanceMinor: 0,
      availableBalanceMinor: 0,
      onHoldBalanceMinor: 0,
      settledTotalMinor: 0,
      directCashPendingReconciliationMinor: 0,
      currency: 'INR',
    },
    subscription: subscription ? { ...subscription, id: String(subscription._id) } : undefined,
  };
}
