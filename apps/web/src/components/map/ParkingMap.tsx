'use client';

import React, { useEffect, useRef } from 'react';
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

const JAIPUR_CENTER: [number, number] = [26.9124, 75.7873];

export default function ParkingMap({
  lots,
  center = JAIPUR_CENTER,
  userLocation,
  selectedLotId,
  onSelectLot,
  className = 'h-[560px] w-full',
}: ParkingMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);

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

    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update markers whenever lots or selection changes
  useEffect(() => {
    const map = mapRef.current;
    const layer = markersRef.current;
    if (!map || !layer) return;

    layer.clearLayers();

    const bounds: L.LatLngExpression[] = [];

    for (const lot of lots) {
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
          <div style="font-size:13px; font-weight:700; color:#111827; line-height:1.3;">${escapeHtml(lot.name)}</div>
          <div style="font-size:11px; color:#6B7280; margin-top:2px;">${escapeHtml(lot.area)}, ${escapeHtml(lot.city)} · ${lot.availableSlots}/${lot.totalSlots} open</div>
          <div style="display:flex; align-items:center; justify-content:space-between; margin-top:10px;">
            <span style="font-size:14px; font-weight:700; color:#111827; font-variant-numeric:tabular-nums;">₹${Math.round(lot.dynamicHourlyRate)}<span style="font-size:11px; font-weight:500; color:#6B7280;">/hr</span></span>
            <a href="/parking/${encodeURIComponent(lot.id)}" style="background:#2563EB; color:#fff; font-size:11px; font-weight:600; padding:5px 10px; border-radius:6px; text-decoration:none;">View & Book</a>
          </div>
        </div>
      `;

      marker.bindPopup(popupHtml, { closeButton: false, offset: [0, -10] });
      marker.on('click', () => {
        onSelectLot?.(lot);
      });
      marker.addTo(layer);
      bounds.push([lot.latitude, lot.longitude]);
    }

    if (selectedLotId) {
      const target = lots.find((l) => l.id === selectedLotId);
      if (target) {
        map.flyTo([target.latitude, target.longitude], Math.max(map.getZoom(), 14), { duration: 0.45 });
      }
    } else if (bounds.length > 0 && !userLocation) {
      map.fitBounds(bounds as L.LatLngBoundsExpression, { padding: [44, 44], maxZoom: 14 });
    }
  }, [lots, selectedLotId, onSelectLot, userLocation]);

  // Update user location marker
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
        fillColor: '#10B981',
        color: '#ffffff',
        weight: 3,
        opacity: 1,
        fillOpacity: 1,
      })
        .bindTooltip('Your location', { direction: 'top' })
        .addTo(map);
      map.flyTo(userLocation, 13, { duration: 0.5 });
    }
  }, [userLocation]);

  return (
    <div className={`relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 shadow-soft ${className}`}>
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
