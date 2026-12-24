'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  MapPin,
  ArrowRight,
  Clock,
  ShieldCheck,
  QrCode,
  Zap,
  ChevronRight,
} from 'lucide-react';
import type { CitySummaryDTO, PublicStatsDTO } from '@parkx/shared';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button, Card, Input, Select } from '@/components/ui/primitives';

export default function LandingPage() {
  const router = useRouter();
  const [city, setCity] = useState('Jaipur');
  const [query, setQuery] = useState('');

  const { data: stats } = useQuery({
    queryKey: ['public-stats'],
    queryFn: () => apiFetch<PublicStatsDTO>('/parking/stats'),
  });

  const { data: cities } = useQuery({
    queryKey: ['parking-cities'],
    queryFn: () => apiFetch<CitySummaryDTO[]>('/parking/cities'),
  });

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const params = new URLSearchParams();
    if (city && city !== 'ALL') params.set('city', city);
    if (query.trim()) params.set('q', query.trim());
    const match = (cities ?? []).find((c) => c.city.toLowerCase() === city.toLowerCase());
    if (match) {
      params.set('lat', String(match.lat.toFixed(4)));
      params.set('lng', String(match.lng.toFixed(4)));
    }
    router.push(`/explore?${params.toString()}`);
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F5F7FA]">
      <Navbar />

      <main className="flex-1">
        {/* Crisp Daylight Split Utility Hero (SpotHero / ParkMobile inspired) */}
        <section className="border-b border-gray-200 bg-white">
          <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-16 lg:px-8">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700">
                <span>Live in {stats?.cityCount ?? 6} Indian cities</span>
                <span className="text-blue-300">·</span>
                <span className="tabular-nums">{stats?.totalLocations ?? 124} locations</span>
              </div>

              <h1 className="mt-4 text-4xl font-bold tracking-tight text-navy-900 sm:text-5xl leading-[1.08]">
                Book parking before you leave the driveway.
              </h1>
              <p className="mt-3 max-w-xl text-base text-gray-600 leading-relaxed">
                Compare live open bays, hourly rates, and EV chargers across Jaipur, Gurugram,
                Hyderabad, Bengaluru, Pune, and Chandigarh. Lock a slot with a 10-minute hold and
                check out only when you choose to pay.
              </p>

              {/* Inline Booking Search Card */}
              <form
                onSubmit={handleSearch}
                className="mt-7 flex flex-col gap-2.5 rounded-xl border border-gray-200 bg-gray-50 p-2.5 sm:flex-row"
              >
                <Select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="h-11 sm:w-44 font-semibold"
                >
                  <option value="ALL">All Cities</option>
                  {(cities ?? []).map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city} ({c.lotCount})
                    </option>
                  ))}
                </Select>

                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Area, mall, metro, or tech park..."
                    className="h-11 pl-9"
                  />
                </div>

                <Button type="submit" size="lg" className="h-11 px-6 shrink-0">
                  Search Spots
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              {/* Compact tabular stats strip */}
              <div className="mt-7 grid grid-cols-2 gap-4 border-t border-gray-200 pt-5 sm:grid-cols-4">
                {[
                  { label: 'Locations', value: stats ? String(stats.totalLocations) : '—' },
                  { label: 'Open bays now', value: stats ? String(stats.availableSlots) : '—', accent: true },
                  { label: 'Total capacity', value: stats ? String(stats.totalSlots) : '—' },
                  { label: 'Avg rate / hr', value: stats ? `₹${stats.avgHourlyRate}` : '—' },
                ].map((s) => (
                  <div key={s.label}>
                    <div className={`text-xl font-bold tabular-nums ${s.accent ? 'text-green-600' : 'text-navy-900'}`}>
                      {s.value}
                    </div>
                    <div className="text-xs font-medium text-gray-500">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Crisp Live City Directory Board */}
            <div className="lg:col-span-5">
              <Card className="overflow-hidden">
                <div className="flex items-center justify-between border-b border-gray-200 bg-gray-50 px-4 py-3">
                  <span className="text-xs font-bold uppercase tracking-wide text-gray-600">
                    Active Parking Markets
                  </span>
                  <span className="font-mono text-[11px] text-gray-500">LIVE · INR/HR</span>
                </div>
                <div className="divide-y divide-gray-100">
                  {(cities ?? []).map((c) => (
                    <Link
                      key={c.city}
                      href={`/explore?city=${encodeURIComponent(c.city)}&lat=${c.lat.toFixed(4)}&lng=${c.lng.toFixed(4)}`}
                      className="flex items-center justify-between px-4 py-3.5 transition-colors hover:bg-blue-50/50"
                    >
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 items-center justify-center rounded-md bg-gray-100 text-xs font-bold text-navy-900 font-mono">
                          {c.city.slice(0, 3).toUpperCase()}
                        </span>
                        <div>
                          <div className="text-sm font-semibold text-navy-900">{c.city}</div>
                          <div className="text-xs text-gray-500">{c.lotCount} simulated facilities</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold tabular-nums text-navy-900">
                          ₹{c.avgRate}
                          <span className="text-xs font-normal text-gray-500">/hr</span>
                        </span>
                        <ChevronRight className="h-4 w-4 text-gray-400" />
                      </div>
                    </Link>
                  ))}
                </div>
              </Card>
            </div>
          </div>
        </section>

        {/* How it works — clean 3-column utility strip */}
        <section id="how-it-works" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
            <h2 className="text-2xl font-bold tracking-tight text-navy-900">How reservations work</h2>
            <Link href="/explore" className="text-sm font-semibold text-emerald-600 hover:underline">
              Open live map →
            </Link>
          </div>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              {
                icon: MapPin,
                title: '1. Pick a bay on the map',
                text: 'Filter by city, max price, EV charging, or open-now status. Distances and scores update live.',
              },
              {
                icon: Clock,
                title: '2. Hold for 10 minutes',
                text: 'Clicking Reserve locks your bay in PostgreSQL (no double-booking) as a PENDING hold without charging you.',
              },
              {
                icon: QrCode,
                title: '3. Choose payment & check in',
                text: 'Pay via Sandbox UPI/Card or select Pay at Gate. You get a QR pass and real payment status tracking.',
              },
            ].map((item) => (
              <Card key={item.title} className="p-5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-emerald-600">
                  <item.icon className="h-4 w-4" />
                </div>
                <h3 className="mt-3.5 text-sm font-bold text-navy-900">{item.title}</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-gray-600">{item.text}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* City Grid & Popular Hubs */}
        <section id="popular" className="border-t border-gray-200 bg-white py-14">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {[
                { icon: ShieldCheck, title: 'Double-booking impossible', text: 'Enforced at the database layer via PostgreSQL GiST exclusion constraints over half-open time ranges.' },
                { icon: Zap, title: 'EV & amenity filtering', text: 'Dedicated filters for EV chargers, covered decks, FASTag entry, and 24/7 monitored facilities.' },
                { icon: Clock, title: 'Honest checkout flow', text: 'Pending holds show a live countdown timer. Choose Sandbox UPI, Sandbox Card, or Pay at Gate.' },
              ].map((feat) => (
                <div key={feat.title} className="rounded-xl border border-gray-200 bg-gray-50 p-5">
                  <feat.icon className="h-5 w-5 text-emerald-600" />
                  <h3 className="mt-3 text-sm font-bold text-navy-900">{feat.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">{feat.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
