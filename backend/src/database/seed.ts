import {
  ITEM_WATER_CATEGORIES,
  SUBSCRIPTION_DURATIONS,
  SUPPLIER_VERIFICATION_STATUSES,
  TANKER_CAPACITY_LITERS,
  USER_ROLES,
} from '@tankerseva/shared-constants';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { logger } from '../config/logger.js';
import { hashPassword } from '../utils/crypto.js';
import { SystemSettingModel } from '../modules/admin/systemSetting.model.js';
import { CityModel } from '../modules/cities/city.model.js';
import { CmsContentModel } from '../modules/cms/cmsContent.model.js';
import { CouponModel } from '../modules/coupons/coupon.model.js';
import { CustomerProfileModel } from '../modules/customers/customerProfile.model.js';
import { LocalityModel } from '../modules/localities/locality.model.js';
import { PricingRuleModel } from '../modules/pricing/pricingRule.model.js';
import { ScheduledSlotConfigModel } from '../modules/scheduling/slotConfig.model.js';
import { SubscriptionPlanModel } from '../modules/subscriptions/subscriptionPlan.model.js';
import { createDriverAccount, onboardSupplier } from '../modules/suppliers/supplier.service.js';
import { SupplierProfileModel } from '../modules/suppliers/supplierProfile.model.js';
import { TankerModel } from '../modules/tankers/tanker.model.js';
import { UserModel } from '../modules/users/user.model.js';
import { ServiceZoneModel } from '../modules/zones/serviceZone.model.js';

export async function seedDatabase(): Promise<void> {
  // 1. Default System Settings
  const defaultSettings = [
    { key: 'instantAdvancePercent', value: 20, category: 'PAYMENT' },
    { key: 'scheduledAdvancePercent', value: 50, category: 'PAYMENT' },
    { key: 'platformFeePercent', value: 5, category: 'PAYMENT' },
    { key: 'supplierCommissionPercent', value: 10, category: 'PAYMENT' },
    { key: 'taxPercent', value: 18, category: 'PAYMENT' },
    { key: 'supplierResponseTimeoutSeconds', value: 120, category: 'ALLOCATION' },
    { key: 'scheduledVisibilityMinutes', value: 120, category: 'SCHEDULING' },
    { key: 'autoApproveNonDrinkingSuppliers', value: false, category: 'VERIFICATION' },
  ];

  for (const s of defaultSettings) {
    await SystemSettingModel.findOneAndUpdate(
      { key: s.key },
      { $setOnInsert: s },
      { upsert: true }
    );
  }

  // 2. Multi-City Masters (Jaipur & Bengaluru)
  const jaipur = await CityModel.findOneAndUpdate(
    { code: 'JPR' },
    {
      $setOnInsert: {
        name: 'Jaipur',
        code: 'JPR',
        state: 'Rajasthan',
        country: 'India',
        isActive: true,
        center: { type: 'Point', coordinates: [75.7873, 26.9124] },
        defaultDeliveryRadiusKm: 30,
        enabledWaterCategories: [ITEM_WATER_CATEGORIES.DRINKING, ITEM_WATER_CATEGORIES.NON_DRINKING],
        enabledCapacitiesLiters: [...TANKER_CAPACITY_LITERS],
      },
    },
    { upsert: true, new: true }
  );

  const bengaluru = await CityModel.findOneAndUpdate(
    { code: 'BLR' },
    {
      $setOnInsert: {
        name: 'Bengaluru',
        code: 'BLR',
        state: 'Karnataka',
        country: 'India',
        isActive: true,
        center: { type: 'Point', coordinates: [77.5946, 12.9716] },
        defaultDeliveryRadiusKm: 35,
        instantAdvancePercent: 25,
        scheduledAdvancePercent: 50,
        enabledWaterCategories: [ITEM_WATER_CATEGORIES.DRINKING, ITEM_WATER_CATEGORIES.NON_DRINKING],
        enabledCapacitiesLiters: [...TANKER_CAPACITY_LITERS],
      },
    },
    { upsert: true, new: true }
  );

  // 3. Zones & Localities
  const jprZoneWest = await ServiceZoneModel.findOneAndUpdate(
    { cityId: jaipur._id, code: 'JPR-WEST' },
    {
      $setOnInsert: {
        cityId: jaipur._id,
        name: 'Vaishali Nagar & Mansarovar',
        code: 'JPR-WEST',
        center: { type: 'Point', coordinates: [75.745, 26.905] },
        radiusKm: 15,
        maxBookingsPerSlot: 40,
      },
    },
    { upsert: true, new: true }
  );

  const blrZoneEast = await ServiceZoneModel.findOneAndUpdate(
    { cityId: bengaluru._id, code: 'BLR-EAST' },
    {
      $setOnInsert: {
        cityId: bengaluru._id,
        name: 'Whitefield & Bellandur',
        code: 'BLR-EAST',
        center: { type: 'Point', coordinates: [77.7499, 12.9698] },
        radiusKm: 15,
        maxBookingsPerSlot: 60,
      },
    },
    { upsert: true, new: true }
  );

  await LocalityModel.findOneAndUpdate(
    { cityId: jaipur._id, name: 'Vaishali Nagar' },
    {
      $setOnInsert: {
        cityId: jaipur._id,
        zoneId: jprZoneWest._id,
        name: 'Vaishali Nagar',
        pincode: '302021',
        location: { type: 'Point', coordinates: [75.744, 26.911] },
      },
    },
    { upsert: true }
  );

  // 4. Pricing Rules for all capacities & water types
  const basePriceByCapacity: Record<number, number> = {
    2000: 60000,
    5000: 110000,
    10000: 180000,
    12000: 210000,
    16000: 270000,
    20000: 330000,
  };

  for (const city of [jaipur, bengaluru]) {
    for (const cap of TANKER_CAPACITY_LITERS) {
      for (const waterCategory of [ITEM_WATER_CATEGORIES.DRINKING, ITEM_WATER_CATEGORIES.NON_DRINKING]) {
        const multiplier = waterCategory === ITEM_WATER_CATEGORIES.DRINKING ? 1.25 : 1;
        await PricingRuleModel.findOneAndUpdate(
          {
            cityId: city._id,
            zoneId: { $exists: false },
            waterCategory,
            capacityLiters: cap,
          },
          {
            $setOnInsert: {
              cityId: city._id,
              waterCategory,
              capacityLiters: cap,
              basePriceMinor: Math.round(basePriceByCapacity[cap] * multiplier),
              perKmChargeMinor: 3500,
              freeDistanceKm: 5,
              platformFeeMinor: 5000,
              peakMultiplier: 1,
              effectiveFrom: new Date('2026-01-01T00:00:00Z'),
              isActive: true,
            },
          },
          { upsert: true }
        );
      }
    }

    await ScheduledSlotConfigModel.findOneAndUpdate(
      { cityId: city._id, zoneId: { $exists: false } },
      {
        $setOnInsert: {
          cityId: city._id,
          cutoffMinutesBeforeSlot: 120,
          blackoutDates: [],
          slots: [
            { code: 'MORNING_1', label: '6 AM – 8 AM', startHour: 6, endHour: 8, maxCapacity: 30, isActive: true },
            { code: 'MORNING_2', label: '8 AM – 10 AM', startHour: 8, endHour: 10, maxCapacity: 30, isActive: true },
            { code: 'MORNING_3', label: '10 AM – 12 PM', startHour: 10, endHour: 12, maxCapacity: 30, isActive: true },
            { code: 'AFTERNOON_1', label: '12 PM – 2 PM', startHour: 12, endHour: 14, maxCapacity: 25, isActive: true },
            { code: 'AFTERNOON_2', label: '2 PM – 4 PM', startHour: 14, endHour: 16, maxCapacity: 25, isActive: true },
            { code: 'EVENING_1', label: '4 PM – 6 PM', startHour: 16, endHour: 18, maxCapacity: 30, isActive: true },
            { code: 'EVENING_2', label: '6 PM – 8 PM', startHour: 18, endHour: 20, maxCapacity: 20, isActive: true },
          ],
        },
      },
      { upsert: true }
    );
  }

  // 5. Subscription Plans
  await SubscriptionPlanModel.findOneAndUpdate(
    { code: 'STANDARD' },
    {
      $setOnInsert: {
        name: 'Standard Supplier',
        code: 'STANDARD',
        description: 'Pay-as-you-go supplier plan with standard allocation priority.',
        priceMinor: 0,
        duration: SUBSCRIPTION_DURATIONS.MONTHLY,
        durationDays: 30,
        commissionPercent: 10,
        monthlyBookingQuota: 0,
        zeroCommissionQuota: 0,
        priorityBoost: 0,
        benefits: ['Standard allocation queue', 'Standard support'],
      },
    },
    { upsert: true }
  );

  await SubscriptionPlanModel.findOneAndUpdate(
    { code: 'PREMIUM_MONTHLY' },
    {
      $setOnInsert: {
        name: 'Premium Supplier',
        code: 'PREMIUM_MONTHLY',
        description: 'Priority dispatch plus 20 zero-commission completed bookings per month.',
        priceMinor: 199900,
        duration: SUBSCRIPTION_DURATIONS.MONTHLY,
        durationDays: 30,
        commissionPercent: 8,
        monthlyBookingQuota: 200,
        zeroCommissionQuota: 20,
        priorityBoost: 30,
        benefits: ['Priority allocation', '20 zero-commission bookings', 'Premium badge', 'Analytics reports'],
      },
    },
    { upsert: true }
  );

  // 6. Users (Super Admin, City Admin Jaipur, Customer, Approved Supplier + Fleet + Driver)
  await UserModel.findOneAndUpdate(
    { mobile: '+919999000001', role: USER_ROLES.SUPER_ADMIN },
    {
      $setOnInsert: {
        mobile: '+919999000001',
        email: 'superadmin@tankerseva.in',
        name: 'Vikram Rathore (Super Admin)',
        role: USER_ROLES.SUPER_ADMIN,
        passwordHash: await hashPassword('Admin@12345'),
      },
    },
    { upsert: true }
  );

  await UserModel.findOneAndUpdate(
    { mobile: '+919999000002', role: USER_ROLES.CITY_ADMIN },
    {
      $setOnInsert: {
        mobile: '+919999000002',
        email: 'jaipur.admin@tankerseva.in',
        name: 'Priya Sharma (Jaipur City Admin)',
        role: USER_ROLES.CITY_ADMIN,
        assignedCityIds: [jaipur._id],
        passwordHash: await hashPassword('CityAdmin@123'),
      },
    },
    { upsert: true }
  );

  const demoCustomer = await UserModel.findOneAndUpdate(
    { mobile: '+919876543210', role: USER_ROLES.CUSTOMER },
    {
      $setOnInsert: {
        mobile: '+919876543210',
        email: 'customer@tankerseva.in',
        name: 'Aarav Mehta',
        role: USER_ROLES.CUSTOMER,
        passwordHash: await hashPassword('Customer@123'),
      },
    },
    { upsert: true, new: true }
  );

  await CustomerProfileModel.findOneAndUpdate(
    { userId: demoCustomer._id },
    {
      $setOnInsert: {
        userId: demoCustomer._id,
        defaultCityId: jaipur._id,
        savedAddresses: [
          {
            label: 'Home',
            houseOrFlat: 'B-42, Green Meadows',
            societyOrBuilding: 'Emerald Heights',
            landmark: 'Near Amrapali Circle',
            localityName: 'Vaishali Nagar',
            cityId: jaipur._id,
            zoneId: jprZoneWest._id,
            pincode: '302021',
            location: { type: 'Point', coordinates: [75.744, 26.911] },
            contactName: 'Aarav Mehta',
            contactMobile: '+919876543210',
            deliveryInstructions: 'Call 10 minutes before arrival',
            isDefault: true,
          },
        ],
      },
    },
    { upsert: true }
  );

  const existingSup = await SupplierProfileModel.findOne({ mobile: '+919811112222' });
  if (!existingSup) {
    const { profile } = await onboardSupplier({
      onboardingMode: 'ADMIN',
      ownerName: 'Rajesh Choudhary',
      mobile: '+919811112222',
      email: 'supplier@tankerseva.in',
      businessName: 'JalDhara Pure Tankers',
      businessType: 'PROPRIETORSHIP',
      businessAddress: 'Plot 14, Ajmer Road, Jaipur',
      cityId: String(jaipur._id),
      zoneIds: [String(jprZoneWest._id)],
      serviceLocation: { type: 'Point', coordinates: [75.75, 26.905] },
      panNumber: 'ABCDE1234F',
      bankDetails: {
        accountHolderName: 'Rajesh Choudhary',
        bankName: 'HDFC Bank',
        accountNumber: '50100234567890',
        ifscCode: 'HDFC0001234',
        upiId: 'jaldhara@hdfcbank',
      },
      temporaryPassword: 'Supplier@123',
    });

    await SupplierProfileModel.updateOne(
      { _id: profile._id },
      { $set: { verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED } }
    );

    const drinkingTanker = await TankerModel.create({
      supplierId: profile._id,
      cityId: jaipur._id,
      vehicleNumber: 'RJ14GT4501',
      vehicleCategory: 'SS_FOOD_GRADE',
      capacityLiters: 5000,
      waterEligibility: [ITEM_WATER_CATEGORIES.DRINKING],
      documentsVerified: true,
    });

    await TankerModel.create({
      supplierId: profile._id,
      cityId: jaipur._id,
      vehicleNumber: 'RJ14GT4502',
      vehicleCategory: 'INDUSTRIAL_TANKER',
      capacityLiters: 10000,
      waterEligibility: [ITEM_WATER_CATEGORIES.NON_DRINKING],
      documentsVerified: true,
    });

    await createDriverAccount({
      supplierId: String(profile._id),
      name: 'Mahesh Singh',
      mobile: '+919822223333',
      licenceNumber: 'RJ14-20200012345',
      assignedTankerId: String(drinkingTanker._id),
      temporaryPin: '123456',
    });
  }

  // 7. Coupon & CMS Content
  await CouponModel.findOneAndUpdate(
    { code: 'PURE100' },
    {
      $setOnInsert: {
        code: 'PURE100',
        title: 'Flat ₹100 Off First Tanker',
        discountType: 'FLAT_MINOR',
        discountValue: 10000,
        minOrderMinor: 50000,
        validFrom: new Date('2026-01-01T00:00:00Z'),
        validUntil: new Date('2028-01-01T00:00:00Z'),
      },
    },
    { upsert: true }
  );

  const cmsSeeds = [
    {
      type: 'BANNER',
      slug: 'hero-pure-drinking-water',
      title: 'BIS-Verified Drinking Water Tankers in 45 Mins',
      subtitle: 'Instant & Scheduled Delivery Across Multi-City Zones',
      body: 'Zero mixing guarantee: dedicated food-grade stainless steel tankers for drinking water.',
      sortOrder: 1,
    },
    {
      type: 'FAQ',
      slug: 'faq-both-water-separation',
      title: 'How does booking Both Drinking and Non-Drinking water work?',
      body: 'We create two separate tanker dispatches under one parent order so drinking and non-drinking water are never mixed.',
      sortOrder: 1,
    },
  ];
  for (const cms of cmsSeeds) {
    await CmsContentModel.findOneAndUpdate({ slug: cms.slug }, { $setOnInsert: cms }, { upsert: true });
  }

  logger.info({ jaipurId: String(jaipur._id), bengaluruId: String(bengaluru._id), blrZoneEast: String(blrZoneEast._id) }, 'Seed completed');
}

if (process.argv[1]?.endsWith('seed.ts') || process.argv[1]?.endsWith('seed.js')) {
  connectDatabase()
    .then(() => seedDatabase())
    .then(() => disconnectDatabase())
    .catch((err) => {
      logger.error({ err }, 'Seed failed');
      process.exit(1);
    });
}
