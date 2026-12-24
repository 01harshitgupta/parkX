-- Add OWNER role for multi-tenant SaaS parking lot operators
ALTER TYPE "UserRole" ADD VALUE IF NOT EXISTS 'OWNER';

-- DiscountType enum for promo coupons
CREATE TYPE "DiscountType" AS ENUM ('FLAT', 'PERCENT');

-- Multi-tenant ownership on parking_lots
ALTER TABLE "parking_lots" ADD COLUMN IF NOT EXISTS "owner_id" UUID;
CREATE INDEX IF NOT EXISTS "parking_lots_owner_id_idx" ON "parking_lots"("owner_id");
ALTER TABLE "parking_lots"
  ADD CONSTRAINT "parking_lots_owner_id_fkey"
  FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Booking upgrades: coupons, overstay fee, extend, completed timestamp, idempotency key
ALTER TABLE "bookings"
  ADD COLUMN IF NOT EXISTS "coupon_code" VARCHAR(24),
  ADD COLUMN IF NOT EXISTS "discount_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "overstay_fee" DECIMAL(10,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "extended_minutes" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "idempotency_key" VARCHAR(80),
  ADD COLUMN IF NOT EXISTS "completed_at" TIMESTAMPTZ(3);

CREATE UNIQUE INDEX IF NOT EXISTS "bookings_idempotency_key_key" ON "bookings"("idempotency_key");

-- Coupons table
CREATE TABLE IF NOT EXISTS "coupons" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "code" VARCHAR(24) NOT NULL,
  "description" VARCHAR(160) NOT NULL,
  "discount_type" "DiscountType" NOT NULL DEFAULT 'FLAT',
  "discount_value" DECIMAL(10,2) NOT NULL,
  "max_discount" DECIMAL(10,2),
  "min_amount" DECIMAL(10,2) NOT NULL DEFAULT 0,
  "usage_limit" INTEGER NOT NULL DEFAULT 500,
  "used_count" INTEGER NOT NULL DEFAULT 0,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "expires_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "coupons_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "coupons_code_key" ON "coupons"("code");

-- Saved Favorite Lots table
CREATE TABLE IF NOT EXISTS "favorite_lots" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "user_id" UUID NOT NULL,
  "lot_id" UUID NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "favorite_lots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "favorite_lots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "favorite_lots_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "parking_lots"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "favorite_lots_user_id_lot_id_key" ON "favorite_lots"("user_id", "lot_id");
CREATE INDEX IF NOT EXISTS "favorite_lots_user_id_idx" ON "favorite_lots"("user_id");
