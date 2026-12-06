import {
  BOOKING_TYPES,
  type BookingType,
  type ItemWaterCategory,
} from '@tankerseva/shared-constants';
import { calculatePercentageMinor, type PriceBreakdownDTO } from '@tankerseva/shared-types';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { calculateDistanceKm, isPointInGeoPolygon } from '../../utils/geo.js';
import { getPlatformBusinessConfig } from '../admin/settings.service.js';
import { CityModel } from '../cities/city.model.js';
import { CouponModel } from '../coupons/coupon.model.js';
import { ServiceZoneModel } from '../zones/serviceZone.model.js';
import { PricingRuleModel } from './pricingRule.model.js';

export interface QuoteItemInput {
  waterCategory: ItemWaterCategory;
  capacityLiters: number;
}

export interface CalculatedQuote {
  items: Array<{
    waterCategory: ItemWaterCategory;
    capacityLiters: number;
    breakdown: PriceBreakdownDTO;
  }>;
  totalMinor: number;
  advanceAmountMinor: number;
  remainingAmountMinor: number;
  discountMinor: number;
}

export async function calculateBookingQuote(params: {
  cityId: string;
  zoneId?: string;
  bookingType: BookingType;
  items: QuoteItemInput[];
  deliveryCoordinates: [number, number];
  couponCode?: string;
}): Promise<CalculatedQuote> {
  const city = await CityModel.findOne({ _id: params.cityId, isActive: true, isDeleted: false }).lean();
  if (!city) {
    throw new NotFoundError('Active city');
  }

  if (params.items.length === 0) {
    throw new BadRequestError('At least one tanker requirement is needed');
  }

  let referenceCenter: [number, number] = city.center.coordinates as [number, number];
  let resolvedZoneId = params.zoneId;

  if (params.zoneId) {
    const zone = await ServiceZoneModel.findOne({
      _id: params.zoneId,
      cityId: params.cityId,
      isActive: true,
      isDeleted: false,
    }).lean();
    if (!zone) {
      throw new NotFoundError('Active service zone');
    }
    referenceCenter = zone.center.coordinates as [number, number];
    const insideZone = zone.geofencePolygon?.coordinates?.length
      ? isPointInGeoPolygon(params.deliveryCoordinates, zone.geofencePolygon.coordinates)
      : calculateDistanceKm(referenceCenter, params.deliveryCoordinates) <= zone.radiusKm;

    if (!insideZone) {
      throw new BadRequestError(
        `Delivery coordinates are outside the geofence of service zone "${zone.name}"`
      );
    }
  } else {
    const cityZones = await ServiceZoneModel.find({
      cityId: params.cityId,
      isActive: true,
      isDeleted: false,
    }).lean();

    const matchedZone = cityZones.find((z) =>
      z.geofencePolygon?.coordinates?.length
        ? isPointInGeoPolygon(params.deliveryCoordinates, z.geofencePolygon.coordinates)
        : calculateDistanceKm(
            z.center.coordinates as [number, number],
            params.deliveryCoordinates
          ) <= z.radiusKm
    );

    if (matchedZone) {
      resolvedZoneId = String(matchedZone._id);
      referenceCenter = matchedZone.center.coordinates as [number, number];
    } else {
      const cityDist = calculateDistanceKm(referenceCenter, params.deliveryCoordinates);
      if (cityDist > city.defaultDeliveryRadiusKm) {
        throw new BadRequestError(
          `Delivery location (${cityDist} km) is outside ${city.name}'s ${city.defaultDeliveryRadiusKm} km service radius`
        );
      }
    }
  }

  const distanceKm = calculateDistanceKm(referenceCenter, params.deliveryCoordinates);
  const config = await getPlatformBusinessConfig();

  const advancePercent =
    params.bookingType === BOOKING_TYPES.INSTANT
      ? (city.instantAdvancePercent ?? config.instantAdvancePercent)
      : (city.scheduledAdvancePercent ?? config.scheduledAdvancePercent);

  const taxPercent = city.taxPercent ?? config.taxPercent;
  const now = new Date();

  const itemBreakdowns: Array<{
    waterCategory: ItemWaterCategory;
    capacityLiters: number;
    breakdown: PriceBreakdownDTO;
  }> = [];

  for (const item of params.items) {
    if (!city.enabledWaterCategories.includes(item.waterCategory)) {
      throw new BadRequestError(`${item.waterCategory} water is not enabled in ${city.name}`);
    }
    if (!city.enabledCapacitiesLiters.includes(item.capacityLiters)) {
      throw new BadRequestError(`${item.capacityLiters}L capacity is not enabled in ${city.name}`);
    }

    // Zone-specific rule first, then city-wide fallback
    const rule =
      (resolvedZoneId
        ? await PricingRuleModel.findOne({
            cityId: params.cityId,
            zoneId: resolvedZoneId,
            waterCategory: item.waterCategory,
            capacityLiters: item.capacityLiters,
            isActive: true,
            effectiveFrom: { $lte: now },
            $or: [{ effectiveTo: { $exists: false } }, { effectiveTo: { $gte: now } }],
          })
            .sort({ effectiveFrom: -1 })
            .lean()
        : null) ??
      (await PricingRuleModel.findOne({
        cityId: params.cityId,
        zoneId: { $exists: false },
        waterCategory: item.waterCategory,
        capacityLiters: item.capacityLiters,
        isActive: true,
        effectiveFrom: { $lte: now },
        $or: [{ effectiveTo: { $exists: false } }, { effectiveTo: { $gte: now } }],
      })
        .sort({ effectiveFrom: -1 })
        .lean());

    if (!rule) {
      throw new BadRequestError(
        `No active pricing rule configured for ${item.waterCategory} ${item.capacityLiters}L in ${city.name}`
      );
    }

    const billableKm = Math.max(0, Math.ceil(distanceKm - rule.freeDistanceKm));
    const basePriceMinor = rule.basePriceMinor;
    const distanceChargeMinor = billableKm * rule.perKmChargeMinor;
    const peakSurchargeMinor =
      rule.peakMultiplier > 1
        ? Math.round((basePriceMinor + distanceChargeMinor) * (rule.peakMultiplier - 1))
        : 0;
    const platformFeeMinor =
      rule.platformFeeMinor > 0
        ? rule.platformFeeMinor
        : calculatePercentageMinor(
            basePriceMinor,
            city.platformFeePercent ?? config.platformFeePercent
          );
    const otherChargesMinor = rule.otherChargesMinor ?? 0;

    itemBreakdowns.push({
      waterCategory: item.waterCategory,
      capacityLiters: item.capacityLiters,
      breakdown: {
        basePriceMinor,
        distanceChargeMinor,
        peakSurchargeMinor,
        platformFeeMinor,
        otherChargesMinor,
        discountMinor: 0,
        taxMinor: 0,
        totalMinor: 0,
        advancePercent,
        advanceAmountMinor: 0,
        remainingAmountMinor: 0,
        currency: 'INR',
        pricingRuleId: String(rule._id),
      },
    });
  }

  // Apply coupon across items proportionally if provided
  const subtotalBeforeCoupon = itemBreakdowns.reduce(
    (sum, entry) =>
      sum +
      entry.breakdown.basePriceMinor +
      entry.breakdown.distanceChargeMinor +
      entry.breakdown.peakSurchargeMinor +
      entry.breakdown.platformFeeMinor +
      entry.breakdown.otherChargesMinor,
    0
  );

  let totalDiscountMinor = 0;
  if (params.couponCode) {
    const coupon = await CouponModel.findOne({
      code: params.couponCode.toUpperCase(),
      isActive: true,
      validFrom: { $lte: now },
      validUntil: { $gte: now },
    }).lean();

    if (!coupon) {
      throw new BadRequestError('Invalid or expired coupon code');
    }
    if (coupon.usedCount >= coupon.usageLimit) {
      throw new BadRequestError('Coupon usage limit reached');
    }
    if (coupon.cityIds.length > 0 && !coupon.cityIds.some((id) => String(id) === params.cityId)) {
      throw new BadRequestError('Coupon is not valid in selected city');
    }
    if (subtotalBeforeCoupon < coupon.minOrderMinor) {
      throw new BadRequestError('Order total does not meet minimum amount for this coupon');
    }

    totalDiscountMinor =
      coupon.discountType === 'PERCENT'
        ? calculatePercentageMinor(subtotalBeforeCoupon, coupon.discountValue)
        : coupon.discountValue;

    if (coupon.maxDiscountMinor && totalDiscountMinor > coupon.maxDiscountMinor) {
      totalDiscountMinor = coupon.maxDiscountMinor;
    }
    totalDiscountMinor = Math.min(totalDiscountMinor, subtotalBeforeCoupon);
  }

  // Distribute discount & compute taxes + advance/remaining per item
  let remainingDiscountToDistribute = totalDiscountMinor;
  for (let i = 0; i < itemBreakdowns.length; i += 1) {
    const b = itemBreakdowns[i].breakdown;
    const itemSub =
      b.basePriceMinor +
      b.distanceChargeMinor +
      b.peakSurchargeMinor +
      b.platformFeeMinor +
      b.otherChargesMinor;

    const itemDiscount =
      i === itemBreakdowns.length - 1
        ? remainingDiscountToDistribute
        : subtotalBeforeCoupon > 0
          ? Math.floor((itemSub / subtotalBeforeCoupon) * totalDiscountMinor)
          : 0;
    remainingDiscountToDistribute -= itemDiscount;

    b.discountMinor = itemDiscount;
    const taxableAmount = Math.max(0, itemSub - itemDiscount);
    b.taxMinor = calculatePercentageMinor(taxableAmount, taxPercent);
    b.totalMinor = taxableAmount + b.taxMinor;
    b.advanceAmountMinor = calculatePercentageMinor(b.totalMinor, advancePercent);
    b.remainingAmountMinor = b.totalMinor - b.advanceAmountMinor;
  }

  const totalMinor = itemBreakdowns.reduce((sum, x) => sum + x.breakdown.totalMinor, 0);
  const advanceAmountMinor = itemBreakdowns.reduce(
    (sum, x) => sum + x.breakdown.advanceAmountMinor,
    0
  );
  const remainingAmountMinor = totalMinor - advanceAmountMinor;

  return {
    items: itemBreakdowns,
    totalMinor,
    advanceAmountMinor,
    remainingAmountMinor,
    discountMinor: totalDiscountMinor,
  };
}
