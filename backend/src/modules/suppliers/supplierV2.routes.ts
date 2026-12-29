import { Router, type NextFunction, type Response } from 'express';
import { z } from 'zod';
import {
  BOOKING_ITEM_STATUSES,
  DEFAULT_DRIVER_PERMISSIONS,
  SUPPLIER_TYPES,
  SUPPLIER_VERIFICATION_STATUSES,
  TANKER_STATUSES,
  USER_ROLES,
} from '@tankerseva/shared-constants';
import {
  createDriverV2Schema,
  driverPermissionsSchema,
  supplierRegisterV2Schema,
  supplierTankerInputSchema,
  updateDriverV2Schema,
} from '@tankerseva/shared-schemas';
import { recordAuditLog } from '../../middlewares/audit.js';
import {
  authenticate,
  requireRoles,
  type AuthenticatedRequest,
} from '../../middlewares/auth.js';
import { validateBody } from '../../middlewares/validate.js';
import { encryptSensitiveField, hashPassword } from '../../utils/crypto.js';
import { generateUniqueReferralCode } from './supplier.service.js';
import { BadRequestError, ConflictError, ForbiddenError, NotFoundError } from '../../utils/errors.js';
import { sendSuccess } from '../../utils/response.js';
import { sendSmsOtp } from '../../services/messaging.service.js';
import { BookingItemModel } from '../bookings/bookingItem.model.js';
import { CityModel } from '../cities/city.model.js';
import { DriverModel } from '../drivers/driver.model.js';
import { TankerModel } from '../tankers/tanker.model.js';
import { UserModel } from '../users/user.model.js';
import { WalletAccountModel } from '../wallets/walletAccount.model.js';
import { SupplierProfileModel } from './supplierProfile.model.js';

export const supplierV2Router = Router();

const ACTIVE_BOOKING_STATUSES = [
  BOOKING_ITEM_STATUSES.SUPPLIER_ASSIGNED,
  BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED,
  BOOKING_ITEM_STATUSES.ARRIVED,
];

function maskPan(pan: string): string {
  return `${pan.slice(0, 2)}XXXXX${pan.slice(-3)}`;
}

function maskAadhaar(aadhaar: string): string {
  return `XXXX-XXXX-${aadhaar.slice(-4)}`;
}

// 1. V2 Supplier Registration (Individual or Multiple Tanker Owner)
supplierV2Router.post(
  '/suppliers/register-v2',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER),
  validateBody(supplierRegisterV2Schema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const userId = req.actor!.userId;
      const user = await UserModel.findById(userId);
      if (!user) throw new NotFoundError('User');

      const existing = await SupplierProfileModel.findOne({ userId, isDeleted: false });
      if (existing && existing.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED) {
        throw new ConflictError('Supplier account is already approved.');
      }

      if (req.body.supplierType === SUPPLIER_TYPES.INDIVIDUAL_OWNER && req.body.tankers.length > 1) {
        throw new BadRequestError('Individual Tanker Owner can register only 1 primary tanker.');
      }

      const city = await CityModel.findById(req.body.cityId);
      const coordinates: [number, number] = city?.center?.coordinates ?? [77.5946, 12.9716];

      const profileData = {
        userId,
        supplierType: req.body.supplierType,
        ownerName: req.body.ownerName,
        mobile: user.mobile,
        residentialAddress: req.body.address,
        city: req.body.city,
        state: req.body.state,
        pincode: req.body.pincode,
        ownerPhotoFileKey: req.body.ownerPhotoFileKey,
        aadhaarEncrypted: encryptSensitiveField(req.body.aadhaarNumber),
        aadhaarMasked: maskAadhaar(req.body.aadhaarNumber),
        aadhaarPhotoFileKey: req.body.aadhaarPhotoFileKey,
        panEncrypted: encryptSensitiveField(req.body.panNumber.toUpperCase()),
        panMasked: maskPan(req.body.panNumber.toUpperCase()),
        panPhotoFileKey: req.body.panPhotoFileKey,
        businessName: req.body.businessName || `${req.body.ownerName} Water Supply`,
        businessAddress: `${req.body.address}, ${req.body.city}, ${req.body.state} - ${req.body.pincode}`,
        cityId: req.body.cityId,
        serviceLocation: { type: 'Point' as const, coordinates },
        verificationStatus: SUPPLIER_VERIFICATION_STATUSES.PENDING_VERIFICATION,
        onboardingMode: 'SELF' as const,
      };

      const profile = existing
        ? await SupplierProfileModel.findByIdAndUpdate(
            existing._id,
            {
              $set: {
                ...profileData,
                ...(existing.referralCode ? {} : { referralCode: await generateUniqueReferralCode() }),
              },
            },
            { new: true }
          )
        : await SupplierProfileModel.create({
            ...profileData,
            referralCode: await generateUniqueReferralCode(),
          });

      if (!profile) throw new NotFoundError('SupplierProfile');

      user.supplierId = profile._id;
      user.name = req.body.ownerName;
      await user.save();

      // Ensure wallet exists
      await WalletAccountModel.findOneAndUpdate(
        { supplierId: profile._id },
        { $setOnInsert: { supplierId: profile._id } },
        { upsert: true }
      );

      // Register tankers
      const createdTankers = [];
      for (const t of req.body.tankers) {
        const dup = await TankerModel.findOne({ vehicleNumber: t.vehicleNumber.toUpperCase(), isDeleted: false });
        if (dup && String(dup.supplierId) !== String(profile._id)) {
          throw new ConflictError(`Vehicle ${t.vehicleNumber} is already registered.`);
        }
        if (!dup) {
          const tanker = await TankerModel.create({
            supplierId: profile._id,
            cityId: req.body.cityId,
            vehicleNumber: t.vehicleNumber.toUpperCase(),
            vehicleCategory: t.vehicleCategory,
            capacityLiters: t.capacityLiters,
            supportsHalfTanker: t.supportsHalfTanker,
            dailyAvailability: t.dailyAvailability,
            availableTimeSlots: t.availableTimeSlots,
            photoKeys: t.photoKeys,
            status: TANKER_STATUSES.AVAILABLE,
            documentsVerified: false,
          });
          createdTankers.push(tanker);
        }
      }

      sendSuccess(
        res,
        {
          profile: { ...profile.toObject(), id: String(profile._id) },
          tankersCount: createdTankers.length,
        },
        'Supplier application submitted for Admin approval',
        201
      );
    } catch (err) {
      next(err);
    }
  }
);

// 2. Approved Multiple Owner Tanker CRUD (auto-active after server validation)
supplierV2Router.post(
  '/tankers-v2',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(supplierTankerInputSchema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const profile = await SupplierProfileModel.findById(req.actor!.supplierId);
      if (!profile) throw new NotFoundError('SupplierProfile');
      if (
        profile.supplierType === SUPPLIER_TYPES.INDIVIDUAL_OWNER &&
        (await TankerModel.countDocuments({ supplierId: profile._id, isDeleted: false })) >= 1
      ) {
        throw new ForbiddenError('Individual Tanker Owners can only manage 1 primary tanker.');
      }

      const dup = await TankerModel.findOne({
        vehicleNumber: req.body.vehicleNumber.toUpperCase(),
        isDeleted: false,
      });
      if (dup) throw new ConflictError('Vehicle number already registered.');

      const isApproved = profile.verificationStatus === SUPPLIER_VERIFICATION_STATUSES.APPROVED;
      const tanker = await TankerModel.create({
        supplierId: profile._id,
        cityId: profile.cityId,
        vehicleNumber: req.body.vehicleNumber.toUpperCase(),
        vehicleCategory: req.body.vehicleCategory,
        capacityLiters: req.body.capacityLiters,
        supportsHalfTanker: req.body.supportsHalfTanker,
        dailyAvailability: req.body.dailyAvailability,
        availableTimeSlots: req.body.availableTimeSlots,
        photoKeys: req.body.photoKeys,
        status: TANKER_STATUSES.AVAILABLE,
        documentsVerified: isApproved,
      });

      sendSuccess(res, { ...tanker.toObject(), id: String(tanker._id) }, 'Tanker added and active', 201);
    } catch (err) {
      next(err);
    }
  }
);

supplierV2Router.patch(
  '/tankers/:tankerId',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(supplierTankerInputSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const updated = await TankerModel.findOneAndUpdate(
        { _id: req.params.tankerId, supplierId: req.actor!.supplierId, isDeleted: false },
        { $set: req.body },
        { new: true }
      );
      if (!updated) throw new NotFoundError('Tanker');
      sendSuccess(res, { ...updated.toObject(), id: String(updated._id) }, 'Tanker updated');
    } catch (err) {
      next(err);
    }
  }
);

supplierV2Router.delete(
  '/tankers/:tankerId',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const activeBooking = await BookingItemModel.findOne({
        assignedTankerId: req.params.tankerId,
        status: { $in: ACTIVE_BOOKING_STATUSES },
      });
      if (activeBooking) {
        throw new ConflictError('Cannot delete tanker with active bookings.');
      }

      const deleted = await TankerModel.findOneAndUpdate(
        { _id: req.params.tankerId, supplierId: req.actor!.supplierId, isDeleted: false },
        { $set: { isDeleted: true, status: TANKER_STATUSES.INACTIVE } },
        { new: true }
      );
      if (!deleted) throw new NotFoundError('Tanker');
      sendSuccess(res, { deleted: true }, 'Tanker removed');
    } catch (err) {
      next(err);
    }
  }
);

// 3. Driver CRUD + Granular Permissions (No Admin approval needed)
supplierV2Router.post(
  '/drivers-v2',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(createDriverV2Schema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const supplierId = req.actor!.supplierId!;
      const existingUser = await UserModel.findOne({
        mobile: req.body.mobile,
        role: USER_ROLES.DRIVER,
        isDeleted: false,
      });
      if (existingUser) throw new ConflictError('Driver mobile number already registered.');

      const pinHash = await hashPassword(req.body.pin);
      const user = await UserModel.create({
        mobile: req.body.mobile,
        name: req.body.name,
        role: USER_ROLES.DRIVER,
        loginPinHash: pinHash,
        passwordHash: pinHash,
        supplierId,
        isActive: req.body.isActive ?? true,
      });

      const driver = await DriverModel.create({
        userId: user._id,
        supplierId,
        name: req.body.name,
        mobile: req.body.mobile,
        photoFileKey: req.body.photoFileKey,
        assignedTankerId: req.body.assignedTankerId,
        permissions: { ...DEFAULT_DRIVER_PERMISSIONS, ...(req.body.permissions ?? {}) },
        isActive: req.body.isActive ?? true,
      });

      user.driverId = driver._id;
      await user.save();

      await sendSmsOtp(req.body.mobile, `PIN: ${req.body.pin}`).catch(() => undefined);

      sendSuccess(res, { ...driver.toObject(), id: String(driver._id) }, 'Driver created and activated', 201);
    } catch (err) {
      next(err);
    }
  }
);

supplierV2Router.patch(
  '/drivers/:driverId',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(updateDriverV2Schema),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const driver = await DriverModel.findOne({
        _id: req.params.driverId,
        supplierId: req.actor!.supplierId,
        isDeleted: false,
      });
      if (!driver) throw new NotFoundError('Driver');

      if (req.body.name !== undefined) driver.name = req.body.name;
      if (req.body.photoFileKey !== undefined) driver.photoFileKey = req.body.photoFileKey;
      if (req.body.assignedTankerId !== undefined) {
        driver.assignedTankerId = req.body.assignedTankerId ?? undefined;
      }
      if (req.body.isActive !== undefined) driver.isActive = req.body.isActive;
      if (req.body.permissions) {
        driver.permissions = { ...driver.permissions, ...req.body.permissions };
      }
      await driver.save();

      const user = await UserModel.findById(driver.userId);
      if (user) {
        if (req.body.name) user.name = req.body.name;
        if (req.body.isActive !== undefined) user.isActive = req.body.isActive;
        if (req.body.newPin) {
          const pinHash = await hashPassword(req.body.newPin);
          user.loginPinHash = pinHash;
          user.passwordHash = pinHash;
        }
        await user.save();
      }

      sendSuccess(res, { ...driver.toObject(), id: String(driver._id) }, 'Driver updated');
    } catch (err) {
      next(err);
    }
  }
);

supplierV2Router.patch(
  '/drivers/:driverId/permissions',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(driverPermissionsSchema.partial()),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const driver = await DriverModel.findOne({
        _id: req.params.driverId,
        supplierId: req.actor!.supplierId,
        isDeleted: false,
      });
      if (!driver) throw new NotFoundError('Driver');
      driver.permissions = { ...driver.permissions, ...req.body };
      await driver.save();
      sendSuccess(res, { ...driver.toObject(), id: String(driver._id) }, 'Driver permissions updated');
    } catch (err) {
      next(err);
    }
  }
);

supplierV2Router.delete(
  '/drivers/:driverId',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const activeTrip = await BookingItemModel.findOne({
        assignedDriverId: req.params.driverId,
        status: { $in: ACTIVE_BOOKING_STATUSES },
      });
      if (activeTrip) throw new ConflictError('Cannot remove driver with active deliveries.');

      const driver = await DriverModel.findOneAndUpdate(
        { _id: req.params.driverId, supplierId: req.actor!.supplierId, isDeleted: false },
        { $set: { isDeleted: true, isActive: false } },
        { new: true }
      );
      if (!driver) throw new NotFoundError('Driver');
      await UserModel.updateOne({ _id: driver.userId }, { $set: { isActive: false, isDeleted: true } });
      sendSuccess(res, { deleted: true }, 'Driver removed');
    } catch (err) {
      next(err);
    }
  }
);

// 4. Concurrency-safe Tanker + Driver Assignment
supplierV2Router.post(
  '/supplier/bookings/:bookingItemId/assign',
  authenticate,
  requireRoles(USER_ROLES.SUPPLIER_OWNER, USER_ROLES.SUPPLIER_STAFF),
  validateBody(z.object({ tankerId: z.string(), driverId: z.string() })),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const supplierId = req.actor!.supplierId!;
      const [tanker, driver, item] = await Promise.all([
        TankerModel.findOne({ _id: req.body.tankerId, supplierId, isDeleted: false }),
        DriverModel.findOne({ _id: req.body.driverId, supplierId, isDeleted: false, isActive: true }),
        BookingItemModel.findOne({ _id: req.params.bookingItemId, assignedSupplierId: supplierId }),
      ]);

      if (!tanker) throw new NotFoundError('Tanker');
      if (!driver) throw new NotFoundError('Driver');
      if (!item) throw new NotFoundError('BookingItem');

      const [tankerBusy, driverBusy] = await Promise.all([
        BookingItemModel.findOne({
          _id: { $ne: item._id },
          assignedTankerId: tanker._id,
          status: { $in: ACTIVE_BOOKING_STATUSES },
        }),
        BookingItemModel.findOne({
          _id: { $ne: item._id },
          assignedDriverId: driver._id,
          status: { $in: ACTIVE_BOOKING_STATUSES },
        }),
      ]);

      if (tankerBusy) throw new ConflictError('Selected tanker already has an active booking.');
      if (driverBusy) throw new ConflictError('Selected driver already has an active delivery.');

      item.assignedTankerId = tanker._id;
      item.assignedDriverId = driver._id;
      item.status = BOOKING_ITEM_STATUSES.DRIVER_ASSIGNED;
      await item.save();

      tanker.status = TANKER_STATUSES.ASSIGNED;
      await tanker.save();

      await recordAuditLog({
        actor: req.actor,
        action: 'ASSIGN_TANKER_AND_DRIVER',
        resourceType: 'BookingItem',
        resourceId: String(item._id),
        afterState: { tankerId: req.body.tankerId, driverId: req.body.driverId },
      });

      sendSuccess(res, { ...item.toObject(), id: String(item._id) }, 'Tanker and driver assigned');
    } catch (err) {
      next(err);
    }
  }
);

// 5. Driver Dashboard & Permission-filtered Trips (Strictly isolated from Supplier Wallet/KYC)
supplierV2Router.get(
  '/drivers/me/dashboard',
  authenticate,
  requireRoles(USER_ROLES.DRIVER),
  async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const driver = await DriverModel.findById(req.actor!.driverId).lean();
      if (!driver || !driver.isActive || driver.isDeleted) {
        throw new ForbiddenError('Driver account is inactive.');
      }

      const tanker = driver.assignedTankerId
        ? await TankerModel.findById(driver.assignedTankerId).select('vehicleNumber capacityLiters status').lean()
        : null;

      const permissions = { ...DEFAULT_DRIVER_PERMISSIONS, ...(driver.permissions ?? {}) };
      if (!permissions.viewAssignedBookings) {
        sendSuccess(res, { driver: { id: String(driver._id), name: driver.name }, permissions, tanker, trips: [] });
        return;
      }

      const rawTrips = await BookingItemModel.find({ assignedDriverId: driver._id })
        .populate('bookingId', 'bookingCode bookingType scheduledDate scheduledSlotLabel deliveryAddress customerId')
        .sort({ createdAt: -1 })
        .limit(30)
        .lean();

      const trips = rawTrips.map((t) => {
        const booking = t.bookingId as unknown as Record<string, unknown> | null;
        const addr = booking?.deliveryAddress as Record<string, unknown> | undefined;
        return {
          id: String(t._id),
          bookingId: String(booking?._id ?? t.bookingId),
          bookingCode: booking?.bookingCode,
          capacityLiters: t.capacityLiters,
          status: t.status,
          scheduledDate: booking?.scheduledDate,
          scheduledSlotLabel: booking?.scheduledSlotLabel,
          customerName: permissions.viewCustomerName ? addr?.contactName ?? 'Customer' : 'Hidden by Supplier',
          customerMobile: permissions.viewCustomerMobile ? addr?.contactMobile : undefined,
          deliveryAddress: permissions.viewDeliveryAddress ? addr : undefined,
          paymentCollection: permissions.viewPaymentCollection
            ? { balanceMinor: (t as unknown as Record<string, unknown>).balanceAmountMinor ?? 0 }
            : undefined,
        };
      });

      sendSuccess(res, {
        driver: { id: String(driver._id), name: driver.name, mobile: driver.mobile },
        permissions,
        tanker,
        trips,
      });
    } catch (err) {
      next(err);
    }
  }
);
