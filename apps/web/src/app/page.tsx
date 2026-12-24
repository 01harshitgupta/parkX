'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Search,
  ArrowRight,
  Zap,
  ShieldCheck,
  QrCode,
  Activity,
  ChevronRight,
  MapPin,
  Timer,
  Building2,
  Tag,
  Layers,
  Car,
} from 'lucide-react';
import type { CitySummaryDTO, PublicStatsDTO } from '@parkx/shared';
import { apiFetch } from '@/lib/api';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button, Select } from '@/components/ui/primitives';

const BAY_LABELS = [
  'A1', 'A2', 'A3', 'A4', 'A5', 'A6',
  'B1', 'B2', 'B3', 'B4', 'B5', 'B6',
  'C1', 'C2', 'C3', 'C4', 'C5', 'C6',
];

function LiveDeckWidget({ cities }: { cities: CitySummaryDTO[] }) {
  const [occupied, setOccupied] = useState<Set<number>>(() => new Set([1, 4, 7, 8, 12, 15]));
  const [activeCityIdx, setActiveCityIdx] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setOccupied((prev) => {
        const next = new Set(prev);
        const toggleIdx = Math.floor(Math.random() * BAY_LABELS.length);
        if (next.has(toggleIdx)) next.delete(toggleIdx);
        else next.add(toggleIdx);
        return next;
      });
    }, 1800);
    return () => clearInterval(id);
  }, []);

  const currentCity = cities[activeCityIdx];
  const openCount = BAY_LABELS.length - occupied.size;

  return (
    <div className="glass-dark rounded-2xl p-5 shadow-elevated">
      <div className="flex items-center justify-between border-b border-white/10 pb-3.5">
        <div>
          <div className="flex items-center gap-2 text-xs font-semibold text-cyan-400">
            <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse" />
            LIVE BAY TELEMETRY
          </div>
          <div className="mt-1 font-display text-lg font-bold text-white">
            {currentCity ? `${currentCity.city} Hub` : 'Jaipur Central Deck'}
          </div>
        </div>
        <div className="text-right">
          <div className="font-mono text-2xl font-bold text-white tabular-nums">{openCount}/{BAY_LABELS.length}</div>
          <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">Open Bays</div>
        </div>
      </div>

      {/* Animated parking bay grid */}
      <div className="mt-4 grid grid-cols-6 gap-2">
        {BAY_LABELS.map((code, idx) => {
          const isBusy = occupied.has(idx);
          const isEv = idx < 2;
          return (
            <div
              key={code}
              className={`relative flex flex-col items-center justify-center rounded-lg border py-2.5 transition-all duration-500 ${
                isBusy
                  ? 'border-white/10 bg-white/5 text-slate-500'
                  : isEv
                    ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-200'
                    : 'border-blue-500/50 bg-blue-600/25 text-blue-100'
              }`}
            >
              <Car className={`h-3.5 w-3.5 ${isBusy ? 'opacity-30' : 'opacity-100'}`} />
              <span className="mt-1 font-mono text-[10px] font-bold">{code}</span>
              {isEv && !isBusy && <Zap className="absolute right-1 top-1 h-2.5 w-2.5 text-cyan-300" />}
            </div>
          );
        })}
      </div>

      {/* Quick city switcher inside widget */}
      <div className="mt-4 grid grid-cols-3 gap-1.5 border-t border-white/10 pt-3.5">
        {cities.slice(0, 6).map((c, idx) => (
          <button
            key={c.city}
            type="button"
            onClick={() => setActiveCityIdx(idx)}
            className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
              idx === activeCityIdx
                ? 'bg-blue-600 text-white'
                : 'bg-white/5 text-slate-300 hover:bg-white/10'
            }`}
          >
            {c.city}
          </button>
        ))}
      </div>

      <div className="mt-3.5 flex items-center justify-between text-[11px] text-slate-400">
        <span className="font-mono">AVG: ₹{currentCity?.avgRate ?? 42}/hr · GiST LOCKED</span>
        <span className="text-cyan-400 font-semibold">Simulated IoT</span>
      </div>
    </div>
  );
}

export default function LandingPage() {
  const router = useRouter();
  const [city, setCity] = useState('ALL');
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
    <div className="flex min-h-screen flex-col bg-[#F6F8FB]">
      <Navbar />

      <main className="flex-1">
        {/* Flagship Obsidian Blueprint Hero */}
        <section className="relative overflow-hidden bg-[#0A0D12] text-white">
          <div className="bg-blueprint absolute inset-0" />
          <div className="pointer-events-none absolute -top-24 right-0 h-[420px] w-[520px] rounded-full bg-blue-600/20 blur-[120px]" />
          <div className="pointer-events-none absolute bottom-0 left-0 h-[320px] w-[420px] rounded-full bg-cyan-500/12 blur-[110px]" />

          <div className="relative mx-auto grid max-w-7xl gap-12 px-4 py-16 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-24 lg:px-8">
            <div className="lg:col-span-7">
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-medium text-slate-200 backdrop-blur">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-400" />
                <span>{stats?.cityCount ?? 6} Indian cities</span>
                <span className="text-white/25">·</span>
                <span className="font-mono tabular-nums text-cyan-300">{stats?.totalLocations ?? 124} live lots</span>
                <span className="text-white/25">·</span>
                <span className="text-slate-300">Zero double-booking</span>
              </div>

              <h1 className="mt-6 font-display text-4xl font-bold tracking-[-0.03em] text-white sm:text-6xl leading-[1.03]">
                The operating system for{' '}
                <span className="bg-gradient-to-r from-blue-400 via-cyan-300 to-blue-400 bg-clip-text text-transparent">
                  smart parking
                </span>
                .
              </h1>

              <p className="mt-5 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
                Find open bays with landmark autocomplete and clustered maps. Hold your slot for 10
                minutes without getting charged, apply promo codes like <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-cyan-300">FIRST50</code>, extend mid-trip, and check out via QR.
              </p>

              {/* Floating Studio Search Bar */}
              <form
                onSubmit={handleSearch}
                className="mt-8 flex flex-col gap-2 rounded-2xl border border-white/15 bg-white p-2 shadow-elevated sm:flex-row"
              >
                <select
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="h-12 rounded-xl bg-gray-100 px-3 text-sm font-semibold text-navy-900 sm:w-44 focus:outline-none"
                >
                  <option value="ALL">All 6 Cities</option>
                  {(cities ?? []).map((c) => (
                    <option key={c.city} value={c.city}>
                      {c.city} ({c.lotCount})
                    </option>
                  ))}
                </select>

                <div className="relative flex-1">
                  <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search mall, metro, IT park, or landmark..."
                    className="h-12 w-full rounded-lg bg-transparent pl-10 pr-4 text-sm font-medium text-navy-900 placeholder:text-gray-400 focus:outline-none"
                  />
                </div>

                <Button type="submit" size="lg" className="h-12 rounded-xl bg-blue-600 px-6 text-white hover:bg-blue-700 shadow-glow shrink-0">
                  Explore Map
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              {/* Stats row */}
              <div className="mt-8 grid grid-cols-2 gap-6 border-t border-white/10 pt-6 sm:grid-cols-4">
                {[
                  { label: 'Active Lots', value: stats ? `${stats.totalLocations}` : '—' },
                  { label: 'Open Right Now', value: stats ? `${stats.availableSlots}` : '—', hi: true },
                  { label: 'Smart Bays', value: stats ? `${stats.totalSlots}` : '—' },
                  { label: 'Avg Hourly Rate', value: stats ? `₹${stats.avgHourlyRate}` : '—' },
                ].map((s) => (
                  <div key={s.label}>
                    <div className={`font-display text-2xl font-bold tabular-nums ${s.hi ? 'text-cyan-400' : 'text-white'}`}>
                      {s.value}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">{s.label}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Right: Animated Live Bay Telemetry Card */}
            <div className="lg:col-span-5">
              <LiveDeckWidget cities={cities ?? []} />
            </div>
          </div>
        </section>

        {/* City Matrix */}
        <section id="cities" className="bg-dots-light border-b border-gray-200 py-16">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
              <div>
                <div className="text-xs font-bold uppercase tracking-widest text-blue-600">Coverage</div>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-navy-900">
                  Pick your city & jump straight to open bays
                </h2>
              </div>
              <Link href="/explore">
                <Button variant="navy">
                  Browse All 6 Cities <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
            </div>

            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {(cities ?? []).map((c) => (
                <Link
                  key={c.city}
                  href={`/explore?city=${encodeURIComponent(c.city)}&lat=${c.lat.toFixed(4)}&lng=${c.lng.toFixed(4)}`}
                  className="group relative overflow-hidden rounded-2xl border border-gray-200 bg-white p-6 shadow-soft transition-all duration-200 hover:-translate-y-1 hover:border-blue-400 hover:shadow-card"
                >
                  <div className="flex items-start justify-between">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-navy-900 font-mono text-xs font-bold text-white transition-colors group-hover:bg-blue-600">
                      {c.city.slice(0, 3).toUpperCase()}
                    </span>
                    <span className="rounded-full bg-gray-100 px-3 py-1 font-mono text-xs font-bold text-navy-900 tabular-nums">
                      ₹{c.avgRate}/hr avg
                    </span>
                  </div>
                  <h3 className="mt-5 font-display text-xl font-bold text-navy-900 flex items-center justify-between">
                    {c.city}
                    <ChevronRight className="h-5 w-5 text-gray-300 transition-transform group-hover:translate-x-1 group-hover:text-blue-600" />
                  </h3>
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                    <MapPin className="h-3.5 w-3.5 text-blue-600" />
                    {c.lotCount} simulated smart locations
                  </p>
                </Link>
              ))}
            </div>
          </div>
        </section>

        {/* Bento Feature Grid */}
        <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <div className="text-xs font-bold uppercase tracking-widest text-blue-600">Platform Architecture</div>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-tight text-navy-900">
              Built like real urban mobility software
            </h2>
          </div>

          <div className="mt-8 grid gap-4 md:grid-cols-6">
            <div className="md:col-span-4 rounded-2xl border border-gray-200 bg-navy-900 p-7 text-white shadow-card">
              <ShieldCheck className="h-7 w-7 text-cyan-400" />
              <h3 className="mt-4 font-display text-2xl font-bold">Database-enforced zero double-booking</h3>
              <p className="mt-2 max-w-lg text-sm leading-relaxed text-slate-300">
                Every booking & extension executes inside a PostgreSQL transaction protected by{' '}
                <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-cyan-300">SELECT ... FOR UPDATE</code>{' '}
                and a partial <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-cyan-300">btree_gist</code>{' '}
                exclusion constraint, plus <code className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-xs text-cyan-300">Idempotency-Key</code> replay safety.
              </p>
            </div>

            <div className="md:col-span-2 rounded-2xl border border-blue-200 bg-blue-600 p-7 text-white shadow-glow">
              <Tag className="h-7 w-7 text-blue-100" />
              <h3 className="mt-4 font-display text-xl font-bold">Live Promo Codes</h3>
              <p className="mt-2 text-sm text-blue-100">
                Try <span className="font-mono font-bold text-white">FIRST50</span>,{' '}
                <span className="font-mono font-bold text-white">PARK20</span>, or{' '}
                <span className="font-mono font-bold text-white">EV15</span> at checkout.
              </p>
            </div>

            {[
              { icon: Layers, title: 'Clustered Maps & Geocode', text: 'Leaflet marker clustering for all 124 lots plus live OpenStreetMap Nominatim landmark autocomplete cached in Redis.' },
              { icon: Timer, title: 'Honest 2-Step Checkout', text: '10-minute PENDING hold with countdown bar. Pay via Sandbox UPI/Card or pick Pay at Gate — never falsely marked paid.' },
              { icon: QrCode, title: 'Extend & Check-Out', text: 'Extend +30/+60/+120 min safely mid-trip, scan QR to check in, check out with overstay calculation, or auto-complete.' },
            ].map((item) => (
              <div key={item.title} className="md:col-span-2 rounded-2xl border border-gray-200 bg-white p-6 shadow-soft">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <item.icon className="h-5 w-5" />
                </div>
                <h3 className="mt-4 font-display text-lg font-bold text-navy-900">{item.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-gray-600">{item.text}</p>
              </div>
            ))}

            <div className="md:col-span-3 rounded-2xl border border-gray-200 bg-white p-6 shadow-soft flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-cyan-400">
                <Building2 className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-navy-900">Multi-Tenant Lot Owner Portal</h3>
                <p className="mt-1 text-sm text-gray-600">
                  Sign in as <span className="font-mono text-xs font-semibold text-navy-900">owner@parkx.in</span> to manage only your assigned lots, view scoped revenue charts, and export CSV reports.
                </p>
              </div>
            </div>

            <div className="md:col-span-3 rounded-2xl border border-gray-200 bg-white p-6 shadow-soft flex items-start gap-4">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <h3 className="font-display text-lg font-bold text-navy-900">Real-Time Socket.IO + Redis</h3>
                <p className="mt-1 text-sm text-gray-600">
                  Room-scoped WebSocket updates push live bay toggles, expiry releases, waitlist alerts, and analytics refreshes with zero stale cache bugs.
                </p>
              </div>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
