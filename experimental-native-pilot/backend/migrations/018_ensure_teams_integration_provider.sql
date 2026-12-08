-- Migration 018: Ensure MicrosoftTeams integration provider exists
-- Mirrors 017_ensure_slack_integration_provider.sql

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
  gen_random_uuid(),
  'MicrosoftTeams',
  'COMMUNICATION',
  NULL,
  '["Real-time messaging", "Quote creation", "Quote lookup", "AI assistant", "Team collaboration"]'::jsonb,
  '{
    "type": "object",
    "properties": {
      "tenantId":         { "type": "string", "description": "Azure AD Tenant ID" },
      "microsoftAppId":   { "type": "string", "description": "Azure Bot App (client) ID" },
      "defaultUserEmail": { "type": "string", "description": "Default DocuScout user email for bot actions" }
    },
    "required": ["tenantId", "microsoftAppId", "defaultUserEmail"]
  }'::jsonb,
  NOW(),
  'available',
  'Microsoft Teams bot integration for AI-powered quote creation and lookup via chat'
)
ON CONFLICT (name) DO UPDATE SET
  type        = EXCLUDED.type,
  status      = EXCLUDED.status,
  description = EXCLUDED.description,
  capabilities = EXCLUDED.capabilities;

