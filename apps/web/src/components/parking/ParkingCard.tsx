'use client';

import Link from 'next/link';
import { MapPin, Star, Zap, Sparkles, Navigation } from 'lucide-react';
import type { ParkingLotDTO } from '@parkx/shared';
import { Badge, Card } from '@/components/ui/primitives';
import { cn, formatCurrency } from '@/lib/utils';

export function ParkingCard({
  lot,
  selected = false,
  onSelect,
}: {
  lot: ParkingLotDTO;
  selected?: boolean;
  onSelect?: () => void;
}) {
  const hasEv = lot.facilities.includes('EV Charging');
  const occupancyBadgeVariant =
    lot.availableSlots <= 0 ? 'red' : lot.availableSlots <= 3 ? 'amber' : 'emerald';

  return (
    <Card
      onClick={onSelect}
      className={cn(
        'group cursor-pointer overflow-hidden transition-colors duration-150 hover:border-gray-300 hover:shadow-card',
        selected && 'ring-2 ring-emerald-500 border-emerald-500',
      )}
    >
      <div className="flex flex-col sm:flex-row">
        <div className="relative h-40 w-full shrink-0 overflow-hidden bg-slate-100 sm:h-auto sm:w-40">
          {lot.imageUrl ? (
            <img
              src={lot.imageUrl}
              alt={lot.name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center bg-navy-900 text-emerald-400 font-black text-2xl">
              P
            </div>
          )}
          {lot.recommendation?.label && (
            <span className="absolute left-2.5 top-2.5 inline-flex items-center gap-1 rounded-full bg-navy-900/90 px-2.5 py-0.5 text-[11px] font-semibold text-white backdrop-blur">
              <Sparkles className="h-3 w-3 text-emerald-400" />
              {lot.recommendation.label}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link
                  href={`/parking/${lot.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="text-base font-bold text-navy-900 transition-colors hover:text-emerald-600"
                >
                  {lot.name}
                </Link>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-500">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  {lot.area}, {lot.city}
                  {lot.distanceKm !== null && (
                    <span className="ml-1 inline-flex items-center gap-0.5 font-semibold text-navy-700">
                      · <Navigation className="h-3 w-3" /> {lot.distanceKm.toFixed(1)} km
                    </span>
                  )}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="text-lg font-extrabold text-navy-900">
                  {formatCurrency(lot.dynamicHourlyRate)}
                  <span className="text-xs font-medium text-slate-500">/hr</span>
                </div>
                {lot.demandLabel !== 'Standard' && (
                  <span
                    className={cn(
                      'text-[10px] font-bold uppercase tracking-wide',
                      lot.demandLabel === 'Peak' ? 'text-amber-600' : 'text-emerald-600',
                    )}
                  >
                    {lot.demandLabel} rate
                  </span>
                )}
              </div>
            </div>

            <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
              <Badge variant={occupancyBadgeVariant}>
                {lot.availableSlots > 0 ? `${lot.availableSlots}/${lot.totalSlots} open` : 'Full'}
              </Badge>
              <Badge variant="default">
                <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                {lot.ratingAvg.toFixed(1)}
              </Badge>
              {hasEv && (
                <Badge variant="emerald">
                  <Zap className="h-3 w-3" /> EV
                </Badge>
              )}
              {lot.recommendation && (
                <Badge variant="slate">Score {lot.recommendation.score}/100</Badge>
              )}
            </div>

            {lot.recommendation && lot.recommendation.reasons.length > 0 && (
              <p className="mt-2 text-xs text-slate-500">
                {lot.recommendation.reasons.slice(0, 2).join(' · ')}
              </p>
            )}
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5">
            <span className="text-[11px] text-slate-400">
              {lot.is24Hours ? 'Open 24/7' : `${lot.openTime} – ${lot.closeTime}`}
              {lot.isSimulated ? ' · Simulated' : ''}
            </span>
            <Link
              href={`/parking/${lot.id}`}
              onClick={(e) => e.stopPropagation()}
              className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-600"
            >
              Reserve Slot
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
