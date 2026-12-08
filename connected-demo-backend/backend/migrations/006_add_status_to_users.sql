-- Migration: 006_add_status_to_users.sql
-- Description: Ensure users.status column exists and indexed
-- Idempotent: uses IF NOT EXISTS

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) NOT NULL DEFAULT 'active'
  CHECK (status IN ('invited', 'active', 'deactivated'));

CREATE INDEX IF NOT EXISTS idx_users_org_status ON users(org_id, status);