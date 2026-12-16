import { connectDatabase, disconnectDatabase } from '../config/database.js';
import { BookingModel } from '../modules/bookings/booking.model.js';
import { CityModel } from '../modules/cities/city.model.js';
import { CustomerProfileModel } from '../modules/customers/customerProfile.model.js';
import { UserModel } from '../modules/users/user.model.js';

const REVIEWER_MOBILE = '+919999000111';

async function seedReviewer() {
  await connectDatabase();

  let user = await UserModel.findOne({ mobile: REVIEWER_MOBILE, role: 'CUSTOMER', isDeleted: false });
  if (!user) {
    user = await UserModel.create({
      mobile: REVIEWER_MOBILE,
      name: 'Play Store Reviewer',
      role: 'CUSTOMER',
      language: 'en',
      isActive: true,
    });
  }

  const city = await CityModel.findOne({ isActive: true });
  let profile = await CustomerProfileModel.findOne({ userId: user._id });
  if (!profile) {
    profile = await CustomerProfileModel.create({
      userId: user._id,
      defaultCityId: city?._id,
      savedAddresses: city
        ? [
            {
              label: 'Home',
              houseOrFlat: 'Flat 402, Green View Apartments',
              street: '27th Main Road, HSR Layout',
              cityId: city._id,
              pincode: '560102',
              location: { type: 'Point', coordinates: [77.6412, 12.9121] },
              contactName: 'Play Store Reviewer',
              contactMobile: REVIEWER_MOBILE,
              isDefault: true,
            },
          ]
        : [],
    });
  }

  if (city) {
    const existingBooking = await BookingModel.findOne({ customerId: user._id });
    if (!existingBooking) {
      await BookingModel.create({
        bookingCode: 'TSREV001',
        customerId: user._id,
        cityId: city._id,
        bookingType: 'INSTANT',
        deliveryAddress: {
          label: 'Home',
          houseOrFlat: 'Flat 402, Green View Apartments',
          cityId: city._id,
          location: { type: 'Point', coordinates: [77.6412, 12.9121] },
          contactName: 'Play Store Reviewer',
          contactMobile: REVIEWER_MOBILE,
        },
        totalAmountMinor: 145000,
        advanceAmountMinor: 29000,
        remainingAmountMinor: 116000,
        pricing: {
          subtotalMinor: 145000,
          discountMinor: 0,
          gstMinor: 0,
          totalAmountMinor: 145000,
          advancePercent: 20,
          advanceAmountMinor: 29000,
          balanceAmountMinor: 116000,
        },
        paymentCollectionMethod: 'CASH_ON_DELIVERY',
        status: 'COMPLETED',
      });
    }
  }

  console.log('Play Store Reviewer account seeded:', REVIEWER_MOBILE);
  await disconnectDatabase();
}

void seedReviewer();
