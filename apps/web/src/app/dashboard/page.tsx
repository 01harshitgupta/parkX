'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CalendarClock,
  Bell,
  User as UserIcon,
  Clock,
  CheckCircle2,
  XCircle,
  QrCode,
  ListChecks,
  Heart,
  RotateCcw,
} from 'lucide-react';
import {
  FACILITY_OPTIONS,
  VEHICLE_TYPES,
  type BookingDTO,
  type NotificationDTO,
  type UserDTO,
  type VehicleType,
  type WaitlistEntryDTO,
} from '@parkx/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { Navbar } from '@/components/layout/Navbar';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { Badge, Button, Card, Input, Label, Select, Skeleton } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { cn, formatCurrency, formatDateTime } from '@/lib/utils';

type TabKey = 'active' | 'history' | 'favorites' | 'waitlist' | 'notifications' | 'profile';

function DashboardContent() {
  const { user, setUser } = useAuth();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { socket } = useSocket(true);
  const [tab, setTab] = useState<TabKey>('active');

  const { data: bookings, isLoading } = useQuery({
    queryKey: ['my-bookings'],
    queryFn: () => apiFetch<BookingDTO[]>('/bookings/me'),
  });

  const { data: notifData } = useQuery({
    queryKey: ['my-notifications'],
    queryFn: () => apiFetch<{ items: NotificationDTO[]; unreadCount: number }>('/notifications'),
  });

  const { data: waitlist } = useQuery({
    queryKey: ['my-waitlist'],
    queryFn: () => apiFetch<WaitlistEntryDTO[]>('/waitlist/me'),
  });

  const { data: favorites } = useQuery({
    queryKey: ['my-favorites'],
    queryFn: () =>
      apiFetch<Array<{ id: string; name: string; city: string; area: string; hourlyRate: number; availableSlots: number; totalSlots: number }>>('/favorites'),
  });

  useEffect(() => {
    const onNotif = () => {
      queryClient.invalidateQueries({ queryKey: ['my-notifications'] });
    };
    const onBookingUpdate = () => {
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    };
    socket.on('notification:new', onNotif);
    socket.on('booking:updated', onBookingUpdate);
    return () => {
      socket.off('notification:new', onNotif);
      socket.off('booking:updated', onBookingUpdate);
    };
  }, [socket, queryClient]);

  const cancelBookingMutation = useMutation({
    mutationFn: (bookingId: string) => apiFetch(`/bookings/${bookingId}/cancel`, { method: 'POST' }),
    onSuccess: () => {
      toast('Booking cancelled & slot released', 'info');
      queryClient.invalidateQueries({ queryKey: ['my-bookings'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Cancel failed', 'error'),
  });

  const readAllMutation = useMutation({
    mutationFn: () => apiFetch('/notifications/read-all', { method: 'PATCH' }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['my-notifications'] }),
  });

  const cancelWaitlistMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/waitlist/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Removed from waitlist', 'info');
      queryClient.invalidateQueries({ queryKey: ['my-waitlist'] });
    },
  });

  // Profile form state
  const [name, setName] = useState(user?.name ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [vehiclePlate, setVehiclePlate] = useState(user?.vehiclePlate ?? '');
  const [vehicleType, setVehicleType] = useState<VehicleType>(user?.vehicleType ?? 'SEDAN');
  const [maxPrice, setMaxPrice] = useState(user?.preferredMaxPrice ? String(user.preferredMaxPrice) : '');
  const [prefFacilities, setPrefFacilities] = useState<string[]>(user?.preferredFacilities ?? []);

  const profileMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ user: UserDTO }>('/auth/me', {
        method: 'PATCH',
        body: JSON.stringify({
          name,
          phone: phone || null,
          vehiclePlate: vehiclePlate || null,
          vehicleType,
          preferredMaxPrice: maxPrice ? Number(maxPrice) : null,
          preferredFacilities: prefFacilities,
        }),
      }),
    onSuccess: (res) => {
      setUser(res.user);
      toast('Preferences saved — Smart Recommendations updated!', 'success');
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Failed to update profile', 'error'),
  });

  const activeBookings = (bookings ?? []).filter((b) => ['PENDING', 'CONFIRMED', 'CHECKED_IN'].includes(b.status));
  const historyBookings = (bookings ?? []).filter((b) => ['COMPLETED', 'CANCELLED', 'EXPIRED'].includes(b.status));
  const unread = notifData?.unreadCount ?? 0;

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Welcome, {user?.name?.split(' ')[0] ?? 'Driver'}
          </h1>
          <p className="text-sm text-slate-500">Manage reservations, QR passes, waitlist alerts, and smart preferences.</p>
        </div>
        <Link href="/explore">
          <Button>Find Parking</Button>
        </Link>
      </div>

      {/* Quick KPI row */}
      <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[
          { label: 'Active Bookings', value: activeBookings.length, icon: CalendarClock },
          { label: 'Past / Cancelled', value: historyBookings.length, icon: Clock },
          { label: 'Waitlist Entries', value: (waitlist ?? []).filter((w) => w.status === 'WAITING').length, icon: ListChecks },
          { label: 'Unread Alerts', value: unread, icon: Bell },
        ].map((kpi) => (
          <Card key={kpi.label} className="p-4">
            <div className="flex items-center justify-between text-slate-400">
              <span className="text-xs font-semibold">{kpi.label}</span>
              <kpi.icon className="h-4 w-4 text-emerald-500" />
            </div>
            <div className="mt-2 text-2xl font-extrabold text-navy-900">{kpi.value}</div>
          </Card>
        ))}
      </div>

      {/* Tabs */}
      <div className="mt-8 flex flex-wrap gap-1.5 border-b border-slate-200 pb-2">
        {[
          { key: 'active', label: `Active (${activeBookings.length})`, icon: CalendarClock },
          { key: 'history', label: `History (${historyBookings.length})`, icon: Clock },
          { key: 'favorites', label: `Saved (${favorites?.length ?? 0})`, icon: Heart },
          { key: 'waitlist', label: 'Waitlist', icon: ListChecks },
          { key: 'notifications', label: `Notifications${unread > 0 ? ` (${unread})` : ''}`, icon: Bell },
          { key: 'profile', label: 'Profile & Settings', icon: UserIcon },
        ].map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key as TabKey)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors',
              tab === t.key ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-100',
            )}
          >
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </button>
        ))}
      </div>

      <div className="mt-6">
        {(tab === 'active' || tab === 'history') && (
          <div className="space-y-4">
            {isLoading ? (
              <Skeleton className="h-32 w-full" />
            ) : (tab === 'active' ? activeBookings : historyBookings).length === 0 ? (
              <Card className="p-10 text-center">
                <p className="text-sm text-slate-500">
                  {tab === 'active' ? 'No active bookings right now.' : 'No past or cancelled bookings yet.'}
                </p>
                {tab === 'active' && (
                  <Link href="/explore" className="mt-4 inline-block">
                    <Button size="sm">Explore Jaipur Parking</Button>
                  </Link>
                )}
              </Card>
            ) : (
              (tab === 'active' ? activeBookings : historyBookings).map((b) => (
                <Card key={b.id} className="flex flex-col justify-between gap-4 p-5 sm:flex-row sm:items-center">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          b.status === 'CONFIRMED' || b.status === 'CHECKED_IN'
                            ? 'emerald'
                            : b.status === 'PENDING'
                              ? 'amber'
                              : b.status === 'CANCELLED' || b.status === 'EXPIRED'
                                ? 'red'
                                : 'slate'
                        }
                      >
                        {b.status}
                      </Badge>
                      <span className="font-mono text-xs text-slate-400">{b.bookingCode}</span>
                    </div>
                    <Link href={`/booking/${b.id}`} className="mt-1.5 block text-base font-bold text-navy-900 hover:text-emerald-600">
                      {b.lotName}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Bay <span className="font-semibold text-navy-800">{b.slotCode}</span> · {b.vehiclePlate} · {formatDateTime(b.startTime)} → {formatDateTime(b.endTime)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <div className="mr-2 text-right">
                      <div className="text-base font-extrabold text-navy-900">{formatCurrency(b.totalAmount)}</div>
                      <div className="text-[11px] text-slate-400">{b.payment?.status ?? 'PENDING'}</div>
                    </div>
                    <Link href={`/booking/${b.id}`}>
                      <Button variant="outline" size="sm">
                        <QrCode className="h-3.5 w-3.5" /> View Pass
                      </Button>
                    </Link>
                    {tab === 'history' && (
                      <Link href={`/parking/${b.lotId}`}>
                        <Button variant="navy" size="sm">
                          <RotateCcw className="h-3.5 w-3.5" /> Book Again
                        </Button>
                      </Link>
                    )}
                    {['PENDING', 'CONFIRMED'].includes(b.status) && (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-red-600 hover:bg-red-50"
                        onClick={() => cancelBookingMutation.mutate(b.id)}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </Button>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === 'favorites' && (
          <div className="grid gap-4 sm:grid-cols-2">
            {(favorites ?? []).length === 0 ? (
              <Card className="col-span-full p-10 text-center text-sm text-gray-500">
                No saved parking lots yet. Tap the heart icon on any lot in Explore to save it here.
              </Card>
            ) : (
              (favorites ?? []).map((fav) => (
                <Card key={fav.id} className="flex items-center justify-between p-5">
                  <div>
                    <Link href={`/parking/${fav.id}`} className="font-bold text-navy-900 hover:text-blue-600">{fav.name}</Link>
                    <p className="text-xs text-gray-500">{fav.area}, {fav.city} · {fav.availableSlots}/{fav.totalSlots} open</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-bold text-navy-900">{formatCurrency(fav.hourlyRate)}/hr</span>
                    <Link href={`/parking/${fav.id}`}><Button size="sm">Book</Button></Link>
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === 'waitlist' && (
          <div className="space-y-3">
            {(waitlist ?? []).length === 0 ? (
              <Card className="p-10 text-center text-sm text-slate-500">
                You are not on any parking waitlists. When a lot is full, join its waitlist for instant alerts.
              </Card>
            ) : (
              (waitlist ?? []).map((w) => (
                <Card key={w.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                  <div>
                    <Badge variant={w.status === 'NOTIFIED' ? 'emerald' : 'default'}>{w.status}</Badge>
                    <div className="mt-1 font-bold text-navy-900">{w.lotName}</div>
                    <div className="text-xs text-slate-500">
                      {w.lotArea} · {formatDateTime(w.desiredStart)} → {formatDateTime(w.desiredEnd)}
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <Link href={`/parking/${w.lotId}`}>
                      <Button size="sm" variant="outline">View Lot</Button>
                    </Link>
                    {w.status === 'WAITING' && (
                      <Button size="sm" variant="ghost" className="text-red-600" onClick={() => cancelWaitlistMutation.mutate(w.id)}>
                        Leave
                      </Button>
                    )}
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === 'notifications' && (
          <div className="space-y-3">
            {unread > 0 && (
              <div className="flex justify-end">
                <Button size="sm" variant="outline" onClick={() => readAllMutation.mutate()}>
                  <CheckCircle2 className="h-3.5 w-3.5" /> Mark all as read
                </Button>
              </div>
            )}
            {(notifData?.items ?? []).length === 0 ? (
              <Card className="p-10 text-center text-sm text-slate-500">No notifications yet.</Card>
            ) : (
              (notifData?.items ?? []).map((n) => (
                <Card key={n.id} className={cn('p-4', !n.isRead && 'border-emerald-200 bg-emerald-50/40')}>
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-navy-900">{n.title}</div>
                      <p className="mt-0.5 text-xs text-slate-600">{n.message}</p>
                    </div>
                    <span className="shrink-0 text-[11px] text-slate-400">{formatDateTime(n.createdAt)}</span>
                  </div>
                </Card>
              ))
            )}
          </div>
        )}

        {tab === 'profile' && (
          <Card className="max-w-2xl p-6 space-y-4">
            <h2 className="text-lg font-extrabold text-navy-900">Profile & Smart Preferences</h2>
            <p className="text-xs text-slate-500">
              Your preferred budget and amenities personalize the ParkX recommendation score on Explore.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <Label>Full Name</Label>
                <Input value={name} onChange={(e) => setName(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label>Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} className="mt-1" placeholder="+91 98290 ..." />
              </div>
              <div>
                <Label>Vehicle Plate</Label>
                <Input value={vehiclePlate} onChange={(e) => setVehiclePlate(e.target.value.toUpperCase())} className="mt-1 uppercase" />
              </div>
              <div>
                <Label>Vehicle Type</Label>
                <Select value={vehicleType} onChange={(e) => setVehicleType(e.target.value as VehicleType)} className="mt-1">
                  {VEHICLE_TYPES.map((vt) => <option key={vt} value={vt}>{vt}</option>)}
                </Select>
              </div>
              <div>
                <Label>Preferred Max Price (₹/hr)</Label>
                <Input type="number" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} className="mt-1" placeholder="e.g. 50" />
              </div>
            </div>
            <div>
              <Label>Preferred Amenities</Label>
              <div className="mt-2 flex flex-wrap gap-2">
                {FACILITY_OPTIONS.map((fac) => {
                  const active = prefFacilities.includes(fac);
                  return (
                    <button
                      key={fac}
                      type="button"
                      onClick={() =>
                        setPrefFacilities((prev) =>
                          active ? prev.filter((x) => x !== fac) : [...prev, fac],
                        )
                      }
                      className={cn(
                        'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                        active ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 bg-white text-slate-600',
                      )}
                    >
                      {fac}
                    </button>
                  );
                })}
              </div>
            </div>
            <Button onClick={() => profileMutation.mutate()} disabled={profileMutation.isPending}>
              {profileMutation.isPending ? 'Saving...' : 'Save Preferences'}
            </Button>
          </Card>
        )}
      </div>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <ProtectedRoute>
        <DashboardContent />
      </ProtectedRoute>
    </div>
  );
}
