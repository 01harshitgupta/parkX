import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { prisma } from '../../src/config/prisma.js';
import { cancelBooking, createBooking } from '../../src/services/bookingService.js';
import { processExpiredBookings } from '../../src/workers/expiryWorker.js';
import { createParkingLot, deleteParkingLot } from '../../src/services/parkingService.js';

const hasLiveDb = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasLiveDb)('Concurrency: Double-Booking Prevention & Expiry Release', () => {
  let lotId = '';
  let slotId = '';
  let userId = '';

  beforeAll(async () => {
    await prisma.$connect();
    const user = await prisma.user.findUnique({ where: { email: 'demo@parkx.in' } });
    if (!user) throw new Error('Seed database before running concurrency tests');
    userId = user.id;

    const lot = await createParkingLot({
      name: 'Concurrency Test Lot',
      description: 'Verifies DB-level exclusion constraint against simultaneous bookings.',
      address: 'C-Scheme Test Road, Jaipur',
      area: 'C-Scheme',
      latitude: 26.906,
      longitude: 75.799,
      hourlyRate: 30,
      slotCount: 2,
    });
    lotId = lot.id;
    slotId = lot.slots[0].id;
  });

  afterAll(async () => {
    if (lotId) await deleteParkingLot(lotId).catch(() => undefined);
    await prisma.$disconnect();
  });

  it('allows exactly ONE winner when 10 simultaneous requests book the same slot & overlapping window', async () => {
    const start = new Date(Date.now() + 5 * 3_600_000).toISOString();
    const end = new Date(Date.now() + 7 * 3_600_000).toISOString();

    const attempts = await Promise.allSettled(
      Array.from({ length: 10 }, (_, idx) =>
        createBooking(userId, {
          lotId,
          slotId,
          startTime: start,
          endTime: end,
          vehiclePlate: `RJ14 RC ${1000 + idx}`,
          vehicleType: 'SEDAN',
          confirmImmediately: true,
        }),
      ),
    );

    const winners = attempts.filter((a) => a.status === 'fulfilled');
    const conflicts = attempts.filter((a) => a.status === 'rejected');

    expect(winners).toHaveLength(1);
    expect(conflicts).toHaveLength(9);

    const winningBooking = (winners[0] as PromiseFulfilledResult<Awaited<ReturnType<typeof createBooking>>>).value;

    // Back-to-back non-overlapping booking MUST succeed
    const adjacent = await createBooking(userId, {
      lotId,
      slotId,
      startTime: end,
      endTime: new Date(Date.parse(end) + 2 * 3_600_000).toISOString(),
      vehiclePlate: 'RJ14 OK 2000',
      vehicleType: 'SEDAN',
      confirmImmediately: true,
    });
    expect(adjacent.id).toBeTruthy();

    // Cancel winner — same window must immediately become re-bookable
    await cancelBooking(userId, false, winningBooking.id);
    const rebooked = await createBooking(userId, {
      lotId,
      slotId,
      startTime: start,
      endTime: end,
      vehiclePlate: 'RJ14 RB 3000',
      vehicleType: 'SEDAN',
      confirmImmediately: false,
    });
    expect(rebooked.status).toBe('PENDING');

    // Force-expire pending booking and confirm expiry worker releases slot idempotently
    await prisma.booking.update({
      where: { id: rebooked.id },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const firstPass = await processExpiredBookings();
    expect(firstPass.expiredCount).toBeGreaterThanOrEqual(1);

    const secondPass = await processExpiredBookings();
    expect(secondPass.expiredCount).toBe(0);

    const refreshed = await prisma.booking.findUnique({ where: { id: rebooked.id } });
    expect(refreshed?.status).toBe('EXPIRED');
  });
});
