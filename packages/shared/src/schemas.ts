import { z } from 'zod';
import {
  BOOKING_STATUSES,
  SLOT_STATUSES,
  SLOT_TYPES,
  USER_ROLES,
  VEHICLE_TYPES,
} from './enums.js';

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(72, 'Password must be at most 72 characters')
  .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
  .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
  .regex(/[0-9]/, 'Password must contain at least one number');

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: passwordSchema,
  phone: z.string().trim().min(7).max(20).optional().or(z.literal('')),
  vehiclePlate: z.string().trim().min(3).max(20).optional().or(z.literal('')),
  vehicleType: z.enum(VEHICLE_TYPES).optional().default('SEDAN'),
  accountType: z.enum(['USER', 'OWNER']).optional().default('USER'),
});

export const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
  password: z.string().min(1, 'Password is required'),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('Enter a valid email address').toLowerCase(),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'Invalid reset token'),
  password: passwordSchema,
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  vehiclePlate: z.string().trim().max(20).nullable().optional(),
  vehicleType: z.enum(VEHICLE_TYPES).optional(),
  preferredMaxPrice: z.number().min(0).max(5000).nullable().optional(),
  preferredFacilities: z.array(z.string().max(40)).max(12).optional(),
  notifyEmail: z.boolean().optional(),
  notifyWaitlist: z.boolean().optional(),
});

export const parkingSearchSchema = z.object({
  q: z.string().trim().max(120).optional(),
  city: z.string().trim().max(60).optional(),
  lat: z.coerce.number().min(-90).max(90).optional(),
  lng: z.coerce.number().min(-180).max(180).optional(),
  radiusKm: z.coerce.number().min(0.5).max(100).default(15),
  minPrice: z.coerce.number().min(0).optional(),
  maxPrice: z.coerce.number().min(0).optional(),
  availableOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional()
    .default(false),
  facility: z.string().trim().max(40).optional(),
  facilities: z.string().trim().optional(),
  evOnly: z
    .union([z.boolean(), z.enum(['true', 'false'])])
    .transform((v) => v === true || v === 'true')
    .optional()
    .default(false),
  minRating: z.coerce.number().min(0).max(5).optional(),
  sortBy: z.enum(['recommended', 'distance', 'price_asc', 'price_desc', 'rating', 'availability']).default('recommended'),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const createLotSchema = z.object({
  name: z.string().trim().min(3).max(120),
  description: z.string().trim().min(10).max(1200),
  address: z.string().trim().min(5).max(240),
  city: z.string().trim().min(2).max(60).default('Jaipur'),
  area: z.string().trim().min(2).max(80),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  hourlyRate: z.number().min(5).max(5000),
  dailyMaxRate: z.number().min(20).max(50000).optional(),
  openTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format').default('00:00'),
  closeTime: z.string().regex(/^\d{2}:\d{2}$/, 'Use HH:MM format').default('23:59'),
  is24Hours: z.boolean().default(true),
  isActive: z.boolean().default(true),
  facilities: z.array(z.string().max(40)).max(15).default([]),
  imageUrl: z.string().url().optional().or(z.literal('')),
  images: z.array(z.string().url()).max(8).optional().default([]),
  slotCount: z.number().int().min(1).max(200).optional().default(12),
  evSlotCount: z.number().int().min(0).max(50).optional().default(2),
});

export const updateLotSchema = createLotSchema
  .omit({ slotCount: true, evSlotCount: true })
  .partial();

export const createSlotSchema = z.object({
  slotCode: z.string().trim().min(1).max(16),
  floor: z.string().trim().min(1).max(20).default('G'),
  slotType: z.enum(SLOT_TYPES).default('STANDARD'),
  priceMultiplier: z.number().min(0.5).max(5).default(1),
  status: z.enum(SLOT_STATUSES).default('AVAILABLE'),
  sensorId: z.string().trim().max(40).optional(),
});

export const updateSlotSchema = createSlotSchema.partial().extend({
  sensorOccupied: z.boolean().optional(),
});

export const createBookingSchema = z
  .object({
    lotId: z.string().uuid('Invalid parking lot ID'),
    slotId: z.string().uuid('Invalid slot ID'),
    startTime: z.string().datetime({ message: 'Valid ISO startTime is required' }),
    endTime: z.string().datetime({ message: 'Valid ISO endTime is required' }),
    vehiclePlate: z.string().trim().min(3, 'Enter vehicle plate').max(20),
    vehicleType: z.enum(VEHICLE_TYPES).default('SEDAN'),
    confirmImmediately: z.boolean().optional().default(false),
    couponCode: z.string().trim().max(24).optional().or(z.literal('')),
    notes: z.string().trim().max(300).optional(),
  })
  .refine((data) => new Date(data.endTime) > new Date(data.startTime), {
    message: 'End time must be after start time',
    path: ['endTime'],
  })
  .refine(
    (data) => {
      const durationMs = new Date(data.endTime).getTime() - new Date(data.startTime).getTime();
      return durationMs >= 30 * 60 * 1000;
    },
    { message: 'Minimum booking duration is 30 minutes', path: ['endTime'] },
  )
  .refine(
    (data) => {
      const durationMs = new Date(data.endTime).getTime() - new Date(data.startTime).getTime();
      return durationMs <= 72 * 60 * 60 * 1000;
    },
    { message: 'Maximum booking duration is 72 hours', path: ['endTime'] },
  );

export const extendBookingSchema = z.object({
  minutes: z.enum(['30', '60', '120']).or(z.number().int().refine((n) => [30, 60, 120].includes(n), 'Choose 30, 60, or 120 minutes')).transform((v) => Number(v)),
});

export const applyCouponSchema = z.object({
  code: z.string().trim().min(2).max(24),
  subtotal: z.number().min(0),
});

export const confirmBookingSchema = z.object({
  method: z.enum(['SANDBOX_UPI', 'SANDBOX_CARD', 'PAY_AT_GATE']).default('PAY_AT_GATE'),
  upiId: z.string().trim().max(80).optional(),
});

export const qrCheckInSchema = z.object({
  qrToken: z.string().trim().min(8, 'Valid QR token is required').max(128),
});

export const createReviewSchema = z.object({
  lotId: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(5, 'Please write at least 5 characters').max(800),
});

export const joinWaitlistSchema = z.object({
  lotId: z.string().uuid(),
  desiredStart: z.string().datetime(),
  desiredEnd: z.string().datetime(),
  vehicleType: z.enum(VEHICLE_TYPES).default('SEDAN'),
}).refine((d) => new Date(d.desiredEnd) > new Date(d.desiredStart), {
  message: 'Desired end time must be after start time',
  path: ['desiredEnd'],
});

export const adminBookingsQuerySchema = z.object({
  status: z.enum(BOOKING_STATUSES).optional(),
  lotId: z.string().uuid().optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export const roleSchema = z.enum(USER_ROLES);
