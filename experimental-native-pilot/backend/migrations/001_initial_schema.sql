-- Migration: 001_initial_schema.sql
-- Description: Create base schema tables (organizations, users, roles, permissions, products, etc.)
-- Executed: tracks in schema_migrations table
-- Idempotent: uses CREATE TABLE IF NOT EXISTS

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  name VARCHAR(255) NOT NULL UNIQUE,
  checksum VARCHAR(64),
  executed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS organizations (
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
CREATE INDEX IF NOT EXISTS idx_organizations_status ON organizations(status);

CREATE TABLE IF NOT EXISTS users (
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
CREATE INDEX IF NOT EXISTS idx_users_org_status ON users(org_id, status);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);

CREATE TABLE IF NOT EXISTS roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, name)
);

CREATE TABLE IF NOT EXISTS permissions (
  code VARCHAR(100) PRIMARY KEY,
  description TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_roles (
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, role_id)
);

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id UUID NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_code VARCHAR(100) NOT NULL REFERENCES permissions(code) ON DELETE CASCADE,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (role_id, permission_code)
);

-- Products and Pricing
CREATE TABLE IF NOT EXISTS product_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  org_id UUID NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  name VARCHAR(255) NOT NULL,
  parent_id UUID REFERENCES product_categories(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, name)
);
CREATE INDEX IF NOT EXISTS idx_product_categories_org ON product_categories(org_id);
CREATE INDEX IF NOT EXISTS idx_product_categories_parent ON product_categories(parent_id);

CREATE TABLE IF NOT EXISTS products (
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
  external_ids JSONB DEFAULT '{}',
  attributes JSONB DEFAULT '{}',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(org_id, sku)
);
CREATE INDEX IF NOT EXISTS idx_products_org_status ON products(org_id, status);
CREATE INDEX IF NOT EXISTS idx_products_sku ON products(org_id, sku);
CREATE INDEX IF NOT EXISTS idx_products_category ON products(category_id);

CREATE TABLE IF NOT EXISTS product_price_history (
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
CREATE INDEX IF NOT EXISTS idx_price_history_product ON product_price_history(product_id, effective_from);

-- Permissions seed data
INSERT INTO permissions (code, description) VALUES ('quotes.create', 'Create new quotes') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('quotes.read', 'View quotes') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('quotes.update', 'Update quotes') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('quotes.delete', 'Delete quotes') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('quotes.approve', 'Approve quotes requiring approval') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('products.manage', 'Manage product catalog') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('rules.manage', 'Manage business rules') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('channels.manage', 'Manage communication channels') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('users.manage', 'Manage users and permissions') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('integrations.manage', 'Manage integrations') ON CONFLICT DO NOTHING;
INSERT INTO permissions (code, description) VALUES ('analytics.view', 'View analytics and reports') ON CONFLICT DO NOTHING;
