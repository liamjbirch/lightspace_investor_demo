# Private original-product intake

November 20, 2026. Local fictional acceptance only. Based on accepted original DocuScout source `03679dfdd60b3329103c873a46358c85dc94b654`. No replacement app, schema, payment adapter, production account or credential was created. The prepared native-capacity worktree is unchanged.

## Demonstrated gaps and changes

The untouched baseline was exercised through original password login, product and quote HTTP routes against a fresh fictional database in the existing local PostgreSQL container.

1. `/api/products/bulk` reported HTTP 201 with zero inserted products. Its `ON CONFLICT` clause omitted the predicate of the existing partial SKU index from migration 020. The clause now matches that index.
2. Repeated single-product creation admitted 51 SKUs. The private configuration now limits the entire enrolled catalog to 50, including inactive products, with normalized duplicate checking, an organization lock and a post-write count. Both single and bulk routes use the same original persistence service. A caller-owned transaction rolls back products and categories together. Concurrent final-slot imports cannot exceed the limit; a busy import receives 409 and can be retried.
3. The original quote picker excluded more than ten lines, but direct native issuance admitted an existing eleven-line quote. The shared native snapshot path now enforces one to ten lines. Private quote creation also requires the enrolled customer, catalog product IDs and one configured currency. Issuance and correction proposals check that currency too.
4. Original public signup and Google account creation were available in source. A configured private pilot exposes only original login/session/profile, product, quote and native-order routes. Signup, external connectors, admin/test entrypoints and unrelated APIs are denied. This is an optional restriction on the original app; it never enables payments.

## Exact original routes

| Purpose | Existing route / source | Accepted locally |
| --- | --- | --- |
| Login | `POST /api/auth/login`, `backend/src/routes/auth.ts` | Two separately provisioned fictional users log in with the original password verifier and JWT issuance |
| Private assignment | Existing `native_payments.enrollments` plus original users, organizations and customer | Inactive assignment denies access; current database IDs, email and membership must match the configured assignment. A same-seller peer is denied |
| Catalog import | `POST /api/products/bulk` and `POST /api/products`, original `databaseService.bulkCreateProducts` | 50 persisted SKUs, atomic failure, replay/upsert, concurrent overflow and invalid rows |
| Original CSV control | `src/pages/RulesEngine.tsx` to `src/context/AppContext.tsx:importProducts` to `productsAPI.bulkCreate` | Source traced to the same bulk route. This increment does not claim a new browser CSV-upload test |
| Quote preparation | `POST /api/quotes`, `GET /api/quotes/:id`, original `quotesService` | Ten saved lines, configured currency, enrolled customer/catalog, provider-only raw quote access |
| Scope and token consent | Original `/api/lightspace-native/orders/:id` actions | Imported quote is issued and separately accepted using the existing fixture provider |
| Customer delivery | Original `customer-copy`, `customer-copy/json`, `customer-copy/csv` | Released after fictional canonical settlement and delivery; anonymous/other-user access and private cost/contact/metadata fields excluded |

The production app mounts `privatePilotSurface` before public routes and `privatePilotParticipant` after the existing JWT middleware. The acceptance server mounts those same guards and original route modules on loopback, preloads the existing outbound-network guard, and supplies only the existing fictional native provider. It is an HTTP/PostgreSQL route acceptance harness, not a full production-server or browser deployment acceptance.

LightSpace's bounded review of the first local commit found that case-sensitive guard checks did not match Express's default case-insensitive routing. The fix normalizes policy paths consistently. Focused HTTP assertions now cover mixed-case signup, catalog access, test quote creation, oversized quote creation, issue and correction-proposal routes. The reviewer finding is preserved against the earlier commit; final source review must close against the corrected revision and receipt.

## Configuration and operator dependency

All three values are required together. Partial or malformed configuration fails closed; invalid configuration fails production startup. With all three absent, the general original application retains its existing behavior.

```text
DOCUSCOUT_PRIVATE_PILOT_ENROLLMENT_ID=<reviewed existing enrollment UUID>
DOCUSCOUT_PRIVATE_PILOT_CURRENCY=<one agreed three-letter currency>
DOCUSCOUT_PRIVATE_PILOT_CATALOG_AUTHORIZATION=<reference to the buyer's catalog-use authorization>
```

The authorization reference is evidence bookkeeping, not proof that a person owns the catalog. No customer-facing request can set it or supply its organization/user identity. Catalog updates use reviewed batch upserts; deletion and arbitrary product updates are closed in this configuration.

Before actual enrollment, the named operator must independently verify the genuine buyer and assigned provider, existing authenticated user IDs, separate active organizations, the seller's customer mapping, authorization for the supplied catalog, and the final offer/issuer/settlement/refund authority. Use a fresh isolated pilot tenant with no integrations or unrelated catalog/order history. Create the enrollment inactive, review its exact rows and references, then activate only under the separately accepted real-operator procedure. Account identity, credential delivery/recovery and authorization are actual operator/security work. This test does not implement or approve a production account-provisioning tool.

Do not copy fixture IDs, passwords, mandate labels or payment observations into a live enrollment. Do not run the historical schema/migrations against customer data to reproduce this test. Migration 020 includes historical duplicate deletion; this test used only a new empty fictional database. Production migration/recovery review and the existing `SKIP_MIGRATIONS=true` restoration gate remain intact.

## Evidence and limits

Run the bounded harness with an existing isolated fixture database named `docuscout_saved_quote_fixture_native_pilot_*`, using `POSTGRES_URL` and a new `PILOT_ACCEPTANCE_OUTPUT` directory. `PILOT_SOURCE_ROOT` selects the exact local source. `PILOT_BASELINE=1` selects the unchanged baseline reproduction. No provider network, email, new runtime, paid service or actual credentials are required. The retained launcher reuses `docuscout-native-20261119-pg` and its existing fixture credential, creating only isolated fictional databases.

The ten-stage local receipt covers the new intake boundaries and one imported quote through customer output. Existing accepted 75-stage payment/correction/export evidence, PDF rendering and desktop/mobile journeys are reused as historical evidence on their exact base revision, not relabeled as tests of this increment. The shared platform contract is unchanged. No unrelated suite or native-capacity job was run.

Actual private browser/operator onboarding, independent code/security review, native CPU qualification of the eventual combined release, host/callback acceptance, backup/recovery, 30-day retrieval and SLA operation remain required. The currently prepared native test remains pinned to its previous source; this branch has not been substituted into that held job. No merge, push, CI, deployment, public registration, real data, real provider, outreach, issuance or funds movement occurred. The $100 gas reserve remains conditional, with $0 released.

The next commercial trigger remains actual issuer participation/funding and a genuine consenting buyer. Exact asset, atomic amount, wallets, acquisition/redemption/refund terms and unsigned transactions must populate the immutable live-order packet before James's final transaction approval. This local acceptance receipt cannot authorize that transaction.
