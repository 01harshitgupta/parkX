import {
  computeSmartScore,
  getDemandMultiplier,
  roundMoney,
  type PaginatedResponse,
  type ParkingLotDetailDTO,
  type ParkingLotDTO,
  type ParkingSlotDTO,
  type PublicStatsDTO,
  type SlotStatus,
  type SlotType,
} from '@parkx/shared';
import type { Prisma } from '@prisma/client';
import { prisma, isPostgisEnabled } from '../config/prisma.js';
import { AppError } from '../utils/AppError.js';
import { boundingBox, haversineDistanceKm, slugify } from '../utils/geo.js';
import { cacheGet, cacheKeys, cacheSet, invalidateLotCaches } from './cacheService.js';
import { emitLotAvailability, emitSlotStatus } from '../sockets/index.js';

export interface SearchParams {
  q?: string;
  city?: string;
  lat?: number;
  lng?: number;
  radiusKm: number;
  minPrice?: number;
  maxPrice?: number;
  availableOnly: boolean;
  facility?: string;
  facilities?: string;
  evOnly: boolean;
  minRating?: number;
  sortBy: 'recommended' | 'distance' | 'price_asc' | 'price_desc' | 'rating' | 'availability';
  page: number;
  limit: number;
}

export function mapSlot(slot: {
  id: string;
  lotId: string;
  slotCode: string;
  floor: string;
  slotType: string;
  priceMultiplier: Prisma.Decimal | number;
  status: string;
  sensorId: string | null;
  sensorOccupied: boolean;
  lastSensorAt: Date | null;
}, isAvailableForWindow?: boolean): ParkingSlotDTO {
  return {
    id: slot.id,
    lotId: slot.lotId,
    slotCode: slot.slotCode,
    floor: slot.floor,
    slotType: slot.slotType as SlotType,
    priceMultiplier: Number(slot.priceMultiplier),
    status: slot.status as SlotStatus,
    sensorId: slot.sensorId,
    sensorOccupied: slot.sensorOccupied,
    lastSensorAt: slot.lastSensorAt ? slot.lastSensorAt.toISOString() : null,
    ...(isAvailableForWindow !== undefined ? { isAvailableForWindow } : {}),
  };
}

function summarizeSlots(slots: Array<{ status: string }>) {
  const totalSlots = slots.length;
  let availableSlots = 0;
  let occupiedSlots = 0;
  let reservedSlots = 0;
  for (const s of slots) {
    if (s.status === 'AVAILABLE') availableSlots++;
    else if (s.status === 'OCCUPIED') occupiedSlots++;
    else if (s.status === 'RESERVED') reservedSlots++;
  }
  return { totalSlots, availableSlots, occupiedSlots, reservedSlots };
}

export async function getPublicStats(): Promise<PublicStatsDTO> {
  const cached = await cacheGet<PublicStatsDTO>(cacheKeys.publicStats);
  if (cached) return cached;

  const [totalLocations, slotGroups, totalBookings, activeBookings, agg, cityGroups] = await Promise.all([
    prisma.parkingLot.count({ where: { isActive: true } }),
    prisma.parkingSlot.groupBy({ by: ['status'], _count: { _all: true } }),
    prisma.booking.count(),
    prisma.booking.count({ where: { status: { in: ['CONFIRMED', 'CHECKED_IN'] } } }),
    prisma.parkingLot.aggregate({
      where: { isActive: true },
      _avg: { hourlyRate: true, ratingAvg: true },
    }),
    prisma.parkingLot.groupBy({ by: ['city'], where: { isActive: true } }),
  ]);

  let totalSlots = 0;
  let availableSlots = 0;
  for (const g of slotGroups) {
    totalSlots += g._count._all;
    if (g.status === 'AVAILABLE') availableSlots = g._count._all;
  }

  const stats: PublicStatsDTO = {
    totalLocations,
    totalSlots,
    availableSlots,
    totalBookings,
    activeBookings,
    avgHourlyRate: agg._avg.hourlyRate ? Math.round(Number(agg._avg.hourlyRate)) : 0,
    avgRating: agg._avg.ratingAvg ? Math.round(agg._avg.ratingAvg * 10) / 10 : 0,
    cityCount: cityGroups.length,
    city: 'India',
  };

  await cacheSet(cacheKeys.publicStats, stats, 60);
  return stats;
}

export async function getCities() {
  const cacheKey = `${cacheKeys.lotListPrefix}cities`;
  const cached = await cacheGet<Array<{ city: string; lotCount: number; avgRate: number; lat: number; lng: number }>>(cacheKey);
  if (cached) return cached;

  const rows = await prisma.parkingLot.groupBy({
    by: ['city'],
    where: { isActive: true },
    _count: { _all: true },
    _avg: { hourlyRate: true, latitude: true, longitude: true },
    orderBy: { _count: { city: 'desc' } },
  });

  const cities = rows.map((r) => ({
    city: r.city,
    lotCount: r._count._all,
    avgRate: r._avg.hourlyRate ? Math.round(Number(r._avg.hourlyRate)) : 0,
    lat: r._avg.latitude ?? 26.9124,
    lng: r._avg.longitude ?? 75.7873,
  }));

  await cacheSet(cacheKey, cities, 120);
  return cities;
}

export async function searchParkingLots(
  params: SearchParams,
  userPrefs?: { preferredMaxPrice?: number | null; preferredFacilities?: string[] },
  includeInactive = false,
  ownerIdFilter?: string,
): Promise<PaginatedResponse<ParkingLotDTO>> {
  const cacheKey =
    !userPrefs && !includeInactive && !ownerIdFilter
      ? `${cacheKeys.searchPrefix}${JSON.stringify(params)}`
      : null;

  if (cacheKey) {
    const cached = await cacheGet<PaginatedResponse<ParkingLotDTO>>(cacheKey);
    if (cached) return cached;
  }

  const hasCoords = params.lat !== undefined && params.lng !== undefined;
  let postgisDistances: Map<string, number> | null = null;

  // Use PostGIS spatial query (ST_DWithin + ST_Distance on GiST index) when available
  if (hasCoords && isPostgisEnabled()) {
    const radiusMeters = params.radiusKm * 1000;
    const rows = await prisma.$queryRaw<Array<{ id: string; distance_m: number }>>`
      SELECT id,
             ST_Distance(
               location_geog,
               ST_SetSRID(ST_MakePoint(${params.lng!}, ${params.lat!}), 4326)::geography
             ) AS distance_m
      FROM parking_lots
      WHERE (${includeInactive} OR is_active = true)
        AND ST_DWithin(
          location_geog,
          ST_SetSRID(ST_MakePoint(${params.lng!}, ${params.lat!}), 4326)::geography,
          ${radiusMeters}
        )
    `;
    postgisDistances = new Map(rows.map((r) => [r.id, Math.round((r.distance_m / 1000) * 100) / 100]));
  }

  const where: Prisma.ParkingLotWhereInput = {};
  if (!includeInactive) where.isActive = true;
  if (ownerIdFilter) where.ownerId = ownerIdFilter;

  if (params.city) {
    where.city = { equals: params.city, mode: 'insensitive' };
  }

  if (params.q) {
    where.OR = [
      { name: { contains: params.q, mode: 'insensitive' } },
      { area: { contains: params.q, mode: 'insensitive' } },
      { address: { contains: params.q, mode: 'insensitive' } },
      { city: { contains: params.q, mode: 'insensitive' } },
    ];
  }

  if (params.minPrice !== undefined || params.maxPrice !== undefined) {
    where.hourlyRate = {
      ...(params.minPrice !== undefined ? { gte: params.minPrice } : {}),
      ...(params.maxPrice !== undefined ? { lte: params.maxPrice } : {}),
    };
  }

  if (params.minRating !== undefined) {
    where.ratingAvg = { gte: params.minRating };
  }

  const requiredFacilities: string[] = [];
  if (params.facility) requiredFacilities.push(params.facility);
  if (params.facilities) {
    requiredFacilities.push(...params.facilities.split(',').map((s) => s.trim()).filter(Boolean));
  }
  if (params.evOnly && !requiredFacilities.includes('EV Charging')) {
    requiredFacilities.push('EV Charging');
  }
  if (requiredFacilities.length > 0) {
    where.facilities = { hasEvery: requiredFacilities };
  }

  if (hasCoords) {
    if (postgisDistances) {
      where.id = { in: Array.from(postgisDistances.keys()) };
    } else {
      // Composite B-tree index pre-filter via bounding box
      const box = boundingBox(params.lat!, params.lng!, params.radiusKm);
      where.latitude = { gte: box.minLat, lte: box.maxLat };
      where.longitude = { gte: box.minLng, lte: box.maxLng };
    }
  }

  // Fast DB-side slot status aggregation (avoids loading thousands of slot rows into Node)
  const rawLots = await prisma.parkingLot.findMany({
    where,
    select: {
      id: true,
      name: true,
      slug: true,
      description: true,
      address: true,
      city: true,
      area: true,
      latitude: true,
      longitude: true,
      hourlyRate: true,
      dailyMaxRate: true,
      openTime: true,
      closeTime: true,
      is24Hours: true,
      isActive: true,
      isSimulated: true,
      facilities: true,
      imageUrl: true,
      images: true,
      ratingAvg: true,
      ratingCount: true,
    },
  });

  const lotIds = rawLots.map((l) => l.id);
  const slotCountsByLot = new Map<string, { totalSlots: number; availableSlots: number; occupiedSlots: number; reservedSlots: number }>();

  if (lotIds.length > 0) {
    const grouped = await prisma.parkingSlot.groupBy({
      by: ['lotId', 'status'],
      where: { lotId: { in: lotIds } },
      _count: { _all: true },
    });
    for (const g of grouped) {
      const cur = slotCountsByLot.get(g.lotId) ?? {
        totalSlots: 0,
        availableSlots: 0,
        occupiedSlots: 0,
        reservedSlots: 0,
      };
      cur.totalSlots += g._count._all;
      if (g.status === 'AVAILABLE') cur.availableSlots = g._count._all;
      else if (g.status === 'OCCUPIED') cur.occupiedSlots = g._count._all;
      else if (g.status === 'RESERVED') cur.reservedSlots = g._count._all;
      slotCountsByLot.set(g.lotId, cur);
    }
  }

  const currentHour = new Date().getHours();
  const maxPriceInSet = Math.max(
    80,
    ...rawLots.map((l) => Number(l.hourlyRate)),
  );

  let mapped: ParkingLotDTO[] = rawLots.map((lot) => {
    const counts = slotCountsByLot.get(lot.id) ?? {
      totalSlots: 0,
      availableSlots: 0,
      occupiedSlots: 0,
      reservedSlots: 0,
    };
    const hourlyRate = Number(lot.hourlyRate);
    let distanceKm: number | null = null;
    if (hasCoords) {
      distanceKm =
        postgisDistances?.get(lot.id) ??
        haversineDistanceKm(params.lat!, params.lng!, lot.latitude, lot.longitude);
    }

    const occupancyRatio = counts.totalSlots > 0 ? 1 - counts.availableSlots / counts.totalSlots : 0.5;
    const { multiplier, label } = getDemandMultiplier(occupancyRatio, currentHour);
    const dynamicHourlyRate = roundMoney(hourlyRate * multiplier);

    const recommendation = computeSmartScore({
      distanceKm,
      hourlyRate,
      availableSlots: counts.availableSlots,
      totalSlots: counts.totalSlots,
      ratingAvg: lot.ratingAvg,
      facilities: lot.facilities,
      preferredMaxPrice: userPrefs?.preferredMaxPrice,
      preferredFacilities: userPrefs?.preferredFacilities,
      maxDistanceKm: params.radiusKm,
      maxPriceInSet,
    });

    return {
      id: lot.id,
      name: lot.name,
      slug: lot.slug,
      description: lot.description,
      address: lot.address,
      city: lot.city,
      area: lot.area,
      latitude: lot.latitude,
      longitude: lot.longitude,
      hourlyRate,
      dailyMaxRate: lot.dailyMaxRate ? Number(lot.dailyMaxRate) : null,
      openTime: lot.openTime,
      closeTime: lot.closeTime,
      is24Hours: lot.is24Hours,
      isActive: lot.isActive,
      isSimulated: lot.isSimulated,
      facilities: lot.facilities,
      imageUrl: lot.imageUrl,
      images: lot.images,
      ...counts,
      ratingAvg: lot.ratingAvg,
      ratingCount: lot.ratingCount,
      distanceKm,
      dynamicHourlyRate,
      demandLabel: label,
      recommendation,
    };
  });

  // Exact radius trim for Haversine fallback
  if (hasCoords && !postgisDistances) {
    mapped = mapped.filter((l) => l.distanceKm !== null && l.distanceKm <= params.radiusKm);
  }

  if (params.availableOnly) {
    mapped = mapped.filter((l) => l.availableSlots > 0);
  }

  // Sort
  mapped.sort((a, b) => {
    switch (params.sortBy) {
      case 'distance':
        return (a.distanceKm ?? 9999) - (b.distanceKm ?? 9999);
      case 'price_asc':
        return a.hourlyRate - b.hourlyRate;
      case 'price_desc':
        return b.hourlyRate - a.hourlyRate;
      case 'rating':
        return b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount;
      case 'availability':
        return b.availableSlots - a.availableSlots;
      case 'recommended':
      default:
        return (b.recommendation?.score ?? 0) - (a.recommendation?.score ?? 0);
    }
  });

  const total = mapped.length;
  const totalPages = Math.max(1, Math.ceil(total / params.limit));
  const start = (params.page - 1) * params.limit;
  const items = mapped.slice(start, start + params.limit);

  const response: PaginatedResponse<ParkingLotDTO> = {
    items,
    page: params.page,
    limit: params.limit,
    total,
    totalPages,
  };

  if (cacheKey) {
    await cacheSet(cacheKey, response, 30);
  }

  return response;
}

export async function getParkingLotById(
  id: string,
  windowStart?: Date,
  windowEnd?: Date,
  userLat?: number,
  userLng?: number,
): Promise<ParkingLotDetailDTO> {
  const lot = await prisma.parkingLot.findUnique({
    where: { id },
    include: {
      slots: { orderBy: [{ floor: 'asc' }, { slotCode: 'asc' }] },
      reviews: {
        include: { user: { select: { name: true } } },
        orderBy: { createdAt: 'desc' },
        take: 30,
      },
    },
  });

  if (!lot) throw AppError.notFound('Parking lot not found');

  // If a booking time window is requested, check overlapping active bookings in one query (no N+1)
  let blockedSlotIds = new Set<string>();
  if (windowStart && windowEnd && windowEnd > windowStart) {
    const conflicts = await prisma.booking.findMany({
      where: {
        lotId: lot.id,
        status: { in: ['PENDING', 'CONFIRMED', 'CHECKED_IN'] },
        startTime: { lt: windowEnd },
        endTime: { gt: windowStart },
      },
      select: { slotId: true },
    });
    blockedSlotIds = new Set(conflicts.map((c) => c.slotId));
  }

  const counts = summarizeSlots(lot.slots);
  const hourlyRate = Number(lot.hourlyRate);
  const occupancyRatio = counts.totalSlots > 0 ? 1 - counts.availableSlots / counts.totalSlots : 0.5;
  const { multiplier, label } = getDemandMultiplier(occupancyRatio, new Date().getHours());

  const distanceKm =
    userLat !== undefined && userLng !== undefined
      ? haversineDistanceKm(userLat, userLng, lot.latitude, lot.longitude)
      : null;

  return {
    id: lot.id,
    name: lot.name,
    slug: lot.slug,
    description: lot.description,
    address: lot.address,
    city: lot.city,
    area: lot.area,
    latitude: lot.latitude,
    longitude: lot.longitude,
    hourlyRate,
    dailyMaxRate: lot.dailyMaxRate ? Number(lot.dailyMaxRate) : null,
    openTime: lot.openTime,
    closeTime: lot.closeTime,
    is24Hours: lot.is24Hours,
    isActive: lot.isActive,
    isSimulated: lot.isSimulated,
    facilities: lot.facilities,
    imageUrl: lot.imageUrl,
    images: lot.images,
    ...counts,
    ratingAvg: lot.ratingAvg,
    ratingCount: lot.ratingCount,
    distanceKm,
    dynamicHourlyRate: roundMoney(hourlyRate * multiplier),
    demandLabel: label,
    slots: lot.slots.map((s) =>
      mapSlot(
        s,
        windowStart && windowEnd
          ? s.status !== 'MAINTENANCE' && !blockedSlotIds.has(s.id)
          : undefined,
      ),
    ),
    reviews: lot.reviews.map((r) => ({
      id: r.id,
      lotId: r.lotId,
      userId: r.userId,
      userName: r.user.name,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt.toISOString(),
    })),
  };
}

export async function createParkingLot(input: {
  name: string;
  description: string;
  address: string;
  city?: string;
  area: string;
  latitude: number;
  longitude: number;
  hourlyRate: number;
  dailyMaxRate?: number;
  openTime?: string;
  closeTime?: string;
  is24Hours?: boolean;
  isActive?: boolean;
  facilities?: string[];
  imageUrl?: string;
  images?: string[];
  slotCount?: number;
  evSlotCount?: number;
  ownerId?: string;
}) {
  const baseSlug = slugify(`${input.name}-${input.area}`);
  const uniqueSlug = `${baseSlug}-${Math.random().toString(36).slice(2, 6)}`;
  const slotCount = input.slotCount ?? 12;
  const evSlotCount = Math.min(input.evSlotCount ?? 2, slotCount);

  const lot = await prisma.$transaction(async (tx) => {
    const created = await tx.parkingLot.create({
      data: {
        name: input.name,
        slug: uniqueSlug,
        description: input.description,
        address: input.address,
        city: input.city ?? 'Jaipur',
        area: input.area,
        latitude: input.latitude,
        longitude: input.longitude,
        hourlyRate: input.hourlyRate,
        dailyMaxRate: input.dailyMaxRate ?? input.hourlyRate * 7,
        openTime: input.openTime ?? '00:00',
        closeTime: input.closeTime ?? '23:59',
        is24Hours: input.is24Hours ?? true,
        isActive: input.isActive ?? true,
        isSimulated: false,
        ownerId: input.ownerId ?? null,
        facilities: input.facilities ?? [],
        imageUrl: input.imageUrl || 'https://images.unsplash.com/photo-1506521781263-d8422e82f27a?auto=format&fit=crop&w=1000&q=80',
        images: input.images ?? [],
      },
    });

    const slotsData = Array.from({ length: slotCount }, (_, idx) => {
      const floor = idx < Math.ceil(slotCount / 2) ? 'G' : 'B1';
      const prefix = floor === 'G' ? 'A' : 'B';
      const code = `${prefix}${String((idx % Math.ceil(slotCount / 2)) + 1).padStart(2, '0')}`;
      const isEv = idx < evSlotCount;
      return {
        lotId: created.id,
        slotCode: code,
        floor,
        slotType: isEv ? ('EV' as const) : ('STANDARD' as const),
        priceMultiplier: isEv ? 1.25 : 1.0,
        status: 'AVAILABLE' as const,
        sensorId: `IOT-${created.id.slice(0, 6).toUpperCase()}-${code}`,
      };
    });

    await tx.parkingSlot.createMany({ data: slotsData });
    return created;
  });

  await invalidateLotCaches(lot.id);
  return getParkingLotById(lot.id);
}

export async function updateParkingLot(id: string, input: Record<string, unknown>, ownerScope?: string) {
  const existing = await prisma.parkingLot.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound('Parking lot not found');
  if (ownerScope && existing.ownerId !== ownerScope) {
    throw AppError.forbidden('You can only edit parking lots you own');
  }

  await prisma.parkingLot.update({
    where: { id },
    data: {
      ...(input.name !== undefined ? { name: input.name as string } : {}),
      ...(input.description !== undefined ? { description: input.description as string } : {}),
      ...(input.address !== undefined ? { address: input.address as string } : {}),
      ...(input.city !== undefined ? { city: input.city as string } : {}),
      ...(input.area !== undefined ? { area: input.area as string } : {}),
      ...(input.latitude !== undefined ? { latitude: input.latitude as number } : {}),
      ...(input.longitude !== undefined ? { longitude: input.longitude as number } : {}),
      ...(input.hourlyRate !== undefined ? { hourlyRate: input.hourlyRate as number } : {}),
      ...(input.dailyMaxRate !== undefined ? { dailyMaxRate: input.dailyMaxRate as number | null } : {}),
      ...(input.openTime !== undefined ? { openTime: input.openTime as string } : {}),
      ...(input.closeTime !== undefined ? { closeTime: input.closeTime as string } : {}),
      ...(input.is24Hours !== undefined ? { is24Hours: input.is24Hours as boolean } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive as boolean } : {}),
      ...(input.facilities !== undefined ? { facilities: input.facilities as string[] } : {}),
      ...(input.imageUrl !== undefined ? { imageUrl: (input.imageUrl as string) || null } : {}),
      ...(input.images !== undefined ? { images: input.images as string[] } : {}),
    },
  });

  await invalidateLotCaches(id);
  return getParkingLotById(id);
}

export async function deleteParkingLot(id: string, ownerScope?: string) {
  const existing = await prisma.parkingLot.findUnique({ where: { id } });
  if (!existing) throw AppError.notFound('Parking lot not found');
  if (ownerScope && existing.ownerId !== ownerScope) {
    throw AppError.forbidden('You can only delete parking lots you own');
  }

  await prisma.parkingLot.delete({ where: { id } });
  await invalidateLotCaches(id);
}

export async function broadcastLotAvailability(lotId: string) {
  const slots = await prisma.parkingSlot.findMany({
    where: { lotId },
    select: { status: true },
  });
  const counts = summarizeSlots(slots);
  emitLotAvailability({ lotId, ...counts });
  return counts;
}

export async function createSlot(
  lotId: string,
  input: {
    slotCode: string;
    floor?: string;
    slotType?: SlotType;
    priceMultiplier?: number;
    status?: SlotStatus;
    sensorId?: string;
  },
) {
  const lot = await prisma.parkingLot.findUnique({ where: { id: lotId } });
  if (!lot) throw AppError.notFound('Parking lot not found');

  const slot = await prisma.parkingSlot.create({
    data: {
      lotId,
      slotCode: input.slotCode.toUpperCase(),
      floor: input.floor ?? 'G',
      slotType: input.slotType ?? 'STANDARD',
      priceMultiplier: input.priceMultiplier ?? 1.0,
      status: input.status ?? 'AVAILABLE',
      sensorId: input.sensorId || `IOT-${lotId.slice(0, 6).toUpperCase()}-${input.slotCode.toUpperCase()}`,
    },
  });

  await invalidateLotCaches(lotId);
  await broadcastLotAvailability(lotId);
  return mapSlot(slot);
}

export async function updateSlot(
  slotId: string,
  input: {
    slotCode?: string;
    floor?: string;
    slotType?: SlotType;
    priceMultiplier?: number;
    status?: SlotStatus;
    sensorId?: string;
    sensorOccupied?: boolean;
  },
) {
  const existing = await prisma.parkingSlot.findUnique({ where: { id: slotId } });
  if (!existing) throw AppError.notFound('Slot not found');

  const now = new Date();
  const slot = await prisma.parkingSlot.update({
    where: { id: slotId },
    data: {
      ...(input.slotCode !== undefined ? { slotCode: input.slotCode.toUpperCase() } : {}),
      ...(input.floor !== undefined ? { floor: input.floor } : {}),
      ...(input.slotType !== undefined ? { slotType: input.slotType } : {}),
      ...(input.priceMultiplier !== undefined ? { priceMultiplier: input.priceMultiplier } : {}),
      ...(input.status !== undefined ? { status: input.status } : {}),
      ...(input.sensorId !== undefined ? { sensorId: input.sensorId } : {}),
      ...(input.sensorOccupied !== undefined ? { sensorOccupied: input.sensorOccupied, lastSensorAt: now } : {}),
    },
  });

  await invalidateLotCaches(slot.lotId);
  emitSlotStatus({
    lotId: slot.lotId,
    slotId: slot.id,
    slotCode: slot.slotCode,
    status: slot.status,
    sensorOccupied: slot.sensorOccupied,
    lastSensorAt: (slot.lastSensorAt ?? now).toISOString(),
  });
  await broadcastLotAvailability(slot.lotId);
  return mapSlot(slot);
}

export async function deleteSlot(slotId: string) {
  const existing = await prisma.parkingSlot.findUnique({ where: { id: slotId } });
  if (!existing) throw AppError.notFound('Slot not found');
  await prisma.parkingSlot.delete({ where: { id: slotId } });
  await invalidateLotCaches(existing.lotId);
  await broadcastLotAvailability(existing.lotId);
}

export async function geocodeLandmark(query: string): Promise<Array<{ displayName: string; lat: number; lng: number }>> {
  const cleaned = query.trim();
  if (cleaned.length < 3) return [];
  const cacheKey = `parkx:geo:${cleaned.toLowerCase()}`;
  const cached = await cacheGet<Array<{ displayName: string; lat: number; lng: number }>>(cacheKey);
  if (cached) return cached;

  try {
    const url = `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=in&q=${encodeURIComponent(cleaned)}`;
    const res = await fetch(url, {
      headers: { 'User-Agent': 'ParkX-SmartParking-Demo/1.0 (https://github.com/01harshitgupta/parkX)' },
      signal: AbortSignal.timeout(3500),
    });
    if (!res.ok) return [];
    const data = (await res.json()) as Array<{ display_name: string; lat: string; lon: string }>;
    const mapped = data.map((item) => ({
      displayName: item.display_name,
      lat: Number(item.lat),
      lng: Number(item.lon),
    }));
    await cacheSet(cacheKey, mapped, 3600);
    return mapped;
  } catch {
    return [];
  }
}

export async function getPopularAreas(city?: string) {
  const rows = await prisma.parkingLot.groupBy({
    by: ['area', 'city'],
    where: {
      isActive: true,
      ...(city ? { city: { equals: city, mode: 'insensitive' as const } } : {}),
    },
    _count: { _all: true },
    _avg: { hourlyRate: true, latitude: true, longitude: true },
    orderBy: { _count: { area: 'desc' } },
    take: 8,
  });
  return rows.map((r) => ({
    area: r.area,
    city: r.city,
    lotCount: r._count._all,
    avgRate: r._avg.hourlyRate ? Math.round(Number(r._avg.hourlyRate)) : 0,
    lat: r._avg.latitude ?? 26.9124,
    lng: r._avg.longitude ?? 75.7873,
  }));
}
