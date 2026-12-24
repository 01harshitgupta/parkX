'use client';

import Link from 'next/link';
import { MapPin, Star, Zap, Sparkles, Navigation, Heart } from 'lucide-react';
import type { ParkingLotDTO } from '@parkx/shared';
import { Badge, Card } from '@/components/ui/primitives';
import { cn, formatCurrency } from '@/lib/utils';

export function ParkingCard({
  lot,
  selected = false,
  favorited = false,
  onToggleFavorite,
  onSelect,
}: {
  lot: ParkingLotDTO;
  selected?: boolean;
  favorited?: boolean;
  onToggleFavorite?: (lotId: string) => void;
  onSelect?: () => void;
}) {
  const hasEv = lot.facilities.includes('EV Charging');
  const occupancyBadgeVariant =
    lot.availableSlots <= 0 ? 'red' : lot.availableSlots <= 3 ? 'amber' : 'emerald';

  return (
    <Card
      onClick={onSelect}
      className={cn(
        'group cursor-pointer overflow-hidden rounded-2xl transition-all duration-150 hover:border-blue-300 hover:shadow-card',
        selected && 'ring-2 ring-blue-600 border-blue-600',
      )}
    >
      <div className="flex flex-col sm:flex-row">
        <div className="relative h-36 w-full shrink-0 overflow-hidden bg-navy-900 sm:h-auto sm:w-36">
          {lot.imageUrl ? (
            <img
              src={lot.imageUrl}
              alt={lot.name}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center font-display text-2xl font-bold text-cyan-400">
              P
            </div>
          )}
          {lot.recommendation?.label && (
            <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-navy-900/90 px-2 py-0.5 text-[10px] font-semibold text-white backdrop-blur">
              <Sparkles className="h-2.5 w-2.5 text-cyan-400" />
              {lot.recommendation.label}
            </span>
          )}
          {onToggleFavorite && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleFavorite(lot.id);
              }}
              aria-label={favorited ? 'Remove from favorites' : 'Save to favorites'}
              className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-gray-600 shadow-sm backdrop-blur transition-colors hover:bg-white"
            >
              <Heart className={cn('h-3.5 w-3.5', favorited && 'fill-red-500 text-red-500')} />
            </button>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <div>
                <Link
                  href={`/parking/${lot.id}`}
                  onClick={(e) => e.stopPropagation()}
                  className="font-display text-base font-bold text-navy-900 transition-colors hover:text-blue-600"
                >
                  {lot.name}
                </Link>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-gray-400" />
                  {lot.area}, {lot.city}
                  {lot.distanceKm !== null && (
                    <span className="ml-1 inline-flex items-center gap-0.5 font-semibold text-navy-700 tabular-nums">
                      · <Navigation className="h-3 w-3" /> {lot.distanceKm.toFixed(1)} km
                    </span>
                  )}
                </p>
              </div>
              <div className="text-right shrink-0">
                <div className="font-mono text-lg font-bold text-navy-900 tabular-nums">
                  {formatCurrency(lot.dynamicHourlyRate)}
                  <span className="font-sans text-[11px] font-medium text-gray-500">/hr</span>
                </div>
                {lot.demandLabel !== 'Standard' && (
                  <span
                    className={cn(
                      'text-[10px] font-bold uppercase tracking-wide',
                      lot.demandLabel === 'Peak' ? 'text-amber-600' : 'text-blue-600',
                    )}
                  >
                    {lot.demandLabel}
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
                <Badge variant="slate">
                  <Zap className="h-3 w-3" /> EV
                </Badge>
              )}
              {lot.recommendation && (
                <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gray-600">
                  {lot.recommendation.score}/100
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between border-t border-gray-100 pt-2.5">
            <span className="text-[11px] text-gray-400">
              {lot.is24Hours ? 'Open 24/7' : `${lot.openTime} – ${lot.closeTime}`}
            </span>
            <Link
              href={`/parking/${lot.id}`}
              onClick={(e) => e.stopPropagation()}
              className="rounded-lg bg-navy-900 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-blue-600"
            >
              Reserve Slot
            </Link>
          </div>
        </div>
      </div>
    </Card>
  );
}
