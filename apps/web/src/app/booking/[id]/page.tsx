'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { QRCodeSVG } from 'qrcode.react';
import {
  CheckCircle2,
  MapPin,
  Clock,
  Car,
  QrCode,
  XCircle,
  ExternalLink,
  ArrowLeft,
  CreditCard,
  Smartphone,
  Wallet,
  AlertTriangle,
} from 'lucide-react';
import type { BookingDTO } from '@parkx/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { Navbar } from '@/components/layout/Navbar';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { Badge, Button, Card, Input, Label, Skeleton } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { cn, formatCurrency, formatDateTime } from '@/lib/utils';

type CheckoutMethod = 'SANDBOX_UPI' | 'SANDBOX_CARD' | 'PAY_AT_GATE';

function useCountdown(expiresAt: string | null) {
  const [remainingMs, setRemainingMs] = useState<number>(() =>
    expiresAt ? Math.max(0, new Date(expiresAt).getTime() - Date.now()) : 0,
  );

  useEffect(() => {
    if (!expiresAt) return;
    const tick = () => setRemainingMs(Math.max(0, new Date(expiresAt).getTime() - Date.now()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, [expiresAt]);

  const totalSec = Math.floor(remainingMs / 1000);
  const mins = String(Math.floor(totalSec / 60)).padStart(2, '0');
  const secs = String(totalSec % 60).padStart(2, '0');
  return { remainingMs, label: `${mins}:${secs}`, expired: remainingMs <= 0 };
}

function BookingDetailContent() {
  const { id } = useParams<{ id: string }>();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [method, setMethod] = useState<CheckoutMethod>('SANDBOX_UPI');
  const [upiId, setUpiId] = useState('driver@upi');
  const [processing, setProcessing] = useState(false);

  const { data: booking, isLoading } = useQuery({
    queryKey: ['booking', id],
    queryFn: () => apiFetch<BookingDTO>(`/bookings/${id}`),
  });

  const countdown = useCountdown(booking?.status === 'PENDING' ? booking.expiresAt : null);

  const confirmMutation = useMutation({
    mutationFn: async (selectedMethod: CheckoutMethod) => {
      setProcessing(true);
      // Brief realistic sandbox processing pause for paid methods
      if (selectedMethod !== 'PAY_AT_GATE') {
        await new Promise((r) => setTimeout(r, 900));
      }
      return apiFetch<BookingDTO>(`/bookings/${id}/confirm`, {
        method: 'POST',
        body: JSON.stringify({
          method: selectedMethod,
          ...(selectedMethod === 'SANDBOX_UPI' ? { upiId } : {}),
        }),
      });
    },
    onSuccess: (updated) => {
      setProcessing(false);
      toast(
        updated.payment?.status === 'PAID'
          ? 'Sandbox payment recorded — reservation confirmed!'
          : 'Reservation confirmed! Payment due at gate.',
        'success',
      );
      queryClient.invalidateQueries({ queryKey: ['booking', id] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (err) => {
      setProcessing(false);
      toast(err instanceof ApiError ? err.message : 'Checkout failed', 'error');
    },
  });

  const cancelMutation = useMutation({
    mutationFn: () => apiFetch<BookingDTO>(`/bookings/${id}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast('Booking cancelled and slot released.', 'info');
      queryClient.invalidateQueries({ queryKey: ['booking', id] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to cancel', 'error'),
  });

  const checkInMutation = useMutation({
    mutationFn: (qrToken: string) =>
      apiFetch<BookingDTO>('/bookings/check-in', {
        method: 'POST',
        body: JSON.stringify({ qrToken }),
      }),
    onSuccess: () => {
      toast('Simulated QR check-in complete! Gate opened.', 'success');
      queryClient.invalidateQueries({ queryKey: ['booking', id] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Check-in failed', 'error'),
  });

  const checkOutMutation = useMutation({
    mutationFn: () => apiFetch<BookingDTO>(`/bookings/${id}/check-out`, { method: 'POST' }),
    onSuccess: (b) => {
      toast(
        b.overstayFee > 0
          ? `Checked out! Overstay fee: ${formatCurrency(b.overstayFee)}. Bay released.`
          : 'Checked out cleanly! Bay released.',
        'success',
      );
      queryClient.invalidateQueries({ queryKey: ['booking', id] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Check-out failed', 'error'),
  });

  const extendMutation = useMutation({
    mutationFn: (minutes: number) =>
      apiFetch<BookingDTO>(`/bookings/${id}/extend`, {
        method: 'POST',
        body: JSON.stringify({ minutes }),
      }),
    onSuccess: (_b, minutes) => {
      toast(`Booking extended by +${minutes} min!`, 'success');
      queryClient.invalidateQueries({ queryKey: ['booking', id] });
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Cannot extend booking', 'error'),
  });

  if (isLoading || !booking) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-10">
        <Skeleton className="h-10 w-48" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const isPending = booking.status === 'PENDING';
  const isInactive = booking.status === 'CANCELLED' || booking.status === 'EXPIRED';
  const isPaid = booking.payment?.status === 'PAID';
  const isPayAtGate = booking.payment?.method === 'PAY_AT_GATE' && booking.payment?.status === 'PENDING';

  const badgeVariant =
    booking.status === 'CONFIRMED' || booking.status === 'CHECKED_IN'
      ? 'emerald'
      : booking.status === 'PENDING'
        ? 'amber'
        : booking.status === 'CANCELLED' || booking.status === 'EXPIRED'
          ? 'red'
          : 'default';

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-sm font-medium text-gray-600 hover:text-emerald-600">
        <ArrowLeft className="h-4 w-4" /> Back to Dashboard
      </Link>

      <div className="mt-4 grid gap-6 lg:grid-cols-12">
        {/* Left column: Booking Details / Checkout */}
        <div className="lg:col-span-7 space-y-4">
          <Card className="p-6">
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-200 pb-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge variant={badgeVariant}>{booking.status}</Badge>
                  <Badge variant={isPaid ? 'emerald' : isPayAtGate ? 'amber' : 'default'}>
                    {isPaid
                      ? 'PAID (SANDBOX)'
                      : isPayAtGate
                        ? 'UNPAID · PAY AT GATE'
                        : `PAYMENT: ${booking.payment?.status ?? 'PENDING'}`}
                  </Badge>
                </div>
                <h1 className="mt-2 text-xl font-bold text-navy-900">{booking.lotName}</h1>
                <p className="mt-0.5 flex items-center gap-1 text-xs text-gray-500">
                  <MapPin className="h-3.5 w-3.5" /> {booking.lotAddress}
                </p>
              </div>
              <div className="text-right">
                <div className="text-[11px] font-medium text-gray-500">Ref</div>
                <div className="font-mono text-sm font-bold text-navy-900">{booking.bookingCode}</div>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                <div className="text-[11px] font-semibold uppercase text-gray-500">Bay</div>
                <div className="mt-0.5 font-mono text-base font-bold text-navy-900">
                  {booking.slotCode} <span className="font-sans text-xs font-normal text-gray-500">Floor {booking.slotFloor}</span>
                </div>
              </div>
              <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
                <div className="text-[11px] font-semibold uppercase text-gray-500">Vehicle</div>
                <div className="mt-0.5 flex items-center gap-1.5 font-mono text-sm font-bold text-navy-900">
                  <Car className="h-4 w-4 text-emerald-600" /> {booking.vehiclePlate}
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2.5 text-xs text-navy-800">
              <Clock className="h-4 w-4 shrink-0 text-emerald-600" />
              <span className="font-semibold">Time window:</span>
              <span className="tabular-nums">{formatDateTime(booking.startTime)} → {formatDateTime(booking.endTime)}</span>
            </div>

            <div className="mt-4 rounded-lg bg-gray-50 p-4 text-xs space-y-1.5 border border-gray-200">
              <div className="flex justify-between"><span>Base amount</span><span className="tabular-nums">{formatCurrency(booking.baseAmount)}</span></div>
              {booking.discountAmount > 0 && (
                <div className="flex justify-between text-green-700 font-semibold">
                  <span>Promo ({booking.couponCode})</span>
                  <span className="tabular-nums">-{formatCurrency(booking.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between"><span>Platform service fee</span><span className="tabular-nums">{formatCurrency(booking.serviceFee)}</span></div>
              <div className="flex justify-between"><span>GST (18%)</span><span className="tabular-nums">{formatCurrency(booking.gstAmount)}</span></div>
              {booking.overstayFee > 0 && (
                <div className="flex justify-between text-amber-700 font-semibold">
                  <span>Overstay fee</span>
                  <span className="tabular-nums">{formatCurrency(booking.overstayFee)}</span>
                </div>
              )}
              <div className="flex justify-between border-t border-gray-200 pt-2 text-sm font-bold text-navy-900">
                <span>Total Amount</span>
                <span className="font-mono tabular-nums text-navy-900">{formatCurrency(booking.totalAmount)}</span>
              </div>
              {booking.extendedMinutes > 0 && (
                <p className="text-[11px] text-blue-600 font-medium">Extended by +{booking.extendedMinutes} min total.</p>
              )}
            </div>
          </Card>

          {/* HONEST STEP 2 CHECKOUT PANEL */}
          {isPending && (
            <Card className="border-amber-300 p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-base font-bold text-navy-900">Complete Checkout (Step 2 of 2)</h2>
                  <p className="text-xs text-gray-500">Your bay is held, not paid yet. Choose how you want to confirm.</p>
                </div>
                <Badge variant={countdown.expired ? 'red' : 'amber'} className="font-mono text-xs">
                  Hold: {countdown.label}
                </Badge>
              </div>
              <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-amber-100">
                <div
                  className="h-full rounded-full bg-amber-500 transition-all duration-1000"
                  style={{ width: `${Math.min(100, Math.max(0, (countdown.remainingMs / (10 * 60_000)) * 100))}%` }}
                />
              </div>

              <div className="mt-3 flex items-start gap-2 rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-900">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-blue-600" />
                <span>
                  <strong>Demo / Sandbox Mode:</strong> ParkX uses zero-budget simulated payments — no real money is
                  deducted from your bank. Pick <strong>Pay at Gate</strong> if you want to keep the booking unpaid until arrival.
                </span>
              </div>

              <div className="mt-4 space-y-2.5">
                {[
                  { id: 'SANDBOX_UPI' as CheckoutMethod, title: 'UPI (Sandbox Demo)', desc: 'Simulate instant UPI payment', icon: Smartphone },
                  { id: 'SANDBOX_CARD' as CheckoutMethod, title: 'Card (Sandbox Demo)', desc: 'Test Visa •••• 4242', icon: CreditCard },
                  { id: 'PAY_AT_GATE' as CheckoutMethod, title: 'Pay at Gate (Unpaid)', desc: 'Confirm slot now, pay cash/FASTag on arrival', icon: Wallet },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setMethod(opt.id)}
                    className={cn(
                      'flex w-full items-center gap-3 rounded-lg border p-3.5 text-left transition-colors',
                      method === opt.id
                        ? 'border-emerald-500 bg-blue-50/50 ring-1 ring-emerald-500'
                        : 'border-gray-200 bg-white hover:bg-gray-50',
                    )}
                  >
                    <opt.icon className={cn('h-5 w-5 shrink-0', method === opt.id ? 'text-emerald-600' : 'text-gray-400')} />
                    <div className="flex-1">
                      <div className="text-sm font-semibold text-navy-900">{opt.title}</div>
                      <div className="text-xs text-gray-500">{opt.desc}</div>
                    </div>
                  </button>
                ))}
              </div>

              {method === 'SANDBOX_UPI' && (
                <div className="mt-3">
                  <Label htmlFor="upi">Demo UPI ID</Label>
                  <Input id="upi" value={upiId} onChange={(e) => setUpiId(e.target.value)} className="mt-1 font-mono" />
                </div>
              )}

              <div className="mt-5 flex flex-wrap gap-2.5">
                <Button
                  size="lg"
                  className="flex-1"
                  disabled={processing || confirmMutation.isPending || countdown.expired}
                  onClick={() => confirmMutation.mutate(method)}
                >
                  <CheckCircle2 className="h-4 w-4" />
                  {processing
                    ? 'Processing sandbox checkout...'
                    : method === 'PAY_AT_GATE'
                      ? 'Confirm (Pay at Gate)'
                      : `Simulate Pay ${formatCurrency(booking.totalAmount)}`}
                </Button>
                <Button
                  variant="outline"
                  size="lg"
                  onClick={() => cancelMutation.mutate()}
                  disabled={cancelMutation.isPending}
                  className="text-red-600 border-red-200 hover:bg-red-50"
                >
                  Release Hold
                </Button>
              </div>
            </Card>
          )}

          {/* Post-Checkout Actions */}
          {!isPending && (
            <div className="flex flex-wrap gap-2">
              {booking.status === 'CONFIRMED' && (
                <Button onClick={() => checkInMutation.mutate(booking.qrToken)} disabled={checkInMutation.isPending}>
                  <QrCode className="h-4 w-4" /> Simulate Gate QR Scan
                </Button>
              )}
              {['CONFIRMED', 'CHECKED_IN'].includes(booking.status) && (
                <>
                  <Button variant="navy" onClick={() => extendMutation.mutate(30)} disabled={extendMutation.isPending}>
                    +30 min
                  </Button>
                  <Button variant="navy" onClick={() => extendMutation.mutate(60)} disabled={extendMutation.isPending}>
                    +60 min
                  </Button>
                  <Button variant="outline" onClick={() => checkOutMutation.mutate()} disabled={checkOutMutation.isPending}>
                    Check Out & Free Bay
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => cancelMutation.mutate()}
                    disabled={cancelMutation.isPending}
                    className="text-red-600 border-red-200 hover:bg-red-50"
                  >
                    <XCircle className="h-4 w-4" /> Cancel
                  </Button>
                </>
              )}
              <a
                href={`https://www.openstreetmap.org/directions?to=${booking.lotLat},${booking.lotLng}`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="ghost">
                  Directions <ExternalLink className="h-4 w-4" />
                </Button>
              </a>
            </div>
          )}
        </div>

        {/* Right column: QR Pass */}
        <div className="lg:col-span-5">
          <Card className="sticky top-24 p-6 text-center">
            <div className={cn('mx-auto inline-flex rounded-xl border p-4 bg-white', (isPending || isInactive) && 'opacity-35 grayscale')}>
              <QRCodeSVG value={booking.qrToken} size={172} level="M" fgColor="#111827" />
            </div>
            <h3 className="mt-4 text-sm font-bold text-navy-900">
              {isInactive
                ? `QR Pass Inactive (${booking.status})`
                : isPending
                  ? 'QR Pass Activates After Checkout'
                  : 'Simulated Entry QR Pass'}
            </h3>
            <p className="mt-1 text-xs text-gray-500">
              {isInactive
                ? 'This reservation was released and the pass can no longer be used for entry.'
                : isPending
                  ? 'Choose a payment method or Pay at Gate to activate this pass.'
                  : isPayAtGate
                    ? `Show at entry · Pay ${formatCurrency(booking.totalAmount)} at gate.`
                    : 'Scan at entry boom barrier (demo check-in).'}
            </p>
            <div className="mt-3 break-all rounded-md bg-gray-50 px-2.5 py-1.5 font-mono text-[10px] text-gray-500 border border-gray-200">
              {booking.qrToken}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

export default function BookingPage() {
  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA]">
      <Navbar />
      <ProtectedRoute>
        <BookingDetailContent />
      </ProtectedRoute>
    </div>
  );
}
