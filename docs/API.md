# ParkX REST API Summary

Base URL: `http://localhost:4000/api`

All responses follow:
```json
{ "success": true, "data": { ... } }
```
or on error:
```json
{ "success": false, "error": { "code": "...", "message": "..." } }
```

## Health
- `GET /health` — DB, PostGIS, and Redis status

## Auth
- `POST /auth/register` — Register driver account
- `POST /auth/login` — Authenticate & issue JWT access + HttpOnly refresh cookie
- `POST /auth/refresh` — Rotate refresh token family
- `POST /auth/logout` — Revoke refresh family & clear cookies
- `GET /auth/me` — Current profile (auth)
- `PATCH /auth/me` — Update profile & smart recommendation preferences (auth)
- `POST /auth/forgot-password` — Generate one-time reset token
- `POST /auth/reset-password` — Reset password & revoke existing sessions

## Parking Discovery
- `GET /parking/stats` — Live aggregate KPIs for landing page
- `GET /parking/areas` — Popular Jaipur hubs with lot counts & avg rates
- `GET /parking` — Search/filter/sort/paginate (`q`, `lat`, `lng`, `radiusKm`, `minPrice`, `maxPrice`, `availableOnly`, `evOnly`, `facility`, `minRating`, `sortBy`, `page`, `limit`)
- `GET /parking/:id` — Lot details, slots (window-aware via `startTime`, `endTime`), and reviews

## Bookings
- `GET /bookings/price-preview` — Dynamic price breakdown
- `GET /bookings/me` — Logged-in user's bookings (auth)
- `POST /bookings` — Create concurrency-safe booking (auth)
- `POST /bookings/check-in` — Simulated QR check-in (auth)
- `GET /bookings/:id` — Booking details (owner/admin)
- `POST /bookings/:id/confirm` — Confirm pending booking (owner)
- `POST /bookings/:id/cancel` — Cancel & release slot + trigger waitlist (owner/admin)

## Community & Real-Time Features
- `POST /reviews` — Create/update review & recalculate lot rating avg (auth)
- `GET /notifications` — List user notifications & unread count (auth)
- `PATCH /notifications/:id/read` — Mark one notification read (auth)
- `PATCH /notifications/read-all` — Mark all read (auth)
- `GET /waitlist/me` — User's waitlist entries (auth)
- `POST /waitlist` — Join lot waitlist (auth)
- `DELETE /waitlist/:id` — Leave waitlist (auth)

## Admin (`ADMIN` role required)
- `GET /admin/overview` — Analytics KPIs, 14-day revenue, area occupancy, peak hours, recent bookings
- `GET /admin/bookings` — Paginated global bookings list
- `POST /admin/workers/expiry` — Manually trigger expired pending booking cleanup
- `GET /admin/lots` — List all lots (including paused)
- `POST /admin/lots` — Create parking lot + initial slots
- `PATCH /admin/lots/:id` — Update parking lot
- `DELETE /admin/lots/:id` — Delete parking lot
- `POST /admin/lots/:lotId/slots` — Add slot
- `PATCH /admin/slots/:slotId` — Update slot/sensor status
- `DELETE /admin/slots/:slotId` — Delete slot

## Socket.IO Events
- Client emits: `explore:join`, `explore:leave`, `lot:join (lotId)`, `lot:leave (lotId)`
- Server emits: `lot:availability`, `slot:status`, `notification:new`, `booking:updated`, `admin:lot-updated`, `admin:slot-updated`, `admin:booking-updated`
