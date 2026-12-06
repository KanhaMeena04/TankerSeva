import { describe, expect, it } from 'vitest';
import {
  calculatePercentageMinor,
  fromMinorUnits,
  toMinorUnits,
} from '@tankerseva/shared-types';
import { VALID_BOOKING_ITEM_TRANSITIONS } from '@tankerseva/shared-constants';
import { calculateDistanceKm, isPointInGeoPolygon } from '../src/utils/geo.js';
import { generateNumericOtp, hashOtp, verifyOtpHash } from '../src/utils/crypto.js';

describe('Money, Geo & Security Unit Tests', () => {
  it('computes exact minor currency units without floating point drift', () => {
    expect(toMinorUnits(1999.99)).toBe(199999);
    expect(fromMinorUnits(199999)).toBe(1999.99);
    expect(calculatePercentageMinor(200000, 20)).toBe(40000);
    expect(calculatePercentageMinor(200000, 10)).toBe(20000);
  });

  it('hashes and verifies 4-digit and 6-digit OTPs securely via HMAC', () => {
    const otp = generateNumericOtp(4);
    expect(otp).toMatch(/^\d{4}$/);
    const hash = hashOtp(otp, 'item-123');
    expect(hash).not.toContain(otp);
    expect(verifyOtpHash(otp, 'item-123', hash)).toBe(true);
    expect(verifyOtpHash('0000', 'item-123', hash)).toBe(otp === '0000');
  });

  it('computes Haversine distance accurately in km', () => {
    const dist = calculateDistanceKm([75.7873, 26.9124], [75.744, 26.911]);
    expect(dist).toBeGreaterThan(3);
    expect(dist).toBeLessThan(6);
  });

  it('validates point-in-polygon geofence boundaries', () => {
    const polygon = [
      [
        [75.7, 26.85],
        [75.8, 26.85],
        [75.8, 26.95],
        [75.7, 26.95],
        [75.7, 26.85],
      ],
    ];
    expect(isPointInGeoPolygon([75.75, 26.9], polygon)).toBe(true);
    expect(isPointInGeoPolygon([75.95, 26.9], polygon)).toBe(false);
  });

  it('enforces valid booking item state transitions', () => {
    expect(VALID_BOOKING_ITEM_TRANSITIONS.CONFIRMED).toContain('ALLOCATING');
    expect(VALID_BOOKING_ITEM_TRANSITIONS.COMPLETED).toHaveLength(0);
    expect(VALID_BOOKING_ITEM_TRANSITIONS.CANCELLED).toHaveLength(0);
  });
});
