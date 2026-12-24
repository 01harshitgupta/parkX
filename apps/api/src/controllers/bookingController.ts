import type { Request, Response } from 'express';
import * as bookingService from '../services/bookingService.js';
import { AppError } from '../utils/AppError.js';

export async function previewPrice(req: Request, res: Response) {
  const { lotId, slotId, startTime, endTime } = req.query as Record<string, string>;
  if (!lotId || !slotId || !startTime || !endTime) {
    throw AppError.badRequest('lotId, slotId, startTime, and endTime are required');
  }
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) {
    throw AppError.badRequest('Invalid start or end time');
  }
  const breakdown = await bookingService.previewBookingPrice({ lotId, slotId, startTime: start, endTime: end });
  res.json({ success: true, data: breakdown });
}

export async function create(req: Request, res: Response) {
  const booking = await bookingService.createBooking(req.user!.id, req.body);
  res.status(201).json({ success: true, data: booking });
}

export async function confirm(req: Request, res: Response) {
  const method = (req.body?.method as 'SANDBOX_UPI' | 'SANDBOX_CARD' | 'PAY_AT_GATE') ?? 'PAY_AT_GATE';
  const booking = await bookingService.confirmPendingBooking(req.user!.id, String(req.params.id), method);
  res.json({ success: true, data: booking });
}

export async function cancel(req: Request, res: Response) {
  const booking = await bookingService.cancelBooking(
    req.user!.id,
    req.user!.role === 'ADMIN',
    String(req.params.id),
  );
  res.json({ success: true, data: booking });
}

export async function checkIn(req: Request, res: Response) {
  const booking = await bookingService.checkInByQr(
    req.user!.id,
    req.user!.role === 'ADMIN',
    req.body.qrToken,
  );
  res.json({ success: true, data: booking });
}

export async function myBookings(req: Request, res: Response) {
  const items = await bookingService.getUserBookings(req.user!.id);
  res.json({ success: true, data: items });
}

export async function getById(req: Request, res: Response) {
  const booking = await bookingService.getBookingById(
    req.user!.id,
    req.user!.role === 'ADMIN',
    String(req.params.id),
  );
  res.json({ success: true, data: booking });
}
