export const USER_ROLES = ['USER', 'OWNER', 'ADMIN'] as const;
export type UserRole = (typeof USER_ROLES)[number];

export const VEHICLE_TYPES = ['COMPACT', 'SEDAN', 'SUV', 'EV', 'BIKE'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const SLOT_TYPES = ['STANDARD', 'COMPACT', 'LARGE', 'EV', 'ACCESSIBLE', 'BIKE'] as const;
export type SlotType = (typeof SLOT_TYPES)[number];

export const SLOT_STATUSES = ['AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE'] as const;
export type SlotStatus = (typeof SLOT_STATUSES)[number];

export const BOOKING_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'CHECKED_IN',
  'COMPLETED',
  'CANCELLED',
  'EXPIRED',
] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];

export const PAYMENT_STATUSES = ['PENDING', 'PAID', 'REFUNDED', 'FAILED'] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const WAITLIST_STATUSES = ['WAITING', 'NOTIFIED', 'FULFILLED', 'CANCELLED', 'EXPIRED'] as const;
export type WaitlistStatus = (typeof WAITLIST_STATUSES)[number];

export const NOTIFICATION_TYPES = [
  'BOOKING_CONFIRMED',
  'BOOKING_CANCELLED',
  'BOOKING_EXPIRED',
  'CHECKIN_SUCCESS',
  'WAITLIST_AVAILABLE',
  'SYSTEM',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

export const FACILITY_OPTIONS = [
  'CCTV',
  'EV Charging',
  'Covered',
  '24/7 Security',
  'Valet',
  'Restroom',
  'Wheelchair Accessible',
  'Car Wash',
  'Lighting',
  'Bike Rack',
  'FASTag Entry',
] as const;
export type FacilityOption = (typeof FACILITY_OPTIONS)[number];
