import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { CityModel } from '../modules/cities/city.model.js';
import { UserModel } from '../modules/users/user.model.js';
import { SupplierProfileModel } from '../modules/suppliers/supplierProfile.model.js';
import { TankerModel } from '../modules/tankers/tanker.model.js';
import {
  SUPPLIER_AVAILABILITY,
  SUPPLIER_VERIFICATION_STATUSES,
  TANKER_STATUSES,
  USER_ROLES,
  WATER_CATEGORIES,
} from '@tankerseva/shared-constants';

async function run() {
  await connectDatabase();

  const indore = await CityModel.findOneAndUpdate(
    { code: 'IDR' },
    {
      $set: {
        name: 'Indore',
        state: 'Madhya Pradesh',
        isActive: true,
        center: { type: 'Point', coordinates: [75.8577, 22.7196] },
        radiusKm: 35,
      },
    },
    { upsert: true, new: true }
  );

  const vijayNagar = { _id: indore._id };

  const pinHash = await bcrypt.hash('1234', 10);

  const suppliers = [
    {
      name: 'Narmada Water Suppliers',
      mobile: '+919826000001',
      vehicleNo: 'MP09TA1001',
      capacityLiters: 6000,
    },
    {
      name: 'Malwa Tanker Services',
      mobile: '+919826000002',
      vehicleNo: 'MP09TA1002',
      capacityLiters: 10000,
    },
    {
      name: 'Indore Jal Express',
      mobile: '+919826000003',
      vehicleNo: 'MP09TA1003',
      capacityLiters: 3000,
    },
  ];

  for (const s of suppliers) {
    const user = await UserModel.findOneAndUpdate(
      { mobile: s.mobile },
      {
        $set: {
          name: s.name,
          mobile: s.mobile,
          role: USER_ROLES.SUPPLIER_OWNER,
          pinHash,
          isActive: true,
          isVerified: true,
          cityId: indore._id,
        },
      },
      { upsert: true, new: true }
    );

    const profile = await SupplierProfileModel.findOneAndUpdate(
      { userId: user._id },
      {
        $set: {
          userId: user._id,
          businessName: s.name,
          accountType: 'INDIVIDUAL_OWNER',
          cityId: indore._id,
          zoneIds: [vijayNagar._id],
          verificationStatus: SUPPLIER_VERIFICATION_STATUSES.APPROVED,
          availability: SUPPLIER_AVAILABILITY.ONLINE,
          serviceLocation: { type: 'Point', coordinates: [75.8577, 22.7196] },
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    const tanker = await TankerModel.findOneAndUpdate(
      { vehicleNumber: s.vehicleNo },
      {
        $set: {
          supplierId: profile._id,
          cityId: indore._id,
          zoneId: vijayNagar._id,
          vehicleNumber: s.vehicleNo,
          capacityLiters: s.capacityLiters,
          waterCategoriesSupported: [WATER_CATEGORIES.NON_DRINKING, WATER_CATEGORIES.DRINKING],
          status: TANKER_STATUSES.AVAILABLE,
          isActive: true,
        },
      },
      { upsert: true, new: true }
    );

    const driverMobile = s.mobile.replace('00000', '00001');
    const driverUser = await UserModel.findOneAndUpdate(
      { mobile: driverMobile },
      {
        $set: {
          name: `${s.name} Driver`,
          mobile: driverMobile,
          role: USER_ROLES.DRIVER,
          pinHash,
          isActive: true,
          isVerified: true,
          cityId: indore._id,
        },
      },
      { upsert: true, new: true }
    );

    console.log(`Seeded supplier ${s.name} (${s.mobile}) + tanker ${s.vehicleNo} + driver ${driverMobile}`);
  }

  console.log('Indore city, zone, 3 approved suppliers, 3 tankers, and 3 drivers seeded.');
  await disconnectDatabase();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
