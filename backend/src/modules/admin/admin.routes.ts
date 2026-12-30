import { Router, type NextFunction, type Response } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import {
  ADMIN_ROLES,
  BOOKING_ITEM_STATUSES,
  BOOKING_STATUSES,
  NOTIFICATION_CHANNELS,
  NOTIFICATION_EVENTS,
  PERMISSIONS,
  SUPPLIER_AVAILABILITY,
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
import {
  decryptSensitiveField,
  generateCode,
  generateNumericOtp,
  hashPassword,
} from '../../utils/crypto.js';
import { createSignedFileToken } from '../../services/storage.service.js';
import { env } from '../../config/env.js';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { parsePagination } from '../../utils/pagination.js';
import { sendPaginated, sendSuccess } from '../../utils/response.js';
import { emitToUser } from '../../sockets/socketServer.js';
import { mapUserToDTO } from '../auth/auth.service.js';
import { BookingModel } from '../bookings/booking.model.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { BookingStatusLogModel } from '../bookings/bookingStatusLog.model.js';
import { ScheduledBookingBidModel } from '../bookings/scheduledBookingBid.model.js';
import { serializeBooking } from '../bookings/booking.service.js';
import { sendSecurityEmail } from '../../services/messaging.service.js';
import { emitToSupplier } from '../../sockets/socketServer.js';
import { dispatchNotification } from '../notifications/notification.service.js';
import { CityModel } from '../cities/city.model.js';
import { CmsContentModel } from '../cms/cmsContent.model.js';
import { CouponModel } from '../coupons/coupon.model.js';
import { CustomAgreementModel } from './customAgreement.model.js';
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
import { CustomerWalletTxnModel } from '../customers/customerWalletTxn.model.js';
import { DriverModel } from '../drivers/driver.model.js';
import { onboardSupplier } from '../suppliers/supplier.service.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { UserModel } from '../users/user.model.js';
import { WalletAccountModel } from '../wallets/walletAccount.model.js';
import { WalletTransactionModel } from '../wallets/walletTransaction.model.js';
import { getOrCreateWallet } from '../wallets/wallet.service.js';
import { ServiceZoneModel } from '../zones/serviceZone.model.js';
import { AuditLogModel } from './auditLog.model.js';
import { SystemSettingModel } from './systemSetting.model.js';
import {
  getAdminSettingsOverview,
  getPlatformBusinessConfig,
  saveAdminSettings,
} from './settings.service.js';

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

adminRouter.delete(
  '/cities/:cityId',
  requireAdminPermissions(PERMISSIONS.CITIES_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cityId = String(req.params.cityId);
      assertCityScope(req.actor, cityId);
      const city = await CityModel.findByIdAndUpdate(
        cityId,
        { $set: { isDeleted: true, isActive: false } },
        { new: true }
      );
      if (!city) throw new NotFoundError('City');
      await recordAuditLog({
        actor: req.actor,
        action: 'DELETE_CITY',
        resourceType: 'City',
        resourceId: cityId,
        cityId,
      });
      sendSuccess(res, { deleted: true }, 'City deleted');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/zones',
  requireAdminPermissions(PERMISSIONS.CITIES_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const filter: Record<string, unknown> = { isDeleted: false };
      if (typeof req.query.cityId === 'string' && req.query.cityId) {
        filter.cityId = req.query.cityId;
      }
      applyCityAdminFilter(req.actor, filter);
      const zones = await ServiceZoneModel.find(filter)
        .populate('cityId', 'name code state')
        .sort({ createdAt: -1 })
        .lean();
      sendSuccess(
        res,
        zones.map((z) => {
          const city = z.cityId as unknown as {
            _id?: mongoose.Types.ObjectId;
            name?: string;
            code?: string;
            state?: string;
          } | null;
          return {
            ...z,
            id: String(z._id),
            cityId: city?._id ? String(city._id) : String(z.cityId),
            cityName: city?.name ?? '',
            cityCode: city?.code ?? '',
            cityState: z.state || city?.state || '',
          };
        })
      );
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
      await recordAuditLog({
        actor: req.actor,
        action: 'CREATE_ZONE',
        resourceType: 'ServiceZone',
        resourceId: String(zone._id),
        cityId: req.body.cityId,
        afterState: req.body,
      });
      sendSuccess(res, { ...zone.toObject(), id: String(zone._id) }, 'Zone created', 201);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/zones/:zoneId',
  requireAdminPermissions(PERMISSIONS.CITIES_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const zoneId = String(req.params.zoneId);
      const existing = await ServiceZoneModel.findById(zoneId);
      if (!existing || existing.isDeleted) throw new NotFoundError('ServiceZone');
      assertCityScope(req.actor, String(existing.cityId));
      const zone = await ServiceZoneModel.findByIdAndUpdate(
        zoneId,
        { $set: req.body },
        { new: true }
      );
      await recordAuditLog({
        actor: req.actor,
        action: 'UPDATE_ZONE',
        resourceType: 'ServiceZone',
        resourceId: zoneId,
        cityId: String(existing.cityId),
        afterState: req.body,
      });
      sendSuccess(res, { ...zone!.toObject(), id: String(zone!._id) }, 'Zone updated');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/zones/:zoneId',
  requireAdminPermissions(PERMISSIONS.CITIES_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const zoneId = String(req.params.zoneId);
      const existing = await ServiceZoneModel.findById(zoneId);
      if (!existing || existing.isDeleted) throw new NotFoundError('ServiceZone');
      assertCityScope(req.actor, String(existing.cityId));
      existing.isDeleted = true;
      existing.isActive = false;
      await existing.save();
      await recordAuditLog({
        actor: req.actor,
        action: 'DELETE_ZONE',
        resourceType: 'ServiceZone',
        resourceId: zoneId,
        cityId: String(existing.cityId),
      });
      sendSuccess(res, { deleted: true }, 'Zone deleted');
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
      if (typeof req.query.supplierType === 'string' && req.query.supplierType) {
        filter.supplierType = req.query.supplierType;
      }
      if (typeof req.query.cityId === 'string' && req.query.cityId) {
        filter.cityId = req.query.cityId;
      }
      applyCityAdminFilter(req.actor, filter);

      const [rows, total] = await Promise.all([
        SupplierProfileModel.find(filter).sort(sort).skip(skip).limit(limit).lean(),
        SupplierProfileModel.countDocuments(filter),
      ]);

      const supplierIds = rows.map((s) => s._id);
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);

      const [cities, tankerCounts, driverCounts, activeBookingCounts, completedCounts] =
        await Promise.all([
          CityModel.find({ _id: { $in: rows.map((s) => s.cityId) } })
            .select('name code')
            .lean(),
          TankerModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            { $match: { supplierId: { $in: supplierIds }, isDeleted: false } },
            { $group: { _id: '$supplierId', count: { $sum: 1 } } },
          ]),
          DriverModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            { $match: { supplierId: { $in: supplierIds }, isDeleted: false } },
            { $group: { _id: '$supplierId', count: { $sum: 1 } } },
          ]),
          BookingItemModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            {
              $match: {
                assignedSupplierId: { $in: supplierIds },
                $or: [
                  { status: { $in: ['SUPPLIER_ASSIGNED', 'DRIVER_ASSIGNED', 'IN_TRANSIT', 'ARRIVED'] } },
                  { createdAt: { $gte: startOfDay } },
                ],
              },
            },
            { $group: { _id: '$assignedSupplierId', count: { $sum: 1 } } },
          ]),
          BookingItemModel.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
            {
              $match: {
                assignedSupplierId: { $in: supplierIds },
                status: 'COMPLETED',
              },
            },
            { $group: { _id: '$assignedSupplierId', count: { $sum: 1 } } },
          ]),
        ]);

      const cityMap = new Map(cities.map((c) => [String(c._id), c.name]));
      const tankerMap = new Map(tankerCounts.map((r) => [String(r._id), r.count]));
      const driverMap = new Map(driverCounts.map((r) => [String(r._id), r.count]));
      const activeMap = new Map(activeBookingCounts.map((r) => [String(r._id), r.count]));
      const completedMap = new Map(completedCounts.map((r) => [String(r._id), r.count]));

      sendPaginated(
        res,
        rows.map((s) => {
          const id = String(s._id);
          return {
            ...s,
            id,
            cityId: String(s.cityId),
            cityName: cityMap.get(String(s.cityId)) ?? s.city ?? '',
            tankersCount: tankerMap.get(id) ?? 0,
            driversCount: driverMap.get(id) ?? 0,
            dailyAssignedCount: activeMap.get(id) ?? 0,
            completedDeliveriesCount: Math.max(
              s.totalCompletedDeliveries ?? 0,
              completedMap.get(id) ?? 0
            ),
          };
        }),
        page,
        limit,
        total
      );
    } catch (err) {
      next(err);
    }
  }
);

function safeDecrypt(cipher?: string | null): string | undefined {
  if (!cipher) return undefined;
  try {
    return decryptSensitiveField(cipher);
  } catch {
    return undefined;
  }
}

function resolveFileUrl(fileKey?: string | null): string | undefined {
  if (!fileKey) return undefined;
  const trimmed = fileKey.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  const token = createSignedFileToken(trimmed);
  return `/api/${env.API_VERSION}/uploads/file/${token}`;
}

adminRouter.get(
  '/suppliers/:supplierId',
  requireAdminPermissions(PERMISSIONS.SUPPLIERS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const supplierId = String(req.params.supplierId);
      if (!mongoose.Types.ObjectId.isValid(supplierId)) {
        throw new BadRequestError('Invalid supplier ID');
      }

      const supplier = await SupplierProfileModel.findById(supplierId)
        .select('+aadhaarEncrypted +panEncrypted +bankDetails.accountNumberEncrypted')
        .lean();
      if (!supplier || supplier.isDeleted) throw new NotFoundError('Supplier');
      applyCityAdminFilter(req.actor, { cityId: String(supplier.cityId) });

      const [
        city,
        zones,
        verifiedByUser,
        documents,
        tankers,
        drivers,
        wallet,
        subscription,
        bookingItemsRaw,
      ] = await Promise.all([
        CityModel.findById(supplier.cityId).select('name code state').lean(),
        ServiceZoneModel.find({ _id: { $in: supplier.zoneIds ?? [] } })
          .select('name code radiusKm')
          .lean(),
        supplier.verifiedBy
          ? UserModel.findById(supplier.verifiedBy).select('name email role').lean()
          : Promise.resolve(null),
        SupplierDocumentModel.find({ supplierId: supplier._id }).sort({ createdAt: -1 }).lean(),
        TankerModel.find({ supplierId: supplier._id, isDeleted: false })
          .populate('assignedDriverId', 'name mobile')
          .sort({ createdAt: -1 })
          .lean(),
        DriverModel.find({ supplierId: supplier._id, isDeleted: false })
          .populate('assignedTankerId', 'vehicleNumber capacityLiters')
          .sort({ createdAt: -1 })
          .lean(),
        WalletAccountModel.findOne({ supplierId: supplier._id }).lean(),
        SupplierSubscriptionModel.findOne({
          supplierId: supplier._id,
          status: { $in: ['ACTIVE', 'GRACE_PERIOD'] },
        })
          .sort({ createdAt: -1 })
          .lean(),
        BookingItemModel.find({ assignedSupplierId: supplier._id })
          .populate(
            'bookingId',
            'bookingCode bookingType scheduledDate scheduledSlotLabel deliveryAddress status totalAmountMinor'
          )
          .populate('assignedTankerId', 'vehicleNumber capacityLiters')
          .populate('assignedDriverId', 'name mobile')
          .sort({ createdAt: -1 })
          .limit(30)
          .lean(),
      ]);

      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const todayIso = new Date().toISOString().slice(0, 10);

      const serializedBookings = bookingItemsRaw.map((item) => {
        const booking = item.bookingId as unknown as Record<string, unknown> | null;
        const addr = booking?.deliveryAddress as Record<string, unknown> | undefined;
        const tanker = item.assignedTankerId as unknown as Record<string, unknown> | null;
        const driver = item.assignedDriverId as unknown as Record<string, unknown> | null;
        return {
          id: String(item._id),
          bookingId: String(booking?._id ?? item.bookingId),
          bookingCode: String(booking?.bookingCode ?? 'N/A'),
          bookingType: String(booking?.bookingType ?? 'INSTANT'),
          scheduledDate: booking?.scheduledDate ? String(booking.scheduledDate) : undefined,
          scheduledSlotLabel: booking?.scheduledSlotLabel
            ? String(booking.scheduledSlotLabel)
            : undefined,
          customerName: String(addr?.contactName ?? 'Customer'),
          customerMobile: String(addr?.contactMobile ?? ''),
          deliveryAddress: [
            addr?.houseOrFlat,
            addr?.societyOrBuilding,
            addr?.street,
            addr?.localityName,
            addr?.pincode,
          ]
            .filter(Boolean)
            .join(', '),
          capacityLiters: item.capacityLiters,
          variant: item.variant,
          waterCategory: item.waterCategory,
          status: item.status,
          totalMinor: item.pricing?.totalMinor ?? 0,
          commissionMinor: item.commissionMinor ?? 0,
          supplierNetEarningMinor: item.supplierNetEarningMinor ?? 0,
          remainingPaymentStatus: item.remainingPaymentStatus,
          tankerVehicle: tanker?.vehicleNumber ? String(tanker.vehicleNumber) : undefined,
          driverName: driver?.name ? String(driver.name) : undefined,
          driverMobile: driver?.mobile ? String(driver.mobile) : undefined,
          createdAt: item.createdAt,
          deliveredAt: item.deliveredAt,
        };
      });

      const activeStatuses = ['SUPPLIER_ASSIGNED', 'DRIVER_ASSIGNED', 'IN_TRANSIT', 'ARRIVED'];
      const dailyDeliveries = serializedBookings.filter(
        (b) =>
          activeStatuses.includes(b.status) ||
          b.scheduledDate === todayIso ||
          new Date(b.createdAt) >= startOfDay
      );

      const {
        aadhaarEncrypted,
        panEncrypted,
        bankDetails,
        ...supplierBase
      } = supplier;

      const decryptedPan = safeDecrypt(panEncrypted);
      const decryptedAadhaar = safeDecrypt(aadhaarEncrypted);
      const decryptedAccountNo = safeDecrypt(bankDetails?.accountNumberEncrypted);

      sendSuccess(res, {
        supplier: {
          ...supplierBase,
          id: String(supplier._id),
          cityId: String(supplier.cityId),
          cityName: city?.name ?? supplier.city ?? '',
          cityCode: city?.code ?? '',
          stateName: city?.state ?? supplier.state ?? '',
          panNumber: decryptedPan,
          aadhaarNumber: decryptedAadhaar,
          ownerPhotoUrl: resolveFileUrl(supplier.ownerPhotoFileKey),
          aadhaarPhotoUrl: resolveFileUrl(supplier.aadhaarPhotoFileKey),
          panPhotoUrl: resolveFileUrl(supplier.panPhotoFileKey),
          bankDetails: bankDetails
            ? {
                accountHolderName: bankDetails.accountHolderName,
                bankName: bankDetails.bankName,
                accountNumberMasked: bankDetails.accountNumberMasked,
                accountNumber: decryptedAccountNo,
                ifscCode: bankDetails.ifscCode,
                upiId: bankDetails.upiId,
              }
            : undefined,
          zones: zones.map((z) => ({
            id: String(z._id),
            name: z.name,
            code: z.code,
            radiusKm: z.radiusKm,
          })),
          verifiedByName: verifiedByUser?.name,
          verifiedByEmail: verifiedByUser?.email,
        },
        documents: documents.map((d) => ({
          ...d,
          id: String(d._id),
          fileUrl: resolveFileUrl(d.fileKey),
        })),
        tankers: tankers.map((t) => {
          const drv = t.assignedDriverId as unknown as Record<string, unknown> | null;
          return {
            ...t,
            id: String(t._id),
            photoUrls: (t.photoKeys ?? []).map((k) => resolveFileUrl(k)).filter(Boolean),
            assignedDriverName: drv?.name ? String(drv.name) : undefined,
            assignedDriverMobile: drv?.mobile ? String(drv.mobile) : undefined,
          };
        }),
        drivers: drivers.map((d) => {
          const tnk = d.assignedTankerId as unknown as Record<string, unknown> | null;
          return {
            ...d,
            id: String(d._id),
            photoUrl: resolveFileUrl(d.photoFileKey),
            assignedTankerVehicle: tnk?.vehicleNumber ? String(tnk.vehicleNumber) : undefined,
            assignedTankerCapacity: tnk?.capacityLiters ? Number(tnk.capacityLiters) : undefined,
          };
        }),
        wallet: wallet
          ? {
              pendingBalanceMinor: wallet.pendingBalanceMinor,
              availableBalanceMinor: wallet.availableBalanceMinor,
              onHoldBalanceMinor: wallet.onHoldBalanceMinor,
              settledTotalMinor: wallet.settledTotalMinor,
              directCashPendingReconciliationMinor: wallet.directCashPendingReconciliationMinor,
            }
          : {
              pendingBalanceMinor: 0,
              availableBalanceMinor: 0,
              onHoldBalanceMinor: 0,
              settledTotalMinor: 0,
              directCashPendingReconciliationMinor: 0,
            },
        subscription: subscription ? { ...subscription, id: String(subscription._id) } : null,
        dailyDeliveries,
        recentBookings: serializedBookings,
      });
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

adminRouter.patch(
  '/suppliers/:supplierId/availability',
  requireAdminPermissions(PERMISSIONS.SUPPLIERS_VERIFY),
  validateBody(
    z.object({
      availability: z.enum([SUPPLIER_AVAILABILITY.ONLINE, SUPPLIER_AVAILABILITY.OFFLINE]),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const existing = await SupplierProfileModel.findById(req.params.supplierId);
      if (!existing) throw new NotFoundError('Supplier');
      assertCityScope(req.actor, String(existing.cityId));

      if (
        req.body.availability === SUPPLIER_AVAILABILITY.ONLINE &&
        existing.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED
      ) {
        throw new BadRequestError('Only approved suppliers can be switched Online.');
      }

      existing.availability = req.body.availability;
      await existing.save();

      emitToSupplier(String(existing._id), 'supplier:availability_changed', {
        availability: existing.availability,
      });

      await recordAuditLog({
        actor: req.actor,
        action: 'ADMIN_TOGGLE_SUPPLIER_AVAILABILITY',
        resourceType: 'SupplierProfile',
        resourceId: String(existing._id),
        cityId: String(existing.cityId),
        afterState: { availability: existing.availability },
      });

      sendSuccess(
        res,
        { id: String(existing._id), availability: existing.availability },
        `Supplier marked ${existing.availability}`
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
      if (
        existing.verificationStatus !== SUPPLIER_VERIFICATION_STATUSES.APPROVED
      ) {
        existing.availability = SUPPLIER_AVAILABILITY.OFFLINE;
      }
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

      const isApprovedNow =
        existing.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
      const notifyTitle = isApprovedNow
        ? 'Profile Approved by Admin!'
        : `Profile Status: ${existing.verificationStatus.replace(/_/g, ' ')}`;
      const notifyBody = isApprovedNow
        ? `Congratulations ${existing.ownerName}! Your TankerSeva Partner profile is approved. You can now turn On Duty and accept bookings.`
        : req.body.notes ||
          `Your partner profile status was updated to ${existing.verificationStatus.replace(/_/g, ' ')}.`;

      emitToUser(String(existing.userId), 'supplier:verification_updated', {
        supplierId: String(existing._id),
        verificationStatus: existing.verificationStatus,
        notes: req.body.notes,
        title: notifyTitle,
        body: notifyBody,
      });

      await dispatchNotification({
        userId: String(existing.userId),
        event: NOTIFICATION_EVENTS.SUPPLIER_ACCEPTED,
        title: notifyTitle,
        body: notifyBody,
        channels: [
          NOTIFICATION_CHANNELS.IN_APP,
          NOTIFICATION_CHANNELS.PUSH,
          NOTIFICATION_CHANNELS.SMS,
        ],
        data: {
          type: 'SUPPLIER_VERIFICATION_UPDATED',
          verificationStatus: existing.verificationStatus,
          supplierId: String(existing._id),
        },
      }).catch(() => undefined);

      sendSuccess(res, { ...existing.toObject(), id: String(existing._id) }, 'Supplier verification updated');
    } catch (err) {
      next(err);
    }
  }
);

// Customers (handled by enriched /customers route below)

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

async function assignSupplierToBookingItems(params: {
  bookingId: mongoose.Types.ObjectId;
  supplierId: mongoose.Types.ObjectId;
  actor: AuthenticatedRequest['actor'];
  reason: string;
}) {
  const [supplier, items] = await Promise.all([
    SupplierProfileModel.findById(params.supplierId).lean(),
    BookingItemModel.find({ bookingId: params.bookingId }),
  ]);
  if (!supplier || supplier.isDeleted) throw new NotFoundError('Supplier');

  const availableTankers = await TankerModel.find({
    supplierId: supplier._id,
    isDeleted: false,
    status: TANKER_STATUSES.AVAILABLE,
  }).lean();

  for (const item of items) {
    if (['COMPLETED', 'CANCELLED'].includes(item.status)) continue;
    const matchedTanker =
      availableTankers.find((t) => t.capacityLiters === item.capacityLiters) ??
      availableTankers[0];

    item.assignedSupplierId = supplier._id;
    if (matchedTanker) {
      item.assignedTankerId = matchedTanker._id;
      if (matchedTanker.assignedDriverId) {
        item.assignedDriverId = matchedTanker.assignedDriverId;
        item.status = BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED;
      } else {
        item.status = BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED;
      }
    } else {
      item.status = BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED;
    }
    item.supplierVisibleToCustomerAt = new Date();
    await item.save();
  }

  await BookingModel.updateOne(
    { _id: params.bookingId, status: { $nin: ['COMPLETED', 'CANCELLED'] } },
    { $set: { status: BOOKING_STATUSES.SUPPLIER_ASSIGNED } }
  );

  await BookingStatusLogModel.create({
    bookingId: params.bookingId,
    fromStatus: 'CONFIRMED',
    toStatus: BOOKING_STATUSES.SUPPLIER_ASSIGNED,
    actorUserId: params.actor?.userId ? new mongoose.Types.ObjectId(params.actor.userId) : undefined,
    actorRole: params.actor?.role ?? 'ADMIN',
    notes: params.reason,
  });

  return supplier;
}

adminRouter.get(
  '/bookings/:bookingId',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bookingId = String(req.params.bookingId);
      if (!mongoose.Types.ObjectId.isValid(bookingId)) {
        throw new BadRequestError('Invalid booking ID');
      }
      const booking = await BookingModel.findById(bookingId);
      if (!booking) throw new NotFoundError('Booking');
      assertCityScope(req.actor, String(booking.cityId));

      const [
        serialized,
        customer,
        city,
        zone,
        rawItems,
        statusLogs,
        bidsRaw,
        approvedSuppliers,
      ] = await Promise.all([
        serializeBooking(booking, req.actor),
        UserModel.findById(booking.customerId).select('name mobile email').lean(),
        CityModel.findById(booking.cityId).select('name code state').lean(),
        booking.zoneId ? ServiceZoneModel.findById(booking.zoneId).select('name code').lean() : null,
        BookingItemModel.find({ bookingId: booking._id })
          .select('+deliveryOtpPlainForCustomer')
          .lean(),
        BookingStatusLogModel.find({ bookingId: booking._id }).sort({ createdAt: -1 }).lean(),
        ScheduledBookingBidModel.find({ bookingId: booking._id })
          .populate(
            'supplierId',
            'businessName ownerName mobile city reliabilityScore availability totalCompletedDeliveries'
          )
          .sort({ proposedRateMinor: 1, createdAt: 1 })
          .lean(),
        SupplierProfileModel.find({
          isDeleted: false,
          verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
        })
          .select('businessName ownerName mobile cityId city reliabilityScore availability')
          .sort({ reliabilityScore: -1 })
          .limit(100)
          .lean(),
      ]);

      const itemExtrasMap = new Map(rawItems.map((it) => [String(it._id), it]));

      const enrichedItems = serialized.items.map((it) => {
        const extra = itemExtrasMap.get(it.id);
        return {
          ...it,
          deliveryOtp: extra?.deliveryOtpPlainForCustomer,
          tripStartedAt: extra?.tripStartedAt,
          completedAt: extra?.completedAt,
          commissionMinor: extra?.commissionMinor ?? 0,
          supplierNetEarningMinor: extra?.supplierNetEarningMinor ?? 0,
          commissionPercentApplied: extra?.commissionPercentApplied,
        };
      });

      const bookingCityIdStr = String(booking.cityId);
      const sortedSuppliers = [...approvedSuppliers].sort((a, b) => {
        const aSame = String(a.cityId) === bookingCityIdStr ? 0 : 1;
        const bSame = String(b.cityId) === bookingCityIdStr ? 0 : 1;
        return aSame - bSame;
      });

      sendSuccess(res, {
        booking: {
          ...serialized,
          deliveryAddress: booking.deliveryAddress,
          cityName: city?.name ?? '',
          cityCode: city?.code ?? '',
          stateName: city?.state ?? '',
          zoneName: zone?.name ?? '',
          couponCode: booking.couponCode,
          discountMinor: booking.discountMinor ?? 0,
          notes: booking.notes,
          cancellationReason: booking.cancellationReason,
          cancelledAt: booking.cancelledAt,
          items: enrichedItems,
        },
        customer: customer
          ? {
              id: String(customer._id),
              name: customer.name,
              mobile: customer.mobile,
              email: customer.email,
            }
          : null,
        statusLogs: statusLogs.map((l) => ({
          id: String(l._id),
          fromStatus: l.fromStatus,
          toStatus: l.toStatus,
          actorRole: l.actorRole,
          reason: (l as unknown as { notes?: string }).notes,
          createdAt: l.createdAt,
        })),
        bids: bidsRaw.map((b) => {
          const sup = b.supplierId as unknown as Record<string, unknown> | null;
          return {
            id: String(b._id),
            supplierId: sup?._id ? String(sup._id) : String(b.supplierId),
            businessName: String(sup?.businessName ?? 'Supplier'),
            ownerName: String(sup?.ownerName ?? ''),
            mobile: String(sup?.mobile ?? ''),
            reliabilityScore: Number(sup?.reliabilityScore ?? 85),
            availability: String(sup?.availability ?? 'ONLINE'),
            proposedRateMinor: b.proposedRateMinor,
            tankerCount: b.tankerCount,
            tankerAvailability: b.tankerAvailability,
            deliveryCommitment: b.deliveryCommitment,
            notes: b.notes,
            status: b.status,
            createdAt: b.createdAt,
          };
        }),
        suppliersList: sortedSuppliers.map((s) => ({
          id: String(s._id),
          businessName: s.businessName,
          ownerName: s.ownerName,
          mobile: s.mobile,
          cityId: String(s.cityId),
          isSameCity: String(s.cityId) === bookingCityIdStr,
          reliabilityScore: s.reliabilityScore,
          availability: s.availability,
        })),
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/bids',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bids = await ScheduledBookingBidModel.find()
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      const bookingIds = [...new Set(bids.map((b) => String(b.bookingId)))];
      const supplierIds = [...new Set(bids.map((b) => String(b.supplierId)))];
      const [bookings, suppliers] = await Promise.all([
        BookingModel.find({ _id: { $in: bookingIds } })
          .select('bookingCode bookingType status deliveryAddress totalAmountMinor customerId')
          .lean(),
        SupplierProfileModel.find({ _id: { $in: supplierIds } })
          .select('businessName ownerName mobile')
          .lean(),
      ]);
      const bookingMap = new Map(bookings.map((b) => [String(b._id), b]));
      const supplierMap = new Map(suppliers.map((s) => [String(s._id), s]));

      const lowestPendingByBooking = new Map<string, number>();
      for (const bid of bids) {
        if (bid.status !== 'PENDING') continue;
        const bKey = String(bid.bookingId);
        const cur = lowestPendingByBooking.get(bKey);
        if (cur === undefined || bid.proposedRateMinor < cur) {
          lowestPendingByBooking.set(bKey, bid.proposedRateMinor);
        }
      }

      const enriched = bids.map((bid) => {
        const bk = bookingMap.get(String(bid.bookingId));
        const sup = supplierMap.get(String(bid.supplierId));
        const customerAmountMinor = bk?.totalAmountMinor ?? 0;
        const platformMarginMinor = customerAmountMinor - bid.proposedRateMinor;
        const lowestForBooking = lowestPendingByBooking.get(String(bid.bookingId));
        return {
          id: String(bid._id),
          bookingId: String(bid.bookingId),
          bookingCode: bk?.bookingCode ?? '—',
          bookingType: bk?.bookingType ?? 'SCHEDULED',
          bookingStatus: bk?.status ?? 'PENDING',
          deliveryAddress:
            (bk?.deliveryAddress as { formattedAddress?: string } | undefined)?.formattedAddress ??
            '—',
          supplierId: String(bid.supplierId),
          supplierName: sup?.businessName ?? 'Supplier',
          ownerName: sup?.ownerName ?? '',
          supplierMobile: sup?.mobile ?? '',
          proposedRateMinor: bid.proposedRateMinor,
          customerAmountMinor,
          platformMarginMinor,
          isLowestBid:
            bid.status === 'PENDING' &&
            lowestForBooking !== undefined &&
            bid.proposedRateMinor === lowestForBooking,
          notes: bid.notes ?? '',
          status: bid.status,
          createdAt: (bid as unknown as { createdAt?: Date }).createdAt,
        };
      });
      sendSuccess(res, enriched);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:bookingId/bids/:bidId/reject',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const bid = await ScheduledBookingBidModel.findOneAndUpdate(
        { _id: req.params.bidId, bookingId: req.params.bookingId },
        {
          $set: {
            status: 'REJECTED',
            reviewedBy: new mongoose.Types.ObjectId(req.actor!.userId),
            reviewedAt: new Date(),
          },
        },
        { new: true }
      );
      if (!bid) throw new NotFoundError('Bid');
      sendSuccess(res, { id: String(bid._id), status: bid.status }, 'Bid rejected');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:bookingId/bids/:bidId/approve',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await BookingModel.findById(req.params.bookingId);
      if (!booking) throw new NotFoundError('Booking');
      assertCityScope(req.actor, String(booking.cityId));

      const bid = await ScheduledBookingBidModel.findOne({
        _id: req.params.bidId,
        bookingId: booking._id,
      });
      if (!bid) throw new NotFoundError('Bid');

      bid.status = 'APPROVED';
      bid.reviewedBy = new mongoose.Types.ObjectId(req.actor!.userId);
      bid.reviewedAt = new Date();
      await bid.save();

      await ScheduledBookingBidModel.updateMany(
        { bookingId: booking._id, _id: { $ne: bid._id }, status: 'PENDING' },
        {
          $set: {
            status: 'REJECTED',
            reviewedBy: new mongoose.Types.ObjectId(req.actor!.userId),
            reviewedAt: new Date(),
          },
        }
      );

      const supplier = await assignSupplierToBookingItems({
        bookingId: booking._id,
        supplierId: bid.supplierId,
        actor: req.actor,
        reason: `Admin approved supplier bid (₹${Math.round(bid.proposedRateMinor / 100)})`,
      });

      const marginMinor = Math.max(0, (booking.totalAmountMinor || 0) - bid.proposedRateMinor);
      await BookingItemModel.updateMany(
        { bookingId: booking._id },
        {
          $set: {
            'pricing.supplierEarningMinor': bid.proposedRateMinor,
            'pricing.commissionMinor': marginMinor,
          },
        }
      );

      await recordAuditLog({
        actor: req.actor,
        action: 'APPROVE_BOOKING_BID',
        resourceType: 'Booking',
        resourceId: String(booking._id),
        cityId: String(booking.cityId),
        afterState: {
          bidId: String(bid._id),
          supplierId: String(supplier._id),
          proposedRateMinor: bid.proposedRateMinor,
        },
      });

      await dispatchNotification({
        userId: String(supplier.userId),
        event: NOTIFICATION_EVENTS.SUPPLIER_REQUEST,
        title: `Bid Approved for ${booking.bookingCode}`,
        body: `Admin approved your bid of ₹${Math.round(bid.proposedRateMinor / 100)}. Assign tanker & driver now.`,
        data: { bookingId: String(booking._id), bookingCode: booking.bookingCode },
      }).catch(() => undefined);

      sendSuccess(res, { approved: true, supplierName: supplier.businessName }, 'Bid approved & supplier assigned');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:bookingId/assign-supplier',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(z.object({ supplierId: z.string().min(8) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await BookingModel.findById(req.params.bookingId);
      if (!booking) throw new NotFoundError('Booking');
      assertCityScope(req.actor, String(booking.cityId));

      const supplier = await assignSupplierToBookingItems({
        bookingId: booking._id,
        supplierId: new mongoose.Types.ObjectId(req.body.supplierId),
        actor: req.actor,
        reason: 'Admin manual supplier assignment',
      });

      await recordAuditLog({
        actor: req.actor,
        action: 'MANUAL_ASSIGN_SUPPLIER',
        resourceType: 'Booking',
        resourceId: String(booking._id),
        cityId: String(booking.cityId),
        afterState: { supplierId: String(supplier._id), businessName: supplier.businessName },
      });

      await dispatchNotification({
        userId: String(supplier.userId),
        event: NOTIFICATION_EVENTS.SUPPLIER_REQUEST,
        title: `New Booking Assigned (${booking.bookingCode})`,
        body: `Admin assigned booking ${booking.bookingCode} to ${supplier.businessName}.`,
        data: { bookingId: String(booking._id), bookingCode: booking.bookingCode },
      }).catch(() => undefined);

      sendSuccess(
        res,
        { assigned: true, supplierName: supplier.businessName },
        `Assigned to ${supplier.businessName}`
      );
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:bookingId/open-bid',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(
    z.object({
      customBidRateMinor: z.number().int().min(1000).optional(),
      targetLocality: z.string().trim().max(160).optional(),
    })
  ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await BookingModel.findById(req.params.bookingId);
      if (!booking) throw new NotFoundError('Booking');
      assertCityScope(req.actor, String(booking.cityId));

      if (booking.status === 'PAYMENT_PENDING' || booking.status === 'CANCELLED') {
        throw new BadRequestError('Only paid active bookings can be opened for supplier bidding');
      }

      booking.openForSupplierBidding = true;
      if (req.body.customBidRateMinor) {
        booking.customBidRateMinor = req.body.customBidRateMinor;
      }
      if (req.body.targetLocality !== undefined) {
        booking.bidTargetLocality = req.body.targetLocality || undefined;
      }
      await booking.save();

      await recordAuditLog({
        actor: req.actor,
        action: 'OPEN_BOOKING_FOR_SUPPLIER_BIDDING',
        resourceType: 'Booking',
        resourceId: String(booking._id),
        cityId: String(booking.cityId),
        afterState: {
          openForSupplierBidding: true,
          customBidRateMinor: booking.customBidRateMinor,
          bidTargetLocality: booking.bidTargetLocality,
        },
      });

      const verifiedSuppliers = await SupplierProfileModel.find({
        cityId: booking.cityId,
        verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
        isActive: true,
        isDeleted: false,
      })
        .select('userId')
        .limit(40)
        .lean();

      const rateLabel = Math.round((booking.customBidRateMinor ?? booking.totalAmountMinor) / 100);
      await Promise.all(
        verifiedSuppliers.map((sup) =>
          dispatchNotification({
            userId: String(sup.userId),
            event: NOTIFICATION_EVENTS.SUPPLIER_REQUEST,
            title: `New Scheduled Bid Open (${booking.bookingCode})`,
            body: `Scheduled tanker bid open at ₹${rateLabel}. Open Quick Bid -> Scheduled to place your bid.`,
            data: { bookingId: String(booking._id), bookingCode: booking.bookingCode },
          }).catch(() => undefined)
        )
      );

      sendSuccess(
        res,
        {
          bookingId: String(booking._id),
          bookingCode: booking.bookingCode,
          openForSupplierBidding: true,
          customBidRateMinor: booking.customBidRateMinor ?? booking.totalAmountMinor,
          notifiedSuppliers: verifiedSuppliers.length,
        },
        'Scheduled booking opened for supplier bidding'
      );
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/bookings/:bookingId/send-invoice',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_READ),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const booking = await BookingModel.findById(req.params.bookingId).lean();
      if (!booking) throw new NotFoundError('Booking');
      assertCityScope(req.actor, String(booking.cityId));

      const [customer, items] = await Promise.all([
        UserModel.findById(booking.customerId).select('name email mobile').lean(),
        BookingItemModel.find({ bookingId: booking._id }).lean(),
      ]);

      const invoiceNumber = `INV-${booking.bookingCode}`;
      const totalInr = (booking.totalAmountMinor / 100).toLocaleString('en-IN');

      let sentToEmail: string | null = null;
      if (customer?.email) {
        const rowsHtml = items
          .map(
            (it) =>
              `<tr><td style="padding:8px;border:1px solid #DCE6E2">${it.capacityLiters.toLocaleString('en-IN')} L (${it.variant}) - ${it.waterCategory}</td><td style="padding:8px;border:1px solid #DCE6E2">₹${(it.pricing.totalMinor / 100).toLocaleString('en-IN')}</td></tr>`
          )
          .join('');
        await sendSecurityEmail({
          toEmail: customer.email,
          toName: customer.name || booking.deliveryAddress?.contactName || 'Customer',
          subject: `TankerSeva Tax Invoice ${invoiceNumber} (${booking.bookingCode})`,
          htmlContent: `<div style="font-family:sans-serif;max-width:640px;margin:auto;color:#0F172A"><h2 style="color:#064E3B">TankerSeva Tax Invoice</h2><p><b>Invoice #:</b> ${invoiceNumber}<br/><b>Booking Code:</b> ${booking.bookingCode}<br/><b>Status:</b> ${booking.status}</p><table style="width:100%;border-collapse:collapse;margin:16px 0"><thead><tr style="background:#E8F6EE"><th style="padding:8px;border:1px solid #DCE6E2;text-align:left">Item</th><th style="padding:8px;border:1px solid #DCE6E2;text-align:left">Amount</th></tr></thead><tbody>${rowsHtml}</tbody></table><p style="font-size:16px"><b>Total Amount: ₹${totalInr}</b></p><p style="font-size:12px;color:#64748B">Advance Paid: ₹${(booking.advancePaidMinor / 100).toLocaleString('en-IN')} | Remaining: ₹${(booking.remainingAmountMinor / 100).toLocaleString('en-IN')}</p></div>`,
        }).catch(() => undefined);
        sentToEmail = customer.email;
      }

      await dispatchNotification({
        userId: String(booking.customerId),
        event: NOTIFICATION_EVENTS.BOOKING_CONFIRMED,
        title: `Invoice Ready: ${invoiceNumber}`,
        body: `Your Tax Invoice for booking ${booking.bookingCode} (₹${totalInr}) has been sent by TankerSeva Admin.`,
        data: { bookingId: String(booking._id), bookingCode: booking.bookingCode, invoiceNumber },
      }).catch(() => undefined);

      await recordAuditLog({
        actor: req.actor,
        action: 'SEND_BOOKING_INVOICE',
        resourceType: 'Booking',
        resourceId: String(booking._id),
        cityId: String(booking.cityId),
        afterState: { invoiceNumber, sentToEmail },
      });

      sendSuccess(
        res,
        { invoiceNumber, sentToEmail, sentNotification: true },
        sentToEmail
          ? `Invoice ${invoiceNumber} sent to ${sentToEmail} & customer app`
          : `Invoice ${invoiceNumber} sent to customer app notification`
      );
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

adminRouter.delete(
  '/coupons/:couponId',
  requireAdminPermissions(PERMISSIONS.PRICING_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const deleted = await CouponModel.findByIdAndDelete(String(req.params.couponId));
      if (!deleted) throw new NotFoundError('Coupon');
      sendSuccess(res, { deletedId: String(req.params.couponId) }, 'Coupon deleted');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/agreements',
  requireAdminPermissions(PERMISSIONS.CMS_READ),
  async (_req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const items = await CustomAgreementModel.find().sort({ createdAt: -1 }).limit(100).lean();
      sendSuccess(res, items.map((a) => ({ ...a, id: String(a._id) })));
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/agreements',
  requireAdminPermissions(PERMISSIONS.CMS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const created = await CustomAgreementModel.create({
        ...req.body,
        createdBy: req.actor?.userId,
      });
      // If assigned to a Society Plan Request, attach agreement URL/details onto it & notify Customer
      if (req.body?.targetType === 'SOCIETY' && req.body?.targetId) {
        const { SocietyPlanRequestModel } = await import('../societies/societyPlanRequest.model.js');
        const soc = await SocietyPlanRequestModel.findByIdAndUpdate(
          String(req.body.targetId),
          {
            $set: {
              agreementStatus: 'PENDING_SIGNATURE',
              agreementTitle: req.body.title,
              agreementBody: req.body.body,
              agreementUrl: req.body.attachmentUrl || undefined,
              agreementSentAt: new Date(),
            },
          },
          { new: true }
        ).catch(() => null);
        if (soc) {
          await dispatchNotification({
            userId: String(soc.customerId),
            event: NOTIFICATION_EVENTS.BOOKING_CONFIRMED,
            title: `Agreement Ready to Sign (#${soc.requestCode})`,
            body: `TankerSeva Admin sent your bulk supply agreement for ${soc.societyName}. Open Contract Dashboard to read & sign.`,
            data: { requestId: String(soc._id), requestCode: soc.requestCode },
          }).catch(() => undefined);
        }
      }
      sendSuccess(res, { ...created.toObject(), id: String(created._id) }, 'Agreement saved & assigned', 201);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/society-plans/:id/assign-supplier',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  validateBody(z.object({ supplierId: z.string().min(8) })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { SocietyPlanRequestModel } = await import('../societies/societyPlanRequest.model.js');
      const { B2BContractModel } = await import('../b2b/b2b.model.js');
      const [soc, supplier] = await Promise.all([
        SocietyPlanRequestModel.findById(String(req.params.id)),
        SupplierProfileModel.findById(req.body.supplierId),
      ]);
      if (!soc) throw new NotFoundError('SocietyPlanRequest');
      if (!supplier) throw new NotFoundError('SupplierProfile');
      if (soc.agreementStatus !== 'SIGNED') {
        throw new BadRequestError('Customer must sign the agreement before assigning a supplier.');
      }
      const contract = await B2BContractModel.findOne({ contractNumber: `CNT-${soc.requestCode}` });
      if (contract && (contract.advancePaidMinor || 0) < (contract.advanceRequiredMinor || 0)) {
        throw new BadRequestError('Customer must pay 30% advance before assigning a supplier.');
      }

      soc.assignedSupplierId = supplier._id as mongoose.Types.ObjectId;
      soc.assignedSupplierName = supplier.businessName;
      soc.assignedSupplierMobile = supplier.mobile;
      soc.assignedAt = new Date();
      await soc.save();

      if (contract) {
        contract.allocatedSupplierIds = [supplier._id as mongoose.Types.ObjectId];
        contract.detailsUnlocked = true;
        await contract.save();
      }

      await Promise.all([
        dispatchNotification({
          userId: String(soc.customerId),
          event: NOTIFICATION_EVENTS.BOOKING_CONFIRMED,
          title: `Supplier Assigned (#${soc.requestCode})`,
          body: `${supplier.businessName} (${supplier.mobile}) has been assigned for ${soc.societyName}.`,
          data: { requestId: String(soc._id), supplierName: supplier.businessName },
        }).catch(() => undefined),
        dispatchNotification({
          userId: String(supplier.userId),
          event: NOTIFICATION_EVENTS.SUPPLIER_REQUEST,
          title: `Society Contract Assigned (#${soc.requestCode})`,
          body: `Admin assigned ${soc.societyName} (${soc.capacityLiters}L, ${soc.deliveriesPerWeek}x/wk) to you. Contact: ${soc.authorisedPersonName} (${soc.authorisedPersonMobile}).`,
          data: { requestId: String(soc._id), requestCode: soc.requestCode },
        }).catch(() => undefined),
      ]);

      sendSuccess(res, { assigned: true, supplierName: supplier.businessName }, `Assigned to ${supplier.businessName}`);
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.post(
  '/society-plans/:id/push-to-bid',
  requireAdminPermissions(PERMISSIONS.BOOKINGS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const { SocietyPlanRequestModel } = await import('../societies/societyPlanRequest.model.js');
      const soc = await SocietyPlanRequestModel.findByIdAndUpdate(
        String(req.params.id),
        { $set: { pushedToBid: true, pushedToBidAt: new Date() } },
        { new: true }
      );
      if (!soc) throw new NotFoundError('SocietyPlanRequest');
      const suppliers = await SupplierProfileModel.find({
        cityId: soc.cityId,
        verificationStatus: 'APPROVED',
        isDeleted: false,
      })
        .select('userId')
        .lean();
      await Promise.all(
        suppliers.map((sup) =>
          dispatchNotification({
            userId: String(sup.userId),
            event: NOTIFICATION_EVENTS.SUPPLIER_REQUEST,
            title: `New Society Bid Contract (#${soc.requestCode})`,
            body: `${soc.societyName} • ${soc.capacityLiters}L (${soc.deliveriesPerWeek}x/wk). Open Bids & Agreement to place bid.`,
            data: { requestId: String(soc._id), requestCode: soc.requestCode },
          }).catch(() => undefined)
        )
      );
      sendSuccess(res, { pushedToBid: true }, 'Pushed to Suppliers Bid section');
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.delete(
  '/agreements/:id',
  requireAdminPermissions(PERMISSIONS.CMS_WRITE),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      await CustomAgreementModel.findByIdAndDelete(String(req.params.id));
      sendSuccess(res, { deletedId: String(req.params.id) }, 'Agreement deleted');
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

// Reports CSV Export (CA-Ready Reconciliation & GST)
const exportBookingsCsvHandler = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const filter: Record<string, unknown> = {};
    applyCityAdminFilter(req.actor, filter);
    const bookings = await BookingModel.find(filter).sort({ createdAt: -1 }).limit(1000).lean();
    const bookingIds = bookings.map((b) => b._id);
    const items = await BookingItemModel.find({ bookingId: { $in: bookingIds } })
      .select('bookingId pricing')
      .lean();
    const pricingByBooking = new Map<string, { commissionMinor: number; supplierMinor: number; gstMinor: number }>();
    for (const it of items) {
      const k = String(it.bookingId);
      const cur = pricingByBooking.get(k) ?? { commissionMinor: 0, supplierMinor: 0, gstMinor: 0 };
      const pr = (it.pricing ?? {}) as unknown as Record<string, number>;
      cur.commissionMinor += pr.commissionMinor ?? pr.commissionAmountMinor ?? 0;
      cur.supplierMinor += pr.supplierEarningMinor ?? pr.supplierPayoutMinor ?? 0;
      cur.gstMinor += pr.gstMinor ?? pr.taxMinor ?? 0;
      pricingByBooking.set(k, cur);
    }

    const header =
      'bookingCode,bookingType,waterCategory,status,totalINR,advancePaidINR,remainingPaidINR,platformMarginINR,supplierPayoutINR,gstINR,createdAt\n';
    const rows = bookings
      .map((b) => {
        const p = pricingByBooking.get(String(b._id)) ?? {
          commissionMinor: 0,
          supplierMinor: 0,
          gstMinor: 0,
        };
        const gst = p.gstMinor || ((b as unknown as Record<string, number>).taxMinor ?? 0);
        return `${b.bookingCode},${b.bookingType},${b.waterCategory},${b.status},${(b.totalAmountMinor / 100).toFixed(2)},${(b.advancePaidMinor / 100).toFixed(2)},${((b.remainingPaidMinor ?? 0) / 100).toFixed(2)},${(p.commissionMinor / 100).toFixed(2)},${(p.supplierMinor / 100).toFixed(2)},${(gst / 100).toFixed(2)},${b.createdAt.toISOString()}`;
      })
      .join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="tankerseva-ca-gst-reconciliation.csv"');
    res.send(header + rows);
  } catch (err) {
    next(err);
  }
};

adminRouter.get(
  '/analytics/supply-demand-gaps',
  requireAdminPermissions(PERMISSIONS.DASHBOARD_VIEW),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const cityFilter: Record<string, unknown> = { isDeleted: false };
      applyCityAdminFilter(req.actor, cityFilter);
      const [cities, zones, activeBookings, onlineSuppliers] = await Promise.all([
        CityModel.find({ ...cityFilter, isActive: true }).select('name state center').lean(),
        ServiceZoneModel.find({ ...cityFilter, isActive: true }).select('name cityId center').lean(),
        BookingModel.find({
          status: { $in: ['CONFIRMED', 'ALLOCATING', 'ESCALATED', 'PAYMENT_PENDING'] },
        })
          .select('cityId zoneId deliveryAddress.location status')
          .lean(),
        SupplierProfileModel.find({
          verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
          availability: 'ONLINE',
          isActive: true,
          isDeleted: false,
        })
          .select('cityId zoneIds serviceLocation businessName')
          .lean(),
      ]);

      const cityNameMap = new Map(cities.map((c) => [String(c._id), c.name]));
      const gaps = zones.map((z) => {
        const zId = String(z._id);
        const demandCount = activeBookings.filter((b) => String(b.zoneId) === zId).length;
        const supplyCount = onlineSuppliers.filter((s) =>
          (s.zoneIds ?? []).some((id) => String(id) === zId)
        ).length;
        return {
          zoneId: zId,
          zoneName: z.name,
          cityName: cityNameMap.get(String(z.cityId)) ?? 'City',
          demandCount,
          onlineSuppliers: supplyCount,
          isGap: demandCount > 0 && supplyCount === 0,
        };
      });

      const cityGaps = cities.map((c) => {
        const cId = String(c._id);
        const demandCount = activeBookings.filter((b) => String(b.cityId) === cId).length;
        const supplyCount = onlineSuppliers.filter((s) => String(s.cityId) === cId).length;
        return {
          cityId: cId,
          cityName: c.name,
          demandCount,
          onlineSuppliers: supplyCount,
          isGap: demandCount > 0 && supplyCount === 0,
        };
      });

      sendSuccess(res, {
        zoneGaps: gaps.filter((g) => g.demandCount > 0 || g.isGap),
        cityGaps,
        totalOnlineSuppliers: onlineSuppliers.length,
        totalActiveDemand: activeBookings.length,
      });
    } catch (err) {
      next(err);
    }
  }
);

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
      const [profiles, bookings, cities] = await Promise.all([
        CustomerProfileModel.find({ userId: { $in: userIds } }).lean(),
        BookingModel.find({ customerId: { $in: userIds } })
          .sort({ createdAt: -1 })
          .lean(),
        CityModel.find({}, { _id: 1, name: 1, state: 1 }).lean(),
      ]);
      const cityInfoMap = new Map(
        cities.map((c) => [
          String(c._id),
          [c.name, c.state].filter(Boolean).join(', '),
        ])
      );

      const profileMap = new Map(profiles.map((p) => [String(p.userId), p]));
      const userMap = new Map(users.map((u) => [String(u._id), u]));
      const referredUsersByReferrer = new Map<
        string,
        Array<{ id: string; name: string; mobile: string; createdAt: Date }>
      >();
      for (const p of profiles) {
        if (p.referredByUserId) {
          const refId = String(p.referredByUserId);
          const refUser = userMap.get(String(p.userId));
          if (refUser) {
            const list = referredUsersByReferrer.get(refId) ?? [];
            list.push({
              id: String(refUser._id),
              name: refUser.name,
              mobile: refUser.mobile,
              createdAt: refUser.createdAt,
            });
            referredUsersByReferrer.set(refId, list);
          }
        }
      }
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
          customerCode: prof?.customerCode ?? '',
          avatarUrl: prof?.avatarUrl ?? '',
          name: u.name,
          mobile: u.mobile,
          email: u.email ?? '',
          isActive: u.isActive,
          createdAt: u.createdAt,
          referralCode: prof?.referralCode ?? '',
          referredByCode: prof?.referredByCode ?? '',
          walletBalanceMinor: prof?.walletBalanceMinor ?? 0,
          referralEarningsMinor: prof?.referralEarningsMinor ?? 0,
          referralCount: prof?.referralCount ?? 0,
          referredUsers: referredUsersByReferrer.get(uid) ?? [],
          savedAddresses: (prof?.savedAddresses ?? []).map((addr) => ({
            ...addr,
            cityName: addr.cityId ? cityInfoMap.get(String(addr.cityId)) ?? '' : '',
          })),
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

adminRouter.post(
  '/customers/:id/wallet',
  requireAdminPermissions(PERMISSIONS.CUSTOMERS_WRITE),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z
        .object({
          type: z.enum(['CREDIT', 'DEBIT']),
          amountMinor: z.number().int().min(100),
          description: z.string().trim().min(2).max(200),
        })
        .parse(req.body);

      const delta = body.type === 'CREDIT' ? body.amountMinor : -body.amountMinor;
      const filter: Record<string, unknown> = { userId: req.params.id };
      if (body.type === 'DEBIT') {
        filter.walletBalanceMinor = { $gte: body.amountMinor };
      }

      const updated = await CustomerProfileModel.findOneAndUpdate(
        filter,
        {
          $setOnInsert: { userId: req.params.id },
          $inc: { walletBalanceMinor: delta },
        },
        { upsert: body.type === 'CREDIT', new: true }
      );

      if (!updated) {
        sendSuccess(res, null, 'Insufficient wallet balance or customer not found', 400);
        return;
      }

      await CustomerWalletTxnModel.create({
        userId: req.params.id,
        type: body.type,
        category: 'ADMIN_ADJUSTMENT',
        amountMinor: body.amountMinor,
        balanceAfterMinor: updated.walletBalanceMinor ?? 0,
        description: body.description,
        adminUserId: req.actor!.userId,
      });

      sendSuccess(
        res,
        { walletBalanceMinor: updated.walletBalanceMinor ?? 0 },
        `Wallet ${body.type === 'CREDIT' ? 'credited' : 'debited'} successfully`
      );
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.get(
  '/customer-referral-settings',
  requireAdminPermissions(PERMISSIONS.CUSTOMERS_READ),
  async (_req, res, next) => {
    try {
      const cfg = await getPlatformBusinessConfig();
      sendSuccess(res, {
        enabled: cfg.customerReferralEnabled ?? true,
        referrerRewardMinor: cfg.customerReferralReferrerRewardMinor ?? 5000,
        welcomeRewardMinor: cfg.customerReferralWelcomeRewardMinor ?? 5000,
        customerShareMessage: cfg.customerReferralShareMessage ?? '',
        customerPosterUrl: cfg.customerReferralPosterUrl ?? '',
        supplierShareMessage: cfg.supplierReferralShareMessage ?? '',
        supplierPosterUrl: cfg.supplierReferralPosterUrl ?? '',
      });
    } catch (err) {
      next(err);
    }
  }
);

adminRouter.patch(
  '/customer-referral-settings',
  requireAdminPermissions(PERMISSIONS.CUSTOMERS_WRITE),
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const body = z
        .object({
          enabled: z.boolean().optional(),
          referrerRewardMinor: z.number().int().min(0).max(500000).optional(),
          welcomeRewardMinor: z.number().int().min(0).max(500000).optional(),
          customerShareMessage: z.string().max(1000).optional(),
          customerPosterUrl: z.string().max(500).optional(),
          supplierShareMessage: z.string().max(1000).optional(),
          supplierPosterUrl: z.string().max(500).optional(),
        })
        .parse(req.body);

      const updates: Array<Promise<unknown>> = [];
      if (body.enabled !== undefined) {
        updates.push(
          SystemSettingModel.findOneAndUpdate(
            { key: 'customerReferralEnabled' },
            { $set: { value: body.enabled, updatedByUserId: req.actor!.userId } },
            { upsert: true }
          )
        );
      }
      if (body.referrerRewardMinor !== undefined) {
        updates.push(
          SystemSettingModel.findOneAndUpdate(
            { key: 'customerReferralReferrerRewardMinor' },
            { $set: { value: body.referrerRewardMinor, updatedByUserId: req.actor!.userId } },
            { upsert: true }
          )
        );
      }
      if (body.welcomeRewardMinor !== undefined) {
        updates.push(
          SystemSettingModel.findOneAndUpdate(
            { key: 'customerReferralWelcomeRewardMinor' },
            { $set: { value: body.welcomeRewardMinor, updatedByUserId: req.actor!.userId } },
            { upsert: true }
          )
        );
      }
      const strKeys: Array<[keyof typeof body, string]> = [
        ['customerShareMessage', 'customerReferralShareMessage'],
        ['customerPosterUrl', 'customerReferralPosterUrl'],
        ['supplierShareMessage', 'supplierReferralShareMessage'],
        ['supplierPosterUrl', 'supplierReferralPosterUrl'],
      ];
      for (const [field, settingKey] of strKeys) {
        if (body[field] !== undefined) {
          updates.push(
            SystemSettingModel.findOneAndUpdate(
              { key: settingKey },
              { $set: { value: String(body[field]).trim(), updatedByUserId: req.actor!.userId } },
              { upsert: true }
            )
          );
        }
      }
      await Promise.all(updates);
      const cfg = await getPlatformBusinessConfig();
      sendSuccess(
        res,
        {
          enabled: cfg.customerReferralEnabled ?? true,
          referrerRewardMinor: cfg.customerReferralReferrerRewardMinor ?? 5000,
          welcomeRewardMinor: cfg.customerReferralWelcomeRewardMinor ?? 5000,
          customerShareMessage: cfg.customerReferralShareMessage ?? '',
          customerPosterUrl: cfg.customerReferralPosterUrl ?? '',
          supplierShareMessage: cfg.supplierReferralShareMessage ?? '',
          supplierPosterUrl: cfg.supplierReferralPosterUrl ?? '',
        },
        'Customer referral settings updated'
      );
    } catch (err) {
      next(err);
    }
  }
);
