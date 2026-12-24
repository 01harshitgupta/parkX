import type { WaitlistEntryDTO, VehicleType, WaitlistStatus } from '@parkx/shared';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { createNotification } from './notificationService.js';

export async function joinWaitlist(
  userId: string,
  input: { lotId: string; desiredStart: string; desiredEnd: string; vehicleType: VehicleType },
): Promise<WaitlistEntryDTO> {
  const lot = await prisma.parkingLot.findUnique({ where: { id: input.lotId } });
  if (!lot) throw AppError.notFound('Parking lot not found');

  const entry = await prisma.waitlistEntry.create({
    data: {
      userId,
      lotId: input.lotId,
      desiredStart: new Date(input.desiredStart),
      desiredEnd: new Date(input.desiredEnd),
      vehicleType: input.vehicleType,
      status: 'WAITING',
    },
    include: { lot: { select: { name: true, area: true } } },
  });

  return {
    id: entry.id,
    lotId: entry.lotId,
    lotName: entry.lot.name,
    lotArea: entry.lot.area,
    desiredStart: entry.desiredStart.toISOString(),
    desiredEnd: entry.desiredEnd.toISOString(),
    vehicleType: entry.vehicleType as VehicleType,
    status: entry.status as WaitlistStatus,
    notifiedAt: entry.notifiedAt ? entry.notifiedAt.toISOString() : null,
    createdAt: entry.createdAt.toISOString(),
  };
}

export async function getUserWaitlist(userId: string): Promise<WaitlistEntryDTO[]> {
  const rows = await prisma.waitlistEntry.findMany({
    where: { userId },
    include: { lot: { select: { name: true, area: true } } },
    orderBy: { createdAt: 'desc' },
  });

  return rows.map((entry) => ({
    id: entry.id,
    lotId: entry.lotId,
    lotName: entry.lot.name,
    lotArea: entry.lot.area,
    desiredStart: entry.desiredStart.toISOString(),
    desiredEnd: entry.desiredEnd.toISOString(),
    vehicleType: entry.vehicleType as VehicleType,
    status: entry.status as WaitlistStatus,
    notifiedAt: entry.notifiedAt ? entry.notifiedAt.toISOString() : null,
    createdAt: entry.createdAt.toISOString(),
  }));
}

export async function cancelWaitlistEntry(userId: string, id: string): Promise<void> {
  const entry = await prisma.waitlistEntry.findUnique({ where: { id } });
  if (!entry) throw AppError.notFound('Waitlist entry not found');
  if (entry.userId !== userId) throw AppError.forbidden();
  await prisma.waitlistEntry.update({ where: { id }, data: { status: 'CANCELLED' } });
}

export async function notifyWaitlistForLot(lotId: string, lotName: string): Promise<number> {
  const waiting = await prisma.waitlistEntry.findMany({
    where: { lotId, status: 'WAITING' },
    orderBy: { createdAt: 'asc' },
    take: 3,
  });

  if (waiting.length === 0) return 0;
  const now = new Date();

  for (const w of waiting) {
    await prisma.waitlistEntry.update({
      where: { id: w.id },
      data: { status: 'NOTIFIED', notifiedAt: now },
    });
    await createNotification({
      userId: w.userId,
      type: 'WAITLIST_AVAILABLE',
      title: 'Spot Opened on Your Waitlist!',
      message: `A parking slot just became available at ${lotName}. Reserve it before it fills up!`,
      metadata: { lotId, waitlistId: w.id },
    });
  }
  return waiting.length;
}
