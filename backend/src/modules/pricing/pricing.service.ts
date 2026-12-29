import {
  BOOKING_TYPES,
  ITEM_WATER_CATEGORIES,
  TANKER_VARIANTS,
  type BookingType,
  type ItemWaterCategory,
  type TankerVariant,
} from '@tankerseva/shared-constants';
import {
  calculatePercentageMinor,
  type PriceBreakdownDTO,
  type PublicPricingCatalogDTO,
  type TankerCatalogItemDTO,
} from '@tankerseva/shared-types';
import { BadRequestError, NotFoundError } from '../../utils/errors.js';
import { calculateDistanceKm, isPointInGeoPolygon } from '../../utils/geo.js';
import { getPlatformBusinessConfig } from '../admin/settings.service.js';
import { CityModel, type ICity } from '../cities/city.model.js';
import { CouponModel } from '../coupons/coupon.model.js';
import { ScheduledSlotConfigModel } from '../scheduling/slotConfig.model.js';
import { ServiceZoneModel } from '../zones/serviceZone.model.js';
import { CommercialPolicyModel } from './commercialPolicy.model.js';
import { PricingRuleModel, type IPricingRule } from './pricingRule.model.js';

export interface QuoteItemInput {
  waterCategory?: ItemWaterCategory;
  capacityLiters: number;
  variant?: TankerVariant;
  quantity?: number;
}

export interface CalculatedQuote {
  items: Array<{
    waterCategory: ItemWaterCategory;
    capacityLiters: number;
    variant: TankerVariant;
    breakdown: PriceBreakdownDTO;
  }>;
  totalMinor: number;
  advanceAmountMinor: number;
  remainingAmountMinor: number;
  discountMinor: number;
}

const DEFAULT_CATALOG_SPECS: Array<{
  capacityLiters: number;
  title: string;
  subtitle: string;
  description: string;
  badge?: string;
  imageUrl: string;
  deliveryTimeLabel: string;
  supportsHalfTanker: boolean;
  basePriceMinor: number;
  halfBasePriceMinor?: number;
  sortOrder: number;
}> = [
  {
    capacityLiters: 3000,
    title: '3 KL Water Tanker (3,000 L)',
    subtitle: 'Duplexes, small homes & urgent top-ups',
    description: 'Compact 3,000 Ltr verified water tanker for narrow lanes and residential needs.',
    badge: 'BESTSELLER',
    imageUrl: 'https://images.unsplash.com/photo-1581092160607-ee22621dd758?auto=format&fit=crop&w=800&q=80',
    deliveryTimeLabel: '30 - 45 mins',
    supportsHalfTanker: false,
    basePriceMinor: 95000,
    sortOrder: 1,
  },
  {
    capacityLiters: 6000,
    title: '6 KL Water Tanker (6,000 L)',
    subtitle: 'Independent houses, villas & shops (Half / Full)',
    description: 'Most popular 6,000 Ltr tanker with flexible Half & Full load options.',
    badge: 'MOST BOOKED',
    imageUrl: 'https://images.unsplash.com/photo-1504328345606-18bbc8c9d7d1?auto=format&fit=crop&w=800&q=80',
    deliveryTimeLabel: '35 - 50 mins',
    supportsHalfTanker: true,
    basePriceMinor: 145000,
    halfBasePriceMinor: 90000,
    sortOrder: 2,
  },
  {
    capacityLiters: 10000,
    title: '10 KL Water Tanker (10,000 L)',
    subtitle: 'Apartments, societies, sites & events (Half / Full)',
    description: 'High-capacity 10,000 Ltr bulk water supply tanker with Half & Full options.',
    badge: 'BULK SUPPLY',
    imageUrl: 'https://images.unsplash.com/photo-1548839140-29a749e1cf4d?auto=format&fit=crop&w=800&q=80',
    deliveryTimeLabel: '45 - 60 mins',
    supportsHalfTanker: true,
    basePriceMinor: 215000,
    halfBasePriceMinor: 130000,
    sortOrder: 3,
  },
];

export async function ensureDefaultPricingRulesForCity(cityId: unknown): Promise<void> {
  const existingStandardCount = await PricingRuleModel.countDocuments({
    cityId,
    zoneId: { $exists: false },
    waterCategory: ITEM_WATER_CATEGORIES.STANDARD,
  });
  if (existingStandardCount > 0) return;

  for (const spec of DEFAULT_CATALOG_SPECS) {
    await PricingRuleModel.create({
      cityId,
      waterCategory: ITEM_WATER_CATEGORIES.STANDARD,
      capacityLiters: spec.capacityLiters,
      title: spec.title,
      subtitle: spec.subtitle,
      description: spec.description,
      badge: spec.badge,
      imageUrl: spec.imageUrl,
      deliveryTimeLabel: spec.deliveryTimeLabel,
      supportsHalfTanker: spec.supportsHalfTanker,
      halfBasePriceMinor: spec.halfBasePriceMinor,
      basePriceMinor: spec.basePriceMinor,
      deliveryChargeMinor: 0,
      perKmChargeMinor: 3500,
      freeDistanceKm: 5,
      platformFeeMinor: 5000,
      otherChargesMinor: 0,
      peakMultiplier: 1,
      peakHourChargeMinor: 0,
      peakHoursLabel: '7 AM – 10 AM & 6 PM – 9 PM',
      isPeakHoursActive: false,
      sortOrder: spec.sortOrder,
      effectiveFrom: new Date('2026-01-01T00:00:00Z'),
      isActive: true,
    });
  }
}

async function findMatchingRule(params: {
  cityId: unknown;
  zoneId?: unknown;
  capacityLiters: number;
  now: Date;
}) {
  const baseQuery = {
    cityId: params.cityId,
    capacityLiters: params.capacityLiters,
    isActive: true,
    effectiveFrom: { $lte: params.now },
    $or: [{ effectiveTo: { $exists: false } }, { effectiveTo: { $gte: params.now } }],
  };

  if (params.zoneId) {
    const zoneStandard = await PricingRuleModel.findOne({
      ...baseQuery,
      zoneId: params.zoneId,
      waterCategory: ITEM_WATER_CATEGORIES.STANDARD,
    })
      .sort({ effectiveFrom: -1 })
      .lean();
    if (zoneStandard) return zoneStandard;

    const zoneAny = await PricingRuleModel.findOne({
      ...baseQuery,
      zoneId: params.zoneId,
    })
      .sort({ effectiveFrom: -1 })
      .lean();
    if (zoneAny) return zoneAny;
  }

  const cityStandard = await PricingRuleModel.findOne({
    ...baseQuery,
    zoneId: { $exists: false },
    waterCategory: ITEM_WATER_CATEGORIES.STANDARD,
  })
    .sort({ effectiveFrom: -1 })
    .lean();
  if (cityStandard) return cityStandard;

  return PricingRuleModel.findOne({
    ...baseQuery,
    zoneId: { $exists: false },
  })
    .sort({ effectiveFrom: -1 })
    .lean();
}

export function computeBreakdownForRule(params: {
  rule: Pick<
    IPricingRule,
    | '_id'
    | 'capacityLiters'
    | 'basePriceMinor'
    | 'halfBasePriceMinor'
    | 'supportsHalfTanker'
    | 'deliveryChargeMinor'
    | 'perKmChargeMinor'
    | 'freeDistanceKm'
    | 'platformFeeMinor'
    | 'otherChargesMinor'
    | 'peakMultiplier'
    | 'peakHourChargeMinor'
    | 'isPeakHoursActive'
  >;
  variant: TankerVariant;
  distanceKm: number;
  advancePercent: number;
  taxPercent: number;
  defaultPlatformFeePercent: number;
  defaultPeakHourChargeMinor?: number;
}): PriceBreakdownDTO {
  const { rule, variant, distanceKm, advancePercent, taxPercent, defaultPlatformFeePercent } = params;
  const supportsHalf = Boolean(rule.supportsHalfTanker) || rule.capacityLiters >= 6000;
  const effectiveVariant: TankerVariant = variant === TANKER_VARIANTS.HALF && supportsHalf ? 'HALF' : 'FULL';

  const basePriceMinor =
    effectiveVariant === 'HALF'
      ? (rule.halfBasePriceMinor ?? Math.round(rule.basePriceMinor * 0.6))
      : rule.basePriceMinor;

  const billableKm = Math.max(0, Math.ceil(distanceKm - (rule.freeDistanceKm ?? 5)));
  const flatDeliveryMinor = rule.deliveryChargeMinor ?? 0;
  const distanceChargeMinor = flatDeliveryMinor + billableKm * (rule.perKmChargeMinor ?? 0);

  const multiplierSurcharge =
    (rule.peakMultiplier ?? 1) > 1
      ? Math.round((basePriceMinor + distanceChargeMinor) * ((rule.peakMultiplier ?? 1) - 1))
      : 0;
  const peakFlatSurcharge = rule.isPeakHoursActive
    ? (rule.peakHourChargeMinor || params.defaultPeakHourChargeMinor || 0)
    : 0;
  const peakSurchargeMinor = multiplierSurcharge + peakFlatSurcharge;

  const platformFeeMinor =
    (rule.platformFeeMinor ?? 0) > 0
      ? rule.platformFeeMinor
      : calculatePercentageMinor(basePriceMinor, defaultPlatformFeePercent);
  const otherChargesMinor = rule.otherChargesMinor ?? 0;

  const subtotal =
    basePriceMinor +
    distanceChargeMinor +
    peakSurchargeMinor +
    platformFeeMinor +
    otherChargesMinor;
  const taxMinor = calculatePercentageMinor(subtotal, taxPercent);
  const totalMinor = subtotal + taxMinor;
  const advanceAmountMinor = calculatePercentageMinor(totalMinor, advancePercent);
  const remainingAmountMinor = totalMinor - advanceAmountMinor;

  return {
    basePriceMinor,
    deliveryChargeMinor: flatDeliveryMinor,
    distanceChargeMinor,
    peakSurchargeMinor,
    platformFeeMinor,
    otherChargesMinor,
    discountMinor: 0,
    taxMinor,
    totalMinor,
    advancePercent,
    advanceAmountMinor,
    remainingAmountMinor,
    currency: 'INR',
    pricingRuleId: String(rule._id),
  };
}

export async function calculateBookingQuote(params: {
  cityId: string;
  zoneId?: string;
  bookingType: BookingType;
  items: QuoteItemInput[];
  deliveryCoordinates: [number, number];
  couponCode?: string;
  isUrgent?: boolean;
}): Promise<CalculatedQuote> {
  const city = await CityModel.findOne({ _id: params.cityId, isActive: true, isDeleted: false }).lean();
  if (!city) {
    throw new NotFoundError('Active city');
  }

  await ensureDefaultPricingRulesForCity(city._id);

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
      // Self-heal Indore city if it was created with legacy Jaipur fallback [75.7873, 26.9124]
      if (
        city.name.toLowerCase().includes('indore') &&
        calculateDistanceKm([75.7873, 26.9124], referenceCenter) < 1
      ) {
        referenceCenter = [75.8577, 22.7196];
        void CityModel.updateOne(
          { _id: city._id },
          { $set: { 'center.coordinates': [75.8577, 22.7196] } }
        ).catch(() => {});
      }
      const cityDist = calculateDistanceKm(referenceCenter, params.deliveryCoordinates);
      if (cityDist > city.defaultDeliveryRadiusKm) {
        throw new BadRequestError(
          `Delivery location (${cityDist} km) is outside ${city.name}'s ${city.defaultDeliveryRadiusKm} km service radius`
        );
      }
    }
  }

  const distanceKm =
    city.distanceChargeEnabled === false
      ? 0
      : calculateDistanceKm(referenceCenter, params.deliveryCoordinates);
  const config = await getPlatformBusinessConfig();

  const advancePercent =
    params.bookingType === BOOKING_TYPES.INSTANT
      ? (city.instantAdvancePercent ?? config.instantAdvancePercent)
      : (city.scheduledAdvancePercent ?? config.scheduledAdvancePercent);

  const taxPercent =
    city.gstEnabled === false ? 0 : (city.taxPercent ?? config.taxPercent);
  const defaultPlatformFeePercent =
    city.platformFeeEnabled === false
      ? 0
      : (city.platformFeePercent ?? config.platformFeePercent);
  const now = new Date();

  const expandedItems: Array<{
    waterCategory: ItemWaterCategory;
    capacityLiters: number;
    variant: TankerVariant;
  }> = [];

  for (const raw of params.items) {
    const qty = Math.max(1, Math.min(10, raw.quantity ?? 1));
    const variant: TankerVariant = raw.variant === 'HALF' ? 'HALF' : 'FULL';
    for (let q = 0; q < qty; q += 1) {
      expandedItems.push({
        waterCategory: ITEM_WATER_CATEGORIES.STANDARD,
        capacityLiters: raw.capacityLiters,
        variant,
      });
    }
  }

  const itemBreakdowns: Array<{
    waterCategory: ItemWaterCategory;
    capacityLiters: number;
    variant: TankerVariant;
    breakdown: PriceBreakdownDTO;
  }> = [];

  for (const item of expandedItems) {
    const rule = await findMatchingRule({
      cityId: city._id,
      zoneId: resolvedZoneId,
      capacityLiters: item.capacityLiters,
      now,
    });

    if (!rule) {
      throw new BadRequestError(
        `No active pricing rule configured for ${item.capacityLiters}L water tanker in ${city.name}`
      );
    }

    const breakdown = computeBreakdownForRule({
      rule,
      variant: item.variant,
      distanceKm,
      advancePercent,
      taxPercent,
      defaultPlatformFeePercent,
      defaultPeakHourChargeMinor: config.peakHourDefaultChargeMinor,
    });

    itemBreakdowns.push({
      waterCategory: item.waterCategory,
      capacityLiters: item.capacityLiters,
      variant: item.variant,
      breakdown,
    });
  }

  if (params.isUrgent && itemBreakdowns.length > 0) {
    const policy = await CommercialPolicyModel.findOne({ key: 'GLOBAL' }).lean();
    if (policy?.urgentDispatchEnabled !== false) {
      itemBreakdowns[0].breakdown.otherChargesMinor += policy?.urgentDispatchFeeMinor ?? 15000;
    }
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

export async function getPublicTankerCatalog(params: {
  cityId?: string;
  zoneId?: string;
}): Promise<PublicPricingCatalogDTO> {
  const cityDoc = (
    params.cityId
      ? await CityModel.findOne({ _id: params.cityId, isActive: true, isDeleted: false }).lean()
      : await CityModel.findOne({ isActive: true, isDeleted: false }).sort({ name: 1 }).lean()
  ) as ICity | null;

  if (!cityDoc) {
    throw new NotFoundError('Active city');
  }

  await ensureDefaultPricingRulesForCity(cityDoc._id);

  const now = new Date();
  const config = await getPlatformBusinessConfig();
  const instantAdvancePercent = cityDoc.instantAdvancePercent ?? config.instantAdvancePercent;
  const scheduledAdvancePercent = cityDoc.scheduledAdvancePercent ?? config.scheduledAdvancePercent;
  const taxPercent =
    cityDoc.gstEnabled === false ? 0 : (cityDoc.taxPercent ?? config.taxPercent);
  const defaultPlatformFeePercent =
    cityDoc.platformFeeEnabled === false
      ? 0
      : (cityDoc.platformFeePercent ?? config.platformFeePercent);

  // Fetch active rules in this city (prefer zone-specific + STANDARD)
  const rules = await PricingRuleModel.find({
    cityId: cityDoc._id,
    isActive: true,
    effectiveFrom: { $lte: now },
    $or: [{ effectiveTo: { $exists: false } }, { effectiveTo: { $gte: now } }],
  })
    .sort({ sortOrder: 1, capacityLiters: 1, effectiveFrom: -1 })
    .lean();

  // Group best rule per capacity (zone-specific STANDARD -> city-wide STANDARD -> fallback)
  const byCapacity = new Map<number, (typeof rules)[number]>();
  for (const r of rules) {
    const existing = byCapacity.get(r.capacityLiters);
    const isZoneMatch = Boolean(params.zoneId && r.zoneId && String(r.zoneId) === params.zoneId);
    const isCityWide = !r.zoneId;
    if (!isZoneMatch && !isCityWide) continue;

    if (!existing) {
      byCapacity.set(r.capacityLiters, r);
      continue;
    }
    const existingZone = Boolean(params.zoneId && existing.zoneId && String(existing.zoneId) === params.zoneId);
    if (isZoneMatch && !existingZone) {
      byCapacity.set(r.capacityLiters, r);
    } else if (r.waterCategory === ITEM_WATER_CATEGORIES.STANDARD && existing.waterCategory !== ITEM_WATER_CATEGORIES.STANDARD && isZoneMatch === existingZone) {
      byCapacity.set(r.capacityLiters, r);
    }
  }

  const slotCfg =
    (params.zoneId
      ? await ScheduledSlotConfigModel.findOne({ cityId: cityDoc._id, zoneId: params.zoneId, isActive: true }).lean()
      : null) ??
    (await ScheduledSlotConfigModel.findOne({
      cityId: cityDoc._id,
      zoneId: { $exists: false },
      isActive: true,
    }).lean());

  const defaultSpecMap = new Map(DEFAULT_CATALOG_SPECS.map((s) => [s.capacityLiters, s]));

  const tankers: TankerCatalogItemDTO[] = Array.from(byCapacity.values())
    .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0) || a.capacityLiters - b.capacityLiters)
    .map((rule) => {
      const spec = defaultSpecMap.get(rule.capacityLiters);
      const supportsHalfTanker = Boolean(rule.supportsHalfTanker) || rule.capacityLiters >= 6000;
      const effectiveRule =
        cityDoc.platformFeeEnabled === false ? { ...rule, platformFeeMinor: 0 } : rule;
      const fullBreakdown = computeBreakdownForRule({
        rule: effectiveRule,
        variant: 'FULL',
        distanceKm: 0,
        advancePercent: instantAdvancePercent,
        taxPercent,
        defaultPlatformFeePercent,
        defaultPeakHourChargeMinor: config.peakHourDefaultChargeMinor,
      });
      const halfBreakdown = supportsHalfTanker
        ? computeBreakdownForRule({
            rule: effectiveRule,
            variant: 'HALF',
            distanceKm: 0,
            advancePercent: instantAdvancePercent,
            taxPercent,
            defaultPlatformFeePercent,
            defaultPeakHourChargeMinor: config.peakHourDefaultChargeMinor,
          })
        : undefined;

      const klLabel =
        rule.capacityLiters >= 1000
          ? `${Number((rule.capacityLiters / 1000).toFixed(1))} KL`
          : `${rule.capacityLiters} L`;

  return {
        id: String(rule._id),
        cityId: String(rule.cityId),
        zoneId: rule.zoneId ? String(rule.zoneId) : undefined,
        capacityLiters: rule.capacityLiters,
        title: rule.title || spec?.title || `${klLabel} Water Tanker (${rule.capacityLiters.toLocaleString('en-IN')} L)`,
        subtitle: rule.subtitle || spec?.subtitle || 'Verified water tanker · measured volume',
        description: rule.description || spec?.description || 'Multi-purpose water tanker supply with live GPS & Gate PIN.',
        badge: rule.badge || spec?.badge,
        imageUrl: rule.imageUrl || spec?.imageUrl,
        deliveryTimeLabel: rule.deliveryTimeLabel || spec?.deliveryTimeLabel || '30 - 45 mins',
        supportsHalfTanker,
        fullBasePriceMinor: rule.basePriceMinor,
        halfBasePriceMinor: supportsHalfTanker
          ? (rule.halfBasePriceMinor ?? Math.round(rule.basePriceMinor * 0.6))
          : undefined,
        deliveryChargeMinor: rule.deliveryChargeMinor ?? 0,
        perKmChargeMinor: rule.perKmChargeMinor ?? 0,
        freeDistanceKm: rule.freeDistanceKm ?? 5,
        platformFeeMinor: fullBreakdown.platformFeeMinor,
        otherChargesMinor: rule.otherChargesMinor ?? 0,
        peakMultiplier: rule.peakMultiplier ?? 1,
        peakHourChargeMinor: rule.peakHourChargeMinor ?? 0,
        peakHoursLabel: rule.peakHoursLabel || config.peakHoursLabel,
        isPeakHoursActive: Boolean(rule.isPeakHoursActive),
        taxPercent,
        instantAdvancePercent,
        scheduledAdvancePercent,
        fullTotalMinor: fullBreakdown.totalMinor,
        halfTotalMinor: halfBreakdown?.totalMinor,
        fullBreakdown,
        halfBreakdown,
        sortOrder: rule.sortOrder ?? spec?.sortOrder ?? 0,
        isActive: rule.isActive,
      };
    });

  const commercialPolicy = await CommercialPolicyModel.findOne({ key: 'GLOBAL' }).lean();

  return {
    city: {
      id: String(cityDoc._id),
      name: cityDoc.name,
      code: cityDoc.code,
      state: cityDoc.state,
      country: cityDoc.country,
      isActive: cityDoc.isActive,
      center: cityDoc.center,
      defaultDeliveryRadiusKm: cityDoc.defaultDeliveryRadiusKm,
      instantAdvancePercent: cityDoc.instantAdvancePercent,
      scheduledAdvancePercent: cityDoc.scheduledAdvancePercent,
      supplierCommissionPercent: cityDoc.supplierCommissionPercent,
      platformFeePercent: cityDoc.platformFeePercent,
      taxPercent: cityDoc.taxPercent,
      enabledWaterCategories: cityDoc.enabledWaterCategories,
      enabledCapacitiesLiters: cityDoc.enabledCapacitiesLiters,
    },
    tankers,
    instantDeliveryWindows: config.instantDeliveryWindows,
    scheduledSlots: (slotCfg?.slots ?? []).filter((s) => s.isActive),
    feesSummary: {
      instantAdvancePercent,
      scheduledAdvancePercent,
      platformFeePercent: defaultPlatformFeePercent,
      taxPercent,
      peakHourDefaultChargeMinor: config.peakHourDefaultChargeMinor,
      peakHoursLabel: config.peakHoursLabel,
      serviceHoursLabel: config.serviceHoursLabel,
      urgentDispatchEnabled: commercialPolicy?.urgentDispatchEnabled ?? true,
      urgentDispatchFeeMinor: commercialPolicy?.urgentDispatchFeeMinor ?? 15000,
      supportPhone: config.supportPhone,
      whatsappNumber: config.whatsappNumber,
    },
  };
}
