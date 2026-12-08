-- Migration: 011_add_ruleset_snapshot_to_quote_versions.sql
-- Description: Add ruleset_snapshot column to store AI metadata (reasoning, applied rules, option name)

ALTER TABLE quote_versions
  ADD COLUMN IF NOT EXISTS ruleset_snapshot JSONB DEFAULT '{}'::jsonb;

-- Create index for performance on queries that need to filter/search metadata
CREATE INDEX IF NOT EXISTS idx_quote_versions_ruleset_snapshot 
  ON quote_versions USING GIN (ruleset_snapshot);
