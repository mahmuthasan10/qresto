-- AlterTable
ALTER TABLE "restaurants" ADD COLUMN "opening_hours" JSONB;

-- AlterTable Treats: add column, populate from tables, set NOT NULL and foreign key
ALTER TABLE "treats" ADD COLUMN "restaurant_id" INTEGER;

UPDATE "treats" t
SET "restaurant_id" = tbl.restaurant_id
FROM "tables" tbl
WHERE t.from_table_id = tbl.id;

-- Fallback for any orphan treats (if any)
UPDATE "treats"
SET "restaurant_id" = 1
WHERE "restaurant_id" IS NULL;

ALTER TABLE "treats" ALTER COLUMN "restaurant_id" SET NOT NULL;

-- CreateTable platform_admins
CREATE TABLE "platform_admins" (
    "id" SERIAL NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable staff
CREATE TABLE "staff" (
    "id" SERIAL NOT NULL,
    "restaurant_id" INTEGER NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "password_hash" VARCHAR(255) NOT NULL,
    "role" VARCHAR(20) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable audit_logs
CREATE TABLE "audit_logs" (
    "id" SERIAL NOT NULL,
    "actor_type" VARCHAR(20) NOT NULL,
    "actor_id" INTEGER NOT NULL,
    "restaurant_id" INTEGER,
    "action" VARCHAR(80) NOT NULL,
    "metadata" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndexes
CREATE UNIQUE INDEX "platform_admins_email_key" ON "platform_admins"("email");

CREATE UNIQUE INDEX "staff_email_key" ON "staff"("email");
CREATE UNIQUE INDEX "staff_restaurant_id_email_key" ON "staff"("restaurant_id", "email");
CREATE INDEX "staff_email_idx" ON "staff"("email");

CREATE INDEX "audit_logs_restaurant_id_created_at_idx" ON "audit_logs"("restaurant_id", "created_at");

CREATE INDEX "treats_restaurant_id_idx" ON "treats"("restaurant_id");
CREATE INDEX "treats_restaurant_id_status_created_at_idx" ON "treats"("restaurant_id", "status", "created_at");

-- AddForeignKeys
ALTER TABLE "treats" ADD CONSTRAINT "treats_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "staff" ADD CONSTRAINT "staff_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_restaurant_id_fkey" FOREIGN KEY ("restaurant_id") REFERENCES "restaurants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill subscriptionExpiresAt if null (14 days trial)
UPDATE "restaurants" 
SET "subscription_expires_at" = CURRENT_TIMESTAMP + INTERVAL '14 days'
WHERE "subscription_expires_at" IS NULL;
