-- Migration: 008_seed_integration_providers.sql
-- Description: Seed integration providers catalog (idempotent)

ALTER TABLE IF EXISTS integration_providers
  ADD COLUMN IF NOT EXISTS status VARCHAR(50) DEFAULT 'available';

ALTER TABLE IF EXISTS integration_providers
  ADD COLUMN IF NOT EXISTS description TEXT;

INSERT INTO integration_providers
  (id, name, type, tier_required, capabilities, config_schema, created_at, status, description)
VALUES
  ('63ea0872-a6f5-4bed-9a48-b9e78993a771'::uuid, 'SAP S/4HANA', 'ERP', NULL, '["Real-time sync", "Quote to order", "Customer data", "Pricing rules"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Sync quotes, orders, pricing, and customer master data with SAP ERP'),
  ('7367e972-3852-4013-95c5-963fbc3eab6c'::uuid, 'Oracle NetSuite', 'ERP', NULL, '["Order sync", "Inventory levels", "Financial data", "Customer records"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Connect with NetSuite for financial, inventory, and order management'),
  ('baa84b23-1e08-442e-a7db-f5f2025939b7'::uuid, 'Microsoft Dynamics 365', 'ERP', NULL, '["CRM & ERP sync", "Sales orders", "Inventory", "Financial reporting"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Integrate with Dynamics 365 for unified business operations'),
  ('2f6dfd1f-7300-4ee5-9278-6c66753dc386'::uuid, 'Odoo', 'ERP', NULL, '["Modular sync", "Quote to invoice", "Stock management", "CRM integration"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Open-source ERP integration for quotes, inventory, and operations'),
  ('49a3a511-a15f-417b-9370-cab1146dc48c'::uuid, 'Salesforce', 'CRM', NULL, '["Lead sync", "Opportunity tracking", "Customer 360", "Quote history"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Connect with Salesforce CRM for customer data and opportunity management'),
  ('4195c280-725e-4b0e-9e5b-fe09cb28a742'::uuid, 'HubSpot', 'CRM', NULL, '["Deal sync", "Contact management", "Email tracking", "Pipeline reports"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Sync quotes with HubSpot CRM deals and contact records'),
  ('54d8994d-4490-4376-bd8f-ff23a11ebdbe'::uuid, 'Zoho CRM', 'CRM', NULL, '["Account sync", "Deal tracking", "Contact import", "Workflow automation"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Integrate with Zoho for customer relationships and sales automation'),
  ('242c6297-ab86-41dc-a812-dead5c73f567'::uuid, 'PostgreSQL', 'DATABASE', NULL, '["Custom queries", "Real-time data", "Bulk export", "Scheduled sync"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Direct database connection for custom data integration and reporting'),
  ('5c8a0c10-3a18-403f-a086-6f0604f3c121'::uuid, 'MySQL', 'DATABASE', NULL, '["Custom queries", "Data migration", "API bridge", "Read/Write access"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Connect to MySQL databases for legacy system integration'),
  ('f662a459-fb1f-4219-8dae-8a3f2352e33e'::uuid, 'MongoDB', 'DATABASE', NULL, '["Document sync", "Flexible schema", "Real-time updates", "Aggregation"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'NoSQL database integration for flexible data structures'),
  ('da58b4cd-2491-42b5-8387-8f7611c64cab'::uuid, 'Gmail', 'COMMUNICATION', NULL, '["Auto-detection", "Smart labeling", "Email parsing", "Multi-account"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Automatically process quote requests from Gmail inbox'),
  ('63b4a66d-7cbb-494a-ab9d-342e0236bfbb'::uuid, 'Microsoft Outlook', 'COMMUNICATION', NULL, '["Email sync", "Calendar integration", "Teams alerts", "Multi-mailbox"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Process quote requests from Outlook and Office 365'),
  ('a0474e38-4213-4807-99ae-47de62654050'::uuid, 'Slack', 'COMMUNICATION', NULL, '["Real-time alerts", "Quote approvals", "Team collaboration", "Bot commands"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Receive quote notifications and collaborate in Slack'),
  ('b12dab0f-7775-46a8-97c6-46bfeb78a670'::uuid, 'Custom Integration', 'ERP', NULL, '["REST API", "Webhooks", "Custom logic", "Enterprise support"]', '{}', '2026-01-20 11:24:06.06874-06', 'available', 'Build your own integration using our REST API and webhooks')
ON CONFLICT (name) DO UPDATE SET
  type = EXCLUDED.type,
  tier_required = EXCLUDED.tier_required,
  capabilities = EXCLUDED.capabilities,
  config_schema = EXCLUDED.config_schema,
  status = EXCLUDED.status,
  description = EXCLUDED.description;