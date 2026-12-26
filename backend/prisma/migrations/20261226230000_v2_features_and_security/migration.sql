-- Enable Spanish accent-insensitive search extension in PostgreSQL
CREATE EXTENSION IF NOT EXISTS unaccent;

-- Account lockout protection fields on users
ALTER TABLE "users"
  ADD COLUMN IF NOT EXISTS "failed_login_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "locked_until" TIMESTAMP;

-- Quick dietary & batch-cooking tags on recipes
ALTER TABLE "recipes"
  ADD COLUMN IF NOT EXISTS "dietary_tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

CREATE INDEX IF NOT EXISTS "recipes_status_total_minutes_idx" ON "recipes"("status", "total_minutes");

-- Security & Administrative Audit Logs table
CREATE TABLE IF NOT EXISTS "audit_logs" (
    "id" SERIAL NOT NULL,
    "action" VARCHAR(80) NOT NULL,
    "actor_id" INTEGER,
    "actor_username" VARCHAR(60),
    "target" VARCHAR(160),
    "ip_address" VARCHAR(64),
    "details" TEXT,
    "created_at" TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs"("created_at");
CREATE INDEX IF NOT EXISTS "audit_logs_action_idx" ON "audit_logs"("action");
