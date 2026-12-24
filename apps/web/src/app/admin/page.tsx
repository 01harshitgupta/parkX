'use client';

import React, { useEffect } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from 'recharts';
import {
  Building2,
  Car,
  IndianRupee,
  Activity,
  Database,
  Cpu,
  RefreshCw,
  Settings2,
  Download,
} from 'lucide-react';
import type { AdminOverviewDTO } from '@parkx/shared';
import { apiFetch, API_URL, getAccessToken } from '@/lib/api';
import { useAuth } from '@/hooks/useAuth';
import { useSocket } from '@/hooks/useSocket';
import { Navbar } from '@/components/layout/Navbar';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { Badge, Button, Card, Skeleton } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatCurrency, formatDateTime } from '@/lib/utils';

function AdminContent() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { isOwner } = useAuth();
  const { socket } = useSocket(true);

  const handleExportCsv = async () => {
    try {
      const token = getAccessToken();
      const res = await fetch(`${API_URL}/admin/bookings/export`, {
        credentials: 'include',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('Export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'parkx-bookings-report.csv';
      a.click();
      URL.revokeObjectURL(url);
      toast('Bookings CSV report downloaded!', 'success');
    } catch {
      toast('Failed to export CSV report', 'error');
    }
  };

  const { data, isLoading, refetch } = useQuery({
    queryKey: ['admin-overview'],
    queryFn: () => apiFetch<AdminOverviewDTO>('/admin/overview'),
  });

  useEffect(() => {
    const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    socket.on('admin:booking-updated', refresh);
    socket.on('admin:lot-updated', refresh);
    return () => {
      socket.off('admin:booking-updated', refresh);
      socket.off('admin:lot-updated', refresh);
    };
  }, [socket, queryClient]);

  const expiryMutation = useMutation({
    mutationFn: () => apiFetch<{ expiredCount: number }>('/admin/workers/expiry', { method: 'POST' }),
    onSuccess: (res) => {
      toast(`Expiry worker ran: ${res.expiredCount} pending hold(s) released.`, 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
  });

  if (isLoading || !data) {
    return (
      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
        <Skeleton className="h-12 w-72" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-28" />)}
        </div>
        <Skeleton className="h-80 w-full" />
      </main>
    );
  }

  const { totals } = data;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold text-navy-900">
              {isOwner ? 'Lot Owner Portal' : 'Admin Operations Console'}
            </h1>
            {isOwner && <Badge variant="slate">Multi-Tenant Scoped</Badge>}
            <Badge variant={data.postgisEnabled ? 'emerald' : 'slate'}>
              <Database className="h-3 w-3" /> {data.postgisEnabled ? 'PostGIS Active' : 'Haversine + B-Tree'}
            </Badge>
            <Badge variant={data.redisConnected ? 'emerald' : 'amber'}>
              <Cpu className="h-3 w-3" /> {data.redisConnected ? 'Redis Connected' : 'Redis Fallback'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            {isOwner
              ? 'Scoped analytics for only the parking facilities assigned to your owner account.'
              : 'Live telemetry, occupancy trends, and simulated revenue analytics from PostgreSQL.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-4 w-4" /> Export CSV
          </Button>
          {!isOwner && (
            <Button variant="outline" size="sm" onClick={() => expiryMutation.mutate()} disabled={expiryMutation.isPending}>
              <RefreshCw className="h-4 w-4" /> Run Expiry Worker
            </Button>
          )}
          <Button variant="outline" size="sm" onClick={() => refetch()}>Refresh</Button>
          <Link href="/admin/lots">
            <Button size="sm">
              <Settings2 className="h-4 w-4" /> Manage Lots & Slots
            </Button>
          </Link>
        </div>
      </div>

      {/* KPIs */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Parking Locations</span>
            <Building2 className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-navy-900">{totals.locations}</div>
          <div className="mt-1 text-xs text-slate-500">{totals.activeLocations} active · {totals.totalUsers} users</div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Capacity</span>
            <Car className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-navy-900">{totals.slots}</div>
          <div className="mt-1 text-xs text-slate-500">
            <span className="font-semibold text-emerald-600">{totals.availableSlots} open</span> · {totals.occupiedSlots} occupied · {totals.reservedSlots} reserved
          </div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Network Occupancy</span>
            <Activity className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-navy-900">{totals.occupancyRate}%</div>
          <div className="mt-1 text-xs text-slate-500">{totals.activeReservations} active reservations</div>
        </Card>

        <Card className="p-5">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Simulated Revenue</span>
            <IndianRupee className="h-4 w-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-3xl font-extrabold text-navy-900">{formatCurrency(totals.simulatedRevenue)}</div>
          <div className="mt-1 text-xs text-slate-500">{totals.totalBookings} total bookings</div>
        </Card>
      </div>

      {/* Charts */}
      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="text-base font-bold text-navy-900">Revenue Trend (Last 14 Days)</h2>
          <p className="text-xs text-slate-500">Simulated INR revenue from confirmed & completed bookings</p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.revenueByDay}>
                <defs>
                  <linearGradient id="emeraldGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2563EB" stopOpacity={0.22} />
                    <stop offset="95%" stopColor="#2563EB" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#6B7280' }} />
                <YAxis tick={{ fontSize: 11, fill: '#6B7280' }} />
                <Tooltip formatter={(value: number) => [`₹${value.toLocaleString('en-IN')}`, 'Revenue']} />
                <Area type="monotone" dataKey="revenue" stroke="#2563EB" strokeWidth={2} fill="url(#emeraldGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="text-base font-bold text-navy-900">Occupancy by Area (%)</h2>
          <p className="text-xs text-slate-500">Live utilization across top Jaipur zones</p>
          <div className="mt-4 h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.occupancyByArea} layout="vertical" margin={{ left: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} />
                <YAxis type="category" dataKey="area" width={105} tick={{ fontSize: 11, fill: '#0F172A' }} />
                <Tooltip formatter={(value: number) => [`${value}%`, 'Occupancy']} />
                <Bar dataKey="occupancyRate" fill="#0F172A" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Peak Hours & Recent Reservations */}
      <div className="mt-6 grid gap-6 lg:grid-cols-12">
        <Card className="p-6 lg:col-span-5">
          <h2 className="text-base font-bold text-navy-900">Peak Booking Hours</h2>
          <div className="mt-4 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.peakHours}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="hour" tick={{ fontSize: 10, fill: '#64748B' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#64748B' }} />
                <Tooltip formatter={(value: number) => [`${value}`, 'Bookings']} />
                <Bar dataKey="bookings" fill="#2563EB" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card className="overflow-hidden lg:col-span-7">
          <div className="border-b border-slate-100 p-5">
            <h2 className="text-base font-bold text-navy-900">Recent Reservations</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Driver</th>
                  <th className="px-4 py-3">Location / Bay</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.recentBookings.map((b) => (
                  <tr key={b.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-navy-900">{b.bookingCode}</td>
                    <td className="px-4 py-3">{b.userName ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="font-semibold text-navy-900">{b.lotName}</div>
                      <div className="text-[11px] text-slate-400">Bay {b.slotCode} · {formatDateTime(b.startTime)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <Badge
                        variant={
                          b.status === 'CONFIRMED' || b.status === 'CHECKED_IN'
                            ? 'emerald'
                            : b.status === 'CANCELLED' || b.status === 'EXPIRED'
                              ? 'red'
                              : 'slate'
                        }
                      >
                        {b.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-3 text-right font-bold">{formatCurrency(b.totalAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </main>
  );
}

export default function AdminDashboardPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <ProtectedRoute requireAdmin>
        <AdminContent />
      </ProtectedRoute>
    </div>
  );
}
