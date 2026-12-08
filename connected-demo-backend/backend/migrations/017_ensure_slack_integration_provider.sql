-- Migration: 017_ensure_slack_integration_provider.sql
-- Description: Ensure the Slack provider exists in integration_providers for channel connections

INSERT INTO integration_providers (
  id,
  name,
  type,
  tier_required,
  capabilities,
  config_schema,
  created_at,
  status,
  description
)
VALUES (
  'a0474e38-4213-4807-99ae-47de62654050'::uuid,
  'Slack',
  'COMMUNICATION',
  NULL,
  '["Real-time alerts", "Quote approvals", "Team collaboration", "Bot commands"]'::jsonb,
  '{}'::jsonb,
  NOW(),
  'available',
  'Receive quote notifications and collaborate in Slack'
)
ON CONFLICT (name) DO UPDATE SET
  type = EXCLUDED.type,
  status = EXCLUDED.status,
  description = EXCLUDED.description,
  capabilities = EXCLUDED.capabilities,
  config_schema = EXCLUDED.config_schema;
