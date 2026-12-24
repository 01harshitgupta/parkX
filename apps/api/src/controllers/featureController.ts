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

export async function adminOverview(_req: Request, res: Response) {
  const overview = await getAdminOverview();
  res.json({ success: true, data: overview });
}

export async function adminBookings(req: Request, res: Response) {
  const q = req.query as unknown as { status?: BookingStatus; lotId?: string; page: number; limit: number };
  const result = await listAllBookings(q);
  res.json({ success: true, data: result });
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
