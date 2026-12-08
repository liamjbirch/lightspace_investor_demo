-- Migration: 002_quote_tables.sql
-- Description: Create quote and quote versioning tables
-- Dependencies: 001_initial_schema.sql (organizations, users, products)
-- Idempotent: uses CREATE TABLE IF NOT EXISTS

CREATE TABLE IF NOT EXISTS customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  primary_email VARCHAR(255),
  primary_phone VARCHAR(50),
  segment VARCHAR(50) DEFAULT 'STANDARD',
  external_ids JSONB DEFAULT '{}',
  metadata JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_customers_org ON customers(org_id);
CREATE INDEX IF NOT EXISTS idx_customers_email ON customers(org_id, primary_email);

CREATE TABLE IF NOT EXISTS ai_instruction_sets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  active BOOLEAN NOT NULL DEFAULT true,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, name)
);
CREATE INDEX IF NOT EXISTS idx_ai_instruction_sets_org_active ON ai_instruction_sets(org_id, active);

CREATE TABLE IF NOT EXISTS ai_instruction_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  instruction_set_id UUID NOT NULL REFERENCES ai_instruction_sets(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  instructions_text TEXT NOT NULL,
  constraints JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(instruction_set_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_ai_instruction_versions_set ON ai_instruction_versions(instruction_set_id, version_number DESC);

CREATE TABLE IF NOT EXISTS rule_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, name)
);

CREATE TABLE IF NOT EXISTS business_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  category_id UUID REFERENCES rule_categories(id) ON DELETE SET NULL,
  priority INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  trigger_type VARCHAR(50) NOT NULL CHECK (trigger_type IN ('on_request_received', 'on_quote_draft_created', 'on_line_item_add', 'scheduled')),
  conditions JSONB DEFAULT '{}',
  actions JSONB DEFAULT '{}',
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_business_rules_org_active ON business_rules(org_id, active);
CREATE INDEX IF NOT EXISTS idx_business_rules_trigger ON business_rules(org_id, trigger_type, active);
CREATE INDEX IF NOT EXISTS idx_business_rules_priority ON business_rules(org_id, priority DESC);

CREATE TABLE IF NOT EXISTS rule_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  rule_id UUID NOT NULL REFERENCES business_rules(id) ON DELETE CASCADE,
  target_type VARCHAR(50) NOT NULL CHECK (target_type IN ('request', 'quote_version', 'line_item')),
  target_id UUID NOT NULL,
  status VARCHAR(50) NOT NULL CHECK (status IN ('applied', 'skipped', 'failed')),
  inputs_snapshot JSONB DEFAULT '{}',
  outputs_snapshot JSONB DEFAULT '{}',
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  latency_ms INTEGER,
  error_message TEXT
);
CREATE INDEX IF NOT EXISTS idx_rule_runs_org_executed ON rule_runs(org_id, executed_at);
CREATE INDEX IF NOT EXISTS idx_rule_runs_rule ON rule_runs(rule_id, executed_at);
CREATE INDEX IF NOT EXISTS idx_rule_runs_target ON rule_runs(target_type, target_id);

CREATE TABLE IF NOT EXISTS quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  quote_number VARCHAR(100) NOT NULL,
  customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  status VARCHAR(50) NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'approved', 'rejected', 'sent', 'fulfilled', 'pushed_to_erp', 'expired')),
  current_version_id UUID,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, quote_number)
);
CREATE INDEX IF NOT EXISTS idx_quotes_org_status ON quotes(org_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_quotes_customer ON quotes(customer_id, created_at DESC);

CREATE TABLE IF NOT EXISTS quote_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  status_snapshot VARCHAR(50) NOT NULL,
  ai_instruction_version_id UUID REFERENCES ai_instruction_versions(id) ON DELETE SET NULL,
  ruleset_snapshot JSONB DEFAULT '{}',
  currency VARCHAR(3) NOT NULL DEFAULT 'USD',
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0,
  discount_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  tax_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  fees_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  margin_percent DECIMAL(5, 2),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(quote_id, version_number)
);
CREATE INDEX IF NOT EXISTS idx_quote_versions_quote ON quote_versions(quote_id, version_number DESC);

CREATE TABLE IF NOT EXISTS quote_line_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_version_id UUID NOT NULL REFERENCES quote_versions(id) ON DELETE CASCADE,
  product_id UUID REFERENCES products(id) ON DELETE SET NULL,
  name_snapshot VARCHAR(255) NOT NULL,
  sku_snapshot VARCHAR(100),
  quantity DECIMAL(12, 2) NOT NULL,
  unit_price DECIMAL(12, 2) NOT NULL,
  cost_basis DECIMAL(12, 2),
  line_discount_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  line_tax_total DECIMAL(12, 2) NOT NULL DEFAULT 0,
  line_total DECIMAL(12, 2) NOT NULL,
  configuration JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quote_line_items_version ON quote_line_items(quote_version_id);

CREATE TABLE IF NOT EXISTS quote_adjustments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_version_id UUID NOT NULL REFERENCES quote_versions(id) ON DELETE CASCADE,
  type VARCHAR(50) NOT NULL CHECK (type IN ('discount', 'tax', 'fee', 'surcharge', 'manual_override')),
  label VARCHAR(255) NOT NULL,
  amount DECIMAL(12, 2) NOT NULL,
  percent DECIMAL(5, 2),
  applied_scope VARCHAR(50) NOT NULL CHECK (applied_scope IN ('quote_total', 'line_item')),
  line_item_id UUID REFERENCES quote_line_items(id) ON DELETE CASCADE,
  source VARCHAR(50) NOT NULL CHECK (source IN ('manual', 'rule', 'integration')),
  rule_run_id UUID REFERENCES rule_runs(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quote_adjustments_version ON quote_adjustments(quote_version_id);
CREATE INDEX IF NOT EXISTS idx_quote_adjustments_rule_run ON quote_adjustments(rule_run_id);

CREATE TABLE IF NOT EXISTS quote_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  from_status VARCHAR(50) NOT NULL,
  to_status VARCHAR(50) NOT NULL,
  actor_type VARCHAR(50) NOT NULL CHECK (actor_type IN ('user', 'rule', 'system', 'integration')),
  actor_id UUID,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quote_status_history_quote ON quote_status_history(quote_id, created_at DESC);

CREATE TABLE IF NOT EXISTS quote_activity_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
  activity_type VARCHAR(100) NOT NULL,
  actor_type VARCHAR(50) NOT NULL,
  actor_id UUID,
  payload JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_quote_activity_log_quote ON quote_activity_log(quote_id, created_at DESC);
