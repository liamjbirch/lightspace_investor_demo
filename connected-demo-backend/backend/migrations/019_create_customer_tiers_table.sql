CREATE TABLE IF NOT EXISTS customer_tiers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

  org_id UUID NOT NULL,
  created_by UUID NULL,

  name VARCHAR(120) NOT NULL,
  description TEXT DEFAULT '',

  discount_percent NUMERIC(10,2) DEFAULT 0,

  active BOOLEAN DEFAULT true,

  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customer_tiers_org_id
ON customer_tiers(org_id);

CREATE INDEX IF NOT EXISTS idx_customer_tiers_active
ON customer_tiers(active);