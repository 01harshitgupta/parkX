# ParkX Architecture

## Overview
ParkX uses a clean **modular monolith** architecture split across an npm workspaces monorepo:

- `packages/shared`: Single source of truth for Zod validation schemas, enums, TypeScript DTOs, dynamic pricing calculator, and smart recommendation scoring.
- `apps/api`: Express REST API + Socket.IO server + background workers (`expiryWorker`, `iotSimulator`) organized into `config`, `utils`, `middleware`, `services`, `controllers`, `routes`, `sockets`, and `workers`.
- `apps/web`: Next.js App Router frontend with TanStack Query, React Hook Form, Leaflet maps, and Recharts dashboards.

## Concurrency & Correctness
The critical invariant in ParkX is that **no parking slot may ever have two overlapping active bookings** (`PENDING`, `CONFIRMED`, or `CHECKED_IN`).

1. **Row lock**: `SELECT ... FROM parking_slots WHERE id = $1 FOR UPDATE` inside `prisma.$transaction`.
2. **Overlap query**: Verifies no conflicting active booking exists for `[startTime, endTime)`.
3. **DB constraint**: Partial GiST exclusion constraint `bookings_no_overlapping_active_slot` enforces the invariant at the storage engine level (returns SQLSTATE `23P01`, mapped cleanly to HTTP `409 SLOT_ALREADY_BOOKED`).

## Caching Strategy
- `parkx:stats:public` (TTL 45s)
- `parkx:search:<params>` (TTL 30s)
- `parkx:admin:overview` (TTL 20s)
- Invalidated on booking creation, confirmation, cancellation, expiry release, review updates, IoT ticks, and admin lot/slot mutations.
- If Redis is offline, all helpers silently bypass cache and read straight from PostgreSQL.

## Security Controls
- Helmet security headers
- Strict CORS allowlist with credentials
- Origin-based CSRF guard on cookie-authenticated mutations
- Express rate limiting (stricter on `/api/auth/*`)
- bcryptjs (cost 12) password hashing
- SHA-256 hashed refresh tokens & password reset tokens in PostgreSQL
- Centralized error handler preventing stack trace leaks in production
- Zod validation on every request body & query parameter
- Pino log redaction of tokens, cookies, and passwords
