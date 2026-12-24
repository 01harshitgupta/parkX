# Free-Tier Deployment Guide

ParkX is designed so every component can run either **100% locally** or on **free-tier cloud services** without a credit card:

## Recommended Zero-Budget Stack
1. **Database (PostgreSQL + PostGIS)**: Neon.tech free tier or Supabase free tier (enable `postgis` and `btree_gist` extensions).
2. **Redis**: Upstash Redis free tier (use `rediss://...` TLS URL).
3. **Backend API (`apps/api`)**: Render.com or Railway free tier.
   - Build command: `npm install && npm run build:shared && npm run db:generate && npm run build:api`
   - Start command: `npm run db:deploy && node apps/api/dist/server.js`
   - Set env vars from `apps/api/.env.example` (set `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none`, `EXPOSE_DEV_RESET_TOKEN=false`, and `CORS_ORIGIN=https://your-web-domain`).
4. **Frontend Web (`apps/web`)**: Vercel free tier.
   - Root directory: repository root (or `apps/web` with monorepo build settings)
   - Env vars: `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SOCKET_URL`.

## Local Docker Production Simulation
```bash
docker compose up --build -d
```
Automatically starts PostgreSQL 16 + PostGIS 3.4, Redis 7, the Express API (running migrations on boot), and the Next.js standalone server.
