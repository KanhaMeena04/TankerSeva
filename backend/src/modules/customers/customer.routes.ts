import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import { SUPPORTED_LANGUAGES, USER_ROLES } from '@tankerseva/shared-constants';
import { deliveryAddressSchema } from '@tankerseva/shared-schemas';
import { authenticate, requireRoles, type AuthenticatedRequest } from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { generateNumericOtp } from '../../utils/crypto.js';
import { NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { saveDataUriOrUrl } from '../../services/storage.service.js';
import { mapUserToDTO } from '../auth/auth.service.js';
import { getPlatformBusinessConfig } from '../admin/settings.service.js';
import { UserModel } from '../users/user.model.js';
import { CustomerProfileModel } from './customerProfile.model.js';
import {
  applyCustomerReferralCode,
  ensureCustomerReferralCode,
  generateUniqueCustomerCode,
} from './customerReferral.service.js';
import { CustomerWalletTxnModel } from './customerWalletTxn.model.js';
import { customerBusinessRouter } from './customerBusiness.routes.js';

export const customerRouter = Router();

customerRouter.use(authenticate, requireRoles(USER_ROLES.CUSTOMER));
customerRouter.use(customerBusinessRouter);

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  email: z.string().trim().email().optional(),
  avatarUrl: z.string().trim().max(8_000_000).optional(),
  language: z.enum(SUPPORTED_LANGUAGES).optional(),
  fcmToken: z.string().trim().min(10).optional(),
});

const addAddressSchema = deliveryAddressSchema.extend({
  isDefault: z.boolean().optional(),
});

customerRouter.get('/profile', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const [user, profile, config, walletTxns] = await Promise.all([
      UserModel.findById(req.actor!.userId),
      CustomerProfileModel.findOne({ userId: req.actor!.userId }).lean(),
      getPlatformBusinessConfig(),
      CustomerWalletTxnModel.find({ userId: req.actor!.userId })
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);
    if (!user) throw new NotFoundError('Customer');

    const addresses = (profile?.savedAddresses ?? []).map((addr) => ({
      ...addr,
      id: String(addr._id),
      cityId: String(addr.cityId),
      zoneId: addr.zoneId ? String(addr.zoneId) : undefined,
    }));

    let fixedDeliveryPin = profile?.fixedDeliveryPin;
    if (!fixedDeliveryPin) {
      fixedDeliveryPin = generateNumericOtp(4);
      await CustomerProfileModel.findOneAndUpdate(
        { userId: req.actor!.userId },
        { $set: { fixedDeliveryPin } },
        { upsert: true }
      );
    }

    const [referralCode, customerCode] = await Promise.all([
      profile?.referralCode ? Promise.resolve(profile.referralCode) : ensureCustomerReferralCode(req.actor!.userId),
      profile?.customerCode &&
      !(profile.customerCode.startsWith('TSCUS') && user.name.trim().toLowerCase() !== 'customer')
        ? Promise.resolve(profile.customerCode)
        : (async () => {
            const nextCode = await generateUniqueCustomerCode(user.name, user.mobile);
            await CustomerProfileModel.findOneAndUpdate(
              { userId: req.actor!.userId },
              { $setOnInsert: { userId: req.actor!.userId }, $set: { customerCode: nextCode } },
              { upsert: true }
            );
            return nextCode;
          })(),
    ]);

    sendSuccess(res, {
      user: mapUserToDTO(user),
      addresses,
      fixedDeliveryPin,
      customerCode,
      avatarUrl: profile?.avatarUrl ?? null,
      referralCode,
      referredByCode: profile?.referredByCode ?? null,
      walletBalanceMinor: profile?.walletBalanceMinor ?? 0,
      referralEarningsMinor: profile?.referralEarningsMinor ?? 0,
      referralCount: profile?.referralCount ?? 0,
      referralConfig: {
        enabled: config.customerReferralEnabled ?? true,
        referrerRewardMinor: config.customerReferralReferrerRewardMinor ?? 5000,
        welcomeRewardMinor: config.customerReferralWelcomeRewardMinor ?? 5000,
        shareMessage: config.customerReferralShareMessage ?? '',
        posterUrl: config.customerReferralPosterUrl ?? '',
      },
      walletTransactions: walletTxns.map((t) => ({
        ...t,
        id: String(t._id),
      })),
    });
  } catch (err) {
    next(err);
  }
});

customerRouter.post(
  '/referral/apply',
  validateBody(z.object({ referralCode: z.string().trim().min(3).max(24) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await applyCustomerReferralCode({
        userId: req.actor!.userId,
        referralCode: req.body.referralCode,
      });
      sendSuccess(res, result, 'Referral code applied! Bonus added to your wallet.');
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.patch(
  '/profile',
  validateBody(updateProfileSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const update: Record<string, unknown> = {};
      if (req.body.name) update.name = req.body.name;
      if (req.body.email) update.email = req.body.email;
      if (req.body.language) update.language = req.body.language;

      const queryUpdate: Record<string, unknown> = { $set: update };
      if (req.body.fcmToken) {
        queryUpdate.$addToSet = { fcmTokens: req.body.fcmToken };
      }

      const user = await UserModel.findByIdAndUpdate(req.actor!.userId, queryUpdate, { new: true });
      if (!user) throw new NotFoundError('Customer');

      const profileSet: Record<string, unknown> = {};
      if (req.body.avatarUrl !== undefined) {
        profileSet.avatarUrl = req.body.avatarUrl
          ? await saveDataUriOrUrl(req.body.avatarUrl, 'avatars')
          : '';
      }

      if (req.body.name) {
        const existingProf = await CustomerProfileModel.findOne({ userId: req.actor!.userId })
          .select('customerCode')
          .lean();
        if (
          !existingProf?.customerCode ||
          (existingProf.customerCode.startsWith('TSCUS') && user.name.trim().toLowerCase() !== 'customer')
        ) {
          profileSet.customerCode = await generateUniqueCustomerCode(user.name, user.mobile);
        }
      }

      let updatedProfile = null;
      if (Object.keys(profileSet).length > 0) {
        updatedProfile = await CustomerProfileModel.findOneAndUpdate(
          { userId: req.actor!.userId },
          { $setOnInsert: { userId: req.actor!.userId }, $set: profileSet },
          { upsert: true, new: true }
        ).lean();
      }

      sendSuccess(
        res,
        {
          ...mapUserToDTO(user),
          ...(updatedProfile?.customerCode ? { customerCode: updatedProfile.customerCode } : {}),
          ...(updatedProfile?.avatarUrl !== undefined ? { avatarUrl: updatedProfile.avatarUrl } : {}),
        },
        'Profile updated'
      );
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.get('/addresses', async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  try {
    const profile = await CustomerProfileModel.findOne({ userId: req.actor!.userId }).lean();
    const addresses = (profile?.savedAddresses ?? []).map((addr) => ({
      ...addr,
      id: String(addr._id),
      cityId: String(addr.cityId),
      zoneId: addr.zoneId ? String(addr.zoneId) : undefined,
    }));
    sendSuccess(res, addresses);
  } catch (err) {
    next(err);
  }
});

customerRouter.post(
  '/addresses',
  validateBody(addAddressSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      let profile = await CustomerProfileModel.findOne({ userId: req.actor!.userId });
      if (!profile) {
        profile = await CustomerProfileModel.create({ userId: req.actor!.userId });
      }

      if (req.body.isDefault) {
        for (const existing of profile.savedAddresses) {
          existing.isDefault = false;
        }
      }

      profile.savedAddresses.push({
        ...req.body,
        isDefault: Boolean(req.body.isDefault) || profile.savedAddresses.length === 0,
      });
      await profile.save();

      const saved = profile.savedAddresses[profile.savedAddresses.length - 1];
      sendSuccess(
        res,
        {
          id: String(saved._id),
          label: saved.label,
          houseOrFlat: saved.houseOrFlat,
          societyOrBuilding: saved.societyOrBuilding,
          street: saved.street,
          landmark: saved.landmark,
          localityName: saved.localityName,
          cityId: String(saved.cityId),
          zoneId: saved.zoneId ? String(saved.zoneId) : undefined,
          pincode: saved.pincode,
          location: saved.location,
          contactName: saved.contactName,
          contactMobile: saved.contactMobile,
          deliveryInstructions: saved.deliveryInstructions,
          parkingRestrictions: saved.parkingRestrictions,
          isDefault: saved.isDefault,
        },
        'Address saved',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.patch(
  '/addresses/:addressId',
  validateBody(addAddressSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await CustomerProfileModel.findOne({ userId: req.actor!.userId });
      if (!profile) throw new NotFoundError('Customer profile');

      const addr = profile.savedAddresses.find(
        (a) => String(a._id) === req.params.addressId
      );
      if (!addr) throw new NotFoundError('Saved address');

      if (req.body.isDefault) {
        for (const existing of profile.savedAddresses) {
          existing.isDefault = false;
        }
      }

      Object.assign(addr, req.body);
      await profile.save();

      sendSuccess(
        res,
        {
          id: String(addr._id),
          label: addr.label,
          houseOrFlat: addr.houseOrFlat,
          societyOrBuilding: addr.societyOrBuilding,
          street: addr.street,
          landmark: addr.landmark,
          localityName: addr.localityName,
          cityId: String(addr.cityId),
          zoneId: addr.zoneId ? String(addr.zoneId) : undefined,
          pincode: addr.pincode,
          location: addr.location,
          contactName: addr.contactName,
          contactMobile: addr.contactMobile,
          deliveryInstructions: addr.deliveryInstructions,
          parkingRestrictions: addr.parkingRestrictions,
          isDefault: addr.isDefault,
        },
        'Address updated'
      );
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.patch(
  '/addresses/:addressId/default',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await CustomerProfileModel.findOne({ userId: req.actor!.userId });
      if (!profile) throw new NotFoundError('Customer profile');

      const target = profile.savedAddresses.find(
        (a) => String(a._id) === req.params.addressId
      );
      if (!target) throw new NotFoundError('Saved address');

      for (const existing of profile.savedAddresses) {
        existing.isDefault = String(existing._id) === req.params.addressId;
      }
      await profile.save();
      sendSuccess(res, { id: String(target._id), isDefault: true }, 'Default address updated');
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.delete(
  '/addresses/:addressId',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await CustomerProfileModel.updateOne(
        { userId: req.actor!.userId },
        { $pull: { savedAddresses: { _id: req.params.addressId } } }
      );
      sendSuccess(res, { deleted: true }, 'Address removed');
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.post(
  '/regenerate-pin',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const fixedDeliveryPin = generateNumericOtp(4);
      await CustomerProfileModel.findOneAndUpdate(
        { userId: req.actor!.userId },
        { $set: { fixedDeliveryPin } },
        { upsert: true }
      );
      sendSuccess(res, { fixedDeliveryPin }, 'Delivery PIN updated');
    } catch (err) {
      next(err);
    }
  }
);

customerRouter.post(
  '/account-deletion',
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await UserModel.updateOne(
        { _id: req.actor!.userId },
        {
          $set: {
            deletionRequestedAt: new Date(),
            deletionReason: req.body?.reason ?? 'User requested deletion',
          },
        }
      );
      sendSuccess(res, { requested: true }, 'Account deletion request submitted');
    } catch (err) {
      next(err);
    }
  }
);
