'use client';

import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { ParkingLotDTO } from '@parkx/shared';

interface ParkingMapProps {
  lots: ParkingLotDTO[];
  center?: [number, number];
  userLocation?: [number, number] | null;
  selectedLotId?: string | null;
  onSelectLot?: (lot: ParkingLotDTO) => void;
  className?: string;
}

const INDIA_CENTER: [number, number] = [26.9124, 75.7873];

interface ClusterBucket {
  lots: ParkingLotDTO[];
  lat: number;
  lng: number;
}

/**
 * Pure TypeScript pixel-grid marker clustering directly on Leaflet:
 * - Zero Webpack/CJS side-effect issues
 * - Silky smooth at any zoom level (India-wide 124 lots down to street view)
 * - Clicking a cluster smoothly zooms into its bounds
 */
function clusterLots(map: L.Map, lots: ParkingLotDTO[], radiusPx = 54): ClusterBucket[] {
  const zoom = map.getZoom();
  if (zoom >= 14) {
    return lots.map((lot) => ({ lots: [lot], lat: lot.latitude, lng: lot.longitude }));
  }

  const buckets = new Map<string, ClusterBucket>();
  for (const lot of lots) {
    const pt = map.project([lot.latitude, lot.longitude], zoom);
    const gx = Math.floor(pt.x / radiusPx);
    const gy = Math.floor(pt.y / radiusPx);
    const key = `${gx}:${gy}`;
    const existing = buckets.get(key);
    if (existing) {
      const n = existing.lots.length;
      existing.lat = (existing.lat * n + lot.latitude) / (n + 1);
      existing.lng = (existing.lng * n + lot.longitude) / (n + 1);
      existing.lots.push(lot);
    } else {
      buckets.set(key, { lots: [lot], lat: lot.latitude, lng: lot.longitude });
    }
  }
  return Array.from(buckets.values());
}

export default function ParkingMap({
  lots,
  center = INDIA_CENTER,
  userLocation,
  selectedLotId,
  onSelectLot,
  className = 'h-[560px] w-full',
}: ParkingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const [zoomTick, setZoomTick] = useState(0);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom: 12,
      zoomControl: true,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    }).addTo(map);

    const layer = L.layerGroup().addTo(map);
    layerRef.current = layer;
    mapRef.current = map;

    map.on('zoomend', () => setZoomTick((t) => t + 1));

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-fit bounds whenever lot dataset changes (not on zoom ticks)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || lots.length === 0 || userLocation || selectedLotId) return;
    const bounds = lots.map((l) => [l.latitude, l.longitude] as L.LatLngExpression);
    map.fitBounds(bounds as L.LatLngBoundsExpression, { padding: [44, 44], maxZoom: 13 });
  }, [lots, userLocation, selectedLotId]);

  // Render individual price pins or Obsidian/Cobalt cluster badges
  useEffect(() => {
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!map || !layer) return;

    layer.clearLayers();
    const clusters = clusterLots(map, lots, 56);

    for (const bucket of clusters) {
      if (bucket.lots.length === 1) {
        const lot = bucket.lots[0];
        const isSelected = lot.id === selectedLotId;
        const tone =
          lot.availableSlots <= 0
            ? 'parkx-pin-full'
            : lot.availableSlots <= 3
              ? 'parkx-pin-low'
              : 'parkx-pin-available';

        const icon = L.divIcon({
          className: 'parkx-marker',
          html: `<div class="parkx-pin ${tone} ${isSelected ? 'selected' : ''}">₹${Math.round(lot.dynamicHourlyRate)}</div>`,
          iconSize: [52, 28],
          iconAnchor: [26, 14],
        });

        const marker = L.marker([lot.latitude, lot.longitude], { icon });
        const popupHtml = `
          <div style="padding:12px 14px; font-family:inherit;">
            <div style="font-size:13px; font-weight:700; color:#0B0F17; line-height:1.3;">${escapeHtml(lot.name)}</div>
            <div style="font-size:11px; color:#64748B; margin-top:2px;">${escapeHtml(lot.area)}, ${escapeHtml(lot.city)} · ${lot.availableSlots}/${lot.totalSlots} open</div>
            <div style="display:flex; align-items:center; justify-content:space-between; margin-top:10px;">
              <span style="font-size:14px; font-weight:700; color:#0B0F17; font-variant-numeric:tabular-nums;">₹${Math.round(lot.dynamicHourlyRate)}<span style="font-size:11px; font-weight:500; color:#64748B;">/hr</span></span>
              <a href="/parking/${encodeURIComponent(lot.id)}" style="background:#2563EB; color:#fff; font-size:11px; font-weight:600; padding:6px 11px; border-radius:8px; text-decoration:none;">View & Book</a>
            </div>
          </div>
        `;
        marker.bindPopup(popupHtml, { closeButton: false, offset: [0, -10] });
        marker.on('click', () => onSelectLot?.(lot));
        marker.addTo(layer);
      } else {
        const count = bucket.lots.length;
        const size = count >= 20 ? 44 : count >= 8 ? 38 : 34;
        const icon = L.divIcon({
          className: 'parkx-marker',
          html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#0B0F17;color:#fff;border:3px solid #2563EB;box-shadow:0 6px 18px rgba(37,99,235,0.35);display:flex;align-items:center;justify-content:center;font-family:var(--font-mono),monospace;font-size:12px;font-weight:700;cursor:pointer;">${count}</div>`,
          iconSize: [size, size],
          iconAnchor: [size / 2, size / 2],
        });
        const marker = L.marker([bucket.lat, bucket.lng], { icon });
        marker.on('click', () => {
          const b = bucket.lots.map((l) => [l.latitude, l.longitude] as L.LatLngExpression);
          map.fitBounds(b as L.LatLngBoundsExpression, { padding: [50, 50], maxZoom: 15 });
        });
        marker.bindTooltip(`${count} parking locations — click to zoom`, { direction: 'top' });
        marker.addTo(layer);
      }
    }

    if (selectedLotId) {
      const target = lots.find((l) => l.id === selectedLotId);
      if (target) {
        map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 14), { duration: 0.4 });
      }
    }
  }, [lots, selectedLotId, onSelectLot, zoomTick]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }

    if (userLocation) {
      userMarkerRef.current = L.circleMarker(userLocation, {
        radius: 8,
        fillColor: '#2563EB',
        color: '#ffffff',
        weight: 3,
        opacity: 1,
        fillOpacity: 1,
      })
        .bindTooltip('Selected location', { direction: 'top' })
        .addTo(map);
      map.flyTo(userLocation, 13, { duration: 0.45 });
    }
  }, [userLocation]);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-gray-200 bg-gray-100 shadow-card ${className}`}>
      <div ref={containerRef} className="h-full w-full" />
    </div>
  );
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
