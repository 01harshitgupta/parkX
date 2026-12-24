import type { Request, Response } from 'express';
import * as parkingService from '../services/parkingService.js';
import { prisma } from '../config/prisma.js';
import type { SearchParams } from '../services/parkingService.js';

export async function getStats(_req: Request, res: Response) {
  const stats = await parkingService.getPublicStats();
  res.json({ success: true, data: stats });
}

export async function getCities(_req: Request, res: Response) {
  const cities = await parkingService.getCities();
  res.json({ success: true, data: cities });
}

export async function getPopularAreas(req: Request, res: Response) {
  const city = typeof req.query.city === 'string' && req.query.city.trim() ? req.query.city.trim() : undefined;
  const areas = await parkingService.getPopularAreas(city);
  res.json({ success: true, data: areas });
}

export async function searchLots(req: Request, res: Response) {
  const params = req.query as unknown as SearchParams;
  let userPrefs: { preferredMaxPrice?: number | null; preferredFacilities?: string[] } | undefined;

  if (req.user) {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { preferredMaxPrice: true, preferredFacilities: true },
    });
    if (user) {
      userPrefs = {
        preferredMaxPrice: user.preferredMaxPrice ? Number(user.preferredMaxPrice) : null,
        preferredFacilities: user.preferredFacilities ?? [],
      };
    }
  }

  const result = await parkingService.searchParkingLots(params, userPrefs, false);
  res.json({ success: true, data: result });
}

export async function getLotById(req: Request, res: Response) {
  const startStr = req.query.startTime as string | undefined;
  const endStr = req.query.endTime as string | undefined;
  const latStr = req.query.lat as string | undefined;
  const lngStr = req.query.lng as string | undefined;

  const startTime = startStr && !Number.isNaN(Date.parse(startStr)) ? new Date(startStr) : undefined;
  const endTime = endStr && !Number.isNaN(Date.parse(endStr)) ? new Date(endStr) : undefined;
  const lat = latStr ? Number(latStr) : undefined;
  const lng = lngStr ? Number(lngStr) : undefined;

  const lot = await parkingService.getParkingLotById(
    String(req.params.id),
    startTime,
    endTime,
    Number.isFinite(lat) ? lat : undefined,
    Number.isFinite(lng) ? lng : undefined,
  );
  res.json({ success: true, data: lot });
}

export async function geocode(req: Request, res: Response) {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const results = await parkingService.geocodeLandmark(q);
  res.json({ success: true, data: results });
}

export async function adminListLots(req: Request, res: Response) {
  const params = req.query as unknown as SearchParams;
  const ownerFilter = req.user?.role === 'OWNER' ? req.user.id : undefined;
  const result = await parkingService.searchParkingLots(params, undefined, true, ownerFilter);
  res.json({ success: true, data: result });
}

export async function createLot(req: Request, res: Response) {
  const ownerId = req.user?.role === 'OWNER' ? req.user.id : undefined;
  const lot = await parkingService.createParkingLot({ ...req.body, ownerId });
  res.status(201).json({ success: true, data: lot });
}

export async function updateLot(req: Request, res: Response) {
  const ownerScope = req.user?.role === 'OWNER' ? req.user.id : undefined;
  const lot = await parkingService.updateParkingLot(String(req.params.id), req.body, ownerScope);
  res.json({ success: true, data: lot });
}

export async function deleteLot(req: Request, res: Response) {
  const ownerScope = req.user?.role === 'OWNER' ? req.user.id : undefined;
  await parkingService.deleteParkingLot(String(req.params.id), ownerScope);
  res.json({ success: true, data: { deleted: true } });
}

export async function createSlot(req: Request, res: Response) {
  const slot = await parkingService.createSlot(String(req.params.lotId), req.body);
  res.status(201).json({ success: true, data: slot });
}

export async function updateSlot(req: Request, res: Response) {
  const slot = await parkingService.updateSlot(String(req.params.slotId), req.body);
  res.json({ success: true, data: slot });
}

export async function deleteSlot(req: Request, res: Response) {
  await parkingService.deleteSlot(String(req.params.slotId));
  res.json({ success: true, data: { deleted: true } });
}
