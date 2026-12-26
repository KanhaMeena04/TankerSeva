import { Router, type NextFunction, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  ADMIN_ROLES,
  BOOKING_STATUSES,
  PERMISSIONS,
  SUPPLIER_VERIFICATION_STATUSES,
  TANKER_STATUSES,
  USER_ROLES,
  WALLET_TRANSACTION_TYPES,
  type UserRole,
} from '@tankerseva/shared-constants';
import {
  createCitySchema,
  createZoneSchema,
  supplierOnboardingSchema,
  verifySupplierActionSchema,
} from '@tankerseva/shared-schemas';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  assertCityScope,
  authenticate,
  requireAdminPermissions,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { generateCode, generateNumericOtp, hashPassword } from '../../utils/crypto.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { parsePagination } from '../../utils/pagination.js';
import { sendPaginated, sendSuccess } from '../../utils/response.js';
import { mapUserToDTO } from '../auth/auth.service.js';
import { BookingModel } from '../bookings/booking.model.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { serializeBooking } from '../bookings/booking.service.js';
import { CityModel } from '../cities/city.model.js';
import { CmsContentModel } from '../cms/cmsContent.model.js';
import { CouponModel } from '../coupons/coupon.model.js';
import { CashCollectionModel } from '../payments/cashCollection.model.js';
import { PaymentTransactionModel } from '../payments/paymentTransaction.model.js';
import { RefundModel } from '../refunds/refund.model.js';
import { ScheduledSlotConfigModel } from '../scheduling/slotConfig.model.js';
import { SettlementModel } from '../settlements/settlement.model.js';
import { mapSocietyPlanToDTO } from '../societies/society.routes.js';
import { SocietyPlanRequestModel } from '../societies/societyPlanRequest.model.js';
import { getOrCreateSocietyProgramConfig, SocietyProgramConfigModel } from '../societies/societyProgramConfig.model.js';
import { SupplierSubscriptionModel } from '../subscriptions/supplierSubscription.model.js';
import { SupplierDocumentModel } from '../suppliers/supplierDocument.model.js';
import { SupplierProfileModel } from '../suppliers/supplierProfile.model.js';
import { CustomerProfileModel } from '../customers/customerProfile.model.js';
import { onboardSupplier } from '../suppliers/supplier.service.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { UserModel } from '../users/user.model.js';
import { WalletAccountModel } from '../wallets/walletAccount.model.js';
import { WalletTransactionModel } from '../wallets/walletTransaction.model.js';
import { getOrCreateWallet } from '../wallets/wallet.service.js';
import { ServiceZoneModel } from '../zones/serviceZone.model.js';
import { AuditLogModel } from './auditLog.model.js';
import { getAdminSettingsOverview, saveAdminSettings } from './settings.service.js';

export const adminRouter = Router();
adminRouter.use(authenticate);

function applyCityAdminFilter(actor: AuthenticatedRequest['actor'], baseFilter: Record<string, unknown>) {
  if (actor?.role === USER_ROLES.CITY_ADMIN) {
    const allowed = actor.assignedCityIds.map((id) => new mongoose.Types.ObjectId(id));
    if (baseFilter.cityId) {
      assertCityScope(actor, String(baseFilter.cityId));
    } else {
      baseFilter.cityId = { $in: allowed };
    }
  }
}

adminRouter.get(
  '/dashboard',
  requireAdminPermissions(PERMISSIONS.DASHBOARD_VIEW),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bookingFilter: Record<string, unknown> = {};
      if (typeof req.query.cityId === 'string' && req.query.cityId) {
        bookingFilter.cityId = new mongoose.Types.ObjectId(req.query.cityId);
      }
      if (typeof req.query.zoneId === 'string' && req.query.zoneId) {
        bookingFilter.zoneId = new mongoose.Types.ObjectId(req.query.zoneId);
      }
      if (typeof req.query.bookingType === 'string' && req.query.bookingType) {
        bookingFilter.bookingType = req.query.bookingType;
      }
      if (typeof req.query.waterCategory === 'string' && req.query.waterCategory) {
        bookingFilter.waterCategory = req.query.waterCategory;
      }
      applyCityAdminFilter(req.actor, bookingFilter);

      const supplierFilter: Record<string, unknown> = { isDeleted: false };
      if (bookingFilter.cityId) supplierFilter.cityId = bookingFilter.cityId;

      const tankerFilter: Record<string, unknown> = { isDeleted: false };
      if (bookingFilter.cityId) tankerFilter.cityId = bookingFilter.cityId;

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [
        totalCustomers,
        totalSuppliers,
        pendingSuppliers,
        totalTankers,
        availableTankers,
        todayBookings,
        instantBookings,
        scheduledBookings,
        activeDeliveries,
        completedBookings,
        cancelledBookings,
        gbvAgg,
        payablesAgg,
        commissionAgg,
        refundsAgg,
        activeSubscriptionsCount,
        cityBreakdownRaw,
      ] = await Promise.all([
        UserModel.countDocuments({ role: USER_ROLES.CUSTOMER, isDeleted: false }),
        SupplierProfileModel.countDocuments({
          ...supplierFilter,
          verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
        }),
        SupplierProfileModel.countDocuments({
          ...supplierFilter,
          verificationStatus: {
            $in: [
              SUPPLIER_VERIFICATION_STATUSES.PENDING_VERIFICATION,
              SUPPLIER_VERIFICATION_STATUSES.UNDER_REVIEW,
            ],
          },
        }),
        TankerModel.countDocuments(tankerFilter),
        TankerModel.countDocuments({ ...tankerFilter, status: TANKER_STATUSES.AVAILABLE }),
        BookingModel.countDocuments({ ...bookingFilter, createdAt: { $gte: startOfDay } }),
        BookingModel.countDocuments({ ...bookingFilter, bookingType: 'INSTANT' }),
        BookingModel.countDocuments({ ...bookingFilter, bookingType: 'SCHEDULED' }),
        BookingModel.countDocuments({
          ...bookingFilter,
          status: { $in: [BOOKING_STATUSES.IN_TRANSIT, BOOKING_STATUSES.ARRIVED] },
        }),
        BookingModel.countDocuments({ ...bookingFilter, status: BOOKING_STATUSES.COMPLETED }),
        BookingModel.countDocuments({ ...bookingFilter, status: BOOKING_STATUSES.CANCELLED }),
        BookingModel.aggregate<{ gbvMinor: number }>([
          { $match: { ...bookingFilter, status: { $ne: BOOKING_STATUSES.CANCELLED } } },
          { $group: { _id: null, gbvMinor: { $sum: '$totalAmountMinor' } } },
        ]),
        WalletAccountModel.aggregate<{ payableMinor: number }>([
          { $group: { _id: null, payableMinor: { $sum: '$availableBalanceMinor' } } },
        ]),
        BookingItemModel.aggregate<{ commissionMinor: number }>([
          { $match: { status: 'COMPLETED' } },
          { $group: { _id: null, commissionMinor: { $sum: { $ifNull: ['$commissionMinor', 0] } } } },
        ]),
        RefundModel.aggregate<{ refundsMinor: number }>([
          { $match: { status: 'PROCESSED' } },
          { $group: { _id: null, refundsMinor: { $sum: '$amountMinor' } } },
        ]),
        SupplierSubscriptionModel.countDocuments({ status: { $in: ['ACTIVE', 'GRACE_PERIOD'] } }),
        BookingModel.aggregate<{ _id: mongoose.Types.ObjectId; bookings: number; gbvMinor: number }>([
          { $match: bookingFilter },
          {
            $group: {
              _id: '$cityId',
              bookings: { $sum: 1 },
              gbvMinor: { $sum: '$totalAmountMinor' },
            },
          },
        ]),
      ]);

      const cities = await CityModel.find().lean();
      const cityNameMap = new Map(cities.map((c) => [String(c._id), c.name]));

      sendSuccess(res, {
        kpis: {
          totalCustomers,
          totalSuppliers,
          pendingSuppliers,
          totalTankers,
          availableTankers,
          todayBookings,
          instantBookings,
          scheduledBookings,
          activeDeliveries,
          completedBookings,
          cancelledBookings,
          grossBookingValueMinor: gbvAgg[0]?.gbvMinor ?? 0,
          platformRevenueMinor: commissionAgg[0]?.commissionMinor ?? 0,
          supplierPayablesMinor: payablesAgg[0]?.payableMinor ?? 0,
          refundsMinor: refundsAgg[0]?.refundsMinor ?? 0,
          activeSubscriptionsCount,
        },
        cityBreakdown: cityBreakdownRaw.map((row) => ({
          cityId: String(row._id),
          cityName: cityNameMap.get(String(row._id)) ?? 'Unknown',
          bookings: row.bookings,
          gbvMinor: row.gbvMinor,
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

// Cities & Zones
adminRouter.get(
  '/cities',
  requireAdminPermissions(PERMISSIONS.CITIES_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = { isDeleted: false };
      if (req.actor?.role === USER_ROLES.CITY_ADMIN) {
        filter._id = { $in: req.actor.assignedCityIds };
      }
      const cities = await CityModel.find(filter).sort({ name: 1 }).lean();
      sendSuccess(res, cities.map((c) => ({ ...c, id: String(c._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/cities',
  requireAdminPermissions(PERMISSIONS.CITIES_WRITE),
  validateBody(createCitySchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const city = await CityModel.create(req.body);
      await recordAuditLog({
        actor: req.actor,
        action: 'CREATE_CITY',
        resourceType: 'City',
        resourceId: String(city._id),
        cityId: String(city._id),
        afterState: req.body,
      });
      sendSuccess(res, { ...city.toObject(), id: String(city._id) }, 'City created', 201);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/cities/:cityId',
  requireAdminPermissions(PERMISSIONS.CITIES_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cityId = String(req.params.cityId);
      assertCityScope(req.actor, cityId);
      const city = await CityModel.findByIdAndUpdate(
        cityId,
        { $set: req.body },
        { new: true }
      );
      if (!city) throw new NotFoundError('City');
      await recordAuditLog({
        actor: req.actor,
        action: 'UPDATE_CITY',
        resourceType: 'City',
        resourceId: cityId,
        cityId,
        afterState: req.body,
      });
      sendSuccess(res, { ...city.toObject(), id: String(city._id) }, 'City updated');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/zones',
  requireAdminPermissions(PERMISSIONS.CITIES_WRITE),
  validateBody(createZoneSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      assertCityScope(req.actor, req.body.cityId);
      const zone = await ServiceZoneModel.create(req.body);
      sendSuccess(res, { ...zone.toObject(), id: String(zone._id) }, 'Zone created', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Suppliers
adminRouter.get(
  '/suppliers',
  requireAdminPermissions(PERMISSIONS.SUPPLIERS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip, sort } = parsePagination(req.query as Record<string, unknown>);
      const filter: Record<string, unknown> = { isDeleted: false };
      if (typeof req.query.status === 'string' && req.query.status) {
        filter.verificationStatus = req.query.status;
      }
      if (typeof req.query.cityId === 'string' && req.query.cityId) {
        filter.cityId = req.query.cityId;
      }
      applyCityAdminFilter(req.actor, filter);

      const [rows, total] = await Promise.all([
        SupplierProfileModel.find(filter).sort(sort).skip(skip).limit(limit).lean(),
        SupplierProfileModel.countDocuments(filter),
      ]);

      sendPaginated(
        res,
        rows.map((s) => ({ ...s, id: String(s._id), cityId: String(s.cityId) })),
        page,
        limit,
        total
      );
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/suppliers',
  requireAdminPermissions(PERMISSIONS.SUPPLIERS_WRITE),
  validateBody(supplierOnboardingSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      assertCityScope(req.actor, req.body.cityId);
      const loginPin: string = req.body.loginPin || generateNumericOtp(4);
      const { profile } = await onboardSupplier({
        onboardingMode: 'ADMIN',
        loginPin,
        temporaryPassword: loginPin,
        ...req.body,
      });
      await recordAuditLog({
        actor: req.actor,
        action: 'ADMIN_ONBOARD_SUPPLIER',
        resourceType: 'SupplierProfile',
        resourceId: String(profile._id),
        cityId: req.body.cityId,
        afterState: { businessName: profile.businessName, mobile: profile.mobile },
      });
      sendSuccess(
        res,
        {
          ...profile.toObject(),
          id: String(profile._id),
          temporaryPassword: loginPin,
          temporaryPin: loginPin,
          loginPin,
        },
        'Supplier onboarded (Pre-Approved)',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/suppliers/:supplierId/verify',
  requireAdminPermissions(PERMISSIONS.SUPPLIERS_VERIFY),
  validateBody(verifySupplierActionSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const existing = await SupplierProfileModel.findById(req.params.supplierId);
      if (!existing) throw new NotFoundError('Supplier');
      assertCityScope(req.actor, String(existing.cityId));

      const beforeStatus = existing.verificationStatus;
      existing.verificationStatus = req.body.verificationStatus;
      existing.verificationNotes = req.body.notes;
      existing.verifiedBy = new mongoose.Types.ObjectId(req.actor!.userId);
      existing.verifiedAt = new Date();
      await existing.save();

      await recordAuditLog({
        actor: req.actor,
        action: 'VERIFY_SUPPLIER',
        resourceType: 'SupplierProfile',
        resourceId: String(existing._id),
        cityId: String(existing.cityId),
        beforeState: { verificationStatus: beforeStatus },
        afterState: { verificationStatus: existing.verificationStatus, notes: req.body.notes },
      });

      sendSuccess(res, { ...existing.toObject(), id: String(existing._id) }, 'Supplier verification updated');
    } catch (err) {
      next(err);
    }
  }
);

// Customers
adminRouter.get(
  '/customers',
  requireAdminPermissions(PERMISSIONS.CUSTOMERS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip, sort } = parsePagination(req.query as Record<string, unknown>);
      const filter: Record<string, unknown> = { role: USER_ROLES.CUSTOMER, isDeleted: false };
      if (typeof req.query.search === 'string' && req.query.search.trim()) {
        const regex = new RegExp(req.query.search.trim(), 'i');
        filter.$or = [{ name: regex }, { mobile: regex }, { email: regex }];
      }

      const [rows, total] = await Promise.all([
        UserModel.find(filter).sort(sort).skip(skip).limit(limit),
        UserModel.countDocuments(filter),
      ]);

      sendPaginated(res, rows.map(mapUserToDTO), page, limit, total);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/customers/:userId/block',
  requireAdminPermissions(PERMISSIONS.CUSTOMERS_WRITE),
  validateBody(z.object({ isBlocked: z.boolean() })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await UserModel.findOneAndUpdate(
        { _id: req.params.userId, role: USER_ROLES.CUSTOMER },
        { $set: { isBlocked: req.body.isBlocked }, $inc: { tokenVersion: 1 } },
        { new: true }
      );
      if (!user) throw new NotFoundError('Customer');
      await recordAuditLog({
        actor: req.actor,
        action: req.body.isBlocked ? 'BLOCK_CUSTOMER' : 'UNBLOCK_CUSTOMER',
        resourceType: 'User',
        resourceId: String(req.params.userId),
        afterState: { isBlocked: req.body.isBlocked },
      });
      sendSuccess(res, mapUserToDTO(user), 'Customer status updated');
    } catch (err) {
      next(err);
    }
  }
);

// Bookings Tower
adminRouter.get(
  '/bookings',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip, sort } = parsePagination(req.query as Record<string, unknown>);
      const filter: Record<string, unknown> = {};
      if (typeof req.query.status === 'string' && req.query.status) filter.status = req.query.status;
      if (typeof req.query.bookingType === 'string' && req.query.bookingType) {
        filter.bookingType = req.query.bookingType;
      }
      if (typeof req.query.cityId === 'string' && req.query.cityId) filter.cityId = req.query.cityId;
      applyCityAdminFilter(req.actor, filter);

      const [rows, total] = await Promise.all([
        BookingModel.find(filter).sort(sort).skip(skip).limit(limit),
        BookingModel.countDocuments(filter),
      ]);

      const serialized = await Promise.all(rows.map((b) => serializeBooking(b, req.actor)));
      sendPaginated(res, serialized, page, limit, total);
    } catch (err) {
      next(err);
    }
  }
);

// Fleet Tower
adminRouter.get(
  '/fleet',
  requireAdminPermissions(PERMISSIONS.FLEET_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = { isDeleted: false };
      if (typeof req.query.cityId === 'string' && req.query.cityId) filter.cityId = req.query.cityId;
      applyCityAdminFilter(req.actor, filter);
      const tankers = await TankerModel.find(filter)
        .populate('supplierId', 'businessName mobile')
        .populate('assignedDriverId', 'name mobile')
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(res, tankers.map((t) => ({ ...t, id: String(t._id) })));
    } catch (err) {
      next(err);
    }
  }
);

// Wallet manual adjustment (Finance Admin / Super Admin)
adminRouter.post(
  '/wallets/:supplierId/adjust',
  requireAdminPermissions(PERMISSIONS.WALLET_ADJUST),
  validateBody(
    z.object({
      direction: z.enum(['CREDIT', 'DEBIT']),
      amountMinor: z.number().int().positive(),
      description: z.string().min(4).max(250),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const wallet = await getOrCreateWallet(String(req.params.supplierId));
      const delta = req.body.direction === 'CREDIT' ? req.body.amountMinor : -req.body.amountMinor;
      if (wallet.availableBalanceMinor + delta < 0) {
        throw new BadRequestError('Insufficient available wallet balance for debit adjustment');
      }

      const tx = await WalletTransactionModel.create({
        walletId: wallet._id,
        supplierId: wallet.supplierId,
        transactionType:
          req.body.direction === 'CREDIT'
            ? WALLET_TRANSACTION_TYPES.MANUAL_CREDIT
            : WALLET_TRANSACTION_TYPES.MANUAL_DEBIT,
        direction: req.body.direction,
        bucket: 'AVAILABLE',
        amountMinor: req.body.amountMinor,
        referenceId: generateCode('ADJ'),
        description: req.body.description,
        settlementStatus: 'N/A',
        createdByUserId: req.actor!.userId,
      });

      const updatedWallet = await WalletAccountModel.findByIdAndUpdate(
        wallet._id,
        { $inc: { availableBalanceMinor: delta } },
        { new: true }
      );

      await recordAuditLog({
        actor: req.actor,
        action: 'WALLET_MANUAL_ADJUSTMENT',
        resourceType: 'WalletAccount',
        resourceId: String(wallet._id),
        afterState: req.body,
      });

      sendSuccess(res, { wallet: updatedWallet, transaction: tx }, 'Wallet adjusted', 201);
    } catch (err) {
      next(err);
    }
  }
);

// Audit Logs
adminRouter.get(
  '/audit-logs',
  requireAdminPermissions(PERMISSIONS.AUDIT_LOGS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip, sort } = parsePagination(req.query as Record<string, unknown>);
      const filter: Record<string, unknown> = {};
      applyCityAdminFilter(req.actor, filter);

      const [rows, total] = await Promise.all([
        AuditLogModel.find(filter).sort(sort).skip(skip).limit(limit).lean(),
        AuditLogModel.countDocuments(filter),
      ]);

      sendPaginated(res, rows.map((r) => ({ ...r, id: String(r._id) })), page, limit, total);
    } catch (err) {
      next(err);
    }
  }
);

// System Settings
adminRouter.get(
  '/settings',
  requireAdminPermissions(PERMISSIONS.DASHBOARD_VIEW),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const config = await getAdminSettingsOverview();
      sendSuccess(res, config);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/settings',
  requireAdminPermissions(PERMISSIONS.SETTINGS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const redacted = await saveAdminSettings(
        req.body as Record<string, unknown>,
        req.actor!.userId
      );
      await recordAuditLog({
        actor: req.actor,
        action: 'UPDATE_SYSTEM_SETTINGS',
        resourceType: 'SystemSetting',
        resourceId: 'global',
        afterState: redacted,
      });
      sendSuccess(res, await getAdminSettingsOverview(), 'Settings updated');
    } catch (err) {
      next(err);
    }
  }
);

// Coupons & CMS Admin CRUD
adminRouter.get(
  '/coupons',
  requireAdminPermissions(PERMISSIONS.PRICING_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const coupons = await CouponModel.find().sort({ createdAt: -1 }).lean();
      sendSuccess(res, coupons.map((c) => ({ ...c, id: String(c._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/coupons',
  requireAdminPermissions(PERMISSIONS.PRICING_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const coupon = await CouponModel.create(req.body);
      await recordAuditLog({
        actor: req.actor,
        action: 'CREATE_COUPON',
        resourceType: 'Coupon',
        resourceId: String(coupon._id),
        afterState: req.body,
      });
      sendSuccess(res, { ...coupon.toObject(), id: String(coupon._id) }, 'Coupon created', 201);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/coupons/:couponId',
  requireAdminPermissions(PERMISSIONS.PRICING_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await CouponModel.findByIdAndUpdate(
        String(req.params.couponId),
        { $set: req.body },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Coupon');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'Coupon updated');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/cms',
  requireAdminPermissions(PERMISSIONS.CMS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const items = await CmsContentModel.find().sort({ type: 1, sortOrder: 1 }).lean();
      sendSuccess(res, items.map((c) => ({ ...c, id: String(c._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/cms',
  requireAdminPermissions(PERMISSIONS.CMS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const item = await CmsContentModel.findOneAndUpdate(
        { slug: req.body.slug },
        { $set: req.body },
        { upsert: true, new: true }
      );
      await recordAuditLog({
        actor: req.actor,
        action: 'SAVE_CMS_CONTENT',
        resourceType: 'CmsContent',
        resourceId: String(item._id),
        afterState: { slug: item.slug, type: item.type, title: item.title },
      });
      sendSuccess(res, { ...item.toObject(), id: String(item._id) }, 'CMS content saved', 201);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/cms/:cmsId',
  requireAdminPermissions(PERMISSIONS.CMS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await CmsContentModel.findByIdAndUpdate(
        String(req.params.cmsId),
        { $set: req.body },
        { new: true }
      );
      if (!updated) throw new NotFoundError('CMS content');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'CMS content updated');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/cms/:cmsId',
  requireAdminPermissions(PERMISSIONS.CMS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await CmsContentModel.deleteOne({ _id: String(req.params.cmsId) });
      sendSuccess(res, { deleted: true }, 'CMS content deleted');
    } catch (err) {
      next(err);
    }
  }
);

// Scheduled Slot Config Viewer & Supplier Document Verification
adminRouter.get(
  '/slots/:cityId',
  requireAdminPermissions(PERMISSIONS.CITIES_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cfg = await ScheduledSlotConfigModel.findOne({
        cityId: String(req.params.cityId),
        zoneId: { $exists: false },
      }).lean();
      sendSuccess(res, cfg);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/suppliers/:supplierId/documents',
  requireAdminPermissions(PERMISSIONS.SUPPLIERS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const docs = await SupplierDocumentModel.find({
        supplierId: String(req.params.supplierId),
      }).lean();
      sendSuccess(res, docs.map((d) => ({ ...d, id: String(d._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/documents/:docId/verify',
  requireAdminPermissions(PERMISSIONS.SUPPLIERS_VERIFY),
  validateBody(
    z.object({
      status: z.enum(['PENDING', 'VERIFIED', 'REJECTED', 'EXPIRED']),
      rejectionReason: z.string().optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await SupplierDocumentModel.findByIdAndUpdate(
        String(req.params.docId),
        {
          $set: {
            status: req.body.status,
            rejectionReason: req.body.rejectionReason,
            reviewedBy: req.actor!.userId,
            reviewedAt: new Date(),
          },
        },
        { new: true }
      );
      if (!doc) throw new NotFoundError('Supplier document');
      sendSuccess(res, doc, 'Document status updated');
    } catch (err) {
      next(err);
    }
  }
);

// Admin Users Management
adminRouter.get(
  '/users',
  requireAdminPermissions(PERMISSIONS.ADMIN_USERS_MANAGE),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const admins = await UserModel.find({
        role: { $in: ADMIN_ROLES },
        isDeleted: false,
      }).sort({ createdAt: -1 });
      sendSuccess(res, admins.map(mapUserToDTO));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/users',
  requireAdminPermissions(PERMISSIONS.ADMIN_USERS_MANAGE),
  validateBody(
    z.object({
      name: z.string().min(2).max(100),
      mobile: z.string().min(10).max(16),
      email: z.string().email(),
      password: z.string().min(8),
      role: z.enum(ADMIN_ROLES as [UserRole, ...UserRole[]]),
      assignedCityIds: z.array(z.string()).default([]),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const user = await UserModel.create({
        name: req.body.name,
        mobile: req.body.mobile,
        email: req.body.email,
        role: req.body.role,
        assignedCityIds: req.body.assignedCityIds,
        passwordHash: await hashPassword(req.body.password),
      });
      await recordAuditLog({
        actor: req.actor,
        action: 'CREATE_ADMIN_USER',
        resourceType: 'User',
        resourceId: String(user._id),
        afterState: { role: user.role, email: user.email },
      });
      sendSuccess(res, mapUserToDTO(user), 'Admin user created', 201);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/users/:userId',
  requireAdminPermissions(PERMISSIONS.ADMIN_USERS_MANAGE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await UserModel.findByIdAndUpdate(
        String(req.params.userId),
        { $set: req.body, $inc: { tokenVersion: 1 } },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Admin user');
      sendSuccess(res, mapUserToDTO(updated), 'Admin user updated');
    } catch (err) {
      next(err);
    }
  }
);

// Reports CSV Export
const exportBookingsCsvHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const filter: Record<string, unknown> = {};
    applyCityAdminFilter(req.actor, filter);
    const bookings = await BookingModel.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    const header = 'bookingCode,bookingType,waterCategory,status,totalINR,advancePaidINR,createdAt\n';
    const rows = bookings
      .map(
        (b) =>
          `${b.bookingCode},${b.bookingType},${b.waterCategory},${b.status},${(b.totalAmountMinor / 100).toFixed(2)},${(b.advancePaidMinor / 100).toFixed(2)},${b.createdAt.toISOString()}`
      )
      .join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="tankerseva-bookings-report.csv"');
    res.send(header + rows);
  } catch (err) {
    next(err);
  }
};

adminRouter.get(
  '/reports/bookings-csv',
  requireAdminPermissions(PERMISSIONS.REPORTS_EXPORT),
  exportBookingsCsvHandler
);

adminRouter.get(
  '/reports/bookings.csv',
  requireAdminPermissions(PERMISSIONS.REPORTS_EXPORT),
  exportBookingsCsvHandler
);

// Gateway transactions list for Finance Admin
adminRouter.get(
  '/payments',
  requireAdminPermissions(PERMISSIONS.PAYMENTS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const txs = await PaymentTransactionModel.find().sort({ createdAt: -1 }).limit(100).lean();
      sendSuccess(res, txs.map((t) => ({ ...t, id: String(t._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/settlements',
  requireAdminPermissions(PERMISSIONS.SETTLEMENTS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rows = await SettlementModel.find()
        .populate('supplierId', 'businessName ownerName mobile')
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(res, rows.map((s) => ({ ...s, id: String(s._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/cash-collections',
  requireAdminPermissions(PERMISSIONS.SETTLEMENTS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const rows = await CashCollectionModel.find()
        .populate('supplierId', 'businessName ownerName mobile')
        .populate('bookingId', 'bookingCode')
        .sort({ createdAt: -1 })
        .limit(150)
        .lean();
      sendSuccess(res, rows.map((c) => ({ ...c, id: String(c._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/cash-collections/:collectionId/reconcile',
  requireAdminPermissions(PERMISSIONS.SETTLEMENTS_APPROVE),
  validateBody(z.object({ reconciliationStatus: z.enum(['RECONCILED', 'DISPUTED']) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await CashCollectionModel.findByIdAndUpdate(
        String(req.params.collectionId),
        {
          $set: {
            reconciliationStatus: req.body.reconciliationStatus,
            reconciledAt: new Date(),
          },
        },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Cash collection');
      sendSuccess(res, updated, 'Cash collection reconciliation updated');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/society-plans',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = {};
      if (typeof req.query.status === 'string' && req.query.status) {
        filter.status = req.query.status;
      }
      applyCityAdminFilter(req.actor, filter);

      const rows = await SocietyPlanRequestModel.find(filter).sort({ createdAt: -1 }).limit(150);
      sendSuccess(res, rows.map(mapSocietyPlanToDTO));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/society-plans/:requestId/review',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(
    z.object({
      status: z.enum(['APPROVED', 'REJECTED']),
      adminReviewNotes: z.string().trim().max(400).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const doc = await SocietyPlanRequestModel.findById(String(req.params.requestId));
      if (!doc) throw new NotFoundError('Society plan request');
      assertCityScope(req.actor, String(doc.cityId));

      const beforeStatus = doc.status;
      doc.status = req.body.status;
      doc.adminReviewNotes = req.body.adminReviewNotes;
      doc.reviewedBy = new mongoose.Types.ObjectId(req.actor!.userId);
      doc.reviewedAt = new Date();
      await doc.save();

      await recordAuditLog({
        actor: req.actor,
        correlationId: req.correlationId,
        action: `SOCIETY_PLAN_${req.body.status}`,
        resourceType: 'SocietyPlanRequest',
        resourceId: String(doc._id),
        cityId: String(doc.cityId),
        beforeState: { status: beforeStatus },
        afterState: { status: doc.status, adminReviewNotes: doc.adminReviewNotes },
      });

      sendSuccess(res, mapSocietyPlanToDTO(doc), `Society plan ${req.body.status.toLowerCase()}`);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/societies/program',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cfg = await getOrCreateSocietyProgramConfig();
      const obj = cfg.toObject();
      sendSuccess(res, { ...obj, id: String(obj._id) });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.put(
  '/societies/program',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await getOrCreateSocietyProgramConfig();
      const allowedUpdates: Record<string, unknown> = {};
      const editableFields = [
        'heroBadge',
        'heroTitle',
        'heroSubtitle',
        'approvalPolicyTitle',
        'approvalPolicyDescription',
        'societyDiscountPercent',
        'allowedCapacitiesLiters',
        'deliveriesPerWeekOptions',
        'tankersPerDeliveryOptions',
        'timeWindows',
        'features',
        'workflowSteps',
        'packages',
      ] as const;
      for (const field of editableFields) {
        if (req.body[field] !== undefined) {
          allowedUpdates[field] = req.body[field];
        }
      }

      const updated = await SocietyProgramConfigModel.findOneAndUpdate(
        { code: 'DEFAULT' },
        { $set: allowedUpdates },
        { new: true, upsert: true }
      );

      await recordAuditLog({
        actor: req.actor,
        correlationId: req.correlationId,
        action: 'UPDATE_SOCIETY_PROGRAM_CONFIG',
        resourceType: 'SocietyProgramConfig',
        resourceId: String(updated._id),
        afterState: allowedUpdates,
      });

      const obj = updated.toObject();
      sendSuccess(res, { ...obj, id: String(obj._id) }, 'Society program configuration saved');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/customers',
  requireAdminPermissions(PERMISSIONS.CUSTOMERS_READ),
  async (_req, res, next) => {
    try {
      const users = await UserModel.find({ role: USER_ROLES.CUSTOMER, isDeleted: false })
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

      const userIds = users.map((u) => u._id);
      const [profiles, bookings] = await Promise.all([
        CustomerProfileModel.find({ userId: { $in: userIds } }).lean(),
        BookingModel.find({ customerId: { $in: userIds } })
          .sort({ createdAt: -1 })
          .lean(),
      ]);

      const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
      const bookingsByUser = new Map<string, typeof bookings>();
      for (const b of bookings) {
        const key = String(b.customerId);
        const list = bookingsByUser.get(key) ?? [];
        list.push(b);
        bookingsByUser.set(key, list);
      }

      const data = users.map((u) => {
        const uid = String(u._id);
        const prof = profileMap.get(uid);
        const userBookings = bookingsByUser.get(uid) ?? [];
        const completedBookings = userBookings.filter((b) => b.status === 'COMPLETED').length;
        const cancelledBookings = userBookings.filter((b) => b.status === 'CANCELLED').length;
        const activeBookings = userBookings.filter(
          (b) => !['COMPLETED', 'CANCELLED', 'REJECTED'].includes(b.status)
        ).length;

        return {
          id: uid,
          name: u.name,
          mobile: u.mobile,
          email: u.email ?? '',
          isActive: u.isActive,
          createdAt: u.createdAt,
          savedAddresses: prof?.savedAddresses ?? [],
          totalBookings: userBookings.length,
          activeBookings,
          completedBookings,
          cancelledBookings,
          recentBookings: userBookings.slice(0, 10).map((b) => ({
            id: String(b._id),
            bookingCode: b.bookingCode,
            status: b.status,
            bookingType: b.bookingType,
            totalAmountMinor: b.totalAmountMinor ?? 0,
            createdAt: b.createdAt,
          })),
        };
      });

      sendSuccess(res, data);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/customers/:id/status',
  requireAdminPermissions(PERMISSIONS.CUSTOMERS_WRITE),
  async (req, res, next) => {
    try {
      const { isActive } = z.object({ isActive: z.boolean() }).parse(req.body);
      const updated = await UserModel.findOneAndUpdate(
        { _id: req.params.id, role: USER_ROLES.CUSTOMER, isDeleted: false },
        { $set: { isActive } },
        { new: true }
      );
      if (!updated) {
        sendSuccess(res, null, 'Customer not found', 404);
        return;
      }
      sendSuccess(res, { id: String(updated._id), isActive: updated.isActive }, 'Customer status updated');
    } catch (err) {
      next(err);
    }
  }
);
