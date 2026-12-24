# ParkX — Smart Parking Space Finder

> **Find Parking. Save Time. Park Smart.**

ParkX is a full-stack, zero-budget, open-source smart parking discovery and reservation platform built as a production-grade modular monolith. Drivers discover nearby parking across **124 simulated locations in 6 Indian cities** (*Jaipur, Bengaluru, Gurugram, Hyderabad, Pune, Chandigarh*), inspect live availability on a **clustered OpenStreetMap/Leaflet map** with **Nominatim landmark autocomplete**, apply promo codes (`FIRST50`, `PARK20`, `EV15`), save favorites, extend bookings mid-trip, check out with overstay calculation, and reserve bays with **database-enforced double-booking protection** (`btree_gist` + `Idempotency-Key`) and honest two-step checkout.

---

## Screenshots

Add screenshots here after starting the app locally:
- `docs/screenshots/landing.png` — Hero search, live stats bar, popular Jaipur hubs
- `docs/screenshots/explore-map.png` — Split list + Leaflet interactive map with price/availability pins
- `docs/screenshots/lot-details.png` — Interactive slot grid, IoT sensor dot, dynamic pricing sidebar
- `docs/screenshots/booking-qr.png` — Digital reservation pass & simulated QR check-in
- `docs/screenshots/admin-dashboard.png` — Recharts revenue trend, occupancy by area, peak hours

---

## Key Features

- **Real Authentication & RBAC**: bcrypt hashing (cost 12), short-lived JWT access tokens, **rotating HttpOnly refresh tokens** with family-based reuse detection, password reset flow, protected routes, and role-based access (`USER` / `ADMIN`).
- **Geospatial Discovery**: Auto-detects **PostGIS** (`geography(Point, 4326)` + GiST index + `ST_DWithin` / `ST_Distance`) and gracefully falls back to a composite `(latitude, longitude)` B-tree bounding box + Haversine calculation on local Postgres installs without PostGIS.
- **Zero Double-Booking Engine**: Atomic PostgreSQL transactions + `SELECT ... FOR UPDATE` row locking + **PostgreSQL `btree_gist` exclusion constraint** over half-open `tstzrange('[)')` intervals. Back-to-back bookings succeed; overlapping active bookings are physically rejected by Postgres (`23P01`).
- **Real-Time Availability (Socket.IO)**: Room-based events (`explore`, `lot:<id>`, `user:<id>`, `admin`) with zero private-data leakage.
- **Redis Read-Through Cache**: Accelerates public stats, search queries, and admin overview with surgical prefix invalidation. Gracefully falls back to PostgreSQL when Redis is unavailable.
- **Background Workers**: Idempotent, retry-safe **expiry worker** (releases expired pending holds + notifies waitlists) and **simulated IoT ultrasonic bay sensor feed**.
- **Smart Recommendations**: Transparent weighted score (`35% distance + 25% price + 20% availability + 10% rating + 10% user preferences`) with human-readable reasons.
- **Dynamic Pricing Simulation**: Demand-aware multiplier based on live occupancy and peak commute hours, daily max cap, service fee, and GST breakdown.
- **Admin Operations Console**: Live Recharts analytics (14-day revenue trend, occupancy by Jaipur area, peak hours), recent reservations, system health badges (PostGIS/Redis), full lot/slot CRUD.

---

## Tech Stack (100% Free & Open Source)

| Layer | Technology |
|---|---|
| Frontend | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 3, Lucide React, TanStack Query, React Hook Form + Zod, Leaflet, Recharts, `qrcode.react` |
| Backend | Node.js, Express, TypeScript, Socket.IO, JWT, bcryptjs, Helmet, CORS, Pino, express-rate-limit |
| Database | PostgreSQL + PostGIS (optional local fallback) + `btree_gist` + Prisma ORM |
| Cache | Redis 7 (or Memurai on Windows) via `ioredis` |
| Shared | `@parkx/shared` workspace (Zod schemas, types, pricing & scoring engines) |
| Testing | Vitest, Supertest, Playwright |
| Infra | Docker Compose, GitHub Actions CI |

---

## Architecture Diagram

```mermaid
flowchart LR
  U[Browser / Mobile] -->|REST + Cookies| W[Next.js Web App :3000]
  W -->|API Calls| A[Express Modular Monolith :4000]
  U <-->|Socket.IO Rooms| A
  A -->|Transactions & GiST Exclusion| P[(PostgreSQL + PostGIS)]
  A <-->|Cache / Invalidation| R[(Redis)]
  EW[Expiry Worker] --> P
  EW --> R
  EW --> A
  IOT[IoT Sensor Simulator] --> P
  IOT --> A
```

---

## Database Schema (ER Diagram)

```mermaid
erDiagram
  USERS ||--o{ REFRESH_TOKENS : has
  USERS ||--o{ PASSWORD_RESET_TOKENS : requests
  USERS ||--o{ BOOKINGS : creates
  USERS ||--o{ REVIEWS : writes
  USERS ||--o{ NOTIFICATIONS : receives
  USERS ||--o{ WAITLIST_ENTRIES : joins
  PARKING_LOTS ||--o{ PARKING_SLOTS : contains
  PARKING_LOTS ||--o{ BOOKINGS : hosts
  PARKING_LOTS ||--o{ REVIEWS : gets
  PARKING_LOTS ||--o{ WAITLIST_ENTRIES : tracks
  PARKING_SLOTS ||--o{ BOOKINGS : reserved_in
  BOOKINGS ||--o| PAYMENTS : paid_by
```

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20` and npm `>= 10`
- PostgreSQL running on `5432` (PostGIS optional; Docker uses `postgis/postgis:16-3.4-alpine`)
- Redis (or Memurai on Windows) running on `6379` (optional; falls back cleanly)

### 1. Install Dependencies & Configure Env
```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```
Edit `apps/api/.env` and set `DATABASE_URL` to your local PostgreSQL connection string.

### 2. Build Shared Package, Migrate & Seed (55 Jaipur Lots)
```bash
npm run build:shared
npm run db:generate
npm run db:deploy
npm run db:seed
```

Demo accounts created by the seed:
- **Admin**: `admin@parkx.in` / `Admin@1234`
- **Lot Owner (Multi-Tenant)**: `owner@parkx.in` / `Owner@1234` (12 assigned lots)
- **Driver**: `demo@parkx.in` / `Demo@1234`

Promo codes: `FIRST50`, `PARK20`, `EV15`

### 3. Run Both Apps
```bash
npm run dev
```
- Web App: http://localhost:3000
- API: http://localhost:4000
- Health Check: http://localhost:4000/api/health

---

## Docker Compose (Includes PostGIS + Redis)

```bash
npm run docker:up
npm run docker:logs
npm run docker:down
```

---

## Testing

```bash
npm run test:unit          # Pricing, scoring, validation, geo, JWT helpers
npm run test:integration   # Auth, RBAC, lot CRUD, booking, QR check-in, cancel
npm run test:concurrency   # 10 simultaneous overlapping requests -> 1 winner, 9 conflicts
npm run test:e2e           # Playwright full user journey
```

---

## Engineering Challenges Solved

1. **Eliminating double-booking race conditions**: Application-level checks alone fail under concurrent requests. ParkX combines `SELECT ... FOR UPDATE` slot locking inside a PostgreSQL transaction with a partial `EXCLUDE USING gist (slot_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&)` constraint so Postgres guarantees correctness even across multiple API replicas.
2. **Portable geospatial search**: Uses native PostGIS (`ST_DWithin` + `ST_Distance` on a GiST geography index) in Docker/CI/cloud Postgres while automatically degrading to a B-tree bounding-box pre-filter + Haversine calculation when running against stock local PostgreSQL without PostGIS.
3. **Refresh token rotation security**: Every refresh issues a new token hash in the same `family_id` and revokes the old one. Reusing a revoked token immediately invalidates the entire family to mitigate token theft.
4. **Redis cache safety**: PostgreSQL is always the source of truth for bookings; Redis only caches read-heavy stats/searches/analytics and is surgically invalidated on writes and background expiry runs.

---

## Additional Docs
- [Architecture Notes](docs/ARCHITECTURE.md)
- [API Reference](docs/API.md)
- [Free-Tier Deployment Guide](docs/DEPLOYMENT.md)

## Future Improvements
- Real payment gateway (Razorpay / Stripe test mode)
- Automated license plate recognition (ANPR) webhook integration
- Multi-owner SaaS tenancy (`OWNER` role scoped to owned lots)
- Push notifications via Web Push API / PWA offline pass support
- Dynamic ML demand forecasting from historical occupancy time series
