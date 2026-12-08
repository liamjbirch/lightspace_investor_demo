# LightSpace + original DocuScout working demo

This extends the existing CodeStack DocuScout product from `ccab64676c938c94312b09b4ccaf6b90ee8ff180`. It uses the original PostgreSQL schema, product catalog, quote creation, saved version/line item retrieval, profitability logic and status history. It adds a narrow marketplace adapter around those services. The original frontend and production API routes are unchanged.

The complete local journey is a property brief, provider-priced draft, explicit provider issue, buyer acceptance of one immutable version, a sample planning document and buyer review. The first fictional offering is Terra Water Studio's water resilience blueprint, one $2,400 planning package. Payment remains disconnected and collected revenue is $0. No original customer database was recovered to make this demo.

## Start and test

Prerequisites: Node 24, backend dependencies installed from the lockfile, local Docker with `postgres:17` already available. No package/image downloads or paid infrastructure are performed by the runner. It uses this workstation's existing Colima Docker endpoint by default. Other workstations can set `LIGHTSPACE_DOCKER_HOST` and `LIGHTSPACE_DOCKER_CONFIG`. `LIGHTSPACE_DEMO_SUBNET` overrides the dedicated default `10.234.18.0/24` range if needed. Ports 4318 and 55438 must be free.

From this repository:

```sh
node integrations/lightspace/demo.cjs start
node backend/tests/lightspace/acceptance.cjs
node backend/tests/lightspace/pool-idle.cjs
npm --prefix backend test -- --runInBand tests/quote-profitability.test.js
node integrations/lightspace/demo.cjs status
```

Provider console: <http://127.0.0.1:4318>. The LightSpace-owned local buyer UI uses <http://127.0.0.1:4185>. See `API.md` for the exact contract and the LightSpace repository's `DOCUSCOUT-HANDOFF.md` for its frontend configuration. The public static walkthrough is a separate browser-local demo; it does not call this loopback API.

```sh
node integrations/lightspace/demo.cjs stop
node integrations/lightspace/demo.cjs start
```

Stop preserves the dedicated fictional database volume. Start rebuilds the backend and reuses that volume. `runtime.local/` is ignored by Git and contains only local fixture connection details, process state, logs and evidence. No existing containers, volumes, original databases or global Docker settings are modified.

The LightSpace buyer UI is owned by its existing session. From `lightspace-investor-demo`, run `npm run build:docuscout` and `npm run preview:docuscout`. Its isolated browser storage key is `lightspace-docuscout-demo-v1`. Server records are authoritative for quote, acceptance, delivery and review; a fresh browser restores them from the API.

## What is reused and what is new

- `backend/src/services/quotesService.ts`: three existing methods accept an optional caller-owned PostgreSQL client. Existing callers keep their previous commit/rollback behavior. The adapter can now atomically save its request mapping and original quote together.
- `backend/src/config/database.ts`: the original lazy pool now binds forwarded methods to the real PostgreSQL pool. This fixes a reproduced idle-cleanup defect that retained closed clients and eventually blocked new queries. The local health check queries the database and fails with 503 if it is unavailable.
- `backend/src/demo/lightspace.ts`: strict request schemas, server catalog resolution, customer-safe quote projection, revision/expiry checks, idempotent acceptance, delivery and review. One serialized transaction per request also covers concurrent initial creation.
- `backend/src/demo/lightspaceServer.ts`: separate entry point, loopback-only bind, Host/Origin/header guards and explicit fictional buyer/provider role simulation. This is not production authentication and is never mounted by the original application.
- `integrations/lightspace/schema.sql`: separate demo state/audit tables and fictional catalog, applied only by the local runner in an empty dedicated database.
- `integrations/lightspace/web/`: provider review console. It exposes only safe snapshots, issues the quote and explicitly simulates a delivery.
- `backend/tests/lightspace/acceptance.cjs`: real HTTP and PostgreSQL tests, including concurrent retries, immutable accepted scope, wrong role/project/version, expiry, private-field exclusion, original audit history, rollback, fractional values and existing caller behavior.

Original amounts come from saved decimal columns. The UI receives dollars, not cents. The adapter does not infer work quantities from imagery. Every revision creates a replacement original quote and expires its predecessor. Marketplace revision and original DocuScout version ID are separate fields. Provider issue, buyer acceptance, sample delivery and buyer review are distinct persisted events. All payment fields remain disconnected.

The API subprocess uses the existing outbound guard, permitting only its dedicated PostgreSQL socket. It does not call AI, Stripe, email, imagery or another provider. The browser buyer sees no provider costs, margin, internal metadata or credentials. Returned document text must be rendered as text.

## Remaining work before a commercial pilot

1. Agree pre-existing DocuScout licensing, marketplace ownership and one actual provider's catalog and offer. Do not transfer private source on the basis of a concept deck.
2. Replace fictional roles with tenant/project/buyer authorization and provider membership checks. Define SSO or scoped service credentials. Add signed, replay-safe delivery events/outbox for separately hosted services.
3. Approve the seller, funds flow, payouts, refunds, tax treatment and commission before connecting service payments. Existing software subscription billing does not cover marketplace transactions.
4. Select permitted evidence and real provider fulfillment, data retention, customer acceptance and operational support. Keep imagery limits explicit.
5. Plan shared hosting within separately confirmed capacity and recovery requirements. The localhost integration is not a publicly hosted product or original production restoration.

No paid AI, new hosting, customer outreach or commercial charge is activated by this demo.

The next bounded revenue step is the [one-provider asynchronous pilot review](PROVIDER-PILOT-REVIEW.md), prepared from Portfolio Company CEO guidance. It defines inputs, effort and willingness-to-pay evidence without requiring routine sales calls or expanding product scope.
