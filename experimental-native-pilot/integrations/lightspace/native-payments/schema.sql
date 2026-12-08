-- Explicit additive proposal. Not part of startup migrations. Install only in the isolated acceptance database now.
CREATE SCHEMA native_payments;
CREATE TABLE native_payments.enrollments (
 id uuid PRIMARY KEY, seller_org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 buyer_org_id uuid NOT NULL REFERENCES organizations(id) ON DELETE RESTRICT,
 provider_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 buyer_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
 customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE RESTRICT,
 environment text NOT NULL CHECK(environment IN ('fixture','sandbox','live')),
 operator_id text NOT NULL, operator_account_id text NOT NULL, seller_id text NOT NULL,
 seller_recipient text NOT NULL, refund_recipient text NOT NULL, platform_recipient text, offer_reference text NOT NULL,
 approval_reference text NOT NULL, active boolean NOT NULL DEFAULT false,
 CHECK(provider_user_id <> buyer_user_id), CHECK(buyer_org_id <> seller_org_id)
);
CREATE TABLE native_payments.orders (
 id uuid PRIMARY KEY, enrollment_id uuid NOT NULL REFERENCES native_payments.enrollments(id) ON DELETE RESTRICT,
 request_key uuid NOT NULL, brief text NOT NULL, parties jsonb NOT NULL,
 quote_id uuid REFERENCES quotes(id) ON DELETE RESTRICT,
 version_id uuid REFERENCES quote_versions(id) ON DELETE RESTRICT,
 snapshot jsonb, scope_hash text, artifact_html text, artifact_hash text, quote_expires_at timestamptz,
 scope_accepted_at timestamptz, scope_acceptance_id uuid, terms jsonb, terms_hash text, intent_id text, terms_accepted_at timestamptz,
 payment_state text NOT NULL DEFAULT 'not_started' CHECK(payment_state IN
 ('not_started','pending','paid','review_required','partially_refunded','refunded','reversed','failed')),
 blocked_reason text, canonical_payment jsonb, canonical_settlement jsonb, verified_at timestamptz,
 refund_requested_at timestamptz, refund_request_id uuid, refund_reason text,
 reviewed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(enrollment_id,request_key), UNIQUE(quote_id,version_id)
);
CREATE TABLE native_payments.transfers (
 operator_id text NOT NULL, environment text NOT NULL, transfer_id text NOT NULL,
 order_id uuid NOT NULL REFERENCES native_payments.orders(id) ON DELETE RESTRICT,
 PRIMARY KEY(environment,transfer_id)
);
CREATE TABLE native_payments.refund_receipts (
 operator_id text NOT NULL, environment text NOT NULL, transfer_id text NOT NULL,
 order_id uuid NOT NULL REFERENCES native_payments.orders(id) ON DELETE RESTRICT,
 receipt jsonb NOT NULL, PRIMARY KEY(environment,transfer_id)
);
CREATE TABLE native_payments.refund_observations (
 order_id uuid NOT NULL REFERENCES native_payments.orders(id) ON DELETE RESTRICT,
 refund_reference text NOT NULL, receipt jsonb NOT NULL, PRIMARY KEY(order_id,refund_reference)
);
CREATE TABLE native_payments.provider_events (
 operator_id text NOT NULL, environment text NOT NULL, event_id text NOT NULL,
 payload_hash text NOT NULL, order_id uuid NOT NULL REFERENCES native_payments.orders(id) ON DELETE RESTRICT,
 processed_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(operator_id,environment,event_id)
);
CREATE TABLE native_payments.delivery_jobs (
 order_id uuid PRIMARY KEY REFERENCES native_payments.orders(id) ON DELETE RESTRICT,
 artifact_hash text NOT NULL, state text NOT NULL CHECK(state IN ('queued','delivered')),
 queued_at timestamptz NOT NULL DEFAULT now(), delivered_at timestamptz
);
-- One free amendment per delivered order. Never changes the paid scope or creates an intent.
CREATE TABLE native_payments.corrections (
 order_id uuid PRIMARY KEY REFERENCES native_payments.orders(id) ON DELETE RESTRICT,
 id uuid UNIQUE NOT NULL, request_key uuid NOT NULL, request_text text NOT NULL,
 requested_at timestamptz NOT NULL,
 quote_id uuid UNIQUE REFERENCES quotes(id) ON DELETE RESTRICT,
 version_id uuid REFERENCES quote_versions(id) ON DELETE RESTRICT,
 snapshot jsonb, scope_hash text, artifact_html text, artifact_hash text,
 accepted_at timestamptz, delivered_at timestamptz, blocked_reason text
);
CREATE TABLE native_payments.audit (
 id bigserial PRIMARY KEY, order_id uuid NOT NULL REFERENCES native_payments.orders(id) ON DELETE RESTRICT,
 event text NOT NULL, detail jsonb NOT NULL DEFAULT '{}', recorded_at timestamptz NOT NULL DEFAULT now()
);
-- Financial/history rows have no expiration cleanup and cannot cascade away with demo sessions.
