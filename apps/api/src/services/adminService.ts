import { roundMoney, type AdminOverviewDTO, type BookingStatus } from '@parkx/shared';
import { isPostgisEnabled, prisma } from '../config/prisma.js';
import { isRedisConnected } from '../config/redis.js';
import { cacheGet, cacheKeys, cacheSet } from './cacheService.js';
import { toBookingDTO } from './bookingService.js';

export async function getAdminOverview(ownerId?: string): Promise<AdminOverviewDTO> {
  const cacheKey = ownerId ? `${cacheKeys.adminOverview}:${ownerId}` : cacheKeys.adminOverview;
  const cached = await cacheGet<AdminOverviewDTO>(cacheKey);
  if (cached) {
    return { ...cached, postgisEnabled: isPostgisEnabled(), redisConnected: isRedisConnected() };
  }

  const lotFilter = ownerId ? { ownerId } : {};
  const bookingLotFilter = ownerId ? { lot: { ownerId } } : {};

  const [
    locations,
    activeLocations,
    slotGroups,
    bookingGroups,
    totalUsers,
    paidSum,
    lotsWithSlots,
    recentBookingRows,
    last14DaysBookings,
  ] = await Promise.all([
    prisma.parkingLot.count({ where: lotFilter }),
    prisma.parkingLot.count({ where: { ...lotFilter, isActive: true } }),
    prisma.parkingSlot.groupBy({ by: ['status'], where: ownerId ? { lot: { ownerId } } : {}, _count: { _all: true } }),
    prisma.booking.groupBy({ by: ['status'], where: bookingLotFilter, _count: { _all: true } }),
    prisma.user.count(),
    prisma.payment.aggregate({
      where: { status: 'PAID', ...(ownerId ? { booking: { lot: { ownerId } } } : {}) },
      _sum: { amount: true },
    }),
    prisma.parkingLot.findMany({
      where: lotFilter,
      select: {
        area: true,
        slots: { select: { status: true } },
      },
    }),
    prisma.booking.findMany({
      where: bookingLotFilter,
      orderBy: { createdAt: 'desc' },
      take: 8,
      include: {
        lot: { select: { name: true, address: true, area: true, city: true, latitude: true, longitude: true } },
        slot: { select: { slotCode: true, floor: true, slotType: true } },
        payment: true,
        user: { select: { name: true, email: true } },
      },
    }),
    prisma.booking.findMany({
      where: {
        ...bookingLotFilter,
        createdAt: { gte: new Date(Date.now() - 14 * 86_400_000) },
      },
      select: { createdAt: true, startTime: true, totalAmount: true, status: true },
    }),
  ]);

  let availableSlots = 0;
  let occupiedSlots = 0;
  let reservedSlots = 0;
  let maintenanceSlots = 0;
  for (const g of slotGroups) {
    if (g.status === 'AVAILABLE') availableSlots = g._count._all;
    if (g.status === 'OCCUPIED') occupiedSlots = g._count._all;
    if (g.status === 'RESERVED') reservedSlots = g._count._all;
    if (g.status === 'MAINTENANCE') maintenanceSlots = g._count._all;
  }
  const slots = availableSlots + occupiedSlots + reservedSlots + maintenanceSlots;

  const statusMap = new Map<string, number>();
  let totalBookings = 0;
  for (const g of bookingGroups) {
    statusMap.set(g.status, g._count._all);
    totalBookings += g._count._all;
  }

  const activeReservations =
    (statusMap.get('CONFIRMED') ?? 0) +
    (statusMap.get('CHECKED_IN') ?? 0) +
    (statusMap.get('PENDING') ?? 0);

  // Revenue by day (last 14 days)
  const dayBuckets = new Map<string, { revenue: number; bookings: number }>();
  for (let d = 13; d >= 0; d--) {
    const dt = new Date(Date.now() - d * 86_400_000);
    const key = dt.toISOString().slice(0, 10);
    dayBuckets.set(key, { revenue: 0, bookings: 0 });
  }

  const hourBuckets = new Array<number>(24).fill(0);

  for (const b of last14DaysBookings) {
    const key = b.createdAt.toISOString().slice(0, 10);
    const bucket = dayBuckets.get(key);
    if (bucket) {
      bucket.bookings++;
      if (!['CANCELLED', 'EXPIRED'].includes(b.status)) {
        bucket.revenue = roundMoney(bucket.revenue + Number(b.totalAmount));
      }
    }
    const h = b.startTime.getHours();
    hourBuckets[h] = (hourBuckets[h] ?? 0) + 1;
  }

  // Occupancy by area (top 8 areas)
  const areaMap = new Map<string, { total: number; available: number }>();
  for (const lot of lotsWithSlots) {
    const cur = areaMap.get(lot.area) ?? { total: 0, available: 0 };
    for (const s of lot.slots) {
      cur.total++;
      if (s.status === 'AVAILABLE') cur.available++;
    }
    areaMap.set(lot.area, cur);
  }
  const occupancyByArea = Array.from(areaMap.entries())
    .map(([area, v]) => ({
      area,
      totalSlots: v.total,
      availableSlots: v.available,
      occupancyRate: v.total > 0 ? Math.round(((v.total - v.available) / v.total) * 100) : 0,
    }))
    .sort((a, b) => b.totalSlots - a.totalSlots)
    .slice(0, 8);

  const overview: AdminOverviewDTO = {
    totals: {
      locations,
      activeLocations,
      slots,
      availableSlots,
      occupiedSlots,
      reservedSlots,
      maintenanceSlots,
      activeReservations,
      totalBookings,
      cancelledBookings: statusMap.get('CANCELLED') ?? 0,
      expiredBookings: statusMap.get('EXPIRED') ?? 0,
      totalUsers,
      simulatedRevenue: roundMoney(Number(paidSum._sum.amount ?? 0)),
      occupancyRate: slots > 0 ? Math.round(((occupiedSlots + reservedSlots) / slots) * 100) : 0,
    },
    revenueByDay: Array.from(dayBuckets.entries()).map(([date, v]) => ({
      date: date.slice(5), // MM-DD
      revenue: v.revenue,
      bookings: v.bookings,
    })),
    occupancyByArea,
    bookingsByStatus: Array.from(statusMap.entries()).map(([status, count]) => ({
      status: status as BookingStatus,
      count,
    })),
    peakHours: hourBuckets
      .map((bookings, h) => ({
        hour: `${String(h).padStart(2, '0')}:00`,
        bookings,
      }))
      .filter((_, h) => h >= 6 && h <= 22),
    recentBookings: recentBookingRows.map((b) => toBookingDTO(b, true)),
    postgisEnabled: isPostgisEnabled(),
    redisConnected: isRedisConnected(),
  };

  await cacheSet(cacheKey, overview, 20);
  return overview;
}
