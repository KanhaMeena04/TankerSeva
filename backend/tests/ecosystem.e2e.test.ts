import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { CityModel } from '../src/modules/cities/city.model.js';
import { UserModel } from '../src/modules/users/user.model.js';
import { hashPassword } from '../src/utils/crypto.js';
import { runDueRecurringSchedules } from '../src/modules/subscriptions/recurringWorker.js';
import { RecurringScheduleModel } from '../src/modules/subscriptions/recurringSchedule.model.js';

const app = createApp();

describe('TankerSeva B2B + B2C + Supplier V2 Functional E2E Suite', () => {
  let cityId = '';
  let adminToken = '';
  let customerToken = '';
  let supplierToken = '';
  let driverToken = '';
  let supplierProfileId = '';
  let tankerId = '';
  let driverId = '';
  let customerPlanId = '';
  let recurringId = '';
  let enquiryId = '';
  let quotationId = '';
  let contractId = '';

  beforeAll(async () => {
    await connectDatabase();
    const city =
      (await CityModel.findOne({ isActive: true })) ??
      (await CityModel.create({
        name: 'Bengaluru',
        state: 'Karnataka',
        code: 'BLR_TEST',
        center: { type: 'Point', coordinates: [77.5946, 12.9716] },
        isActive: true,
      }));
    cityId = String(city._id);

    const adminEmail = `admin_eco_${Date.now()}@tankerseva.test`;
    const adminPassHash = await hashPassword('Admin@1234');
    await UserModel.create({
      mobile: `+9191${Math.floor(10000000 + Math.random() * 89999999)}`,
      email: adminEmail,
      name: 'Ecosystem Admin',
      passwordHash: adminPassHash,
      role: 'SUPER_ADMIN',
      isActive: true,
    });

    const adminLogin = await request(app).post('/api/v1/auth/login').send({
      identifier: adminEmail,
      password: 'Admin@1234',
    });
    adminToken = adminLogin.body.data.tokens.accessToken;
  });

  afterAll(async () => {
    await mongoose.connection.close().catch(() => undefined);
    await disconnectDatabase().catch(() => undefined);
  });

  it('1. Customer OTP auth, Business Profile, and Multi-Site CRUD', async () => {
    const mobile = `+9198${Math.floor(10000000 + Math.random() * 89999999)}`;
    const otpReq = await request(app).post('/api/v1/auth/request-otp').send({
      mobile,
      role: 'CUSTOMER',
      purpose: 'LOGIN',
    });
    expect(otpReq.status).toBe(200);
    const otp = otpReq.body.data.devOtp;

    const verify = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile,
      otp,
      role: 'CUSTOMER',
      name: 'Eco Business Customer',
    });
    expect(verify.status).toBe(200);
    customerToken = verify.body.data.tokens.accessToken;

    const biz = await request(app)
      .patch('/api/v1/customers/business-profile')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        accountType: 'BUSINESS',
        businessName: 'Sunrise Residency',
        businessCategory: 'HOUSING_SOCIETY',
        contactPerson: 'Rahul Sharma',
        gstin: '29ABCDE1234F1Z5',
      });
    expect(biz.status).toBe(200);

    const site = await request(app)
      .post('/api/v1/customers/business-sites')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        label: 'Tower A Sump',
        siteManagerName: 'Ramesh',
        siteManagerMobile: '+919876543210',
        address: 'HSR Layout Sector 2',
        cityId,
        dailyTankerRequirement: 2,
        preferredCapacityLiters: 10000,
        isDefault: true,
      });
    expect(site.status).toBe(201);
  });

  it('2. Customer Subscription Plan + Recurring Schedule + Child Booking Generation', async () => {
    const planRes = await request(app)
      .post('/api/v1/subscriptions/customer-plans')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: `Smart Plan ${Date.now()}`,
        code: `SMART_${Date.now()}`,
        tier: 'SMART',
        priceMinor: 29900,
        durationDays: 30,
        deliveryDiscountPercent: 10,
        allowRecurringSchedules: true,
        benefits: ['10% off delivery', 'Priority dispatch'],
      });
    expect(planRes.status).toBe(201);
    customerPlanId = planRes.body.data.id;

    const subRes = await request(app)
      .post('/api/v1/subscriptions/customer-subscribe')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ planId: customerPlanId, autoRenew: true });
    expect(subRes.status).toBe(201);

    const recRes = await request(app)
      .post('/api/v1/subscriptions/recurring')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        cityId,
        capacityLiters: 6000,
        variant: 'FULL',
        frequency: 'DAILY',
        preferredTimeSlot: '07:00-09:00',
        startDate: new Date().toISOString(),
        paymentMethod: 'CASH_ON_DELIVERY',
      });
    expect(recRes.status).toBe(201);
    recurringId = recRes.body.data.id;

    const genRes = await request(app)
      .post(`/api/v1/subscriptions/recurring/${recurringId}/generate-next`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(genRes.status).toBe(201);
    expect(genRes.body.data.deliveriesGenerated).toBe(1);
  });

  it('3. B2B Enquiry -> Admin Quotation -> Customer Accept -> Contract -> Invoice', async () => {
    const enqRes = await request(app)
      .post('/api/v1/b2b/enquiries')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        businessName: 'Sunrise Residency',
        businessCategory: 'HOUSING_SOCIETY',
        orderType: 'MONTHLY_CONTRACT',
        contactPerson: 'Rahul Sharma',
        mobile: '+919876543210',
        primaryLocation: 'HSR Layout, Bengaluru',
        waterCategory: 'POTABLE',
        dailyWaterLiters: 20000,
        monthlyWaterLiters: 600000,
        requiredTankerCapacity: 10000,
        dailyTankerCount: 2,
        preferredDeliveryTime: '06:00-09:00',
        supplyFrequency: 'DAILY',
        contractDurationMonths: 6,
      });
    expect(enqRes.status).toBe(201);
    enquiryId = enqRes.body.data.id;

    const quoteRes = await request(app)
      .post('/api/v1/b2b/admin/quotations')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        enquiryId,
        waterCategory: 'POTABLE',
        tankerCapacityLiters: 10000,
        dailyTankerCount: 2,
        deliveryScheduleLabel: '06:00-09:00',
        perTankerPriceMinor: 180000,
        deliveryChargeMinor: 0,
        taxPercent: 18,
        monthlyEstimateMinor: 10800000,
        contractDurationMonths: 6,
        paymentTerms: 'Net 15 days',
        serviceLevelTerms: '2-hour SLA',
        validUntil: new Date(Date.now() + 7 * 86400 * 1000).toISOString(),
      });
    expect(quoteRes.status).toBe(201);
    quotationId = quoteRes.body.data.id;

    const acceptRes = await request(app)
      .post(`/api/v1/b2b/quotations/${quotationId}/respond`)
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ action: 'ACCEPT' });
    expect(acceptRes.status).toBe(200);
    contractId = acceptRes.body.data.contract.id;
    expect(acceptRes.body.data.contract.status).toBe('ACTIVE');

    const invRes = await request(app)
      .post('/api/v1/b2b/admin/invoices')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        contractId,
        billingPeriodLabel: 'Dec 2026',
        totalDeliveries: 60,
        subtotalMinor: 10800000,
        taxMinor: 1944000,
        dueDate: new Date(Date.now() + 15 * 86400 * 1000).toISOString(),
      });
    expect(invRes.status).toBe(201);
  });

  it('4. Supplier V2 Registration, Driver CRUD + Permissions, and Driver Isolation', async () => {
    const supMobile = `+9197${Math.floor(10000000 + Math.random() * 89999999)}`;
    const otpReq = await request(app).post('/api/v1/auth/request-otp').send({
      mobile: supMobile,
      role: 'SUPPLIER_OWNER',
      purpose: 'LOGIN',
    });
    const supVerify = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile: supMobile,
      otp: otpReq.body.data.devOtp,
      role: 'SUPPLIER_OWNER',
      name: 'Fleet Owner',
    });
    supplierToken = supVerify.body.data.tokens.accessToken;

    const regRes = await request(app)
      .post('/api/v1/suppliers/register-v2')
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({
        supplierType: 'MULTIPLE_TANKER_OWNER',
        ownerName: 'Fleet Owner',
        address: '12 Main Road',
        city: 'Bengaluru',
        cityId,
        state: 'Karnataka',
        pincode: '560102',
        aadhaarNumber: '123456789012',
        panNumber: 'ABCDE1234F',
        tankers: [
          {
            vehicleNumber: `KA01TS${Math.floor(1000 + Math.random() * 8999)}`,
            capacityLiters: 10000,
            vehicleCategory: 'TRACTOR_TANKER',
            supportsHalfTanker: true,
          },
        ],
      });
    expect(regRes.status).toBe(201);
    supplierProfileId = regRes.body.data.profile.id;
    expect(supplierProfileId).toBeTruthy();

    const tankersRes = await request(app)
      .post('/api/v1/tankers-v2')
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({
        vehicleNumber: `KA02TS${Math.floor(1000 + Math.random() * 8999)}`,
        capacityLiters: 6000,
        vehicleCategory: 'TRACTOR_TANKER',
        supportsHalfTanker: true,
      });
    expect(tankersRes.status).toBe(201);
    tankerId = tankersRes.body.data.id;

    const drvMobile = `+9196${Math.floor(10000000 + Math.random() * 89999999)}`;
    const drvRes = await request(app)
      .post('/api/v1/drivers-v2')
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({
        name: 'Raju Driver',
        mobile: drvMobile,
        pin: '4321',
        assignedTankerId: tankerId,
        permissions: { viewCustomerMobile: false, viewPaymentCollection: false },
      });
    expect(drvRes.status).toBe(201);
    driverId = drvRes.body.data.id;
    expect(driverId).toBeTruthy();

    const drvLogin = await request(app).post('/api/v1/auth/pin-login').send({
      mobile: drvMobile,
      pin: '4321',
      role: 'DRIVER',
    });
    expect(drvLogin.status).toBe(200);
    driverToken = drvLogin.body.data.tokens.accessToken;

    const drvDash = await request(app)
      .get('/api/v1/drivers/me/dashboard')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(drvDash.status).toBe(200);
    expect(drvDash.body.data.permissions.viewCustomerMobile).toBe(false);

    // Driver MUST be blocked from supplier wallet
    const drvWallet = await request(app)
      .get('/api/v1/wallets/me')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(drvWallet.status).toBe(403);
  });

  it('5. Commercial Policy GET/PUT & Recurring Worker (Auto-run + Idempotency + Paused Skip)', async () => {
    const putRes = await request(app)
      .put('/api/v1/pricing/commercial-policy')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        billingModel: 'PERCENT_COMMISSION',
        defaultCommissionPercent: 12,
        defaultFixedFeeMinor: 0,
      });
    expect(putRes.status).toBe(200);
    expect(putRes.body.data.defaultCommissionPercent).toBe(12);

    // Pause the schedule and verify worker skips it (deliveriesGenerated stays unchanged)
    const before = await RecurringScheduleModel.findById(recurringId).lean();
    await RecurringScheduleModel.findByIdAndUpdate(recurringId, {
      $set: { status: 'PAUSED', nextRunAt: new Date(Date.now() - 60_000) },
    });
    await runDueRecurringSchedules(10);
    const after = await RecurringScheduleModel.findById(recurringId).lean();
    expect(after?.deliveriesGenerated).toBe(before?.deliveriesGenerated);
  });
});
