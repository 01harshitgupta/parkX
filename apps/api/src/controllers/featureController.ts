import type { Request, Response } from 'express';
import { getAdminOverview } from '../services/adminService.js';
import { listAllBookings } from '../services/bookingService.js';
import { upsertReview } from '../services/reviewService.js';
import * as notificationService from '../services/notificationService.js';
import * as waitlistService from '../services/waitlistService.js';
import { isPostgisEnabled, prisma } from '../config/prisma.js';
import { isRedisConnected } from '../config/redis.js';
import { processExpiredBookings } from '../workers/expiryWorker.js';
import type { BookingStatus } from '@parkx/shared';

export async function health(_req: Request, res: Response) {
  let dbOk = false;
  try {
    await prisma.$queryRaw`SELECT 1`;
    dbOk = true;
  } catch {
    dbOk = false;
  }
  res.status(dbOk ? 200 : 503).json({
    success: dbOk,
    data: {
      status: dbOk ? 'ok' : 'degraded',
      service: 'parkx-api',
      database: dbOk ? 'connected' : 'disconnected',
      postgis: isPostgisEnabled(),
      redis: isRedisConnected() ? 'connected' : 'fallback',
      timestamp: new Date().toISOString(),
    },
  });
}

export async function adminOverview(req: Request, res: Response) {
  const ownerId = req.user?.role === 'OWNER' ? req.user.id : undefined;
  const overview = await getAdminOverview(ownerId);
  res.json({ success: true, data: overview });
}

export async function adminBookings(req: Request, res: Response) {
  const q = req.query as unknown as { status?: BookingStatus; lotId?: string; page: number; limit: number };
  const ownerId = req.user?.role === 'OWNER' ? req.user.id : undefined;
  const result = await listAllBookings({ ...q, ownerId });
  res.json({ success: true, data: result });
}

export async function exportBookingsCsv(req: Request, res: Response) {
  const ownerId = req.user?.role === 'OWNER' ? req.user.id : undefined;
  const rows = await prisma.booking.findMany({
    where: ownerId ? { lot: { ownerId } } : {},
    include: {
      lot: { select: { name: true, city: true, area: true } },
      slot: { select: { slotCode: true } },
      user: { select: { name: true, email: true } },
      payment: { select: { status: true, method: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 500,
  });

  const csvCell = (val: unknown) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const header = ['BookingCode', 'Status', 'Driver', 'Email', 'Lot', 'City', 'Slot', 'StartTime', 'EndTime', 'Coupon', 'DiscountINR', 'OverstayINR', 'TotalINR', 'PaymentStatus', 'PaymentMethod'];
  const lines = [
    header.join(','),
    ...rows.map((r) =>
      [
        r.bookingCode,
        r.status,
        r.user.name,
        r.user.email,
        r.lot.name,
        r.lot.city,
        r.slot.slotCode,
        r.startTime.toISOString(),
        r.endTime.toISOString(),
        r.couponCode ?? '',
        Number(r.discountAmount),
        Number(r.overstayFee),
        Number(r.totalAmount),
        r.payment?.status ?? 'PENDING',
        r.payment?.method ?? '',
      ]
        .map(csvCell)
        .join(','),
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="parkx-bookings-report.csv"');
  res.send(lines.join('\n'));
}

export async function listFavorites(req: Request, res: Response) {
  const favs = await prisma.favoriteLot.findMany({
    where: { userId: req.user!.id },
    include: {
      lot: {
        include: { slots: { select: { status: true } } },
      },
    },
    orderBy: { createdAt: 'desc' },
  });
  res.json({
    success: true,
    data: favs.map((f) => ({
      id: f.lot.id,
      name: f.lot.name,
      city: f.lot.city,
      area: f.lot.area,
      address: f.lot.address,
      hourlyRate: Number(f.lot.hourlyRate),
      ratingAvg: f.lot.ratingAvg,
      imageUrl: f.lot.imageUrl,
      totalSlots: f.lot.slots.length,
      availableSlots: f.lot.slots.filter((s) => s.status === 'AVAILABLE').length,
      createdAt: f.createdAt.toISOString(),
    })),
  });
}

export async function addFavorite(req: Request, res: Response) {
  const lotId = String(req.params.lotId);
  await prisma.favoriteLot.upsert({
    where: { userId_lotId: { userId: req.user!.id, lotId } },
    update: {},
    create: { userId: req.user!.id, lotId },
  });
  res.status(201).json({ success: true, data: { favorited: true } });
}

export async function removeFavorite(req: Request, res: Response) {
  const lotId = String(req.params.lotId);
  await prisma.favoriteLot.deleteMany({
    where: { userId: req.user!.id, lotId },
  });
  res.json({ success: true, data: { favorited: false } });
}

export async function runExpiryNow(_req: Request, res: Response) {
  const result = await processExpiredBookings();
  res.json({ success: true, data: result });
}

export async function createOrUpdateReview(req: Request, res: Response) {
  const review = await upsertReview(req.user!.id, req.body);
  res.status(201).json({ success: true, data: review });
}

export async function listNotifications(req: Request, res: Response) {
  const data = await notificationService.listUserNotifications(req.user!.id);
  res.json({ success: true, data });
}

export async function readNotification(req: Request, res: Response) {
  await notificationService.markNotificationRead(req.user!.id, String(req.params.id));
  res.json({ success: true, data: { read: true } });
}

export async function readAllNotifications(req: Request, res: Response) {
  await notificationService.markAllNotificationsRead(req.user!.id);
  res.json({ success: true, data: { readAll: true } });
}

export async function joinWaitlist(req: Request, res: Response) {
  const entry = await waitlistService.joinWaitlist(req.user!.id, req.body);
  res.status(201).json({ success: true, data: entry });
}

export async function myWaitlist(req: Request, res: Response) {
  const items = await waitlistService.getUserWaitlist(req.user!.id);
  res.json({ success: true, data: items });
}

export async function cancelWaitlist(req: Request, res: Response) {
  await waitlistService.cancelWaitlistEntry(req.user!.id, String(req.params.id));
  res.json({ success: true, data: { cancelled: true } });
}
