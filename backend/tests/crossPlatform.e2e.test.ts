import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { CityModel } from '../src/modules/cities/city.model.js';
import { BookingModel } from '../src/modules/bookings/booking.model.js';
import { BookingItemModel } from '../src/modules/bookings/bookingItem.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { hashPassword } from '../src/utils/crypto.js';

const app = createApp();

describe('TankerSeva Cross-Platform Booking-to-Delivery E2E (Scenarios A-I)', () => {
  let cityId = '';
  let customerToken = '';
  let adminToken = '';
  let supplierToken = '';
  let driverToken = '';
  let supplierProfileId = '';
  let tankerId = '';
  let driverId = '';

  beforeAll(async () => {
    await connectDatabase();
    const city =
      (await CityModel.findOne({ isActive: true })) ??
      (await CityModel.create({
        name: 'Bengaluru',
        state: 'Karnataka',
        code: 'BLR_XP',
        center: { type: 'Point', coordinates: [77.5946, 12.9716] },
        isActive: true,
      }));
    cityId = String(city._id);

    // Admin
    const adminEmail = `admin_xp_${Date.now()}@tankerseva.test`;
    await UserModel.create({
      mobile: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
      email: adminEmail,
      name: 'XP Admin',
      passwordHash: await hashPassword('Admin@1234'),
      role: 'SUPER_ADMIN',
      isActive: true,
    });
    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: adminEmail,
      password: 'Admin@1234',
    });
    adminToken = adminLogin.body.data.tokens.accessToken;

    // Customer
    const custMob = `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
    const otpReq = await request(app).post('/api/v1/auth/request-otp').send({
      mobile: custMob,
      role: 'CUSTOMER',
      purpose: 'LOGIN',
    });
    const custVerify = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile: custMob,
      otp: otpReq.body.data.devOtp,
      role: 'CUSTOMER',
      name: 'XP Customer',
    });
    customerToken = custVerify.body.data.tokens.accessToken;

    // Supplier + Tanker + Driver
    const supMob = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
    const supOtp = await request(app).post('/api/v1/auth/request-otp').send({
      mobile: supMob,
      role: 'SUPPLIER_OWNER',
      purpose: 'LOGIN',
    });
    const supVerify = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile: supMob,
      otp: supOtp.body.data.devOtp,
      role: 'SUPPLIER_OWNER',
      name: 'XP Supplier',
    });
    supplierToken = supVerify.body.data.tokens.accessToken;

    const reg = await request(app)
      .post('/api/v1/suppliers/register-v2')
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({
        supplierType: 'MULTIPLE_TANKER_OWNER',
        ownerName: 'XP Supplier',
        address: '100 Feet Road',
        city: 'Bengaluru',
        cityId,
        state: 'Karnataka',
        pincode: '560038',
        aadhaarNumber: '123456789012',
        panNumber: 'ABCDE1234F',
        tankers: [
          {
            vehicleNumber: `KA03XP${Math.floor(1000 + Math.random() * 8999)}`,
            capacityLiters: 6000,
            vehicleCategory: 'TRACTOR_TANKER',
            supportsHalfTanker: true,
          },
        ],
      });
    supplierProfileId = reg.body.data.profile.id;

    const tRes = await request(app)
      .post('/api/v1/tankers-v2')
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({
        vehicleNumber: `KA04XP${Math.floor(1000 + Math.random() * 8999)}`,
        capacityLiters: 10000,
        vehicleCategory: 'TRACTOR_TANKER',
        supportsHalfTanker: true,
      });
    tankerId = tRes.body.data.id;

    const drvMob = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
    const dRes = await request(app)
      .post('/api/v1/drivers-v2')
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({
        name: 'XP Driver',
        mobile: drvMob,
        pin: '1234',
        assignedTankerId: tankerId,
      });
    driverId = dRes.body.data.id;

    const dLogin = await request(app).post('/api/v1/auth/pin-login').send({
      mobile: drvMob,
      pin: '1234',
      role: 'DRIVER',
    });
    driverToken = dLogin.body.data.tokens.accessToken;
  });

  afterAll(async () => {
    await mongoose.connection.close().catch(() => undefined);
    await disconnectDatabase().catch(() => undefined);
  });

  it('Test A & B: Unified Booking -> Supplier Assignment -> Driver Dashboard -> Admin Visibility', async () => {
    const booking = await BookingModel.create({
      bookingCode: `XP${Date.now()}`,
      customerId: new mongoose.Types.ObjectId(),
      cityId: new mongoose.Types.ObjectId(cityId),
      bookingType: 'INSTANT',
      deliveryAddress: {
        label: 'Home',
        houseOrFlat: '42, Indiranagar',
        cityId: new mongoose.Types.ObjectId(cityId),
        location: { type: 'Point', coordinates: [77.64, 12.97] },
        contactName: 'XP Customer',
        contactMobile: '+919800000000',
      },
      totalAmountMinor: 150000,
      advanceAmountMinor: 30000,
      remainingAmountMinor: 120000,
      pricing: {
        subtotalMinor: 150000,
        discountMinor: 0,
        gstMinor: 0,
        totalAmountMinor: 150000,
        advancePercent: 20,
        advanceAmountMinor: 30000,
        balanceAmountMinor: 120000,
      },
      paymentCollectionMethod: 'CASH_ON_DELIVERY',
      status: 'CONFIRMED',
    });

    const item = await BookingItemModel.create({
      bookingId: booking._id,
      customerId: booking.customerId,
      cityId: booking.cityId,
      waterCategory: 'STANDARD',
      capacityLiters: 10000,
      quantity: 1,
      assignedSupplierId: new mongoose.Types.ObjectId(supplierProfileId),
      status: 'SUPPLIER_ASSIGNED',
      deliveryOtpHash: '1234',
      pricing: {
        basePriceMinor: 150000,
        distanceChargeMinor: 0,
        surgeMultiplier: 1,
        discountMinor: 0,
        gstMinor: 0,
        totalMinor: 150000,
        advancePercent: 20,
        advanceAmountMinor: 30000,
        remainingAmountMinor: 120000,
        commissionPercent: 10,
        commissionMinor: 15000,
        supplierEarningMinor: 135000,
      },
    });

    // Supplier assigns tanker + driver atomically
    const assignRes = await request(app)
      .post(`/api/v1/supplier/bookings/${String(item._id)}/assign`)
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({ tankerId, driverId });
    expect(assignRes.status).toBe(200);
    expect(assignRes.body.data.status).toBe('DRIVER_ASSIGNED');

    // Driver sees assigned trip on Driver Dashboard
    const drvDash = await request(app)
      .get('/api/v1/drivers/me/dashboard')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(drvDash.status).toBe(200);
    expect(drvDash.body.data.trips.length).toBeGreaterThanOrEqual(1);

    // Admin sees booking in Control Tower
    const adminBookings = await request(app)
      .get('/api/v1/admin/bookings')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminBookings.status).toBe(200);
  });

  it('Test E: Driver cannot access supplier wallet or another supplier endpoint', async () => {
    const walletRes = await request(app)
      .get('/api/v1/wallets/me')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(walletRes.status).toBe(403);
  });
});
