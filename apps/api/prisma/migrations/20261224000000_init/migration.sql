-- Extensions required for UUIDs and GiST exclusion constraints
CREATE EXTENSION IF NOT EXISTS "pgcrypto";
CREATE EXTENSION IF NOT EXISTS "btree_gist";

-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('USER', 'ADMIN');
CREATE TYPE "VehicleType" AS ENUM ('COMPACT', 'SEDAN', 'SUV', 'EV', 'BIKE');
CREATE TYPE "SlotType" AS ENUM ('STANDARD', 'COMPACT', 'LARGE', 'EV', 'ACCESSIBLE', 'BIKE');
CREATE TYPE "SlotStatus" AS ENUM ('AVAILABLE', 'OCCUPIED', 'RESERVED', 'MAINTENANCE');
CREATE TYPE "BookingStatus" AS ENUM ('PENDING', 'CONFIRMED', 'CHECKED_IN', 'COMPLETED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'REFUNDED', 'FAILED');
CREATE TYPE "WaitlistStatus" AS ENUM ('WAITING', 'NOTIFIED', 'FULFILLED', 'CANCELLED', 'EXPIRED');
CREATE TYPE "NotificationType" AS ENUM ('BOOKING_CONFIRMED', 'BOOKING_CANCELLED', 'BOOKING_EXPIRED', 'CHECKIN_SUCCESS', 'WAITLIST_AVAILABLE', 'SYSTEM');

-- CreateTable: users
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(80) NOT NULL,
    "email" VARCHAR(180) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'USER',
    "phone" VARCHAR(20),
    "vehicle_plate" VARCHAR(20),
    "vehicle_type" "VehicleType" NOT NULL DEFAULT 'SEDAN',
    "preferred_max_price" DECIMAL(10,2),
    "preferred_facilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "notify_email" BOOLEAN NOT NULL DEFAULT true,
    "notify_waitlist" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable: refresh_tokens
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "family_id" UUID NOT NULL,
    "user_agent" VARCHAR(255),
    "ip_address" VARCHAR(64),
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable: password_reset_tokens
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable: parking_lots
CREATE TABLE "parking_lots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" VARCHAR(120) NOT NULL,
    "slug" VARCHAR(160) NOT NULL,
    "description" TEXT NOT NULL,
    "address" VARCHAR(240) NOT NULL,
    "city" VARCHAR(60) NOT NULL DEFAULT 'Jaipur',
    "area" VARCHAR(80) NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "hourly_rate" DECIMAL(10,2) NOT NULL,
    "daily_max_rate" DECIMAL(10,2),
    "open_time" VARCHAR(5) NOT NULL DEFAULT '00:00',
    "close_time" VARCHAR(5) NOT NULL DEFAULT '23:59',
    "is_24_hours" BOOLEAN NOT NULL DEFAULT true,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "is_simulated" BOOLEAN NOT NULL DEFAULT true,
    "facilities" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "image_url" VARCHAR(500),
    "images" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "rating_avg" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "parking_lots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "parking_lots_hourly_rate_positive" CHECK ("hourly_rate" > 0),
    CONSTRAINT "parking_lots_lat_range" CHECK ("latitude" >= -90 AND "latitude" <= 90),
    CONSTRAINT "parking_lots_lng_range" CHECK ("longitude" >= -180 AND "longitude" <= 180)
);

-- CreateTable: parking_slots
CREATE TABLE "parking_slots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "lot_id" UUID NOT NULL,
    "slot_code" VARCHAR(16) NOT NULL,
    "floor" VARCHAR(20) NOT NULL DEFAULT 'G',
    "slot_type" "SlotType" NOT NULL DEFAULT 'STANDARD',
    "price_multiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "status" "SlotStatus" NOT NULL DEFAULT 'AVAILABLE',
    "sensor_id" VARCHAR(40),
    "sensor_occupied" BOOLEAN NOT NULL DEFAULT false,
    "last_sensor_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "parking_slots_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "parking_slots_multiplier_positive" CHECK ("price_multiplier" >= 0.5 AND "price_multiplier" <= 5.0)
);

-- CreateTable: bookings
CREATE TABLE "bookings" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_code" VARCHAR(24) NOT NULL,
    "user_id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "slot_id" UUID NOT NULL,
    "vehicle_plate" VARCHAR(20) NOT NULL,
    "vehicle_type" "VehicleType" NOT NULL DEFAULT 'SEDAN',
    "start_time" TIMESTAMPTZ(3) NOT NULL,
    "end_time" TIMESTAMPTZ(3) NOT NULL,
    "status" "BookingStatus" NOT NULL DEFAULT 'PENDING',
    "base_amount" DECIMAL(10,2) NOT NULL,
    "service_fee" DECIMAL(10,2) NOT NULL,
    "gst_amount" DECIMAL(10,2) NOT NULL,
    "total_amount" DECIMAL(10,2) NOT NULL,
    "demand_multiplier" DECIMAL(4,2) NOT NULL DEFAULT 1.00,
    "qr_token" VARCHAR(96) NOT NULL,
    "checked_in_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "notes" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "bookings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "bookings_valid_time_range" CHECK ("end_time" > "start_time"),
    CONSTRAINT "bookings_total_non_negative" CHECK ("total_amount" >= 0)
);

-- CRITICAL: DB-level prevention of overlapping active bookings on the same slot
ALTER TABLE "bookings"
ADD CONSTRAINT "bookings_no_overlapping_active_slot"
EXCLUDE USING gist (
    "slot_id" WITH =,
    tstzrange("start_time", "end_time", '[)') WITH &&
)
WHERE ("status" IN ('PENDING', 'CONFIRMED', 'CHECKED_IN'));

-- CreateTable: payments
CREATE TABLE "payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "booking_id" UUID NOT NULL,
    "amount" DECIMAL(10,2) NOT NULL,
    "currency" VARCHAR(3) NOT NULL DEFAULT 'INR',
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "method" VARCHAR(32) NOT NULL DEFAULT 'SIMULATED_UPI',
    "transaction_ref" VARCHAR(64) NOT NULL,
    "paid_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable: reviews
CREATE TABLE "reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "lot_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reviews_rating_range" CHECK ("rating" >= 1 AND "rating" <= 5)
);

-- CreateTable: notifications
CREATE TABLE "notifications" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL DEFAULT 'SYSTEM',
    "title" VARCHAR(120) NOT NULL,
    "message" VARCHAR(400) NOT NULL,
    "is_read" BOOLEAN NOT NULL DEFAULT false,
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable: waitlist_entries
CREATE TABLE "waitlist_entries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "lot_id" UUID NOT NULL,
    "desired_start" TIMESTAMPTZ(3) NOT NULL,
    "desired_end" TIMESTAMPTZ(3) NOT NULL,
    "vehicle_type" "VehicleType" NOT NULL DEFAULT 'SEDAN',
    "status" "WaitlistStatus" NOT NULL DEFAULT 'WAITING',
    "notified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "waitlist_entries_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "waitlist_valid_time_range" CHECK ("desired_end" > "desired_start")
);

-- Indexes & Unique Constraints
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");
CREATE INDEX "users_role_idx" ON "users"("role");

CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");
CREATE INDEX "refresh_tokens_family_id_idx" ON "refresh_tokens"("family_id");
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");
CREATE INDEX "password_reset_tokens_expires_at_idx" ON "password_reset_tokens"("expires_at");

CREATE UNIQUE INDEX "parking_lots_slug_key" ON "parking_lots"("slug");
CREATE INDEX "parking_lots_city_is_active_idx" ON "parking_lots"("city", "is_active");
CREATE INDEX "parking_lots_area_idx" ON "parking_lots"("area");
CREATE INDEX "parking_lots_hourly_rate_idx" ON "parking_lots"("hourly_rate");
CREATE INDEX "parking_lots_latitude_longitude_idx" ON "parking_lots"("latitude", "longitude");
CREATE INDEX "parking_lots_rating_avg_idx" ON "parking_lots"("rating_avg");

CREATE UNIQUE INDEX "parking_slots_sensor_id_key" ON "parking_slots"("sensor_id");
CREATE UNIQUE INDEX "parking_slots_lot_id_slot_code_key" ON "parking_slots"("lot_id", "slot_code");
CREATE INDEX "parking_slots_lot_id_status_idx" ON "parking_slots"("lot_id", "status");
CREATE INDEX "parking_slots_slot_type_idx" ON "parking_slots"("slot_type");

CREATE UNIQUE INDEX "bookings_booking_code_key" ON "bookings"("booking_code");
CREATE UNIQUE INDEX "bookings_qr_token_key" ON "bookings"("qr_token");
CREATE INDEX "bookings_user_id_created_at_idx" ON "bookings"("user_id", "created_at");
CREATE INDEX "bookings_lot_id_start_time_end_time_idx" ON "bookings"("lot_id", "start_time", "end_time");
CREATE INDEX "bookings_slot_id_start_time_end_time_idx" ON "bookings"("slot_id", "start_time", "end_time");
CREATE INDEX "bookings_status_expires_at_idx" ON "bookings"("status", "expires_at");
CREATE INDEX "bookings_created_at_idx" ON "bookings"("created_at");

CREATE UNIQUE INDEX "payments_booking_id_key" ON "payments"("booking_id");
CREATE UNIQUE INDEX "payments_transaction_ref_key" ON "payments"("transaction_ref");
CREATE INDEX "payments_status_idx" ON "payments"("status");
CREATE INDEX "payments_paid_at_idx" ON "payments"("paid_at");

CREATE UNIQUE INDEX "reviews_lot_id_user_id_key" ON "reviews"("lot_id", "user_id");
CREATE INDEX "reviews_lot_id_created_at_idx" ON "reviews"("lot_id", "created_at");

CREATE INDEX "notifications_user_id_is_read_created_at_idx" ON "notifications"("user_id", "is_read", "created_at");

CREATE INDEX "waitlist_entries_lot_id_status_created_at_idx" ON "waitlist_entries"("lot_id", "status", "created_at");
CREATE INDEX "waitlist_entries_user_id_status_idx" ON "waitlist_entries"("user_id", "status");

-- Foreign Keys
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "parking_slots" ADD CONSTRAINT "parking_slots_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "parking_lots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "parking_lots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "bookings" ADD CONSTRAINT "bookings_slot_id_fkey" FOREIGN KEY ("slot_id") REFERENCES "parking_slots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "payments" ADD CONSTRAINT "payments_booking_id_fkey" FOREIGN KEY ("booking_id") REFERENCES "bookings"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "parking_lots"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "waitlist_entries" ADD CONSTRAINT "waitlist_entries_lot_id_fkey" FOREIGN KEY ("lot_id") REFERENCES "parking_lots"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Conditional PostGIS geography column, trigger & GiST spatial index
-- Runs automatically in Docker/CI/cloud PG with PostGIS; gracefully skips if PostGIS is unavailable locally.
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM pg_available_extensions WHERE name = 'postgis') THEN
        CREATE EXTENSION IF NOT EXISTS postgis;

        IF NOT EXISTS (
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'parking_lots' AND column_name = 'location_geog'
        ) THEN
            ALTER TABLE "parking_lots" ADD COLUMN "location_geog" geography(Point, 4326);
        END IF;

        CREATE OR REPLACE FUNCTION sync_parking_lot_geog() RETURNS trigger AS $fn$
        BEGIN
            NEW."location_geog" := ST_SetSRID(ST_MakePoint(NEW."longitude", NEW."latitude"), 4326)::geography;
            RETURN NEW;
        END;
        $fn$ LANGUAGE plpgsql;

        DROP TRIGGER IF EXISTS trg_sync_parking_lot_geog ON "parking_lots";
        CREATE TRIGGER trg_sync_parking_lot_geog
            BEFORE INSERT OR UPDATE OF "latitude", "longitude" ON "parking_lots"
            FOR EACH ROW EXECUTE FUNCTION sync_parking_lot_geog();

        CREATE INDEX IF NOT EXISTS "parking_lots_location_geog_gist_idx"
            ON "parking_lots" USING GIST ("location_geog");
    ELSE
        RAISE NOTICE 'PostGIS extension not available — using composite B-tree (latitude, longitude) index and Haversine fallback.';
    END IF;
END $$;
