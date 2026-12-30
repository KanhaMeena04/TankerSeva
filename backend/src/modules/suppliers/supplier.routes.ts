import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import {
  PERMISSIONS,
  SUPPLIER_AVAILABILITY,
  SUPPLIER_VERIFICATION_STATUSES,
  USER_ROLES,
} from '@tankerseva/shared-constants';
import {
  createDriverSchema,
  createTankerSchema,
  supplierOnboardingSchema,
  updateSupplierAvailabilitySchema,
  updateTankerStatusSchema,
} from '@tankerseva/shared-schemas';
import {
  authenticate,
  requireAdminPermissions,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { encryptSensitiveField, hashPassword } from '../../utils/crypto.js';
import { ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { UserModel } from '../users/user.model.js';
import { sendSuccess } from '../../utils/response.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { CustomerReviewModel } from '../bookings/customerReview.model.js';
import { DriverModel } from '../drivers/driver.model.js';
import { SettlementModel } from '../settlements/settlement.model.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { WalletAccountModel } from '../wallets/walletAccount.model.js';
import { WalletTransactionModel } from '../wallets/walletTransaction.model.js';
import { runDailySettlementBatch } from '../wallets/wallet.service.js';
import { SupplierDocumentModel } from './supplierDocument.model.js';
import { SupplierProfileModel } from './supplierProfile.model.js';
import {
  createDriverAccount,
  generateUniqueReferralCode,
  getSupplierDashboardMetrics,
  onboardSupplier,
} from './supplier.service.js';
import { getBidAgreementConfig } from '../admin/settings.service.js';
import { supplierV2Router } from './supplierV2.routes.js';

export const supplierRouter = Router();
supplierRouter.use(supplierV2Router);

// Self-registration for Supplier Owner
supplierRouter.post(
  '/suppliers/register',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(supplierOnboardingSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { profile } = await onboardSupplier({
        userId: req.actor!.userId,
        onboardingMode: 'SELF',
        ...req.body,
      });
      sendSuccess(res, { ...profile.toObject(), id: String(profile._id) }, 'Supplier registered', 201);
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/suppliers/agreement-template',
  authenticate,
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cfg = await getBidAgreementConfig();
      sendSuccess(res, cfg);
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/suppliers/dashboard',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      if (!req.actor!.supplierId) throw new NotFoundError('Supplier profile');
      const dashboard = await getSupplierDashboardMetrics(req.actor!.supplierId);
      sendSuccess(res, dashboard);
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.patch(
  '/suppliers/availability',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(updateSupplierAvailabilitySchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const existing = await SupplierProfileModel.findById(req.actor!.supplierId);
      if (!existing) throw new NotFoundError('Supplier profile');

      if (
        req.body.availability === SUPPLIER_AVAILABILITY.ONLINE &&
        existing.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED
      ) {
        throw new ForbiddenError(
          'Your profile is under Admin review. You can go Online only after Admin approval.'
        );
      }

      existing.availability = req.body.availability;
      await existing.save();
      sendSuccess(res, { ...existing.toObject(), id: String(existing._id) }, 'Availability updated');
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.patch(
  '/suppliers/profile-photo',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(z.object({ photoUrl: z.string().trim().min(4).max(1000) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const photoUrl = req.body.photoUrl.trim();
      const updatedProfile = await SupplierProfileModel.findByIdAndUpdate(
        req.actor!.supplierId,
        { $set: { ownerPhotoFileKey: photoUrl } },
        { new: true }
      );
      if (!updatedProfile) throw new NotFoundError('Supplier profile');
      sendSuccess(res, { ownerPhotoUrl: photoUrl, profilePhotoUrl: photoUrl }, 'Profile photo updated');
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.patch(
  '/suppliers/profile',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(
    z.object({
      ownerName: z.string().trim().min(2).max(100).optional(),
      businessName: z.string().trim().min(2).max(140).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updates: Record<string, string> = {};
      if (req.body.ownerName) updates.ownerName = req.body.ownerName.trim();
      if (req.body.businessName) updates.businessName = req.body.businessName.trim();
      if (Object.keys(updates).length === 0) {
        const existing = await SupplierProfileModel.findById(req.actor!.supplierId).lean();
        if (!existing) throw new NotFoundError('Supplier profile');
        sendSuccess(res, { ...existing, id: String(existing._id) });
        return;
      }

      const [updatedProfile] = await Promise.all([
        SupplierProfileModel.findByIdAndUpdate(
          req.actor!.supplierId,
          { $set: updates },
          { new: true }
        ),
        req.body.ownerName
          ? UserModel.findByIdAndUpdate(req.actor!.userId, {
              $set: { name: req.body.ownerName.trim() },
            })
          : Promise.resolve(null),
      ]);
      if (!updatedProfile) throw new NotFoundError('Supplier profile');
      sendSuccess(
        res,
        { ...updatedProfile.toObject(), id: String(updatedProfile._id) },
        'Profile updated'
      );
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.patch(
  '/suppliers/bank-details',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(
    z.object({
      accountHolderName: z.string().trim().min(2).max(120),
      bankName: z.string().trim().min(2).max(120),
      accountNumber: z.string().trim().min(6).max(24),
      ifscCode: z.string().trim().regex(/^[A-Z]{4}0[A-Z0-9]{6}$/, 'Invalid IFSC code'),
      upiId: z.string().trim().max(100).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const acc = req.body.accountNumber.trim();
      const masked = `XXXX${acc.slice(-4)}`;
      const updated = await SupplierProfileModel.findByIdAndUpdate(
        req.actor!.supplierId,
        {
          $set: {
            bankDetails: {
              accountHolderName: req.body.accountHolderName.trim(),
              bankName: req.body.bankName.trim(),
              accountNumberEncrypted: encryptSensitiveField(acc),
              accountNumberMasked: masked,
              ifscCode: req.body.ifscCode.trim().toUpperCase(),
              upiId: req.body.upiId?.trim() || undefined,
            },
          },
        },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Supplier profile');
      sendSuccess(
        res,
        { bankDetails: updated.bankDetails },
        'Bank details updated successfully'
      );
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/suppliers/referral-summary',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await SupplierProfileModel.findById(req.actor!.supplierId);
      if (!profile) throw new NotFoundError('Supplier profile');

      if (!profile.referralCode) {
        profile.referralCode = await generateUniqueReferralCode();
        await profile.save();
      }

      const referred = await SupplierProfileModel.find({
        referredBySupplierId: profile._id,
        isDeleted: false,
      })
        .select('ownerName businessName verificationStatus createdAt')
        .sort({ createdAt: -1 })
        .limit(50)
        .lean();

      const { getPlatformBusinessConfig } = await import('../admin/settings.service.js');
      const bizCfg = await getPlatformBusinessConfig();

      sendSuccess(res, {
        referralCode: profile.referralCode,
        referralCount: profile.referralCount ?? referred.length,
        referralEarningsMinor: profile.referralEarningsMinor ?? 0,
        referrerRewardMinor: 50000,
        refereeRewardMinor: 25000,
        shareMessage: bizCfg.supplierReferralShareMessage ?? '',
        posterUrl: bizCfg.supplierReferralPosterUrl ?? '',
        playStoreUrl:
          'https://play.google.com/store/apps/details?id=in.fouroclocktechnologies.tankerseva.partner',
        referrals: referred.map((r) => ({
          id: String(r._id),
          ownerName: r.ownerName,
          businessName: r.businessName,
          verificationStatus: r.verificationStatus,
          createdAt: r.createdAt,
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.post(
  '/suppliers/bookings/:bookingItemId/rate-customer',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF, USER_ROLES.DRIVER),
  validateBody(
    z.object({
      rating: z.number().int().min(1).max(5),
      comment: z.string().trim().max(500).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await BookingItemModel.findById(req.params.bookingItemId);
      if (!item) throw new NotFoundError('Booking item');

      const doc = await CustomerReviewModel.findOneAndUpdate(
        { bookingItemId: item._id, createdByUserId: req.actor!.userId },
        {
          $set: {
            bookingId: item.bookingId,
            supplierId: item.assignedSupplierId ?? req.actor!.supplierId,
            rating: req.body.rating,
            comment: req.body.comment || undefined,
          },
        },
        { upsert: true, new: true }
      );

      sendSuccess(
        res,
        { id: String(doc._id), rating: doc.rating, comment: doc.comment },
        'Customer review saved',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.post(
  '/suppliers/documents',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await SupplierDocumentModel.create({
        supplierId: req.actor!.supplierId,
        tankerId: req.body.tankerId,
        driverId: req.body.driverId,
        documentType: req.body.documentType,
        documentNumber: req.body.documentNumber,
        fileKey: req.body.fileKey,
        expiryDate: req.body.expiryDate ? new Date(req.body.expiryDate) : undefined,
      });
      sendSuccess(res, doc, 'Document uploaded', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Fleet / Tankers
supplierRouter.get(
  '/tankers',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const tankers = await TankerModel.find({
        supplierId: req.actor!.supplierId,
        isDeleted: false,
      })
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(
        res,
        tankers.map((t) => ({ ...t, id: String(t._id), supplierId: String(t.supplierId), cityId: String(t.cityId) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.post(
  '/tankers',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(createTankerSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const tanker = await TankerModel.create({
        ...req.body,
        supplierId: req.actor!.supplierId,
        insuranceExpiryAt: req.body.insuranceExpiryAt ? new Date(req.body.insuranceExpiryAt) : undefined,
        fitnessExpiryAt: req.body.fitnessExpiryAt ? new Date(req.body.fitnessExpiryAt) : undefined,
        permitExpiryAt: req.body.permitExpiryAt ? new Date(req.body.permitExpiryAt) : undefined,
      });
      sendSuccess(res, { ...tanker.toObject(), id: String(tanker._id) }, 'Tanker registered', 201);
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.patch(
  '/tankers/:tankerId/status',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(updateTankerStatusSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await TankerModel.findOneAndUpdate(
        { _id: req.params.tankerId, supplierId: req.actor!.supplierId },
        { $set: { status: req.body.status } },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Tanker');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'Tanker status updated');
    } catch (err) {
      next(err);
    }
  }
);

// Drivers (Supplier management + Driver trip access)
supplierRouter.get(
  '/drivers',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const drivers = await DriverModel.find({
        supplierId: req.actor!.supplierId,
        isDeleted: false,
      })
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(
        res,
        drivers.map((d) => ({ ...d, id: String(d._id), supplierId: String(d.supplierId) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/drivers/cash-ledger',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const supplierId = req.actor!.supplierId;
      if (!supplierId) {
        sendSuccess(res, { drivers: [], totalCodMinor: 0, totalOnlineMinor: 0 });
        return;
      }
      const [drivers, items] = await Promise.all([
        DriverModel.find({ supplierId, isDeleted: false }).lean(),
        BookingItemModel.find({
          assignedSupplierId: supplierId,
          status: 'DELIVERED',
        })
          .select('assignedDriverId remainingPaymentStatus remainingCollectionMethod pricing')
          .lean(),
      ]);

      const byDriver = new Map<
        string,
        { codMinor: number; onlineMinor: number; deliveredCount: number }
      >();
      for (const it of items) {
        if (!it.assignedDriverId) continue;
        const dId = String(it.assignedDriverId);
        const cur = byDriver.get(dId) ?? { codMinor: 0, onlineMinor: 0, deliveredCount: 0 };
        cur.deliveredCount += 1;
        const remMinor = it.pricing?.remainingAmountMinor ?? 0;
        if (it.remainingPaymentStatus === 'PAID') {
          if (it.remainingCollectionMethod === 'ONLINE_GATEWAY') {
            cur.onlineMinor += remMinor;
          } else {
            cur.codMinor += remMinor;
          }
        }
        byDriver.set(dId, cur);
      }

      let totalCodMinor = 0;
      let totalOnlineMinor = 0;
      const rows = drivers.map((d) => {
        const stats = byDriver.get(String(d._id)) ?? {
          codMinor: 0,
          onlineMinor: 0,
          deliveredCount: 0,
        };
        totalCodMinor += stats.codMinor;
        totalOnlineMinor += stats.onlineMinor;
        return {
          driverId: String(d._id),
          name: d.name,
          mobile: d.mobile,
          codCollectedMinor: stats.codMinor,
          onlineCollectedMinor: stats.onlineMinor,
          deliveredCount: stats.deliveredCount,
          totalDeliveriesCompleted: d.totalDeliveriesCompleted ?? stats.deliveredCount,
          onTimeDeliveries: d.onTimeDeliveries ?? 0,
          onTimeBonusMinor: d.onTimeBonusMinor ?? 0,
        };
      });

      sendSuccess(res, { drivers: rows, totalCodMinor, totalOnlineMinor });
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.post(
  '/drivers',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(createDriverSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const driver = await createDriverAccount({
        supplierId: req.actor!.supplierId!,
        ...req.body,
      });
      sendSuccess(res, { ...driver.toObject(), id: String(driver._id) }, 'Driver created', 201);
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.patch(
  '/drivers/:driverId/pin',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(
    z.object({
      pin: z.string().trim().regex(/^\d{4}$/, 'Login PIN must be 4 digits'),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const driver = await DriverModel.findOne({
        _id: req.params.driverId,
        supplierId: req.actor!.supplierId,
        isDeleted: false,
      });
      if (!driver) throw new NotFoundError('Driver');

      const hashedPin = await hashPassword(req.body.pin.trim());
      await UserModel.findByIdAndUpdate(driver.userId, {
        $set: { loginPinHash: hashedPin, passwordHash: hashedPin, pinFailedAttempts: 0 },
        $unset: { pinLockedUntil: 1 },
      });

      sendSuccess(res, { updated: true }, 'Driver login PIN updated');
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.delete(
  '/drivers/:driverId',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const driver = await DriverModel.findOne({
        _id: req.params.driverId,
        supplierId: req.actor!.supplierId,
        isDeleted: false,
      });
      if (!driver) throw new NotFoundError('Driver');

      driver.isDeleted = true;
      driver.isActive = false;
      driver.assignedTankerId = undefined;
      await driver.save();

      await Promise.all([
        TankerModel.updateMany(
          { supplierId: req.actor!.supplierId, assignedDriverId: driver._id },
          { $unset: { assignedDriverId: 1 } }
        ),
        UserModel.findByIdAndUpdate(driver.userId, {
          $set: { isDeleted: true, isActive: false },
          $inc: { tokenVersion: 1 },
        }),
      ]);

      sendSuccess(res, { deleted: true }, 'Driver deleted');
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/drivers/me/profile',
  authenticate,
  requireRoles(USER_ROLES.DRIVER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const driver = await DriverModel.findOne({
        _id: req.actor!.driverId,
        isDeleted: false,
      })
        .populate('assignedTankerId', 'vehicleNumber capacityLiters')
        .lean();
      if (!driver) throw new NotFoundError('Driver');

      const [owner, driverDoc] = await Promise.all([
        SupplierProfileModel.findById(driver.supplierId)
          .select('ownerName businessName mobile')
          .lean(),
        SupplierDocumentModel.findOne({ driverId: driver._id })
          .sort({ createdAt: -1 })
          .select('fileKey documentNumber')
          .lean(),
      ]);

      sendSuccess(res, {
        driver: {
          id: String(driver._id),
          name: driver.name,
          mobile: driver.mobile,
          licenceNumber: driver.licenceNumber || driverDoc?.documentNumber || 'PENDING_LICENCE',
          photoUrl: driver.photoFileKey || null,
          aadhaarPhotoUrl: driver.aadhaarPhotoFileKey || driverDoc?.fileKey || null,
          assignedTanker: driver.assignedTankerId || null,
        },
        owner: owner
          ? {
              ownerName: owner.ownerName,
              businessName: owner.businessName,
              mobile: owner.mobile,
            }
          : null,
      });
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.patch(
  '/drivers/me/photo',
  authenticate,
  requireRoles(USER_ROLES.DRIVER),
  validateBody(z.object({ photoUrl: z.string().trim().min(4).max(1000) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const photoUrl = req.body.photoUrl.trim();
      const updated = await DriverModel.findByIdAndUpdate(
        req.actor!.driverId,
        { $set: { photoFileKey: photoUrl } },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Driver');
      sendSuccess(res, { photoUrl }, 'Driver photo updated');
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/drivers/me/trips',
  authenticate,
  requireRoles(USER_ROLES.DRIVER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const items = await BookingItemModel.find({ assignedDriverId: req.actor!.driverId })
        .populate({
          path: 'bookingId',
          select:
            'bookingCode bookingType scheduledDate scheduledSlotLabel deliveryAddress deliveryLocation totalAmountMinor customerId createdAt',
          populate: { path: 'customerId', select: 'name mobile' },
        })
        .sort({ createdAt: -1 })
        .lean();

      sendSuccess(
        res,
        items.map((i) => ({ ...i, id: String(i._id), bookingId: String(i.bookingId?._id ?? i.bookingId), booking: i.bookingId }))
      );
    } catch (err) {
      next(err);
    }
  }
);

// Supplier Wallet & Settlements (Drivers explicitly blocked!)
supplierRouter.get(
  '/wallets/me',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const account = await WalletAccountModel.findOne({ supplierId: req.actor!.supplierId }).lean();
      if (!account) throw new NotFoundError('Wallet account');
      const transactions = await WalletTransactionModel.find({ supplierId: req.actor!.supplierId })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();

      sendSuccess(res, {
        account: { ...account, id: String(account._id) },
        transactions: transactions.map((t) => ({ ...t, id: String(t._id) })),
      });
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/settlements/me',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const settlements = await SettlementModel.find({ supplierId: req.actor!.supplierId })
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(
        res,
        settlements.map((s) => ({ ...s, id: String(s._id) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.get(
  '/settlements',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SETTLEMENTS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const settlements = await SettlementModel.find()
        .populate('supplierId', 'businessName ownerName mobile')
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(
        res,
        settlements.map((s) => ({ ...s, id: String(s._id) }))
      );
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.post(
  '/settlements/run-daily',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SETTLEMENTS_APPROVE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const result = await runDailySettlementBatch(req.actor!.userId);
      sendSuccess(res, result, 'Daily settlement batch generated', 201);
    } catch (err) {
      next(err);
    }
  }
);

supplierRouter.post(
  '/settlements/:id/payout',
  authenticate,
  requireAdminPermissions(PERMISSIONS.SETTLEMENTS_APPROVE),
  validateBody(z.object({ payoutReference: z.string().min(4).max(100) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const settlement = await SettlementModel.findByIdAndUpdate(
        req.params.id,
        {
          $set: {
            status: 'PAID',
            payoutReference: req.body.payoutReference,
            processedByUserId: req.actor!.userId,
            processedAt: new Date(),
          },
        },
        { new: true }
      );
      if (!settlement) throw new NotFoundError('Settlement batch');
      sendSuccess(res, { ...settlement.toObject(), id: String(settlement._id) }, 'Payout confirmed');
    } catch (err) {
      next(err);
    }
  }
);
