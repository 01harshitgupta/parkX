'use client';

import React, { Suspense, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { useSearchParams } from 'next/navigation';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Search,
  LocateFixed,
  SlidersHorizontal,
  Map as MapIcon,
  List,
  Zap,
  RotateCcw,
} from 'lucide-react';
import type { CitySummaryDTO, GeocodeResultDTO, PaginatedResponse, ParkingLotDTO } from '@parkx/shared';
import { apiFetch } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { Navbar } from '@/components/layout/Navbar';
import { ParkingCard } from '@/components/parking/ParkingCard';
import { Button, Card, Input, Select, Skeleton, Badge } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';

const ParkingMap = dynamic(() => import('@/components/map/ParkingMap'), {
  ssr: false,
  loading: () => <Skeleton className="h-[520px] w-full rounded-xl" />,
});

function ExploreContent() {
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isAuthenticated } = useAuth();
  const { socket, connected } = useSocket(true);

  const [city, setCity] = useState(searchParams.get('city') ?? 'Jaipur');
  const [q, setQ] = useState(searchParams.get('q') ?? '');
  const [geoSuggestions, setGeoSuggestions] = useState<GeocodeResultDTO[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [sortBy, setSortBy] = useState<'recommended' | 'distance' | 'price_asc' | 'price_desc' | 'rating' | 'availability'>('recommended');
  const [maxPrice, setMaxPrice] = useState<string>('');
  const [radiusKm, setRadiusKm] = useState<string>('25');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [evOnly, setEvOnly] = useState(false);
  const [viewMode, setViewMode] = useState<'split' | 'list' | 'map'>('split');
  const [selectedLotId, setSelectedLotId] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<[number, number] | null>(() => {
    const lat = Number(searchParams.get('lat'));
    const lng = Number(searchParams.get('lng'));
    return Number.isFinite(lat) && Number.isFinite(lng) && lat !== 0 ? [lat, lng] : null;
  });
  const [page, setPage] = useState(1);

  const { data: cities } = useQuery({
    queryKey: ['parking-cities'],
    queryFn: () => apiFetch<CitySummaryDTO[]>('/parking/cities'),
    staleTime: 5 * 60_000,
  });

  const { data: favoritesData } = useQuery({
    queryKey: ['my-favorites'],
    queryFn: () => apiFetch<Array<{ id: string }>>('/favorites'),
    enabled: isAuthenticated,
  });
  const favSet = useMemo(() => new Set((favoritesData ?? []).map((f) => f.id)), [favoritesData]);

  // Debounced OpenStreetMap Nominatim landmark autocomplete (cached in Redis on API)
  useEffect(() => {
    const trimmed = q.trim();
    if (trimmed.length < 3 || !showSuggestions) {
      setGeoSuggestions([]);
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await apiFetch<GeocodeResultDTO[]>(
          `/parking/geocode?q=${encodeURIComponent(`${trimmed}${city !== 'ALL' ? ` ${city}` : ' India'}`)}`,
        );
        setGeoSuggestions(res);
      } catch {
        setGeoSuggestions([]);
      }
    }, 380);
    return () => clearTimeout(timer);
  }, [q, city, showSuggestions]);

  const toggleFavorite = async (lotId: string) => {
    if (!isAuthenticated) {
      toast('Sign in to save favorite parking lots', 'info');
      return;
    }
    const isFav = favSet.has(lotId);
    try {
      await apiFetch(`/favorites/${lotId}`, { method: isFav ? 'DELETE' : 'POST' });
      queryClient.invalidateQueries({ queryKey: ['my-favorites'] });
      toast(isFav ? 'Removed from favorites' : 'Saved to favorites', 'success');
    } catch {
      toast('Could not update favorite', 'error');
    }
  };

  const queryString = useMemo(() => {
    const p = new URLSearchParams();
    if (city && city !== 'ALL') p.set('city', city);
    if (q.trim()) p.set('q', q.trim());
    if (userLocation) {
      p.set('lat', String(userLocation[0]));
      p.set('lng', String(userLocation[1]));
      p.set('radiusKm', radiusKm);
    }
    if (maxPrice) p.set('maxPrice', maxPrice);
    if (availableOnly) p.set('availableOnly', 'true');
    if (evOnly) p.set('evOnly', 'true');
    p.set('sortBy', sortBy);
    p.set('page', String(page));
    p.set('limit', city === 'ALL' ? '100' : '25');
    return p.toString();
  }, [city, q, userLocation, radiusKm, maxPrice, availableOnly, evOnly, sortBy, page]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['parking-search', queryString],
    queryFn: () => apiFetch<PaginatedResponse<ParkingLotDTO>>(`/parking?${queryString}`),
    placeholderData: keepPreviousData,
  });

  useEffect(() => {
    socket.emit('explore:join');
    const onAvailability = (payload: {
      lotId: string;
      availableSlots: number;
      occupiedSlots: number;
      reservedSlots: number;
      totalSlots: number;
    }) => {
      queryClient.setQueryData<PaginatedResponse<ParkingLotDTO>>(
        ['parking-search', queryString],
        (prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            items: prev.items.map((lot) =>
              lot.id === payload.lotId
                ? {
                    ...lot,
                    availableSlots: payload.availableSlots,
                    occupiedSlots: payload.occupiedSlots,
                    reservedSlots: payload.reservedSlots,
                    totalSlots: payload.totalSlots,
                  }
                : lot,
            ),
          };
        },
      );
    };
    socket.on('lot:availability', onAvailability);
    return () => {
      socket.emit('explore:leave');
      socket.off('lot:availability', onAvailability);
    };
  }, [socket, queryClient, queryString]);

  const selectCity = (nextCity: string) => {
    setCity(nextCity);
    setSelectedLotId(null);
    setUserLocation(null);
    setPage(1);
  };

  const handleUseLocation = () => {
    if (!navigator.geolocation) {
      toast('Geolocation is not supported by your browser', 'error');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCity('ALL');
        setUserLocation([pos.coords.latitude, pos.coords.longitude]);
        setSortBy('distance');
        setPage(1);
        toast('Showing nearest parking around your location', 'success');
      },
      () => {
        const currentCity = (cities ?? []).find((c) => c.city === city);
        setUserLocation(currentCity ? [currentCity.lat, currentCity.lng] : [26.9124, 75.7873]);
        setSortBy('distance');
        toast(`Centered on ${currentCity?.city ?? 'Jaipur'}`, 'info');
      },
    );
  };

  const resetFilters = () => {
    setQ('');
    setMaxPrice('');
    setAvailableOnly(false);
    setEvOnly(false);
    setSortBy('recommended');
    setUserLocation(null);
    setRadiusKm('25');
    setPage(1);
  };

  const lots = data?.items ?? [];

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA]">
      <Navbar />

      {/* Compact City Switcher + Filter Toolbar */}
      <div className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 pt-3 pb-3 sm:px-6 lg:px-8 space-y-2.5">
          {/* City Tabs */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => selectCity('ALL')}
              className={cn(
                'shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                city === 'ALL'
                  ? 'bg-navy-900 text-white'
                  : 'bg-gray-100 text-gray-700 hover:bg-gray-200',
              )}
            >
              All Cities
            </button>
            {(cities ?? []).map((c) => (
              <button
                key={c.city}
                type="button"
                onClick={() => selectCity(c.city)}
                className={cn(
                  'shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors tabular-nums',
                  city === c.city
                    ? 'bg-emerald-500 text-white'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200',
                )}
              >
                {c.city} <span className={cn('ml-1 font-normal', city === c.city ? 'text-blue-100' : 'text-gray-500')}>{c.lotCount}</span>
              </button>
            ))}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input
                value={q}
                onFocus={() => setShowSuggestions(true)}
                onBlur={() => setTimeout(() => setShowSuggestions(false), 180)}
                onChange={(e) => {
                  setQ(e.target.value);
                  setShowSuggestions(true);
                  setPage(1);
                }}
                placeholder={`Search ${city === 'ALL' ? 'any landmark or mall' : `${city} landmark or mall`}...`}
                className="pl-9"
              />
              {showSuggestions && geoSuggestions.length > 0 && (
                <div className="absolute left-0 right-0 top-11 z-40 overflow-hidden rounded-xl border border-gray-200 bg-white shadow-elevated">
                  <div className="border-b border-gray-100 bg-gray-50 px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-gray-500">
                    OpenStreetMap Places
                  </div>
                  {geoSuggestions.map((g, i) => (
                    <button
                      key={`${g.lat}-${g.lng}-${i}`}
                      type="button"
                      onMouseDown={() => {
                        setCity('ALL');
                        setUserLocation([g.lat, g.lng]);
                        setSortBy('distance');
                        setQ('');
                        setShowSuggestions(false);
                        setRadiusKm('15');
                        toast(`Searching near ${g.displayName.split(',')[0]}`, 'info');
                      }}
                      className="block w-full truncate px-3 py-2 text-left text-xs text-navy-800 hover:bg-blue-50"
                    >
                      {g.displayName}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <Button variant="outline" size="sm" onClick={handleUseLocation} className="h-9">
                <LocateFixed className="h-3.5 w-3.5 text-emerald-600" />
                Near Me
              </Button>

              <Select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-44 h-9 text-xs font-medium"
              >
                <option value="recommended">Recommended</option>
                <option value="distance">Nearest First</option>
                <option value="price_asc">Price: Low to High</option>
                <option value="price_desc">Price: High to Low</option>
                <option value="rating">Highest Rated</option>
                <option value="availability">Most Open Slots</option>
              </Select>

              <Input
                type="number"
                min={10}
                max={500}
                placeholder="Max ₹/hr"
                value={maxPrice}
                onChange={(e) => {
                  setMaxPrice(e.target.value);
                  setPage(1);
                }}
                className="w-24 h-9 text-xs"
              />

              <button
                type="button"
                onClick={() => setAvailableOnly((v) => !v)}
                className={cn(
                  'h-9 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                  availableOnly
                    ? 'border-green-500 bg-green-50 text-green-700'
                    : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
                )}
              >
                Open Now
              </button>

              <button
                type="button"
                onClick={() => setEvOnly((v) => !v)}
                className={cn(
                  'inline-flex h-9 items-center gap-1 rounded-lg border px-2.5 text-xs font-semibold transition-colors',
                  evOnly
                    ? 'border-emerald-500 bg-blue-50 text-emerald-700'
                    : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
                )}
              >
                <Zap className="h-3.5 w-3.5" /> EV
              </button>

              <Button variant="ghost" size="icon" onClick={resetFilters} className="h-9 w-9" title="Reset filters">
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-navy-900 tabular-nums">
                {data ? `${data.total} facilities` : 'Loading...'}
              </span>
              {isFetching && <span className="text-emerald-600">Updating…</span>}
              <Badge variant={connected ? 'emerald' : 'default'}>
                {connected ? 'Live sync' : 'Offline'}
              </Badge>
            </div>

            <div className="flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5">
              {[
                { key: 'split', label: 'Split', icon: SlidersHorizontal },
                { key: 'list', label: 'List', icon: List },
                { key: 'map', label: 'Map', icon: MapIcon },
              ].map((m) => (
                <button
                  key={m.key}
                  onClick={() => setViewMode(m.key as typeof viewMode)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition-colors',
                    viewMode === m.key ? 'bg-white text-navy-900 shadow-sm' : 'text-gray-500 hover:text-navy-900',
                  )}
                >
                  <m.icon className="h-3 w-3" />
                  {m.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Results Area */}
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 lg:px-8">
        <div
          className={
            viewMode === 'split'
              ? 'flex flex-col gap-5 lg:flex-row lg:items-start'
              : 'grid gap-5 grid-cols-1'
          }
        >
          {viewMode !== 'map' && (
            <div className={viewMode === 'split' ? 'w-full lg:w-[52%] shrink-0 space-y-3 lg:max-h-[calc(100vh-235px)] lg:overflow-y-auto lg:pr-1.5' : 'grid gap-3 md:grid-cols-2'}>
              {isLoading ? (
                Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-32 w-full" />)
              ) : lots.length === 0 ? (
                <Card className="col-span-full p-10 text-center">
                  <h3 className="text-sm font-bold text-navy-900">No parking lots match your filters</h3>
                  <p className="mt-1 text-xs text-gray-500">Try clearing search text or selecting another city.</p>
                  <Button variant="outline" size="sm" className="mt-3" onClick={resetFilters}>
                    Reset filters
                  </Button>
                </Card>
              ) : (
                lots.map((lot) => (
                  <ParkingCard
                    key={lot.id}
                    lot={lot}
                    selected={lot.id === selectedLotId}
                    favorited={favSet.has(lot.id)}
                    onToggleFavorite={toggleFavorite}
                    onSelect={() => setSelectedLotId(lot.id)}
                  />
                ))
              )}

              {data && data.totalPages > 1 && (
                <div className="col-span-full flex items-center justify-center gap-2 pt-3">
                  <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
                    Previous
                  </Button>
                  <span className="text-xs font-semibold text-gray-600 tabular-nums">
                    Page {data.page} of {data.totalPages}
                  </span>
                  <Button variant="outline" size="sm" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>
                    Next
                  </Button>
                </div>
              )}
            </div>
          )}

          {viewMode !== 'list' && (
            <div className={viewMode === 'split' ? 'w-full lg:w-[48%] lg:sticky lg:top-20' : 'w-full'}>
              <ParkingMap
                lots={lots}
                userLocation={userLocation}
                selectedLotId={selectedLotId}
                onSelectLot={(lot) => setSelectedLotId(lot.id)}
                className={viewMode === 'map' ? 'h-[660px] w-full' : 'h-[500px] lg:h-[calc(100vh-235px)] w-full'}
              />
            </div>
          )}
        </div>
      </div>
      {/* Floating Mobile Map / List Switcher */}
      <div className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2 lg:hidden">
        <button
          type="button"
          onClick={() => setViewMode((m) => (m === 'map' ? 'list' : 'map'))}
          className="inline-flex items-center gap-2 rounded-full bg-navy-900 px-5 py-2.5 text-xs font-bold text-white shadow-elevated ring-1 ring-white/10"
        >
          {viewMode === 'map' ? <List className="h-4 w-4 text-cyan-400" /> : <MapIcon className="h-4 w-4 text-cyan-400" />}
          {viewMode === 'map' ? 'Show List' : 'Show Map'}
        </button>
      </div>
    </div>
  );
}

export default function ExplorePage() {
  return (
    <Suspense>
      <ExploreContent />
    </Suspense>
  );
}
