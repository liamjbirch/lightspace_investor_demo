# Shareable LightSpace and original DocuScout demo

This deployment keeps the complete LightSpace buyer UI and original DocuScout quote service on one HTTPS origin. It is an isolated fictional demonstration, with no original customer data, real provider account, payment, AI or messaging connection. It does not restore original DocuScout production data or change the retained quote desk.

November 13 update: [five-contribution tour and vendor previews](VENDOR-PREVIEWS-RELEASE.md) are live, with original Bidgrove and Canopy sample downloads and closed checkout. Original brief, quote acceptance, delivery and review remain connected.

The subsequent [Canopy audit-link update](CANOPY-LINKS-RELEASE.md) adds optional external Shopify and Amazon services to its existing listing. Native payments are confirmed unbuilt; this update preserves the illustrative product and closed native checkout.

Latest accepted release: [original DocuScout acquisition funnel and five-product distribution](../../../growth/RELEASE.md), published November 18. The public dealer calculator, original-output walkthrough, private pilot-interest flow and aggregate export are working, with the accepted LightSpace job selector. All 77 public file hashes and desktop/phone checks passed. Original saved records remain intact. Subscriptions and payments remain closed.

The earlier [warmer Bidgrove listing](BIDGROVE-WARMTH-RELEASE.md) remains part of the accepted frontend, with all five offers, original downloads and property return.

The prior [five-company investor marketplace](INVESTOR-OFFERS-RELEASE.md) added DocuScout's distinct original-engine Project Scope & Delivery Record sample. Its historical 67-file release and acceptance remain recorded there.

## Platform-token payment direction

James's November 12 correction specifies LightSpace platform-specific crypto. The frontend demonstrates explicit token-payment review and consent without connecting a wallet or moving funds. Token amount and network remain undefined; USD amounts are reference estimates. The original API remains unchanged, with payment not connected and zero collected. See `TOKEN-PAYMENTS-RELEASE.md` for the matching source/design and acceptance status.

## Runtime and cost authority

James explicitly requested a shareable online integrated demo on November 12, 2026. Portfolio Company CEO verified that this bounded allocation is within the existing **USD20/month aggregate DocuScout ceiling**, including the retained desk, application, database and persistent resources. This is not an additional USD20 allowance or an enforced billing cap.

Candidate: one Fly `shared-cpu-1x` / 512MiB machine in `iad`, one encrypted 1GB persistent volume, shared IPv4 and IPv6, provider HTTPS hostname. Node serves LightSpace and its demo API; PostgreSQL listens only on 127.0.0.1 inside the same machine. There is no managed database, dedicated IPv4, replica, paid AI, domain purchase or provider credential.

Official [Fly pricing](https://docs.fly.io/about/pricing) checked November 12: 512MiB machine USD3.69/30days plus 1GB volume USD0.15, or **USD3.84 base**. The unchanged retained `docuscout-dealer-pilot` has the same base sizing. Combined base is **USD7.68**. Reserve a USD5/month envelope for this demo within the aggregate ceiling; account for 31-day runtime, taxes, outbound traffic, stopped rootfs and snapshot usage. Reprice total capacity before any later original-app recovery deployment. Runtime/volume readbacks and exact image are recorded with release evidence.

## Visitor boundaries

- `POST /api/lightspace/session`, JSON `{demo:true}`, creates or resumes a seven-day anonymous demo session. Response `{sessionId,expiresAt,mode:'demo'}`. Authorization uses a 256-bit random token in a `Secure; HttpOnly; SameSite=Lax; Path=/` host-only cookie. Only its SHA-256 hash is stored in PostgreSQL.
- Every other API request supplies `X-LightSpace-Session` equal to the returned non-secret session ID. Cookie plus session lookup authorizes; this header only detects stale tabs after another tab resets the cookie. Missing or mismatched header returns 401 before a mutation.
- Each visitor has separate original organization, customer and provider catalog records. Every request, order and lifecycle mutation is scoped to its session. Original quote/customer APIs are never mounted. Local fixture role headers are rejected. Provider actions are explicitly named simulations inside that visitor's own sandbox.
- All writes require same-origin JSON. No cross-origin CORS is enabled. Frontend content is same-origin, no-index, and uses a restrictive content security policy. API subprocess outbound sockets are restricted to its loopback PostgreSQL connection.
- Bounds: 250 retained sessions globally; at most10 new sessions/hour per connection; 240 API requests/minute per connection; five source briefs and five follow-up requests per session; five quote revisions per request; 2,000-character briefs; 16KB JSON bodies; 512MiB database-size guard for new data. PostgreSQL persists on a 1GB volume. Expired sessions are inaccessible immediately and their organization/data are removed at startup and every10minutes. Rate records expire after one day.
- `POST /session/reset`, `{confirm:true}`, deletes only that visitor's organization and cascading order/quote/delivery data, then clears its cookie. It does not reset other visitors. Provider snapshots may retain previous data for their configured retention; only fictional information belongs in this demo.

## Hosted contract

All paths below are relative to `/api/lightspace`, use the session cookie/header and return direct objects or arrays.

| Operation | Contract |
| --- | --- |
| Create initial BirdEye brief | `POST /orders` with `{id,propertyId,serviceId:'land-review',kind:'order',brief}`. Server sets timestamps. Duplicate identical submission returns the same order; conflicting contents return409. |
| Restore initial briefs | `GET /orders` or `GET /orders/:id`. |
| Sample source delivery / project actions | `POST /orders/:id/sample-delivery` or `/project-actions` with `{confirm:true}`. Stable `deliveredAt`/`tasksAddedAt`. Actions require sample delivery. |
| Prepare quote | `POST /requests` with the existing `{id,propertyId,sourceOrderId,serviceId:'water',brief,expectedRevision}`. Source must be this visitor's delivered BirdEye order for that property. No client prices or timestamps. |
| Restore work | `GET /requests` or `/requests/:id`. Buyer-safe WorkRequest includes the persisted `sourceOrder`. Pending quotes are withheld. |
| Inspect provider simulation | `POST /requests/:id/simulate-provider-review`, `{confirm:true}`. Returns the safe prepared quote for this visitor only. |
| Issue simulation | `POST /requests/:id/simulate-issue`, current `{propertyId,quoteId,revision,versionId,contentHash,confirm:true}`. |
| Buyer acceptance | `POST /requests/:id/accept`, same identity plus explicit confirmation. Original quote version/hash must be current, issued and unexpired. |
| Delivery / buyer review | `POST /requests/:id/simulate-delivery` or `/review`, `{propertyId,confirm:true}`. Returns one persistent sample planning document and one buyer-review record. |

The unchanged local-only prototype remains on its previous branch and database. Hosted deployment uses a fresh dedicated database and volume, not copied local fixture contents. The frontend's hosted mode has a session-specific browser cache and restores initial briefs and work from the server. The public Sites entry can route to this complete same-origin app after acceptance; it must never mix a static quote engine with the hosted one.

## Build and release

The LightSpace session owns its source and `npm run build:hosted` artifact. Copy its frozen build into ignored `hosted-web.local/`; record its commit and asset hashes. `Dockerfile.lightspace` builds original backend code from the lockfile and embeds that artifact. `fly.lightspace.toml` creates one machine/volume only; deployment must disable Fly's default extra HA machine. The runtime initializes only an empty, recognized dedicated demo volume, runs the original SQL plus demo tables, then uses a restricted application database role. Credentials are generated on the mounted volume and never committed or exposed to the browser.

Use representative linux/amd64, 512MiB/1CPU local container tests before deployment. Check cookie/tab/session boundaries, brief restoration, quote revisions/acceptance, delivery/review, scoped reset, idle reconnect and stop/start persistence. Verify `/health`, deployed image, volume and full browser journey again on the actual HTTPS URL. Keep the prior public static walkthrough available as fallback until those checks pass.

For rollback, deploy the previous verified demo image onto the same dedicated volume only when schema-compatible. Do not attach this volume to original production recovery or the retained quote desk. Production merchant/auth/provider activation and the one-provider paid pilot remain separate decisions.
