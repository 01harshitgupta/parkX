'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  MapPin,
  Star,
  Clock,
  ExternalLink,
  ShieldCheck,
  Radio,
  Zap,
  ArrowLeft,
  BellPlus,
  Car,
  CheckCircle2,
} from 'lucide-react';
import {
  VEHICLE_TYPES,
  type BookingDTO,
  type ParkingLotDetailDTO,
  type PriceBreakdown,
  type VehicleType,
} from '@parkx/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Badge, Button, Card, Input, Label, Select, Skeleton, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { cn, formatCurrency, formatDate, toLocalDateTimeInput } from '@/lib/utils';

export default function ParkingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isAuthenticated } = useAuth();
  const { toast } = useToast();
  const { socket, connected } = useSocket(true);

  // Default booking window: next rounded hour, +2 hours
  const initialStart = useMemo(() => {
    const d = new Date(Date.now() + 30 * 60_000);
    d.setMinutes(Math.ceil(d.getMinutes() / 30) * 30, 0, 0);
    return toLocalDateTimeInput(d);
  }, []);
  const initialEnd = useMemo(() => {
    const d = new Date(new Date(initialStart).getTime() + 2 * 3_600_000);
    return toLocalDateTimeInput(d);
  }, [initialStart]);

  const [startLocal, setStartLocal] = useState(initialStart);
  const [endLocal, setEndLocal] = useState(initialEnd);
  const [selectedSlotId, setSelectedSlotId] = useState<string>('');
  const [vehiclePlate, setVehiclePlate] = useState(user?.vehiclePlate ?? '');
  const [vehicleType, setVehicleType] = useState<VehicleType>(user?.vehicleType ?? 'SEDAN');
  const [confirmImmediately] = useState(false);
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number; description: string } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');

  useEffect(() => {
    if (user?.vehiclePlate && !vehiclePlate) setVehiclePlate(user.vehiclePlate);
    if (user?.vehicleType) setVehicleType(user.vehicleType);
  }, [user, vehiclePlate]);

  const startIso = useMemo(() => new Date(startLocal).toISOString(), [startLocal]);
  const endIso = useMemo(() => new Date(endLocal).toISOString(), [endLocal]);
  const windowValid = new Date(endLocal) > new Date(startLocal);

  const lotQueryKey = ['parking-detail', id, startIso, endIso];
  const { data: lot, isLoading } = useQuery({
    queryKey: lotQueryKey,
    queryFn: () =>
      apiFetch<ParkingLotDetailDTO>(
        `/parking/${id}?startTime=${encodeURIComponent(startIso)}&endTime=${encodeURIComponent(endIso)}`,
      ),
    enabled: Boolean(id && windowValid),
  });

  // Live Socket.IO updates for this specific lot
  useEffect(() => {
    if (!id) return;
    socket.emit('lot:join', id);
    const onSlotStatus = (payload: {
      lotId: string;
      slotId: string;
      status: string;
      sensorOccupied: boolean;
      lastSensorAt: string;
    }) => {
      if (payload.lotId !== id) return;
      queryClient.invalidateQueries({ queryKey: ['parking-detail', id] });
    };
    socket.on('slot:status', onSlotStatus);
    return () => {
      socket.emit('lot:leave', id);
      socket.off('slot:status', onSlotStatus);
    };
  }, [id, socket, queryClient]);

  // Auto-select first available slot
  useEffect(() => {
    if (!lot) return;
    const stillValid = lot.slots.some((s) => s.id === selectedSlotId && s.isAvailableForWindow !== false && s.status !== 'MAINTENANCE');
    if (!stillValid) {
      const firstOpen = lot.slots.find((s) => s.isAvailableForWindow !== false && s.status !== 'MAINTENANCE');
      setSelectedSlotId(firstOpen?.id ?? '');
    }
  }, [lot, selectedSlotId]);

  // Dynamic price preview
  const { data: price } = useQuery({
    queryKey: ['price-preview', id, selectedSlotId, startIso, endIso],
    queryFn: () =>
      apiFetch<PriceBreakdown>(
        `/bookings/price-preview?lotId=${encodeURIComponent(id)}&slotId=${encodeURIComponent(selectedSlotId)}&startTime=${encodeURIComponent(startIso)}&endTime=${encodeURIComponent(endIso)}`,
      ),
    enabled: Boolean(id && selectedSlotId && windowValid),
  });

  const bookMutation = useMutation({
    mutationFn: () => {
      const idemKey = `pkx-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
      return apiFetch<BookingDTO>('/bookings', {
        method: 'POST',
        headers: { 'Idempotency-Key': idemKey },
        body: JSON.stringify({
          lotId: id,
          slotId: selectedSlotId,
          startTime: startIso,
          endTime: endIso,
          vehiclePlate: vehiclePlate.trim().toUpperCase(),
          vehicleType,
          confirmImmediately,
          ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {}),
        }),
      });
    },
    onSuccess: (booking) => {
      toast('Reservation locked successfully!', 'success');
      queryClient.invalidateQueries({ queryKey: ['parking-detail', id] });
      router.push(`/booking/${booking.id}`);
    },
    onError: (err) => {
      toast(err instanceof ApiError ? err.message : 'Could not complete booking', 'error');
      queryClient.invalidateQueries({ queryKey: ['parking-detail', id] });
    },
  });

  const waitlistMutation = useMutation({
    mutationFn: () =>
      apiFetch('/waitlist', {
        method: 'POST',
        body: JSON.stringify({
          lotId: id,
          desiredStart: startIso,
          desiredEnd: endIso,
          vehicleType,
        }),
      }),
    onSuccess: () => toast('Added to waitlist! We will notify you when a bay opens.', 'success'),
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to join waitlist', 'error'),
  });

  const reviewMutation = useMutation({
    mutationFn: () =>
      apiFetch('/reviews', {
        method: 'POST',
        body: JSON.stringify({ lotId: id, rating: reviewRating, comment: reviewComment }),
      }),
    onSuccess: () => {
      toast('Review published!', 'success');
      setReviewComment('');
      queryClient.invalidateQueries({ queryKey: ['parking-detail', id] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Could not save review', 'error'),
  });

  const handleBookClick = () => {
    if (!isAuthenticated) {
      router.push(`/login?next=${encodeURIComponent(`/parking/${id}`)}`);
      return;
    }
    if (!selectedSlotId) {
      toast('Please select an available slot first', 'error');
      return;
    }
    if (vehiclePlate.trim().length < 3) {
      toast('Enter a valid vehicle plate number', 'error');
      return;
    }
    bookMutation.mutate();
  };

  if (isLoading || !lot) {
    return (
      <div className="min-h-screen bg-slate-50">
        <Navbar />
        <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
          <Skeleton className="h-64 w-full" />
          <div className="grid gap-6 lg:grid-cols-3">
            <Skeleton className="h-96 lg:col-span-2" />
            <Skeleton className="h-96" />
          </div>
        </div>
      </div>
    );
  }

  const directionsUrl = `https://www.openstreetmap.org/directions?to=${lot.latitude},${lot.longitude}`;
  const openForWindowCount = lot.slots.filter((s) => s.isAvailableForWindow !== false && s.status !== 'MAINTENANCE').length;

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
        <Link href="/explore" className="inline-flex items-center gap-1.5 text-sm font-medium text-navy-600 hover:text-emerald-600">
          <ArrowLeft className="h-4 w-4" /> Back to Explore
        </Link>

        {/* Header Banner */}
        <div className="mt-4 grid gap-6 lg:grid-cols-12">
          <div className="lg:col-span-8 space-y-6">
            <Card className="overflow-hidden">
              <div className="relative h-64 w-full bg-navy-900 sm:h-72">
                {lot.imageUrl && (
                  <img src={lot.imageUrl} alt={lot.name} className="h-full w-full object-cover opacity-90" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-navy-950/90 via-navy-950/20 to-transparent" />
                <div className="absolute bottom-5 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant={openForWindowCount > 0 ? 'emerald' : 'red'}>
                        {openForWindowCount} open for selected time
                      </Badge>
                      <Badge variant="navy">
                        <Radio className="h-3 w-3 text-emerald-400" />
                        {connected ? 'Live Sensors' : 'Syncing'}
                      </Badge>
                      {lot.isSimulated && <Badge variant="slate">Simulated Data</Badge>}
                    </div>
                    <h1 className="mt-2 text-2xl font-extrabold sm:text-3xl">{lot.name}</h1>
                    <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-200">
                      <MapPin className="h-4 w-4 text-emerald-400" /> {lot.address}
                    </p>
                  </div>
                  <a
                    href={directionsUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-bold text-navy-900 shadow-sm hover:bg-emerald-50"
                  >
                    Directions <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>
              </div>

              <div className="p-6">
                <div className="flex flex-wrap items-center gap-6 border-b border-slate-100 pb-5 text-sm">
                  <div className="flex items-center gap-2">
                    <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
                    <span className="font-bold text-navy-900">{lot.ratingAvg.toFixed(1)}</span>
                    <span className="text-slate-500">({lot.ratingCount} reviews)</span>
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <Clock className="h-4 w-4 text-emerald-600" />
                    {lot.is24Hours ? 'Open 24/7' : `${lot.openTime} – ${lot.closeTime}`}
                  </div>
                  <div className="flex items-center gap-2 text-slate-600">
                    <ShieldCheck className="h-4 w-4 text-emerald-600" />
                    DB-protected non-overlapping booking
                  </div>
                </div>

                <p className="mt-4 text-sm leading-relaxed text-slate-600">{lot.description}</p>

                <div className="mt-5">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">Facilities & Amenities</h3>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {lot.facilities.map((f) => (
                      <span
                        key={f}
                        className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-medium text-navy-700"
                      >
                        {f === 'EV Charging' && <Zap className="h-3 w-3 text-emerald-500" />}
                        {f}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </Card>

            {/* Interactive Slot Grid */}
            <Card className="p-6">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-extrabold text-navy-900">Choose Your Parking Bay</h2>
                  <p className="text-xs text-slate-500">
                    Availability reflects both live IoT sensor status and non-overlapping booking windows.
                  </p>
                </div>
                <div className="flex flex-wrap gap-3 text-[11px] font-semibold">
                  <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-emerald-100 ring-1 ring-emerald-400" /> Open</span>
                  <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-navy-900" /> Selected</span>
                  <span className="flex items-center gap-1.5"><span className="h-3 w-3 rounded bg-slate-200" /> Booked / Busy</span>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                {lot.slots.map((slot) => {
                  const unavailable = slot.status === 'MAINTENANCE' || slot.isAvailableForWindow === false;
                  const isSelected = slot.id === selectedSlotId;
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      disabled={unavailable}
                      onClick={() => setSelectedSlotId(slot.id)}
                      className={cn(
                        'relative flex flex-col items-center justify-center rounded-xl border p-3 text-center transition-all',
                        unavailable && 'cursor-not-allowed border-slate-200 bg-slate-100 text-slate-400 opacity-75',
                        !unavailable && !isSelected && 'border-emerald-200 bg-emerald-50/70 text-navy-900 hover:border-emerald-500 hover:bg-emerald-50',
                        isSelected && 'border-navy-900 bg-navy-900 text-white shadow-md scale-[1.03]',
                      )}
                    >
                      <Car className="h-4 w-4 mb-1" />
                      <span className="text-xs font-extrabold">{slot.slotCode}</span>
                      <span className={cn('text-[10px] font-medium', isSelected ? 'text-emerald-300' : 'text-slate-500')}>
                        {slot.slotType === 'EV' ? 'EV ⚡' : slot.floor}
                      </span>
                      {slot.sensorOccupied && (
                        <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-amber-500" title="IoT sensor detects vehicle" />
                      )}
                    </button>
                  );
                })}
              </div>

              {openForWindowCount === 0 && (
                <div className="mt-5 flex flex-col items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row">
                  <div className="text-xs text-amber-900">
                    <span className="font-bold">All bays are booked for this window.</span> Join the waitlist for automatic alerts if someone cancels.
                  </div>
                  <Button
                    size="sm"
                    variant="navy"
                    onClick={() => {
                      if (!isAuthenticated) return router.push(`/login?next=/parking/${id}`);
                      waitlistMutation.mutate();
                    }}
                    disabled={waitlistMutation.isPending}
                  >
                    <BellPlus className="h-4 w-4" /> Join Waitlist
                  </Button>
                </div>
              )}
            </Card>

            {/* Reviews */}
            <Card className="p-6">
              <h2 className="text-lg font-extrabold text-navy-900">Driver Reviews</h2>
              {isAuthenticated && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <div className="flex flex-wrap items-center gap-3">
                    <Label>Your rating:</Label>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => setReviewRating(n)}
                          className="p-0.5"
                        >
                          <Star className={cn('h-5 w-5', n <= reviewRating ? 'fill-amber-400 text-amber-400' : 'text-slate-300')} />
                        </button>
                      ))}
                    </div>
                  </div>
                  <Textarea
                    rows={2}
                    placeholder="Share your experience with entry, lighting, or EV chargers..."
                    value={reviewComment}
                    onChange={(e) => setReviewComment(e.target.value)}
                    className="mt-3"
                  />
                  <Button
                    size="sm"
                    className="mt-3"
                    disabled={reviewComment.trim().length < 5 || reviewMutation.isPending}
                    onClick={() => reviewMutation.mutate()}
                  >
                    {reviewMutation.isPending ? 'Saving...' : 'Post Review'}
                  </Button>
                </div>
              )}

              <div className="mt-5 space-y-4">
                {lot.reviews.length === 0 ? (
                  <p className="text-sm text-slate-500">No reviews yet. Be the first driver to review!</p>
                ) : (
                  lot.reviews.map((r) => (
                    <div key={r.id} className="border-b border-slate-100 pb-4 last:border-0 last:pb-0">
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-bold text-navy-900">{r.userName}</span>
                        <span className="text-xs text-slate-400">{formatDate(r.createdAt)}</span>
                      </div>
                      <div className="mt-1 flex gap-0.5">
                        {Array.from({ length: r.rating }).map((_, idx) => (
                          <Star key={idx} className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                        ))}
                      </div>
                      <p className="mt-1.5 text-sm text-slate-600">{r.comment}</p>
                    </div>
                  ))
                )}
              </div>
            </Card>
          </div>

          {/* Sticky Booking Sidebar */}
          <div className="lg:col-span-4">
            <Card className="sticky top-24 p-6">
              <div className="flex items-baseline justify-between border-b border-slate-100 pb-4">
                <div>
                  <span className="text-3xl font-extrabold text-navy-900">
                    {formatCurrency(lot.dynamicHourlyRate)}
                  </span>
                  <span className="text-sm text-slate-500">/hr</span>
                </div>
                <Badge variant={lot.demandLabel === 'Peak' ? 'amber' : 'emerald'}>
                  {lot.demandLabel} pricing
                </Badge>
              </div>

              <div className="mt-4 space-y-3.5">
                <div>
                  <Label htmlFor="start">Start time</Label>
                  <Input
                    id="start"
                    type="datetime-local"
                    value={startLocal}
                    onChange={(e) => setStartLocal(e.target.value)}
                    className="mt-1"
                  />
                </div>
                <div>
                  <Label htmlFor="end">End time</Label>
                  <Input
                    id="end"
                    type="datetime-local"
                    value={endLocal}
                    onChange={(e) => setEndLocal(e.target.value)}
                    className="mt-1"
                  />
                  {!windowValid && <p className="mt-1 text-xs text-red-600">End time must be after start time</p>}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <Label htmlFor="plate">Vehicle plate</Label>
                    <Input
                      id="plate"
                      value={vehiclePlate}
                      onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())}
                      placeholder="RJ14 PK 2026"
                      className="mt-1 uppercase"
                    />
                  </div>
                  <div>
                    <Label htmlFor="vtype">Type</Label>
                    <Select
                      id="vtype"
                      value={vehicleType}
                      onChange={(e) => setVehicleType(e.target.value as VehicleType)}
                      className="mt-1"
                    >
                      {VEHICLE_TYPES.map((vt) => (
                        <option key={vt} value={vt}>{vt}</option>
                      ))}
                    </Select>
                  </div>
                </div>

                <div className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2.5 text-xs text-blue-900">
                  <span className="font-semibold">No charge on this step.</span> Clicking below holds your bay for{' '}
                  <span className="font-bold">10 minutes</span> and takes you to checkout where you choose Sandbox UPI,
                  Card, or Pay at Gate.
                </div>

                {price && (
                  <div className="space-y-2.5">
                    {/* Promo Coupon */}
                    <div className="flex gap-1.5">
                      <Input
                        placeholder="Promo (FIRST50, PARK20, EV15)"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        className="font-mono text-xs uppercase"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-9 shrink-0"
                        onClick={async () => {
                          if (!couponInput.trim()) return;
                          try {
                            const res = await apiFetch<{ code: string; discountAmount: number; description: string }>(
                              '/bookings/apply-coupon',
                              {
                                method: 'POST',
                                body: JSON.stringify({ code: couponInput.trim(), subtotal: price.subtotal }),
                              },
                            );
                            setAppliedCoupon(res);
                            toast(`Applied ${res.code}: -${formatCurrency(res.discountAmount)}`, 'success');
                          } catch (err) {
                            setAppliedCoupon(null);
                            toast(err instanceof ApiError ? err.message : 'Invalid promo code', 'error');
                          }
                        }}
                      >
                        Apply
                      </Button>
                    </div>

                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-xs space-y-2">
                      <div className="flex justify-between text-gray-600">
                        <span>Base ({price.billedHours} hr × {price.demandMultiplier}x)</span>
                        <span className="font-semibold text-navy-900 tabular-nums">{formatCurrency(price.subtotal)}</span>
                      </div>
                      {appliedCoupon && (
                        <div className="flex justify-between text-green-700 font-semibold">
                          <span>Coupon ({appliedCoupon.code})</span>
                          <span className="tabular-nums">-{formatCurrency(appliedCoupon.discountAmount)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-gray-600">
                        <span>Platform service fee (5%)</span>
                        <span className="tabular-nums">{formatCurrency(appliedCoupon ? Math.max(0, price.subtotal - appliedCoupon.discountAmount) * 0.05 : price.serviceFee)}</span>
                      </div>
                      <div className="flex justify-between text-gray-600">
                        <span>GST (18%)</span>
                        <span className="tabular-nums">{formatCurrency(appliedCoupon ? Math.max(0, price.subtotal - appliedCoupon.discountAmount) * 1.05 * 0.18 : price.gstAmount)}</span>
                      </div>
                      <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-bold text-navy-900">
                        <span>Total Payable</span>
                        <span className="font-mono text-blue-600 tabular-nums">
                          {formatCurrency(
                            appliedCoupon
                              ? Math.round(Math.max(0, price.subtotal - appliedCoupon.discountAmount) * 1.05 * 1.18 * 100) / 100
                              : price.totalAmount,
                          )}
                        </span>
                      </div>
                      {price.reasons.length > 0 && (
                        <p className="pt-1 text-[10px] text-gray-500">{price.reasons.join(' · ')}</p>
                      )}
                    </div>
                  </div>
                )}

                <Button
                  size="lg"
                  className="w-full"
                  disabled={!selectedSlotId || !windowValid || bookMutation.isPending}
                  onClick={handleBookClick}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {bookMutation.isPending ? 'Holding bay...' : 'Reserve & Proceed to Checkout'}
                </Button>

                <p className="text-center text-[11px] text-gray-500">
                  Step 1 of 2 · You won&apos;t be marked paid until you complete checkout.
                </p>
              </div>
            </Card>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
