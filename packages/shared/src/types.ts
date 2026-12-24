import type {
  BookingStatus,
  NotificationType,
  PaymentStatus,
  SlotStatus,
  SlotType,
  UserRole,
  VehicleType,
  WaitlistStatus,
} from './enums.js';
import type { PriceBreakdown } from './pricing.js';
import type { RecommendationBreakdown } from './scoring.js';

export interface UserDTO {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  phone: string | null;
  vehiclePlate: string | null;
  vehicleType: VehicleType;
  preferredMaxPrice: number | null;
  preferredFacilities: string[];
  notifyEmail: boolean;
  notifyWaitlist: boolean;
  createdAt: string;
}

export interface ParkingSlotDTO {
  id: string;
  lotId: string;
  slotCode: string;
  floor: string;
  slotType: SlotType;
  priceMultiplier: number;
  status: SlotStatus;
  sensorId: string | null;
  sensorOccupied: boolean;
  lastSensorAt: string | null;
  isAvailableForWindow?: boolean;
}

export interface ParkingLotDTO {
  id: string;
  name: string;
  slug: string;
  description: string;
  address: string;
  city: string;
  area: string;
  latitude: number;
  longitude: number;
  hourlyRate: number;
  dailyMaxRate: number | null;
  openTime: string;
  closeTime: string;
  is24Hours: boolean;
  isActive: boolean;
  isSimulated: boolean;
  facilities: string[];
  imageUrl: string | null;
  images: string[];
  totalSlots: number;
  availableSlots: number;
  occupiedSlots: number;
  reservedSlots: number;
  ratingAvg: number;
  ratingCount: number;
  distanceKm: number | null;
  dynamicHourlyRate: number;
  demandLabel: PriceBreakdown['demandLabel'];
  recommendation?: RecommendationBreakdown;
}

export interface ParkingLotDetailDTO extends ParkingLotDTO {
  slots: ParkingSlotDTO[];
  reviews: ReviewDTO[];
}

export interface ReviewDTO {
  id: string;
  lotId: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  createdAt: string;
}

export interface PaymentDTO {
  id: string;
  bookingId: string;
  amount: number;
  currency: string;
  status: PaymentStatus;
  method: string;
  transactionRef: string;
  paidAt: string | null;
}

export interface BookingDTO {
  id: string;
  bookingCode: string;
  userId: string;
  userName?: string;
  userEmail?: string;
  lotId: string;
  lotName: string;
  lotAddress: string;
  lotArea: string;
  lotCity: string;
  lotLat: number;
  lotLng: number;
  slotId: string;
  slotCode: string;
  slotFloor: string;
  slotType: SlotType;
  vehiclePlate: string;
  vehicleType: VehicleType;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  baseAmount: number;
  serviceFee: number;
  gstAmount: number;
  totalAmount: number;
  demandMultiplier: number;
  couponCode: string | null;
  discountAmount: number;
  overstayFee: number;
  extendedMinutes: number;
  qrToken: string;
  checkedInAt: string | null;
  completedAt: string | null;
  expiresAt: string | null;
  cancelledAt: string | null;
  notes: string | null;
  payment: PaymentDTO | null;
  createdAt: string;
}

export interface NotificationDTO {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  isRead: boolean;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export interface WaitlistEntryDTO {
  id: string;
  lotId: string;
  lotName: string;
  lotArea: string;
  desiredStart: string;
  desiredEnd: string;
  vehicleType: VehicleType;
  status: WaitlistStatus;
  notifiedAt: string | null;
  createdAt: string;
}

export interface CouponDTO {
  id: string;
  code: string;
  description: string;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number;
  maxDiscount: number | null;
  minAmount: number;
}

export interface GeocodeResultDTO {
  displayName: string;
  lat: number;
  lng: number;
}

export interface CitySummaryDTO {
  city: string;
  lotCount: number;
  avgRate: number;
  lat: number;
  lng: number;
}

export interface PublicStatsDTO {
  totalLocations: number;
  totalSlots: number;
  availableSlots: number;
  totalBookings: number;
  activeBookings: number;
  avgHourlyRate: number;
  avgRating: number;
  cityCount: number;
  city: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface AdminOverviewDTO {
  totals: {
    locations: number;
    activeLocations: number;
    slots: number;
    availableSlots: number;
    occupiedSlots: number;
    reservedSlots: number;
    maintenanceSlots: number;
    activeReservations: number;
    totalBookings: number;
    cancelledBookings: number;
    expiredBookings: number;
    totalUsers: number;
    simulatedRevenue: number;
    occupancyRate: number;
  };
  revenueByDay: Array<{ date: string; revenue: number; bookings: number }>;
  occupancyByArea: Array<{ area: string; occupancyRate: number; totalSlots: number; availableSlots: number }>;
  bookingsByStatus: Array<{ status: BookingStatus; count: number }>;
  peakHours: Array<{ hour: string; bookings: number }>;
  recentBookings: BookingDTO[];
  postgisEnabled: boolean;
  redisConnected: boolean;
}
