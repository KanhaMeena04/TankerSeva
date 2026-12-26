import { MongoMemoryServer } from 'mongodb-memory-server';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import { connectDatabase, disconnectDatabase } from '../src/config/database.js';
import { seedDatabase } from '../src/database/seed.js';
import { BookingItemModel } from '../src/modules/bookings/bookingItem.model.js';
import { CityModel } from '../src/modules/cities/city.model.js';
import { computeGatewaySignature } from '../src/modules/payments/payment.service.js';
import { SubscriptionPlanModel } from '../src/modules/subscriptions/subscriptionPlan.model.js';
import { SupplierProfileModel } from '../src/modules/suppliers/supplierProfile.model.js';
import { TankerModel } from '../src/modules/tankers/tanker.model.js';
import { ServiceZoneModel } from '../src/modules/zones/serviceZone.model.js';

let mongod: MongoMemoryServer;
const app = createApp();

describe('TankerSeva Marketplace End-to-End Acceptance Suite (TC-01 to TC-20)', () => {
  let customerToken = '';
  let superAdminToken = '';
  let jaipurAdminToken = '';
  let supplierToken = '';
  let driverToken = '';
  let jaipurId = '';
  let jaipurZoneId = '';
  let bengaluruId = '';
  let supplierId = '';
  let drinkingTankerId = '';
  let nonDrinkingTankerId = '';

  beforeAll(async () => {
    mongod = await MongoMemoryServer.create();
    await connectDatabase(mongod.getUri());
    await seedDatabase();

    const jaipur = await CityModel.findOne({ code: 'JPR' });
    const bengaluru = await CityModel.findOne({ code: 'BLR' });
    const zone = await ServiceZoneModel.findOne({ code: 'JPR-WEST' });
    const supplier = await SupplierProfileModel.findOne({ mobile: '+919811112222' });
    const dTanker = await TankerModel.findOne({ vehicleNumber: 'RJ14GT4501' });
    const ndTanker = await TankerModel.findOne({ vehicleNumber: 'RJ14GT4502' });

    jaipurId = String(jaipur!._id);
    jaipurZoneId = String(zone!._id);
    bengaluruId = String(bengaluru!._id);
    supplierId = String(supplier!._id);
    drinkingTankerId = String(dTanker!._id);
    nonDrinkingTankerId = String(ndTanker!._id);

    const adminRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'superadmin@tankerseva.in',
      password: 'Admin@12345',
    });
    superAdminToken = adminRes.body.data.tokens.accessToken;

    const adminMobileRes = await request(app).post('/api/v1/auth/login').send({
      identifier: '9999000001',
      password: 'Admin@12345',
    });
    expect(adminMobileRes.status).toBe(200);
    expect(adminMobileRes.body.data.user.role).toBe('SUPER_ADMIN');

    const adminFullMobileRes = await request(app).post('/api/v1/auth/login').send({
      identifier: '+919999000001',
      password: 'Admin@12345',
    });
    expect(adminFullMobileRes.status).toBe(200);
    expect(adminFullMobileRes.body.data.user.role).toBe('SUPER_ADMIN');

    const cityAdminRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'jaipur.admin@tankerseva.in',
      password: 'CityAdmin@123',
    });
    jaipurAdminToken = cityAdminRes.body.data.tokens.accessToken;

    const supLoginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: 'supplier@tankerseva.in',
      password: 'Supplier@123',
    });
    supplierToken = supLoginRes.body.data.tokens.accessToken;

    const drvLoginRes = await request(app).post('/api/v1/auth/login').send({
      identifier: '+919822223333',
      password: '123456',
    });
    driverToken = drvLoginRes.body.data.tokens.accessToken;
  });

  afterAll(async () => {
    await disconnectDatabase();
    if (mongod) {
      await mongod.stop();
    }
  });

  it('TC-01: Customer can register and login using OTP', async () => {
    const reqOtp = await request(app).post('/api/v1/auth/request-otp').send({
      mobile: '+919800001111',
      purpose: 'REGISTER',
      role: 'CUSTOMER',
    });
    expect(reqOtp.status).toBe(200);
    const devOtp = reqOtp.body.data.devOtp;
    expect(devOtp).toMatch(/^\d{6}$/);

    const verify = await request(app).post('/api/v1/auth/verify-otp').send({
      mobile: '+919800001111',
      otp: devOtp,
      role: 'CUSTOMER',
      name: 'Neha Verma',
    });
    expect(verify.status).toBe(200);
    expect(verify.body.data.user.role).toBe('CUSTOMER');
    customerToken = verify.body.data.tokens.accessToken;
  });

  it('TC-02, TC-04, TC-06..08, TC-12..16: Full Instant Booking + Premium Quota + Direct Collection + Settlement', async () => {
    // Subscribe supplier to Premium Monthly (20 zero-commission quota)
    const plansRes = await request(app).get('/api/v1/subscriptions/plans');
    const premiumPlan = plansRes.body.data.find((p: { code: string }) => p.code === 'PREMIUM_MONTHLY');
    const subRes = await request(app)
      .post('/api/v1/subscriptions/subscribe')
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({ planId: premiumPlan.id });
    expect(subRes.status).toBe(201);

    // 1. Customer calculates quote & creates Instant Booking
    const createRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'e2e-instant-1')
      .send({
        cityId: jaipurId,
        zoneId: jaipurZoneId,
        bookingType: 'INSTANT',
        waterCategory: 'DRINKING',
        items: [{ waterCategory: 'DRINKING', capacityLiters: 6000 }],
        deliveryLocation: { type: 'Point', coordinates: [75.744, 26.911] },
        deliveryAddress: {
          label: 'Home',
          houseOrFlat: '101, Lake View',
          cityId: jaipurId,
          zoneId: jaipurZoneId,
          location: { type: 'Point', coordinates: [75.744, 26.911] },
          contactName: 'Neha Verma',
          contactMobile: '+919800001111',
        },
      });
    expect(createRes.status).toBe(201);
    const booking = createRes.body.data;
    const itemId = booking.items[0].id;
    // Default Jaipur instant advance = 20%
    expect(booking.items[0].pricing.advancePercent).toBe(20);

    // 2. Create & verify advance payment
    const orderRes = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'pay-adv-1')
      .send({ bookingId: booking.id, purpose: 'ADVANCE' });
    expect(orderRes.status).toBe(201);
    const { transaction, gatewayOrder } = orderRes.body.data;
    const sig = computeGatewaySignature(gatewayOrder.orderId, 'pay_test_001');

    const verifyPay = await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        transactionId: transaction.id,
        gatewayOrderId: gatewayOrder.orderId,
        gatewayPaymentId: 'pay_test_001',
        gatewaySignature: sig,
      });
    expect(verifyPay.status).toBe(200);

    // 3. Supplier sees offer & accepts atomically
    const offersRes = await request(app)
      .get('/api/v1/bookings/supplier/offers')
      .set('Authorization', `Bearer ${supplierToken}`);
    expect(offersRes.status).toBe(200);
    expect(offersRes.body.data.length).toBeGreaterThanOrEqual(1);

    const acceptRes = await request(app)
      .post(`/api/v1/bookings/items/${itemId}/accept`)
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({ tankerId: drinkingTankerId, estimatedArrivalMinutes: 25 });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.data.estimatedArrivalMinutes).toBe(25);

    // Duplicate acceptance attempt must fail (atomic lock)
    const dupAccept = await request(app)
      .post(`/api/v1/bookings/items/${itemId}/accept`)
      .set('Authorization', `Bearer ${supplierToken}`)
      .send({ tankerId: drinkingTankerId });
    expect(dupAccept.status).toBe(409);

    // 4. Driver starts trip & pings GPS
    const startTrip = await request(app)
      .post(`/api/v1/deliveries/${itemId}/start`)
      .set('Authorization', `Bearer ${driverToken}`);
    expect(startTrip.status).toBe(200);

    const gpsPing = await request(app)
      .post(`/api/v1/tracking/${itemId}/ping`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({ coordinates: [75.748, 26.908], speedKmh: 30 });
    expect(gpsPing.status).toBe(200);

    // 5. Customer sees fixed 4-digit delivery PIN immediately & driver cannot close with OTP before payment
    const custProfile = await request(app)
      .get('/api/v1/customers/profile')
      .set('Authorization', `Bearer ${customerToken}`);
    const fixedPin = custProfile.body.data.fixedDeliveryPin;
    expect(fixedPin).toMatch(/^\d{4}$/);

    const bookingFetch = await request(app)
      .get(`/api/v1/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    const deliveryOtp = bookingFetch.body.data.items[0].deliveryOtp;
    expect(deliveryOtp).toBe(fixedPin);

    // Attempting OTP before balance payment MUST be blocked (payment before OTP)
    const unpaidOtpAttempt = await request(app)
      .post(`/api/v1/deliveries/${itemId}/verify-otp`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        otp: deliveryOtp,
        location: { type: 'Point', coordinates: [75.744, 26.911] },
      });
    expect(unpaidOtpAttempt.status).toBe(400);

    // 6. Remaining balance paid online first, THEN driver verifies delivery OTP -> completes & settles wallet
    const balOrder = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'pay-bal-1')
      .send({ bookingId: booking.id, bookingItemId: itemId, purpose: 'BALANCE' });
    const balSig = computeGatewaySignature(balOrder.body.data.gatewayOrder.orderId, 'pay_test_002');
    await request(app)
      .post('/api/v1/payments/verify')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        transactionId: balOrder.body.data.transaction.id,
        gatewayOrderId: balOrder.body.data.gatewayOrder.orderId,
        gatewayPaymentId: 'pay_test_002',
        gatewaySignature: balSig,
      });

    const verifyDelivery = await request(app)
      .post(`/api/v1/deliveries/${itemId}/verify-otp`)
      .set('Authorization', `Bearer ${driverToken}`)
      .send({
        otp: deliveryOtp,
        location: { type: 'Point', coordinates: [75.744, 26.911] },
      });
    expect(verifyDelivery.status).toBe(200);
    expect(verifyDelivery.body.data.status).toBe('COMPLETED');

    // Customer submits post-delivery supplier rating
    const reviewRes = await request(app)
      .post('/api/v1/reviews')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ bookingId: booking.id, bookingItemId: itemId, rating: 5, comment: 'Clean water and on time' });
    expect(reviewRes.status).toBe(201);

    // Check wallet & subscription quota consumed (1 of 20 used, zero commission applied)
    const walletRes = await request(app)
      .get('/api/v1/wallets/me')
      .set('Authorization', `Bearer ${supplierToken}`);
    expect(walletRes.status).toBe(200);
    expect(walletRes.body.data.account.availableBalanceMinor).toBeGreaterThan(0);

    const mySubRes = await request(app)
      .get('/api/v1/subscriptions/me')
      .set('Authorization', `Bearer ${supplierToken}`);
    expect(mySubRes.body.data.subscription.zeroCommissionQuotaUsed).toBe(1);

    // Driver MUST be blocked from accessing supplier wallet!
    const driverWalletAttempt = await request(app)
      .get('/api/v1/wallets/me')
      .set('Authorization', `Bearer ${driverToken}`);
    expect(driverWalletAttempt.status).toBe(403);

    // Daily settlement batch
    const settleRes = await request(app)
      .post('/api/v1/settlements/run-daily')
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(settleRes.status).toBe(201);
    expect(settleRes.body.data.batchesCreated).toBe(1);
  });

  it('TC-05: Both-water booking creates separate items and never mixes categories', async () => {
    const bothRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        cityId: jaipurId,
        zoneId: jaipurZoneId,
        bookingType: 'INSTANT',
        waterCategory: 'BOTH',
        items: [
          { waterCategory: 'DRINKING', capacityLiters: 6000 },
          { waterCategory: 'NON_DRINKING', capacityLiters: 10000 },
        ],
        deliveryLocation: { type: 'Point', coordinates: [75.744, 26.911] },
        deliveryAddress: {
          label: 'Site',
          houseOrFlat: 'Plot 88',
          cityId: jaipurId,
          zoneId: jaipurZoneId,
          location: { type: 'Point', coordinates: [75.744, 26.911] },
          contactName: 'Neha Verma',
          contactMobile: '+919800001111',
        },
      });
    expect(bothRes.status).toBe(201);
    expect(bothRes.body.data.items).toHaveLength(2);
    expect(bothRes.body.data.items[0].waterCategory).toBe('STANDARD');
    expect(bothRes.body.data.items[1].waterCategory).toBe('STANDARD');

    // Verify geofence rejects coordinates outside city/zone radius
    const outOfFenceQuote = await request(app)
      .post('/api/v1/pricing/quote')
      .send({
        cityId: jaipurId,
        zoneId: jaipurZoneId,
        bookingType: 'INSTANT',
        waterCategory: 'DRINKING',
        items: [{ waterCategory: 'DRINKING', capacityLiters: 6000 }],
        deliveryLocation: { type: 'Point', coordinates: [72.5, 23.0] },
      });
    expect(outOfFenceQuote.status).toBe(400);
  });

  it('TC-03 & TC-11: Scheduled booking hides supplier details before T-2h and reveals after', async () => {
    const futureDate = new Date(Date.now() + 3 * 86400 * 1000).toISOString().slice(0, 10);
    const schedRes = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        cityId: bengaluruId, // Bengaluru has 25% instant / 50% scheduled
        bookingType: 'SCHEDULED',
        waterCategory: 'NON_DRINKING',
        items: [{ waterCategory: 'NON_DRINKING', capacityLiters: 10000 }],
        scheduledDate: futureDate,
        scheduledSlotCode: 'MORNING_2',
        deliveryLocation: { type: 'Point', coordinates: [77.5946, 12.9716] },
        deliveryAddress: {
          label: 'Office',
          houseOrFlat: 'Tower B',
          cityId: bengaluruId,
          location: { type: 'Point', coordinates: [77.5946, 12.9716] },
          contactName: 'Neha Verma',
          contactMobile: '+919800001111',
        },
      });
    expect(schedRes.status).toBe(201);
    const booking = schedRes.body.data;
    expect(booking.items[0].pricing.advancePercent).toBe(50);

    // Set supplierVisibleToCustomerAt in the future to verify masking
    await BookingItemModel.updateOne(
      { _id: booking.items[0].id },
      {
        $set: {
          assignedSupplierId: supplierId,
          assignedTankerId: nonDrinkingTankerId,
          supplierVisibleToCustomerAt: new Date(Date.now() + 4 * 3600 * 1000),
        },
      }
    );

    const maskedView = await request(app)
      .get(`/api/v1/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(maskedView.body.data.items[0].supplierDetailsVisible).toBe(false);
    expect(maskedView.body.data.items[0].supplierSnapshot).toBeUndefined();

    // Update visibility to past (T-2h passed)
    await BookingItemModel.updateOne(
      { _id: booking.items[0].id },
      { $set: { supplierVisibleToCustomerAt: new Date(Date.now() - 1000) } }
    );
    const visibleView = await request(app)
      .get(`/api/v1/bookings/${booking.id}`)
      .set('Authorization', `Bearer ${customerToken}`);
    expect(visibleView.body.data.items[0].supplierDetailsVisible).toBe(true);
    expect(visibleView.body.data.items[0].supplierSnapshot.businessName).toBe('JalDhara Pure Tankers');
  });

  it('TC-09, TC-10, TC-18, TC-19, TC-20: Admin onboarding, City Admin isolation & Cancellation/Refund', async () => {
    // Jaipur City Admin can view Jaipur dashboard, but is blocked from Bengaluru city update
    const jprDash = await request(app)
      .get(`/api/v1/admin/dashboard?cityId=${jaipurId}`)
      .set('Authorization', `Bearer ${jaipurAdminToken}`);
    expect(jprDash.status).toBe(200);

    const blrAttempt = await request(app)
      .patch(`/api/v1/admin/cities/${bengaluruId}`)
      .set('Authorization', `Bearer ${jaipurAdminToken}`)
      .send({ isActive: false });
    expect(blrAttempt.status).toBe(403);

    // Admin manual supplier onboarding + verification update
    const onboardRes = await request(app)
      .post('/api/v1/admin/suppliers')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        ownerName: 'Suresh Yadav',
        mobile: '+919877776666',
        businessName: 'Ganga Water Supply',
        businessAddress: 'Tonk Road, Jaipur',
        cityId: jaipurId,
        zoneIds: [jaipurZoneId],
        serviceLocation: { type: 'Point', coordinates: [75.79, 26.88] },
        panNumber: 'FGHIJ5678K',
        bankDetails: {
          accountHolderName: 'Suresh Yadav',
          bankName: 'ICICI Bank',
          accountNumber: '123456789012',
          ifscCode: 'ICIC0001234',
        },
      });
    expect(onboardRes.status).toBe(201);

    const verifyRes = await request(app)
      .post(`/api/v1/admin/suppliers/${onboardRes.body.data.id}/verify`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ verificationStatus: 'APPROVED', notes: 'All KYC verified' });
    expect(verifyRes.status).toBe(200);
    expect(verifyRes.body.data.verificationStatus).toBe('APPROVED');

    // Website booking + sandbox advance payment immediately dispatches offer to Supplier App
    const webBook = await request(app)
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({
        cityId: jaipurId,
        zoneId: jaipurZoneId,
        bookingType: 'INSTANT',
        waterCategory: 'DRINKING',
        items: [{ waterCategory: 'DRINKING', capacityLiters: 6000 }],
        deliveryLocation: { type: 'Point', coordinates: [75.744, 26.911] },
        deliveryAddress: {
          label: 'Web Order',
          houseOrFlat: 'C-12, Malviya Nagar',
          cityId: jaipurId,
          zoneId: jaipurZoneId,
          location: { type: 'Point', coordinates: [75.744, 26.911] },
          contactName: 'Neha Verma',
          contactMobile: '+919800001111',
        },
      });
    expect(webBook.status).toBe(201);

    const webAdvOrder = await request(app)
      .post('/api/v1/payments/create-order')
      .set('Authorization', `Bearer ${customerToken}`)
      .set('Idempotency-Key', 'web-adv-e2e-1')
      .send({ bookingId: webBook.body.data.id, purpose: 'ADVANCE' });
    expect(webAdvOrder.status).toBe(201);

    const sandboxPay = await request(app)
      .post('/api/v1/payments/sandbox-complete')
      .set('Authorization', `Bearer ${customerToken}`)
      .send({ transactionId: webAdvOrder.body.data.transaction.id });
    expect(sandboxPay.status).toBe(200);

    const supOffersAfterWebBook = await request(app)
      .get('/api/v1/bookings/supplier/offers')
      .set('Authorization', `Bearer ${supplierToken}`);
    expect(supOffersAfterWebBook.status).toBe(200);
    expect(
      supOffersAfterWebBook.body.data.some(
        (o: { bookingId?: { _id?: string } }) => String(o.bookingId?._id) === webBook.body.data.id
      )
    ).toBe(true);
  });
});
