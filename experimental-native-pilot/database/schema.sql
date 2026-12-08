-- DocuScout Quotes - Comprehensive Database Schema
-- PostgreSQL 14+
-- Multi-tenant SaaS with channel-agnostic quote requests

-- ============================================================================
-- A) IDENTITY & TENANCY
-- ============================================================================

CREATE TABLE organizations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'trial', 'suspended', 'deleted')),
    default_currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    locale VARCHAR(10) NOT NULL DEFAULT 'en-US',
    timezone VARCHAR(50) NOT NULL DEFAULT 'UTC',
    settings JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_organizations_status ON organizations(status);

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email VARCHAR(255) NOT NULL,
    name VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'invited' CHECK (status IN ('invited', 'active', 'deactivated')),
    password_hash VARCHAR(255),
    last_login_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, email)
);

CREATE INDEX idx_users_org_status ON users(org_id, status);
CREATE INDEX idx_users_email ON users(email);

CREATE TABLE roles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, name)
);

CREATE TABLE permissions (
    code VARCHAR(100) PRIMARY KEY,
    description TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE user_roles (
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, role_id)
);

CREATE TABLE role_permissions (
    role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
    permission_code VARCHAR(100) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (role_id, permission_code)
);

-- ============================================================================
-- B) CONFIGURATION - PRODUCT CATALOG
-- ============================================================================

CREATE TABLE product_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    parent_id UUID REFERENCES product_categories(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, name)
);

CREATE INDEX idx_product_categories_org ON product_categories(org_id);
CREATE INDEX idx_product_categories_parent ON product_categories(parent_id);

CREATE TABLE products (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    sku VARCHAR(100) NOT NULL,
    category_id UUID REFERENCES product_categories(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'archived', 'discontinued')),
    base_price DECIMAL(12, 2) NOT NULL,
    cost_price DECIMAL(12, 2),
    currency VARCHAR(3) NOT NULL DEFAULT 'USD',
    inventory_qty INTEGER,
    description TEXT,
    external_ids JSONB DEFAULT '{}',
    attributes JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, sku)
);

CREATE INDEX idx_products_org_status ON products(org_id, status);
CREATE INDEX idx_products_sku ON products(org_id, sku);
CREATE INDEX idx_products_category ON products(category_id);

CREATE TABLE product_price_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    product_id UUID NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    price DECIMAL(12, 2) NOT NULL,
    cost DECIMAL(12, 2),
    currency VARCHAR(3) NOT NULL,
    effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    effective_to TIMESTAMPTZ,
    source VARCHAR(50) NOT NULL CHECK (source IN ('manual', 'bulk_upload', 'integration', 'rule')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_price_history_product ON product_price_history(product_id, effective_from);

-- ============================================================================
-- C) CONFIGURATION - BUSINESS RULES
-- ============================================================================

CREATE TABLE rule_categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, name)
);

CREATE TABLE business_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    category_id UUID REFERENCES rule_categories(id) ON DELETE SET NULL,
    priority INTEGER NOT NULL DEFAULT 0,
    active BOOLEAN NOT NULL DEFAULT true,
    trigger_type VARCHAR(50) NOT NULL CHECK (trigger_type IN (
        'on_request_received',
        'on_quote_draft_created',
        'on_line_item_add',
        'scheduled'
    )),
    conditions JSONB DEFAULT '{}',
    actions JSONB DEFAULT '{}',
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_business_rules_org_active ON business_rules(org_id, active);
CREATE INDEX idx_business_rules_trigger ON business_rules(org_id, trigger_type, active);
CREATE INDEX idx_business_rules_priority ON business_rules(org_id, priority DESC);

CREATE TABLE rule_runs (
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

CREATE INDEX idx_rule_runs_org_executed ON rule_runs(org_id, executed_at);
CREATE INDEX idx_rule_runs_rule ON rule_runs(rule_id, executed_at);
CREATE INDEX idx_rule_runs_target ON rule_runs(target_type, target_id);

-- ============================================================================
-- D) CONFIGURATION - AI INSTRUCTIONS
-- ============================================================================

CREATE TABLE ai_instruction_sets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(255) NOT NULL,
    active BOOLEAN NOT NULL DEFAULT true,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, name)
);

CREATE INDEX idx_ai_instruction_sets_org_active ON ai_instruction_sets(org_id, active);

CREATE TABLE ai_instruction_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    instruction_set_id UUID NOT NULL REFERENCES ai_instruction_sets(id) ON DELETE CASCADE,
    version_number INTEGER NOT NULL,
    instructions_text TEXT NOT NULL,
    constraints JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(instruction_set_id, version_number)
);

CREATE INDEX idx_ai_instruction_versions_set ON ai_instruction_versions(instruction_set_id, version_number DESC);

-- ============================================================================
-- E) CHANNELS & MESSAGES
-- ============================================================================

CREATE TABLE channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    type VARCHAR(50) NOT NULL CHECK (type IN ('EMAIL', 'VOICE', 'SMS', 'WHATSAPP', 'WEB_PORTAL', 'PHONE')),
    name VARCHAR(255) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'error', 'disconnected')),
    external_address VARCHAR(255),
    config JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_channels_org_type ON channels(org_id, type);
CREATE INDEX idx_channels_status ON channels(org_id, status);

CREATE TABLE channel_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    provider VARCHAR(100) NOT NULL,
    auth_metadata_encrypted TEXT,
    last_sync_at TIMESTAMPTZ,
    health_status JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE channel_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    external_event_id VARCHAR(255),
    payload JSONB DEFAULT '{}',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_channel_events_org_occurred ON channel_events(org_id, occurred_at);
CREATE INDEX idx_channel_events_channel ON channel_events(channel_id, occurred_at);

-- ============================================================================
-- F) EMAIL-SPECIFIC TABLES
-- ============================================================================

CREATE TABLE email_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    provider VARCHAR(50) NOT NULL,
    email_address VARCHAR(255) NOT NULL,
    external_account_id VARCHAR(255),
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    last_sync_at TIMESTAMPTZ,
    auth_metadata_encrypted TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_email_accounts_org ON email_accounts(org_id);
CREATE INDEX idx_email_accounts_email ON email_accounts(email_address);

CREATE TABLE email_threads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    email_account_id UUID NOT NULL REFERENCES email_accounts(id) ON DELETE CASCADE,
    external_thread_id VARCHAR(255),
    subject VARCHAR(1000),
    participants JSONB DEFAULT '[]',
    last_message_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_email_threads_org_last_message ON email_threads(org_id, last_message_at DESC);
CREATE INDEX idx_email_threads_account ON email_threads(email_account_id);

CREATE TABLE email_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    thread_id UUID NOT NULL REFERENCES email_threads(id) ON DELETE CASCADE,
    external_message_id VARCHAR(255),
    from_name VARCHAR(255),
    from_email VARCHAR(255),
    to_jsonb JSONB DEFAULT '[]',
    cc_jsonb JSONB DEFAULT '[]',
    bcc_jsonb JSONB DEFAULT '[]',
    subject VARCHAR(1000),
    body_text TEXT,
    body_html TEXT,
    snippet TEXT,
    direction VARCHAR(50) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    received_at TIMESTAMPTZ,
    sent_at TIMESTAMPTZ,
    status VARCHAR(50) NOT NULL DEFAULT 'unread' CHECK (status IN ('unread', 'read', 'archived', 'deleted')),
    raw_payload JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_email_messages_org_received ON email_messages(org_id, received_at DESC);
CREATE INDEX idx_email_messages_thread ON email_messages(thread_id, received_at DESC);
CREATE INDEX idx_email_messages_direction_status ON email_messages(org_id, direction, status);

CREATE TABLE email_labels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    system_flag BOOLEAN NOT NULL DEFAULT false,
    color VARCHAR(7),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, name)
);

CREATE TABLE email_message_labels (
    email_message_id UUID NOT NULL REFERENCES email_messages(id) ON DELETE CASCADE,
    label_id UUID NOT NULL REFERENCES email_labels(id) ON DELETE CASCADE,
    applied_by VARCHAR(50) NOT NULL CHECK (applied_by IN ('system', 'rule', 'user')),
    applied_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    PRIMARY KEY (email_message_id, label_id)
);

-- ============================================================================
-- G) OTHER CHANNEL MESSAGES
-- ============================================================================

CREATE TABLE message_threads (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    external_thread_id VARCHAR(255),
    participants JSONB DEFAULT '[]',
    last_message_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_message_threads_org_last_message ON message_threads(org_id, last_message_at DESC);

CREATE TABLE messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    thread_id UUID NOT NULL REFERENCES message_threads(id) ON DELETE CASCADE,
    direction VARCHAR(50) NOT NULL CHECK (direction IN ('inbound', 'outbound')),
    from_contact JSONB DEFAULT '{}',
    to_contact JSONB DEFAULT '{}',
    body_text TEXT,
    external_message_id VARCHAR(255),
    sent_at TIMESTAMPTZ,
    received_at TIMESTAMPTZ,
    status VARCHAR(50) NOT NULL DEFAULT 'delivered',
    raw_payload JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_messages_thread ON messages(thread_id, received_at DESC);

CREATE TABLE voice_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    external_call_id VARCHAR(255),
    started_at TIMESTAMPTZ NOT NULL,
    ended_at TIMESTAMPTZ,
    transcript_text TEXT,
    audio_url TEXT,
    participants JSONB DEFAULT '[]',
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_voice_sessions_org_started ON voice_sessions(org_id, started_at DESC);

CREATE TABLE web_form_submissions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    schema_version VARCHAR(50),
    responses JSONB DEFAULT '{}',
    submitted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_web_form_submissions_org_submitted ON web_form_submissions(org_id, submitted_at DESC);

-- ============================================================================
-- H) QUOTE REQUESTS (UNIFIED)
-- ============================================================================

CREATE TABLE customers (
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

CREATE INDEX idx_customers_org ON customers(org_id);
CREATE INDEX idx_customers_email ON customers(org_id, primary_email);

CREATE TABLE quote_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    source_type VARCHAR(50) NOT NULL CHECK (source_type IN ('EMAIL_MESSAGE', 'VOICE_SESSION', 'MESSAGE', 'WEB_FORM')),
    source_id UUID NOT NULL,
    requester_customer_id UUID REFERENCES customers(id) ON DELETE SET NULL,
    requester_contact JSONB DEFAULT '{}',
    raw_text TEXT,
    language VARCHAR(10) DEFAULT 'en',
    status VARCHAR(50) NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'parsed', 'quoted', 'rejected')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ
);

CREATE INDEX idx_quote_requests_org_status ON quote_requests(org_id, status, created_at);
CREATE INDEX idx_quote_requests_source ON quote_requests(source_type, source_id);

CREATE TABLE quote_request_parses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id UUID NOT NULL REFERENCES quote_requests(id) ON DELETE CASCADE,
    ai_model_version VARCHAR(100),
    extracted_entities JSONB DEFAULT '{}',
    confidence_score DECIMAL(3, 2),
    errors JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quote_request_parses_request ON quote_request_parses(request_id, created_at DESC);

-- ============================================================================
-- I) QUOTES & VERSIONS
-- ============================================================================

CREATE TABLE quotes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    quote_number VARCHAR(100) NOT NULL,
    customer_id UUID NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
    request_id UUID REFERENCES quote_requests(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'draft' CHECK (status IN (
        'draft',
        'pending_approval',
        'approved',
        'rejected',
        'sent',
        'fulfilled',
        'pushed_to_erp',
        'expired'
    )),
    current_version_id UUID,
    created_by UUID REFERENCES users(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, quote_number)
);

CREATE INDEX idx_quotes_org_status ON quotes(org_id, status, created_at DESC);
CREATE INDEX idx_quotes_customer ON quotes(customer_id, created_at DESC);
CREATE INDEX idx_quotes_request ON quotes(request_id);

CREATE TABLE quote_versions (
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

CREATE INDEX idx_quote_versions_quote ON quote_versions(quote_id, version_number DESC);

ALTER TABLE quotes ADD CONSTRAINT fk_quotes_current_version
    FOREIGN KEY (current_version_id) REFERENCES quote_versions(id) ON DELETE SET NULL;

CREATE TABLE quote_line_items (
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

CREATE INDEX idx_quote_line_items_version ON quote_line_items(quote_version_id);

CREATE TABLE quote_adjustments (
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

CREATE INDEX idx_quote_adjustments_version ON quote_adjustments(quote_version_id);
CREATE INDEX idx_quote_adjustments_rule_run ON quote_adjustments(rule_run_id);

CREATE TABLE quote_status_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
    from_status VARCHAR(50) NOT NULL,
    to_status VARCHAR(50) NOT NULL,
    actor_type VARCHAR(50) NOT NULL CHECK (actor_type IN ('user', 'rule', 'system', 'integration')),
    actor_id UUID,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quote_status_history_quote ON quote_status_history(quote_id, created_at DESC);

CREATE TABLE quote_activity_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    quote_id UUID NOT NULL REFERENCES quotes(id) ON DELETE CASCADE,
    activity_type VARCHAR(100) NOT NULL,
    actor_type VARCHAR(50) NOT NULL,
    actor_id UUID,
    payload JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_quote_activity_log_quote ON quote_activity_log(quote_id, created_at DESC);

-- ============================================================================
-- J) APPROVALS & OUTBOUND COMMUNICATION
-- ============================================================================

CREATE TABLE approval_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    quote_version_id UUID NOT NULL REFERENCES quote_versions(id) ON DELETE CASCADE,
    required_role_id UUID REFERENCES roles(id) ON DELETE SET NULL,
    assigned_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'approved', 'rejected', 'skipped')),
    decided_by UUID REFERENCES users(id) ON DELETE SET NULL,
    decided_at TIMESTAMPTZ,
    notes TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_approval_tasks_org_status ON approval_tasks(org_id, status, created_at);
CREATE INDEX idx_approval_tasks_assigned ON approval_tasks(assigned_user_id, status);

CREATE TABLE outbound_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    channel_id UUID NOT NULL REFERENCES channels(id) ON DELETE CASCADE,
    related_type VARCHAR(50) NOT NULL CHECK (related_type IN ('QUOTE', 'APPROVAL', 'NOTIFICATION')),
    related_id UUID NOT NULL,
    to_contact JSONB DEFAULT '{}',
    subject_snapshot VARCHAR(1000),
    body_snapshot TEXT,
    status VARCHAR(50) NOT NULL DEFAULT 'queued' CHECK (status IN ('queued', 'sent', 'failed')),
    external_message_id VARCHAR(255),
    sent_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_outbound_messages_org_status ON outbound_messages(org_id, status, created_at);
CREATE INDEX idx_outbound_messages_related ON outbound_messages(related_type, related_id);

-- ============================================================================
-- K) INTEGRATIONS
-- ============================================================================

CREATE TABLE integration_providers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    type VARCHAR(50) NOT NULL CHECK (type IN ('ERP', 'CRM', 'DATABASE', 'COMMUNICATION')),
    tier_required VARCHAR(50),
    capabilities JSONB DEFAULT '[]',
    config_schema JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE integration_connections (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    provider_id UUID NOT NULL REFERENCES integration_providers(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'connected' CHECK (status IN ('connected', 'error', 'disconnected')),
    auth_metadata_encrypted TEXT,
    settings JSONB DEFAULT '{}',
    connected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_sync_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_integration_connections_org ON integration_connections(org_id);

CREATE TABLE integration_mappings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
    entity_type VARCHAR(50) NOT NULL CHECK (entity_type IN ('product', 'customer', 'quote')),
    local_field VARCHAR(255) NOT NULL,
    external_field VARCHAR(255) NOT NULL,
    transform JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_integration_mappings_connection ON integration_mappings(connection_id, entity_type);

CREATE TABLE integration_sync_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
    job_type VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'running' CHECK (status IN ('running', 'completed', 'failed')),
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    finished_at TIMESTAMPTZ,
    stats JSONB DEFAULT '{}',
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_integration_sync_jobs_org_started ON integration_sync_jobs(org_id, started_at DESC);
CREATE INDEX idx_integration_sync_jobs_connection ON integration_sync_jobs(connection_id, started_at DESC);

CREATE TABLE integration_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    connection_id UUID NOT NULL REFERENCES integration_connections(id) ON DELETE CASCADE,
    event_type VARCHAR(100) NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    payload JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_integration_events_org_created ON integration_events(org_id, created_at DESC);
CREATE INDEX idx_integration_events_entity ON integration_events(entity_type, entity_id);

-- ============================================================================
-- L) SUBSCRIPTION & USAGE
-- ============================================================================

CREATE TABLE plans (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL UNIQUE,
    billing_interval VARCHAR(50) NOT NULL CHECK (billing_interval IN ('monthly', 'annual')),
    price_cents INTEGER NOT NULL,
    seat_limit INTEGER,
    quote_limit_per_month INTEGER,
    features JSONB DEFAULT '[]',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    plan_id UUID NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
    status VARCHAR(50) NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'cancelled', 'expired', 'past_due')),
    seats_purchased INTEGER NOT NULL DEFAULT 1,
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    next_billing_at TIMESTAMPTZ,
    amount_cents INTEGER NOT NULL,
    external_billing_id VARCHAR(255),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_subscriptions_org ON subscriptions(org_id);

CREATE TABLE usage_counters (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    quotes_created INTEGER NOT NULL DEFAULT 0,
    emails_processed INTEGER NOT NULL DEFAULT 0,
    requests_processed INTEGER NOT NULL DEFAULT 0,
    rules_executed INTEGER NOT NULL DEFAULT 0,
    api_calls INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    UNIQUE(org_id, period_start)
);

CREATE INDEX idx_usage_counters_org_period ON usage_counters(org_id, period_start DESC);

-- ============================================================================
-- M) UNIFIED EVENT LOG
-- ============================================================================

CREATE TABLE event_log (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
    entity_type VARCHAR(50) NOT NULL,
    entity_id UUID NOT NULL,
    event_type VARCHAR(100) NOT NULL,
    actor_type VARCHAR(50) NOT NULL,
    actor_id UUID,
    payload JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_event_log_org_created ON event_log(org_id, created_at DESC);
CREATE INDEX idx_event_log_entity ON event_log(entity_type, entity_id, created_at DESC);
CREATE INDEX idx_event_log_event_type ON event_log(org_id, event_type, created_at DESC);

-- ============================================================================
-- TRIGGERS FOR UPDATED_AT
-- ============================================================================

CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ language 'plpgsql';

-- Apply to all tables with updated_at
CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON organizations
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON users
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_products_updated_at BEFORE UPDATE ON products
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_quotes_updated_at BEFORE UPDATE ON quotes
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_customers_updated_at BEFORE UPDATE ON customers
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- SEED DATA: PERMISSIONS
-- ============================================================================

INSERT INTO permissions (code, description) VALUES
    ('quotes.create', 'Create new quotes'),
    ('quotes.read', 'View quotes'),
    ('quotes.update', 'Update quotes'),
    ('quotes.delete', 'Delete quotes'),
    ('quotes.approve', 'Approve quotes requiring approval'),
    ('products.manage', 'Manage product catalog'),
    ('rules.manage', 'Manage business rules'),
    ('channels.manage', 'Manage communication channels'),
    ('users.manage', 'Manage users and permissions'),
    ('integrations.manage', 'Manage integrations'),
    ('analytics.view', 'View analytics and reports');

-- ============================================================================
-- SEED DATA: INTEGRATION PROVIDERS
-- ============================================================================

INSERT INTO integration_providers (name, type, tier_required, capabilities) VALUES
    ('QuickBooks', 'ERP', 'professional', '["product_sync", "customer_sync", "quote_push"]'),
    ('Salesforce', 'CRM', 'professional', '["customer_sync", "opportunity_sync"]'),
    ('PostgreSQL', 'DATABASE', 'enterprise', '["product_sync", "custom_queries"]'),
    ('Twilio', 'COMMUNICATION', 'standard', '["sms_send", "voice_calls"]'),
    ('WhatsApp Business', 'COMMUNICATION', 'standard', '["messaging"]');
