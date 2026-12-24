'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, Edit3, ArrowLeft, Car, X } from 'lucide-react';
import {
  FACILITY_OPTIONS,
  SLOT_TYPES,
  type PaginatedResponse,
  type ParkingLotDetailDTO,
  type ParkingLotDTO,
  type SlotStatus,
  type SlotType,
} from '@parkx/shared';
import { apiFetch, ApiError } from '@/lib/api';
import { Navbar } from '@/components/layout/Navbar';
import { ProtectedRoute } from '@/components/layout/ProtectedRoute';
import { Badge, Button, Card, Input, Label, Select, Textarea } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { formatCurrency } from '@/lib/utils';

interface LotFormState {
  id?: string;
  name: string;
  description: string;
  address: string;
  area: string;
  latitude: string;
  longitude: string;
  hourlyRate: string;
  slotCount: string;
  facilities: string[];
  isActive: boolean;
}

const emptyForm: LotFormState = {
  name: '',
  description: 'Smart sensor-enabled parking hub with 24/7 CCTV and QR check-in.',
  address: '',
  area: 'MI Road',
  latitude: '26.9150',
  longitude: '75.8150',
  hourlyRate: '40',
  slotCount: '12',
  facilities: ['CCTV', '24/7 Security', 'Lighting'],
  isActive: true,
};

function ManageLotsContent() {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [search, setSearch] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<LotFormState>(emptyForm);
  const [slotModalLotId, setSlotModalLotId] = useState<string | null>(null);
  const [newSlotCode, setNewSlotCode] = useState('');
  const [newSlotType, setNewSlotType] = useState<SlotType>('STANDARD');

  const { data } = useQuery({
    queryKey: ['admin-lots', search],
    queryFn: () =>
      apiFetch<PaginatedResponse<ParkingLotDTO>>(
        `/admin/lots?limit=100${search ? `&q=${encodeURIComponent(search)}` : ''}`,
      ),
  });

  const { data: selectedLot } = useQuery({
    queryKey: ['admin-lot-detail', slotModalLotId],
    queryFn: () => apiFetch<ParkingLotDetailDTO>(`/parking/${slotModalLotId}`),
    enabled: Boolean(slotModalLotId),
  });

  const saveLotMutation = useMutation({
    mutationFn: () => {
      const payload = {
        name: form.name,
        description: form.description,
        address: form.address,
        city: 'Jaipur',
        area: form.area,
        latitude: Number(form.latitude),
        longitude: Number(form.longitude),
        hourlyRate: Number(form.hourlyRate),
        facilities: form.facilities,
        isActive: form.isActive,
        ...(form.id ? {} : { slotCount: Number(form.slotCount) || 12 }),
      };
      return form.id
        ? apiFetch(`/admin/lots/${form.id}`, { method: 'PATCH', body: JSON.stringify(payload) })
        : apiFetch('/admin/lots', { method: 'POST', body: JSON.stringify(payload) });
    },
    onSuccess: () => {
      toast(form.id ? 'Parking lot updated' : 'Parking lot created', 'success');
      setFormOpen(false);
      setForm(emptyForm);
      queryClient.invalidateQueries({ queryKey: ['admin-lots'] });
      queryClient.invalidateQueries({ queryKey: ['admin-overview'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Save failed', 'error'),
  });

  const deleteLotMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/admin/lots/${id}`, { method: 'DELETE' }),
    onSuccess: () => {
      toast('Parking lot deleted', 'info');
      queryClient.invalidateQueries({ queryKey: ['admin-lots'] });
    },
  });

  const addSlotMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/admin/lots/${slotModalLotId}/slots`, {
        method: 'POST',
        body: JSON.stringify({
          slotCode: newSlotCode.trim().toUpperCase(),
          slotType: newSlotType,
          floor: 'G',
          priceMultiplier: newSlotType === 'EV' ? 1.25 : 1,
        }),
      }),
    onSuccess: () => {
      setNewSlotCode('');
      toast('Slot added', 'success');
      queryClient.invalidateQueries({ queryKey: ['admin-lot-detail', slotModalLotId] });
      queryClient.invalidateQueries({ queryKey: ['admin-lots'] });
    },
    onError: (err) => toast(err instanceof ApiError ? err.message : 'Could not add slot', 'error'),
  });

  const updateSlotStatusMutation = useMutation({
    mutationFn: ({ slotId, status }: { slotId: string; status: SlotStatus }) =>
      apiFetch(`/admin/slots/${slotId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status, sensorOccupied: status === 'OCCUPIED' }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['admin-lot-detail', slotModalLotId] });
      queryClient.invalidateQueries({ queryKey: ['admin-lots'] });
    },
  });

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <Link href="/admin" className="inline-flex items-center gap-1 text-xs font-semibold text-navy-600 hover:text-emerald-600">
            <ArrowLeft className="h-3.5 w-3.5" /> Back to Analytics
          </Link>
          <h1 className="mt-1 text-2xl font-extrabold text-navy-900">Parking Locations Management</h1>
        </div>
        <Button onClick={() => { setForm(emptyForm); setFormOpen(true); }}>
          <Plus className="h-4 w-4" /> Add Parking Lot
        </Button>
      </div>

      <div className="mt-5 max-w-md">
        <Input placeholder="Filter lots by name or area..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Card className="mt-5 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-500">
              <tr>
                <th className="px-4 py-3">Location</th>
                <th className="px-4 py-3">Area</th>
                <th className="px-4 py-3">Rate / Hr</th>
                <th className="px-4 py-3">Bays (Open/Total)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.items ?? []).map((lot) => (
                <tr key={lot.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-bold text-navy-900">{lot.name}</div>
                    <div className="text-[11px] text-slate-400">{lot.address}</div>
                  </td>
                  <td className="px-4 py-3">{lot.area}</td>
                  <td className="px-4 py-3 font-bold">{formatCurrency(lot.hourlyRate)}</td>
                  <td className="px-4 py-3">
                    <span className="font-semibold text-emerald-600">{lot.availableSlots}</span> / {lot.totalSlots}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={lot.isActive ? 'emerald' : 'slate'}>{lot.isActive ? 'Active' : 'Paused'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right space-x-1.5 whitespace-nowrap">
                    <Button size="sm" variant="outline" onClick={() => setSlotModalLotId(lot.id)}>
                      <Car className="h-3.5 w-3.5" /> Slots
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setForm({
                          id: lot.id,
                          name: lot.name,
                          description: lot.description,
                          address: lot.address,
                          area: lot.area,
                          latitude: String(lot.latitude),
                          longitude: String(lot.longitude),
                          hourlyRate: String(lot.hourlyRate),
                          slotCount: String(lot.totalSlots),
                          facilities: lot.facilities,
                          isActive: lot.isActive,
                        });
                        setFormOpen(true);
                      }}
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-red-600 hover:bg-red-50"
                      onClick={() => {
                        if (confirm(`Delete "${lot.name}" and all its slots?`)) {
                          deleteLotMutation.mutate(lot.id);
                        }
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Lot Create/Edit Modal */}
      {formOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <Card className="max-h-[90vh] w-full max-w-xl overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-extrabold text-navy-900">{form.id ? 'Edit Parking Lot' : 'Add Parking Lot'}</h2>
              <button onClick={() => setFormOpen(false)} className="text-slate-400 hover:text-navy-900"><X className="h-5 w-5" /></button>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Label>Name</Label>
                <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <Label>Address</Label>
                <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Area</Label>
                <Input value={form.area} onChange={(e) => setForm({ ...form, area: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Hourly Rate (₹)</Label>
                <Input type="number" value={form.hourlyRate} onChange={(e) => setForm({ ...form, hourlyRate: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Latitude</Label>
                <Input value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} className="mt-1" />
              </div>
              <div>
                <Label>Longitude</Label>
                <Input value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} className="mt-1" />
              </div>
              {!form.id && (
                <div>
                  <Label>Initial Slots</Label>
                  <Input type="number" value={form.slotCount} onChange={(e) => setForm({ ...form, slotCount: e.target.value })} className="mt-1" />
                </div>
              )}
              <div className="flex items-end">
                <label className="flex items-center gap-2 text-xs font-semibold text-navy-800 pb-2">
                  <input type="checkbox" checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} className="h-4 w-4 accent-emerald-500" />
                  Active & visible to drivers
                </label>
              </div>
              <div className="sm:col-span-2">
                <Label>Description</Label>
                <Textarea rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="mt-1" />
              </div>
              <div className="sm:col-span-2">
                <Label>Facilities</Label>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {FACILITY_OPTIONS.map((f) => {
                    const on = form.facilities.includes(f);
                    return (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setForm({ ...form, facilities: on ? form.facilities.filter((x) => x !== f) : [...form.facilities, f] })}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${on ? 'border-emerald-500 bg-emerald-50 text-emerald-700' : 'border-slate-200 text-slate-600'}`}
                      >
                        {f}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button variant="outline" onClick={() => setFormOpen(false)}>Cancel</Button>
              <Button onClick={() => saveLotMutation.mutate()} disabled={saveLotMutation.isPending}>
                {saveLotMutation.isPending ? 'Saving...' : 'Save Lot'}
              </Button>
            </div>
          </Card>
        </div>
      )}

      {/* Slot Manager Modal */}
      {slotModalLotId && selectedLot && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-sm">
          <Card className="max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-extrabold text-navy-900">{selectedLot.name} — Slots</h2>
                <p className="text-xs text-slate-500">Toggle live slot availability or add new bays.</p>
              </div>
              <button onClick={() => setSlotModalLotId(null)} className="text-slate-400 hover:text-navy-900"><X className="h-5 w-5" /></button>
            </div>

            <div className="mt-4 flex flex-wrap gap-2">
              <Input placeholder="Slot code (e.g. C01)" value={newSlotCode} onChange={(e) => setNewSlotCode(e.target.value)} className="w-40" />
              <Select value={newSlotType} onChange={(e) => setNewSlotType(e.target.value as SlotType)} className="w-36">
                {SLOT_TYPES.map((st) => <option key={st} value={st}>{st}</option>)}
              </Select>
              <Button onClick={() => addSlotMutation.mutate()} disabled={!newSlotCode.trim() || addSlotMutation.isPending}>
                Add Slot
              </Button>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {selectedLot.slots.map((s) => (
                <div key={s.id} className="rounded-xl border border-slate-200 p-3 text-xs">
                  <div className="flex items-center justify-between font-bold text-navy-900">
                    <span>{s.slotCode} ({s.slotType})</span>
                    <span className="text-[10px] text-slate-400">F:{s.floor}</span>
                  </div>
                  <select
                    value={s.status}
                    onChange={(e) => updateSlotStatusMutation.mutate({ slotId: s.id, status: e.target.value as SlotStatus })}
                    className="mt-2 w-full rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold"
                  >
                    <option value="AVAILABLE">AVAILABLE</option>
                    <option value="OCCUPIED">OCCUPIED</option>
                    <option value="RESERVED">RESERVED</option>
                    <option value="MAINTENANCE">MAINTENANCE</option>
                  </select>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </main>
  );
}

export default function AdminLotsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-slate-50">
      <Navbar />
      <ProtectedRoute requireAdmin>
        <ManageLotsContent />
      </ProtectedRoute>
    </div>
  );
}
