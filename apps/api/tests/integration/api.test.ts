import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import { createApp } from '../../src/app.js';
import { prisma } from '../../src/config/prisma.js';

const hasLiveDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasLiveDb)('Integration: Auth, Parking Discovery, Booking & Admin APIs', () => {
  const app = createApp();
  let userToken = '';
  let adminToken = '';
  let createdLotId = '';
  let createdSlotId = '';
  let createdBookingId = '';
  const uniqueEmail = `itest-${Date.now()}@parkx.test`;

  beforeAll(async () => {
    await prisma.$connect();
  });

  afterAll(async () => {
    if (createdLotId) {
      await prisma.parkingLot.delete({ where: { id: createdLotId } }).catch(() => undefined);
    }
    await prisma.user.deleteMany({ where: { email: uniqueEmail } }).catch(() => undefined);
    await prisma.$disconnect();
  });

  it('returns healthy status from /api/health', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.data.database).toBe('connected');
  });

  it('registers a new driver and supports profile read', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Integration Driver',
      email: uniqueEmail,
      password: 'Password123',
      vehiclePlate: 'RJ14 IT 9999',
      vehicleType: 'EV',
    });
    expect(res.status).toBe(201);
    expect(res.body.data.accessToken).toBeTruthy();
    userToken = res.body.data.accessToken;

    const meRes = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.data.user.email).toBe(uniqueEmail);
  });

  it('blocks non-admin user from admin endpoints', async () => {
    const res = await request(app)
      .get('/api/admin/overview')
      .set('Authorization', `Bearer ${userToken}`);
    expect(res.status).toBe(403);
  });

  it('logs in seeded admin, creates lot, books slot, checks in via QR, and cancels', async () => {
    const adminLogin = await request(app)
      .post('/api/auth/login')
      .send({ email: 'admin@parkx.in', password: 'Admin@1234' });
    expect(adminLogin.status).toBe(200);
    adminToken = adminLogin.body.data.accessToken;

    const lotRes = await request(app)
      .post('/api/admin/lots')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: 'Integration Test Hub',
        description: 'Temporary lot created during automated integration testing.',
        address: 'MI Road Test Lane, Jaipur',
        area: 'MI Road',
        latitude: 26.915,
        longitude: 75.816,
        hourlyRate: 40,
        slotCount: 4,
        evSlotCount: 1,
        facilities: ['CCTV', 'EV Charging'],
      });
    expect(lotRes.status).toBe(201);
    createdLotId = lotRes.body.data.id;
    createdSlotId = lotRes.body.data.slots[0].id;

    const start = new Date(Date.now() + 3_600_000).toISOString();
    const end = new Date(Date.now() + 3 * 3_600_000).toISOString();

    const bookingRes = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        lotId: createdLotId,
        slotId: createdSlotId,
        startTime: start,
        endTime: end,
        vehiclePlate: 'RJ14 IT 9999',
        vehicleType: 'EV',
        confirmImmediately: true,
      });
    expect(bookingRes.status).toBe(201);
    createdBookingId = bookingRes.body.data.id;
    const qrToken = bookingRes.body.data.qrToken;

    // QR Check-In
    const checkInRes = await request(app)
      .post('/api/bookings/check-in')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ qrToken });
    expect(checkInRes.status).toBe(200);
    expect(checkInRes.body.data.status).toBe('CHECKED_IN');

    // Cancel & release
    const cancelRes = await request(app)
      .post(`/api/bookings/${createdBookingId}/cancel`)
      .set('Authorization', `Bearer ${userToken}`);
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');
  });
});
