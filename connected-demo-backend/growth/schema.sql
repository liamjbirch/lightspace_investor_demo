-- Additive growth namespace. Never imports or changes original customer records.
CREATE SCHEMA IF NOT EXISTS docuscout_growth;
CREATE TABLE IF NOT EXISTS docuscout_growth.visits (
  id uuid PRIMARY KEY, token_hash text UNIQUE NOT NULL, ip_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
  population text NOT NULL CHECK(population IN ('unknown','customer','operator','fixture')),
  source text NOT NULL, medium text NOT NULL, campaign text NOT NULL,
  evaluated_at timestamptz, inputs jsonb, qualified_at timestamptz,
  sample_at timestamptz, history_at timestamptz, activated_at timestamptz
);
CREATE INDEX IF NOT EXISTS growth_visits_expiry ON docuscout_growth.visits(expires_at);
CREATE TABLE IF NOT EXISTS docuscout_growth.interests (
  id uuid PRIMARY KEY, visit_id uuid UNIQUE NOT NULL REFERENCES docuscout_growth.visits(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(), business text NOT NULL, email text NOT NULL,
  bottleneck text NOT NULL, consent_version text NOT NULL, qualified boolean NOT NULL,
  status text NOT NULL DEFAULT 'unverified_interest' CHECK(status='unverified_interest')
);
-- No payment, subscription or entitlement is created by an interest request.
