import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { invalidateLotCaches } from '../services/cacheService.js';
import { broadcastLotAvailability } from '../services/parkingService.js';
import { createNotification } from '../services/notificationService.js';
import { emitBookingUpdate, emitSlotStatus } from '../sockets/index.js';
import { notifyWaitlistForLot } from '../services/waitlistService.js';

let expiryTimer: NodeJS.Timeout | null = null;
let isRunning = false;

/**
 * Idempotent, retry-safe worker that finds expired PENDING bookings,
 * marks them EXPIRED, releases their slots if no other active booking holds them,
 * invalidates Redis caches, notifies the user, and broadcasts real-time updates.
 */
export async function processExpiredBookings(now = new Date()): Promise<{ expiredCount: number }> {
  if (isRunning) return { expiredCount: 0 };
  isRunning = true;

  try {
    const expiredCandidates = await prisma.booking.findMany({
      where: {
        status: 'PENDING',
        expiresAt: { lte: now },
      },
      include: {
        lot: { select: { name: true } },
        slot: { select: { slotCode: true } },
      },
      take: 50,
    });

    // Also auto-complete past CONFIRMED / CHECKED_IN bookings whose endTime has passed
    const pastBookings = await prisma.booking.findMany({
      where: {
        status: { in: ['CONFIRMED', 'CHECKED_IN'] },
        endTime: { lt: new Date(now.getTime() - 15 * 60_000) },
      },
      take: 30,
    });
    for (const pb of pastBookings) {
      await prisma.$transaction(async (tx) => {
        const res = await tx.booking.updateMany({
          where: { id: pb.id, status: { in: ['CONFIRMED', 'CHECKED_IN'] } },
          data: { status: 'COMPLETED', completedAt: now },
        });
        if (res.count === 0) return;
        const otherActive = await tx.booking.count({
          where: {
            slotId: pb.slotId,
            id: { not: pb.id },
            status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
            startTime: { lte: new Date(now.getTime() + 2 * 3_600_000) },
            endTime: { gt: now },
          },
        });
        if (otherActive === 0) {
          await tx.parkingSlot.updateMany({
            where: { id: pb.slotId, status: { in: ['OCCUPIED', 'RESERVED'] } },
            data: { status: 'AVAILABLE', sensorOccupied: false },
          });
        }
      });
    }

    if (expiredCandidates.length === 0) {
      return { expiredCount: 0 };
    }

    let expiredCount = 0;
    const touchedLots = new Set<string>();

    for (const candidate of expiredCandidates) {
      const result = await prisma.$transaction(async (tx) => {
        // Atomic conditional update guarantees idempotency across multiple workers
        const updated = await tx.booking.updateMany({
          where: { id: candidate.id, status: 'PENDING', expiresAt: { lte: now } },
          data: { status: 'EXPIRED' },
        });
        if (updated.count === 0) return false;

        await tx.payment.updateMany({
          where: { bookingId: candidate.id, status: 'PENDING' },
          data: { status: 'FAILED' },
        });

        const otherActive = await tx.booking.count({
          where: {
            slotId: candidate.slotId,
            id: { not: candidate.id },
            status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
            startTime: { lte: new Date(now.getTime() + 2 * 3_600_000) },
            endTime: { gt: now },
          },
        });

        if (otherActive === 0) {
          await tx.parkingSlot.updateMany({
            where: { id: candidate.slotId, status: 'RESERVED' },
            data: { status: 'AVAILABLE', sensorOccupied: false },
          });
        }
        return true;
      });

      if (!result) continue;
      expiredCount++;
      touchedLots.add(candidate.lotId);

      emitSlotStatus({
        lotId: candidate.lotId,
        slotId: candidate.slotId,
        slotCode: candidate.slot.slotCode,
        status: 'AVAILABLE',
        sensorOccupied: false,
        lastSensorAt: now.toISOString(),
      });
      emitBookingUpdate(candidate.userId, {
        bookingId: candidate.id,
        lotId: candidate.lotId,
        status: 'EXPIRED',
      });
      await createNotification({
        userId: candidate.userId,
        type: 'BOOKING_EXPIRED',
        title: 'Pending Hold Expired',
        message: `Your hold for slot ${candidate.slot.slotCode} at ${candidate.lot.name} expired and was released.`,
        metadata: { bookingId: candidate.id, lotId: candidate.lotId },
      }).catch(() => undefined);

      await notifyWaitlistForLot(candidate.lotId, candidate.lot.name).catch(() => undefined);
    }

    for (const lotId of touchedLots) {
      await invalidateLotCaches(lotId);
      await broadcastLotAvailability(lotId);
    }

    if (expiredCount > 0) {
      logger.info({ expiredCount }, 'Expired pending reservations processed');
    }

    return { expiredCount };
  } catch (err) {
    logger.error({ err }, 'Expiry worker failed');
    return { expiredCount: 0 };
  } finally {
    isRunning = false;
  }
}

export function startExpiryWorker() {
  if (expiryTimer) return;
  expiryTimer = setInterval(() => {
    void processExpiredBookings();
  }, env.EXPIRY_WORKER_INTERVAL_MS);
  expiryTimer.unref?.();
  logger.info({ intervalMs: env.EXPIRY_WORKER_INTERVAL_MS }, 'Expiry background worker started');
}

export function stopExpiryWorker() {
  if (expiryTimer) {
    clearInterval(expiryTimer);
    expiryTimer = null;
  }
}
