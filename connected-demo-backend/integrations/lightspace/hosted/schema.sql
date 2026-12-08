CREATE TABLE lightspace_demo.sessions (
  id text PRIMARY KEY, token_hash text UNIQUE NOT NULL,
  org_id uuid UNIQUE NOT NULL REFERENCES organizations(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL, product_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
  ip_hash text NOT NULL
);
CREATE INDEX ON lightspace_demo.sessions(expires_at);
CREATE TABLE lightspace_demo.session_rates(ip_hash text PRIMARY KEY, window_at timestamptz NOT NULL, attempts integer NOT NULL);
ALTER TABLE lightspace_demo.requests ADD FOREIGN KEY(scope_id) REFERENCES lightspace_demo.sessions(id) ON DELETE CASCADE;
CREATE TABLE lightspace_demo.orders (
  scope_id text NOT NULL REFERENCES lightspace_demo.sessions(id) ON DELETE CASCADE,
  id text NOT NULL, state jsonb NOT NULL, PRIMARY KEY(scope_id,id)
);
CREATE TABLE lightspace_demo.hosted_marker(version integer PRIMARY KEY CHECK(version=1));
INSERT INTO lightspace_demo.hosted_marker VALUES(1);
-- Hosted requests never use the shared local fixture tenant or its catalog.
DELETE FROM organizations WHERE id='a0cc3201-fdc0-4c99-bf80-a4ba27477834';
