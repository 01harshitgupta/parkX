import { describe, it, expect } from 'vitest';
import {
  calculateParkingPrice,
  computeSmartScore,
  createBookingSchema,
  getDemandMultiplier,
  registerSchema,
} from '@parkx/shared';
import { boundingBox, haversineDistanceKm, slugify } from '../../src/utils/geo.js';
import { hashToken, signAccessToken, signRefreshToken, verifyAccessToken, verifyRefreshToken } from '../../src/utils/crypto.js';

describe('Pricing Engine (Dynamic Pricing)', () => {
  it('applies standard rate at moderate occupancy and non-peak hour', () => {
    const start = new Date('2026-12-25T14:00:00Z');
    const end = new Date('2026-12-25T16:00:00Z');
    const price = calculateParkingPrice({
      baseHourlyRate: 40,
      slotMultiplier: 1,
      startTime: start,
      endTime: end,
      occupancyRatio: 0.4,
    });
    expect(price.billedHours).toBe(2);
    expect(price.demandMultiplier).toBe(1);
    expect(price.subtotal).toBe(80);
    expect(price.serviceFee).toBe(4);
    expect(price.gstAmount).toBeCloseTo(15.12, 2);
    expect(price.totalAmount).toBeCloseTo(99.12, 2);
  });

  it('applies peak surge multiplier when occupancy >= 85%', () => {
    const { multiplier, label } = getDemandMultiplier(0.9, 18);
    expect(multiplier).toBeGreaterThanOrEqual(1.3);
    expect(label).toBe('Peak');
  });

  it('applies off-peak saver discount at night with low occupancy', () => {
    const { multiplier, label } = getDemandMultiplier(0.15, 2);
    expect(multiplier).toBeLessThan(1.0);
    expect(label).toBe('Off-Peak');
  });

  it('caps subtotal when dailyMaxRate is reached', () => {
    const start = new Date('2026-12-25T08:00:00Z');
    const end = new Date('2026-12-25T22:00:00Z');
    const price = calculateParkingPrice({
      baseHourlyRate: 50,
      startTime: start,
      endTime: end,
      occupancyRatio: 0.5,
      dailyMaxRate: 250,
    });
    expect(price.dailyCapApplied).toBe(true);
    expect(price.subtotal).toBe(250);
  });

  it('rounds duration up to 30-minute increments', () => {
    const start = new Date('2026-12-25T10:00:00Z');
    const end = new Date('2026-12-25T11:10:00Z');
    const price = calculateParkingPrice({
      baseHourlyRate: 40,
      startTime: start,
      endTime: end,
      occupancyRatio: 0.3,
    });
    expect(price.billedHours).toBe(1.5);
  });
});

describe('Smart Recommendation Scoring', () => {
  it('scores closer, cheaper, higher-availability lots higher', () => {
    const good = computeSmartScore({
      distanceKm: 0.8,
      hourlyRate: 25,
      availableSlots: 10,
      totalSlots: 14,
      ratingAvg: 4.8,
      facilities: ['EV Charging', 'Covered'],
      preferredMaxPrice: 40,
      preferredFacilities: ['EV Charging', 'Covered'],
      maxDistanceKm: 15,
      maxPriceInSet: 80,
    });
    const poor = computeSmartScore({
      distanceKm: 12,
      hourlyRate: 75,
      availableSlots: 1,
      totalSlots: 14,
      ratingAvg: 3.1,
      facilities: ['Lighting'],
      preferredMaxPrice: 40,
      preferredFacilities: ['EV Charging', 'Covered'],
      maxDistanceKm: 15,
      maxPriceInSet: 80,
    });
    expect(good.score).toBeGreaterThan(poor.score);
    expect(good.label).toBe('Top Pick');
    expect(good.reasons.length).toBeGreaterThan(0);
  });

  it('penalizes full lots heavily', () => {
    const full = computeSmartScore({
      distanceKm: 0.5,
      hourlyRate: 20,
      availableSlots: 0,
      totalSlots: 10,
      ratingAvg: 5,
      facilities: [],
    });
    expect(full.score).toBeLessThanOrEqual(35);
    expect(full.label).toBeNull();
  });
});

describe('Auth & Validation Utilities', () => {
  it('signs and verifies access and refresh tokens', () => {
    const access = signAccessToken({ id: 'u1', email: 'a@b.com', role: 'USER' });
    const decoded = verifyAccessToken(access);
    expect(decoded.sub).toBe('u1');
    expect(decoded.role).toBe('USER');

    const { token } = signRefreshToken('u1', 'fam-1');
    const decodedRef = verifyRefreshToken(token);
    expect(decodedRef.familyId).toBe('fam-1');
    expect(hashToken(token)).not.toBe(token);
  });

  it('rejects weak passwords in registerSchema', () => {
    const res = registerSchema.safeParse({
      name: 'Test',
      email: 'test@example.com',
      password: 'weak',
    });
    expect(res.success).toBe(false);
  });

  it('rejects booking where endTime <= startTime or under 30 min', () => {
    const base = Date.now() + 3_600_000;
    const bad = createBookingSchema.safeParse({
      lotId: '00000000-0000-0000-0000-000000000001',
      slotId: '00000000-0000-0000-0000-000000000002',
      startTime: new Date(base).toISOString(),
      endTime: new Date(base + 10 * 60_000).toISOString(),
      vehiclePlate: 'RJ14 AB 1234',
    });
    expect(bad.success).toBe(false);
  });
});

describe('Geo Helpers', () => {
  it('computes accurate Haversine distance between MI Road and WTP Jaipur', () => {
    const d = haversineDistanceKm(26.9154, 75.8189, 26.8522, 75.8051);
    expect(d).toBeGreaterThan(6);
    expect(d).toBeLessThan(8.5);
  });

  it('creates valid bounding box and slugs', () => {
    const box = boundingBox(26.9124, 75.7873, 5);
    expect(box.minLat).toBeLessThan(26.9124);
    expect(box.maxLat).toBeGreaterThan(26.9124);
    expect(slugify('World Trade Park Hub!')).toBe('world-trade-park-hub');
  });
});
