import crypto from 'node:crypto';
import {
  calculateParkingPrice,
  type BookingDTO,
  type BookingStatus,
  type PaymentStatus,
  type SlotType,
  type VehicleType,
} from '@parkx/shared';
import { Prisma } from '@prisma/client';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { generateBookingCode, generateQrToken } from '../utils/crypto.js';
import { invalidateLotCaches } from './cacheService.js';
import { createNotification } from './notificationService.js';
import { broadcastLotAvailability } from './parkingService.js';
import { emitBookingUpdate, emitSlotStatus } from '../sockets/index.js';
import { notifyWaitlistForLot } from './waitlistService.js';

const bookingInclude = {
  lot: {
    select: { name: true, address: true, area: true, city: true, latitude: true, longitude: true },
  },
  slot: {
    select: { slotCode: true, floor: true, slotType: true },
  },
  payment: true,
  user: {
    select: { name: true, email: true },
  },
} satisfies Prisma.BookingInclude;

type BookingWithRelations = Prisma.BookingGetPayload<{ include: typeof bookingInclude }>;

export function toBookingDTO(b: BookingWithRelations, includeUser = false): BookingDTO {
  return {
    id: b.id,
    bookingCode: b.bookingCode,
    userId: b.userId,
    ...(includeUser ? { userName: b.user.name, userEmail: b.user.email } : {}),
    lotId: b.lotId,
    lotName: b.lot.name,
    lotAddress: b.lot.address,
    lotArea: b.lot.area,
    lotCity: b.lot.city,
    lotLat: b.lot.latitude,
    lotLng: b.lot.longitude,
    slotId: b.slotId,
    slotCode: b.slot.slotCode,
    slotFloor: b.slot.floor,
    slotType: b.slot.slotType as SlotType,
    vehiclePlate: b.vehiclePlate,
    vehicleType: b.vehicleType as VehicleType,
    startTime: b.startTime.toISOString(),
    endTime: b.endTime.toISOString(),
    status: b.status as BookingStatus,
    baseAmount: Number(b.baseAmount),
    serviceFee: Number(b.serviceFee),
    gstAmount: Number(b.gstAmount),
    totalAmount: Number(b.totalAmount),
    demandMultiplier: Number(b.demandMultiplier),
    couponCode: b.couponCode,
    discountAmount: Number(b.discountAmount),
    overstayFee: Number(b.overstayFee),
    extendedMinutes: b.extendedMinutes,
    qrToken: b.qrToken,
    checkedInAt: b.checkedInAt ? b.checkedInAt.toISOString() : null,
    completedAt: b.completedAt ? b.completedAt.toISOString() : null,
    expiresAt: b.expiresAt ? b.expiresAt.toISOString() : null,
    cancelledAt: b.cancelledAt ? b.cancelledAt.toISOString() : null,
    notes: b.notes,
    payment: b.payment
      ? {
          id: b.payment.id,
          bookingId: b.payment.bookingId,
          amount: Number(b.payment.amount),
          currency: b.payment.currency,
          status: b.payment.status as PaymentStatus,
          method: b.payment.method,
          transactionRef: b.payment.transactionRef,
          paidAt: b.payment.paidAt ? b.payment.paidAt.toISOString() : null,
        }
      : null,
    createdAt: b.createdAt.toISOString(),
  };
}

export async function previewBookingPrice(input: {
  lotId: string;
  slotId: string;
  startTime: Date;
  endTime: Date;
}) {
  const [lot, slot, totalSlots, unavailableSlots] = await Promise.all([
    prisma.parkingLot.findUnique({ where: { id: input.lotId } }),
    prisma.parkingSlot.findUnique({ where: { id: input.slotId } }),
    prisma.parkingSlot.count({ where: { lotId: input.lotId } }),
    prisma.parkingSlot.count({
      where: { lotId: input.lotId, status: { in: ['OCCUPIED', 'RESERVED'] } },
    }),
  ]);
  if (!lot) throw AppError.notFound('Parking lot not found');
  if (!slot || slot.lotId !== lot.id) throw AppError.notFound('Slot not found in this parking lot');

  const occupancyRatio = totalSlots > 0 ? unavailableSlots / totalSlots : 0.4;
  return calculateParkingPrice({
    baseHourlyRate: Number(lot.hourlyRate),
    slotMultiplier: Number(slot.priceMultiplier),
    startTime: input.startTime,
    endTime: input.endTime,
    occupancyRatio,
    dailyMaxRate: lot.dailyMaxRate ? Number(lot.dailyMaxRate) : null,
  });
}

/**
 * CRITICAL: Double-booking prevention using:
 * 1. PostgreSQL row-level lock (SELECT ... FOR UPDATE on parking_slots) inside a transaction
 * 2. Overlap verification query against active bookings
 * 3. DB-level GiST exclusion constraint (`bookings_no_overlapping_active_slot`) as the absolute last line of defense
 */
export async function listActiveCoupons() {
  const rows = await prisma.coupon.findMany({
    where: {
      isActive: true,
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
    },
    orderBy: { createdAt: 'asc' },
  });
  return rows
    .filter((c) => c.usedCount < c.usageLimit)
    .map((c) => ({
      id: c.id,
      code: c.code,
      description: c.description,
      discountType: c.discountType,
      discountValue: Number(c.discountValue),
      maxDiscount: c.maxDiscount ? Number(c.maxDiscount) : null,
      minAmount: Number(c.minAmount),
    }));
}

export async function validateCoupon(code: string, subtotal: number) {
  const normalized = code.trim().toUpperCase();
  const coupon = await prisma.coupon.findUnique({ where: { code: normalized } });
  if (!coupon || !coupon.isActive) {
    throw AppError.badRequest('Invalid promo code');
  }
  if (coupon.expiresAt && coupon.expiresAt < new Date()) {
    throw AppError.badRequest('This promo code has expired');
  }
  if (coupon.usedCount >= coupon.usageLimit) {
    throw AppError.badRequest('This promo code has reached its usage limit');
  }
  if (subtotal < Number(coupon.minAmount)) {
    throw AppError.badRequest(`Minimum booking subtotal of ₹${Number(coupon.minAmount)} required for ${normalized}`);
  }

  let discount =
    coupon.discountType === 'FLAT'
      ? Number(coupon.discountValue)
      : (subtotal * Number(coupon.discountValue)) / 100;
  if (coupon.maxDiscount) {
    discount = Math.min(discount, Number(coupon.maxDiscount));
  }
  discount = Math.min(discount, subtotal);
  discount = Math.round(discount * 100) / 100;

  return { code: coupon.code, description: coupon.description, discountAmount: discount };
}

export async function createBooking(
  userId: string,
  input: {
    lotId: string;
    slotId: string;
    startTime: string;
    endTime: string;
    vehiclePlate: string;
    vehicleType: VehicleType;
    confirmImmediately?: boolean;
    couponCode?: string;
    notes?: string;
  },
  idempotencyKey?: string,
): Promise<BookingDTO> {
  // Idempotency replay protection against duplicate clicks/network retries
  if (idempotencyKey && idempotencyKey.length >= 8) {
    const existing = await prisma.booking.findUnique({
      where: { idempotencyKey: idempotencyKey.slice(0, 80) },
      include: bookingInclude,
    });
    if (existing && existing.userId === userId) {
      return toBookingDTO(existing);
    }
  }

  const startTime = new Date(input.startTime);
  const endTime = new Date(input.endTime);

  if (endTime <= startTime) {
    throw AppError.badRequest('End time must be after start time');
  }

  // Allow 5-minute clock skew for "book now"
  if (startTime.getTime() < Date.now() - 5 * 60_000) {
    throw AppError.badRequest('Start time cannot be in the past');
  }

  const confirmNow = input.confirmImmediately ?? false;
  const now = new Date();
  const expiresAt = confirmNow
    ? null
    : new Date(now.getTime() + env.PENDING_BOOKING_TTL_MINUTES * 60_000);

  let createdBooking: BookingWithRelations;

  try {
    createdBooking = await prisma.$transaction(
      async (tx) => {
        // Lock the target slot row to serialize concurrent attempts cleanly
        const lockedSlots = await tx.$queryRaw<
          Array<{ id: string; lot_id: string; status: string; price_multiplier: Prisma.Decimal; slot_code: string }>
        >`
          SELECT id, lot_id, status, price_multiplier, slot_code
          FROM parking_slots
          WHERE id = ${input.slotId}::uuid
          FOR UPDATE
        `;

        const lockedSlot = lockedSlots[0];
        if (!lockedSlot || lockedSlot.lot_id !== input.lotId) {
          throw AppError.notFound('Parking slot not found in this lot');
        }

        if (lockedSlot.status === 'MAINTENANCE') {
          throw AppError.conflict('This slot is currently under maintenance', 'SLOT_MAINTENANCE');
        }

        const lot = await tx.parkingLot.findUnique({ where: { id: input.lotId } });
        if (!lot || !lot.isActive) {
          throw AppError.notFound('Parking lot is unavailable');
        }

        // Check overlapping active bookings inside the lock
        const overlap = await tx.booking.findFirst({
          where: {
            slotId: input.slotId,
            status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
            startTime: { lt: endTime },
            endTime: { gt: startTime },
          },
          select: { id: true },
        });

        if (overlap) {
          throw AppError.conflict(
            'This slot is already reserved for the selected time window. Please choose another slot or time.',
            'SLOT_ALREADY_BOOKED',
          );
        }

        const [totalSlots, busySlots] = await Promise.all([
          tx.parkingSlot.count({ where: { lotId: input.lotId } }),
          tx.parkingSlot.count({
            where: { lotId: input.lotId, status: { in: ['OCCUPIED', 'RESERVED'] } },
          }),
        ]);

        const price = calculateParkingPrice({
          baseHourlyRate: Number(lot.hourlyRate),
          slotMultiplier: Number(lockedSlot.price_multiplier),
          startTime,
          endTime,
          occupancyRatio: totalSlots > 0 ? busySlots / totalSlots : 0.4,
          dailyMaxRate: lot.dailyMaxRate ? Number(lot.dailyMaxRate) : null,
        });

        // Optional server-side promo coupon validation + atomic usage increment
        let appliedCouponCode: string | null = null;
        let discountAmount = 0;
        if (input.couponCode && input.couponCode.trim().length > 0) {
          const check = await validateCoupon(input.couponCode, price.subtotal);
          const inc = await tx.coupon.updateMany({
            where: { code: check.code, isActive: true },
            data: { usedCount: { increment: 1 } },
          });
          if (inc.count > 0) {
            appliedCouponCode = check.code;
            discountAmount = check.discountAmount;
          }
        }

        const discountedSub = Math.max(0, price.subtotal - discountAmount);
        const serviceFee = Math.round(discountedSub * 0.05 * 100) / 100;
        const gstAmount = Math.round((discountedSub + serviceFee) * 0.18 * 100) / 100;
        const totalAmount = Math.round((discountedSub + serviceFee + gstAmount) * 100) / 100;

        const booking = await tx.booking.create({
          data: {
            bookingCode: generateBookingCode(),
            userId,
            lotId: input.lotId,
            slotId: input.slotId,
            vehiclePlate: input.vehiclePlate.toUpperCase(),
            vehicleType: input.vehicleType,
            startTime,
            endTime,
            status: confirmNow ? 'CONFIRMED' : 'PENDING',
            baseAmount: discountedSub,
            serviceFee,
            gstAmount,
            totalAmount,
            demandMultiplier: price.demandMultiplier,
            couponCode: appliedCouponCode,
            discountAmount,
            idempotencyKey: idempotencyKey && idempotencyKey.length >= 8 ? idempotencyKey.slice(0, 80) : null,
            qrToken: generateQrToken(),
            expiresAt,
            notes: input.notes || null,
            payment: {
              create: {
                amount: totalAmount,
                currency: 'INR',
                status: confirmNow ? 'PAID' : 'PENDING',
                method: confirmNow ? 'SIMULATED_UPI' : 'PENDING_SELECTION',
                transactionRef: `TXN-${crypto.randomBytes(6).toString('hex').toUpperCase()}`,
                paidAt: confirmNow ? now : null,
              },
            },
          },
          include: bookingInclude,
        });

        // Mark slot as RESERVED if booking starts within the next 2 hours
        if (startTime.getTime() <= now.getTime() + 2 * 3_600_000 && lockedSlot.status === 'AVAILABLE') {
          await tx.parkingSlot.update({
            where: { id: input.slotId },
            data: { status: 'RESERVED' },
          });
        }

        return booking;
      },
      { timeout: 10_000 },
    );
  } catch (err) {
    // Map PostgreSQL exclusion violation (23P01) explicitly if concurrent race hit DB constraint
    const msg = err instanceof Error ? err.message : '';
    const pgCode = (err as { code?: string; meta?: { code?: string } })?.code ??
      (err as { meta?: { code?: string } })?.meta?.code;
    if (pgCode === '23P01' || msg.includes('23P01') || msg.includes('bookings_no_overlapping_active_slot')) {
      throw AppError.conflict(
        'This slot is already reserved for the selected time window. Please choose another slot or time.',
        'SLOT_ALREADY_BOOKED',
      );
    }
    throw err;
  }

  await invalidateLotCaches(createdBooking.lotId);
  await broadcastLotAvailability(createdBooking.lotId);
  emitSlotStatus({
    lotId: createdBooking.lotId,
    slotId: createdBooking.slotId,
    slotCode: createdBooking.slot.slotCode,
    status: 'RESERVED',
    sensorOccupied: false,
    lastSensorAt: now.toISOString(),
  });
  emitBookingUpdate(userId, {
    bookingId: createdBooking.id,
    lotId: createdBooking.lotId,
    status: createdBooking.status,
  });

  if (confirmNow) {
    await createNotification({
      userId,
      type: 'BOOKING_CONFIRMED',
      title: 'Reservation Confirmed',
      message: `Slot ${createdBooking.slot.slotCode} at ${createdBooking.lot.name} (${createdBooking.bookingCode}) is confirmed.`,
      metadata: { bookingId: createdBooking.id, lotId: createdBooking.lotId },
    });
  }

  return toBookingDTO(createdBooking);
}

export async function confirmPendingBooking(
  userId: string,
  bookingId: string,
  method: 'SANDBOX_UPI' | 'SANDBOX_CARD' | 'PAY_AT_GATE' = 'PAY_AT_GATE',
): Promise<BookingDTO> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });
  if (!booking) throw AppError.notFound('Booking not found');
  if (booking.userId !== userId) throw AppError.forbidden();
  if (booking.status !== 'PENDING') {
    throw AppError.conflict(`Cannot confirm a booking with status ${booking.status}`);
  }
  if (booking.expiresAt && booking.expiresAt < new Date()) {
    throw AppError.conflict('This pending reservation has expired', 'BOOKING_EXPIRED');
  }

  const now = new Date();
  const isPaidSandbox = method === 'SANDBOX_UPI' || method === 'SANDBOX_CARD';
  const updated = await prisma.booking.update({
    where: { id: bookingId },
    data: {
      status: 'CONFIRMED',
      expiresAt: null,
      payment: {
        update: {
          method,
          status: isPaidSandbox ? 'PAID' : 'PENDING',
          paidAt: isPaidSandbox ? now : null,
        },
      },
    },
    include: bookingInclude,
  });

  await invalidateLotCaches(updated.lotId);
  await createNotification({
    userId,
    type: 'BOOKING_CONFIRMED',
    title: isPaidSandbox ? 'Booking Confirmed (Sandbox Paid)' : 'Booking Confirmed — Pay at Gate',
    message: isPaidSandbox
      ? `Slot ${updated.slot.slotCode} at ${updated.lot.name} is confirmed via ${method === 'SANDBOX_UPI' ? 'Demo UPI' : 'Demo Card'}. No real money was charged.`
      : `Slot ${updated.slot.slotCode} at ${updated.lot.name} is confirmed. Payment (${updated.totalAmount.toString()} INR) is due at the gate.`,
    metadata: { bookingId: updated.id, lotId: updated.lotId },
  });
  emitBookingUpdate(userId, { bookingId: updated.id, lotId: updated.lotId, status: updated.status });
  return toBookingDTO(updated);
}

export async function cancelBooking(userId: string, isAdmin: boolean, bookingId: string): Promise<BookingDTO> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });
  if (!booking) throw AppError.notFound('Booking not found');
  if (!isAdmin && booking.userId !== userId) throw AppError.forbidden();
  if (['CANCELLED', 'EXPIRED', 'COMPLETED'].includes(booking.status)) {
    throw AppError.conflict(`Cannot cancel booking in ${booking.status} state`);
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const b = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: 'CANCELLED',
        cancelledAt: now,
        expiresAt: null,
        payment: booking.payment
          ? {
              update: {
                status: booking.payment.status === 'PAID' ? 'REFUNDED' : 'FAILED',
              },
            }
          : undefined,
      },
      include: bookingInclude,
    });

    // Release slot if no other active current booking occupies it
    const otherActive = await tx.booking.count({
      where: {
        slotId: booking.slotId,
        id: { not: bookingId },
        status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
        startTime: { lte: new Date(now.getTime() + 2 * 3_600_000) },
        endTime: { gt: now },
      },
    });
    if (otherActive === 0) {
      await tx.parkingSlot.updateMany({
        where: { id: booking.slotId, status: { in: ['RESERVED', 'OCCUPIED'] } },
        data: { status: 'AVAILABLE', sensorOccupied: false },
      });
    }
    return b;
  });

  await invalidateLotCaches(updated.lotId);
  await broadcastLotAvailability(updated.lotId);
  emitSlotStatus({
    lotId: updated.lotId,
    slotId: updated.slotId,
    slotCode: updated.slot.slotCode,
    status: 'AVAILABLE',
    sensorOccupied: false,
    lastSensorAt: now.toISOString(),
  });
  emitBookingUpdate(updated.userId, { bookingId: updated.id, lotId: updated.lotId, status: updated.status });

  await createNotification({
    userId: updated.userId,
    type: 'BOOKING_CANCELLED',
    title: 'Booking Cancelled',
    message: `Your reservation ${updated.bookingCode} at ${updated.lot.name} was cancelled and the simulated payment was refunded.`,
    metadata: { bookingId: updated.id, lotId: updated.lotId },
  });

  // Notify anyone waiting on this lot's waitlist
  await notifyWaitlistForLot(updated.lotId, updated.lot.name).catch(() => undefined);

  return toBookingDTO(updated);
}

export async function checkInByQr(userId: string, isAdmin: boolean, qrToken: string): Promise<BookingDTO> {
  const booking = await prisma.booking.findUnique({
    where: { qrToken },
    include: bookingInclude,
  });
  if (!booking) throw AppError.notFound('Invalid QR pass');
  if (!isAdmin && booking.userId !== userId) throw AppError.forbidden();
  if (booking.status === 'CHECKED_IN') {
    return toBookingDTO(booking);
  }
  if (booking.status !== 'CONFIRMED') {
    throw AppError.conflict(`Cannot check in booking with status ${booking.status}`);
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const b = await tx.booking.update({
      where: { id: booking.id },
      data: { status: 'CHECKED_IN', checkedInAt: now },
      include: bookingInclude,
    });
    await tx.parkingSlot.update({
      where: { id: booking.slotId },
      data: { status: 'OCCUPIED', sensorOccupied: true, lastSensorAt: now },
    });
    return b;
  });

  await invalidateLotCaches(updated.lotId);
  await broadcastLotAvailability(updated.lotId);
  emitSlotStatus({
    lotId: updated.lotId,
    slotId: updated.slotId,
    slotCode: updated.slot.slotCode,
    status: 'OCCUPIED',
    sensorOccupied: true,
    lastSensorAt: now.toISOString(),
  });
  await createNotification({
    userId: updated.userId,
    type: 'CHECKIN_SUCCESS',
    title: 'QR Check-In Successful',
    message: `Welcome to ${updated.lot.name}! Bay ${updated.slot.slotCode} is now active.`,
    metadata: { bookingId: updated.id },
  });

  return toBookingDTO(updated);
}

export async function getUserBookings(userId: string): Promise<BookingDTO[]> {
  const rows = await prisma.booking.findMany({
    where: { userId },
    include: bookingInclude,
    orderBy: { createdAt: 'desc' },
  });
  return rows.map((r) => toBookingDTO(r));
}

export async function getBookingById(userId: string, isAdmin: boolean, bookingId: string): Promise<BookingDTO> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: bookingInclude,
  });
  if (!booking) throw AppError.notFound('Booking not found');
  if (!isAdmin && booking.userId !== userId) throw AppError.forbidden();
  return toBookingDTO(booking, isAdmin);
}

export async function checkOutBooking(userId: string, isAdmin: boolean, bookingId: string): Promise<BookingDTO> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { ...bookingInclude, lot: true, slot: true },
  });
  if (!booking) throw AppError.notFound('Booking not found');
  if (!isAdmin && booking.userId !== userId) throw AppError.forbidden();
  if (!['CHECKED_IN', 'CONFIRMED'].includes(booking.status)) {
    throw AppError.conflict(`Cannot check out a booking with status ${booking.status}`);
  }

  const now = new Date();
  let overstayFee = 0;
  if (now > booking.endTime) {
    const overstayMinutes = Math.ceil((now.getTime() - booking.endTime.getTime()) / 60_000);
    const overstayBlocks = Math.ceil(overstayMinutes / 30);
    overstayFee = Math.round(overstayBlocks * (Number(booking.lot.hourlyRate) / 2) * 1.25 * 100) / 100;
  }

  const updated = await prisma.$transaction(async (tx) => {
    const b = await tx.booking.update({
      where: { id: bookingId },
      data: {
        status: 'COMPLETED',
        completedAt: now,
        overstayFee,
        totalAmount: Math.round((Number(booking.totalAmount) + overstayFee) * 100) / 100,
      },
      include: bookingInclude,
    });
    await tx.parkingSlot.updateMany({
      where: { id: booking.slotId, status: { in: ['OCCUPIED', 'RESERVED'] } },
      data: { status: 'AVAILABLE', sensorOccupied: false, lastSensorAt: now },
    });
    return b;
  });

  await invalidateLotCaches(updated.lotId);
  await broadcastLotAvailability(updated.lotId);
  emitSlotStatus({
    lotId: updated.lotId,
    slotId: updated.slotId,
    slotCode: updated.slot.slotCode,
    status: 'AVAILABLE',
    sensorOccupied: false,
    lastSensorAt: now.toISOString(),
  });
  await createNotification({
    userId: updated.userId,
    type: 'SYSTEM',
    title: 'Checked Out & Bay Released',
    message:
      overstayFee > 0
        ? `Thanks for parking at ${updated.lot.name}. Overstay fee: ₹${overstayFee}. Bay ${updated.slot.slotCode} is now free.`
        : `Thanks for parking at ${updated.lot.name}! Bay ${updated.slot.slotCode} has been released.`,
    metadata: { bookingId: updated.id },
  });
  await notifyWaitlistForLot(updated.lotId, updated.lot.name).catch(() => undefined);
  return toBookingDTO(updated);
}

export async function extendBooking(
  userId: string,
  isAdmin: boolean,
  bookingId: string,
  minutes: number,
): Promise<BookingDTO> {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: { ...bookingInclude, lot: true, slot: true },
  });
  if (!booking) throw AppError.notFound('Booking not found');
  if (!isAdmin && booking.userId !== userId) throw AppError.forbidden();
  if (!['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(booking.status)) {
    throw AppError.conflict(`Cannot extend a booking in ${booking.status} state`);
  }

  const nextEnd = new Date(booking.endTime.getTime() + minutes * 60_000);
  const extraHours = minutes / 60;
  const extraBase = Math.round(Number(booking.lot.hourlyRate) * Number(booking.slot.priceMultiplier) * Number(booking.demandMultiplier) * extraHours * 100) / 100;
  const extraFee = Math.round(extraBase * 0.05 * 100) / 100;
  const extraGst = Math.round((extraBase + extraFee) * 0.18 * 100) / 100;
  const extraTotal = Math.round((extraBase + extraFee + extraGst) * 100) / 100;

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const conflict = await tx.booking.findFirst({
        where: {
          slotId: booking.slotId,
          id: { not: booking.id },
          status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
          startTime: { lt: nextEnd },
          endTime: { gt: booking.endTime },
        },
      });
      if (conflict) {
        throw AppError.conflict('Cannot extend — another driver has reserved this bay right after you.', 'EXTENSION_CONFLICT');
      }

      return tx.booking.update({
        where: { id: booking.id },
        data: {
          endTime: nextEnd,
          extendedMinutes: { increment: minutes },
          baseAmount: Math.round((Number(booking.baseAmount) + extraBase) * 100) / 100,
          serviceFee: Math.round((Number(booking.serviceFee) + extraFee) * 100) / 100,
          gstAmount: Math.round((Number(booking.gstAmount) + extraGst) * 100) / 100,
          totalAmount: Math.round((Number(booking.totalAmount) + extraTotal) * 100) / 100,
        },
        include: bookingInclude,
      });
    });

    await invalidateLotCaches(updated.lotId);
    emitBookingUpdate(updated.userId, { bookingId: updated.id, lotId: updated.lotId, status: updated.status });
    return toBookingDTO(updated);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    if (msg.includes('23P01') || msg.includes('bookings_no_overlapping_active_slot')) {
      throw AppError.conflict('Cannot extend — another driver has reserved this bay right after you.', 'EXTENSION_CONFLICT');
    }
    throw err;
  }
}

export async function listAllBookings(query: {
  status?: BookingStatus;
  lotId?: string;
  ownerId?: string;
  page: number;
  limit: number;
}) {
  const where: Prisma.BookingWhereInput = {};
  if (query.status) where.status = query.status;
  if (query.lotId) where.lotId = query.lotId;
  if (query.ownerId) where.lot = { ownerId: query.ownerId };

  const [total, rows] = await Promise.all([
    prisma.booking.count({ where }),
    prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: { createdAt: 'desc' },
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
  ]);

  return {
    items: rows.map((r) => toBookingDTO(r, true)),
    page: query.page,
    limit: query.limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / query.limit)),
  };
}
