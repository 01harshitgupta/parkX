import { prisma } from '../config/prisma.js';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { invalidateLotCaches } from '../services/cacheService.js';
import { broadcastLotAvailability } from '../services/parkingService.js';
import { emitSlotStatus } from '../sockets/index.js';

let iotTimer: NodeJS.Timeout | null = null;
let ticking = false;

/**
 * Simulated IoT Ultrasonic/Magnetic Bay Sensor Feed.
 * Periodically toggles a random AVAILABLE/OCCUPIED slot that has no active booking,
 * publishing real-time Socket.IO events to demonstrate live bay availability.
 */
export async function runIotSimulationTick(): Promise<void> {
  if (ticking) return;
  ticking = true;

  try {
    const now = new Date();
    const candidates = await prisma.parkingSlot.findMany({
      where: {
        status: { in: ['AVAILABLE', 'OCCUPIED'] },
        lot: { isActive: true, isSimulated: true },
        bookings: {
          none: {
            status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
            startTime: { lte: new Date(now.getTime() + 2 * 3_600_000) },
            endTime: { gt: now },
          },
        },
      },
      take: 40,
      orderBy: { lastSensorAt: 'asc' },
    });

    if (candidates.length === 0) return;

    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    const nextOccupied = chosen.status === 'AVAILABLE';
    const nextStatus = nextOccupied ? 'OCCUPIED' : 'AVAILABLE';

    await prisma.parkingSlot.update({
      where: { id: chosen.id },
      data: {
        status: nextStatus,
        sensorOccupied: nextOccupied,
        lastSensorAt: now,
      },
    });

    emitSlotStatus({
      lotId: chosen.lotId,
      slotId: chosen.id,
      slotCode: chosen.slotCode,
      status: nextStatus,
      sensorOccupied: nextOccupied,
      lastSensorAt: now.toISOString(),
    });
    await broadcastLotAvailability(chosen.lotId);
    await invalidateLotCaches(chosen.lotId);
  } catch (err) {
    logger.debug({ err }, 'IoT simulator tick skipped');
  } finally {
    ticking = false;
  }
}

export function startIotSimulator() {
  if (iotTimer) return;
  iotTimer = setInterval(() => {
    void runIotSimulationTick();
  }, env.IOT_SIMULATOR_INTERVAL_MS);
  iotTimer.unref?.();
  logger.info({ intervalMs: env.IOT_SIMULATOR_INTERVAL_MS }, 'Simulated IoT sensor worker started');
}

export function stopIotSimulator() {
  if (iotTimer) {
    clearInterval(iotTimer);
    iotTimer = null;
  }
}
