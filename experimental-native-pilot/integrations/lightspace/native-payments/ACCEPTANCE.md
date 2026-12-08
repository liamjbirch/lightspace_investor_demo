# Local acceptance receipt

Completed November 19, 2026 Eastern (November 20 UTC). Status: local original-product integration accepted; actual operator sandbox, production checkout and first paid sale unaccepted.

`evidence/acceptance.json` records all 34 passing stages, exact source SHA-256 values, original quote/order/artifact identities, runtime and build result. Source base is `1eb7750`, with the native integration on `codex/original-native-payments`. The shared LightSpace core is byte-identical to its frozen version. The original customer renderer is byte-identical apart from its backend type import and provenance comment; the test asserts this.

The final run used Node v22.16.0 on macOS arm64 and PostgreSQL 17.12 on Linux arm64 in a dedicated local disposable container. The application process bound loopback and blocked all outbound TCP except its database. A fresh database was used for each run. No hosted schema, public asset, saved public quote/work row, real provider or customer account was modified.

## Accepted behavior

- Original JWT plus active, separately enrolled provider/buyer organizations; cross-tenant and moved-user rejection.
- Idempotent brief, original approved quote/version, immutable scope and separate exact token consent.
- Quote/terms expiry, exact atomic quantities above JavaScript safe integer range, and no automatic conversion of sample USD equipment prices.
- Signed notification hints, duplicate/conflicting event rejection, global transfer uniqueness across orders and operator aliases.
- Payment distinct from seller settlement; explicit zero platform fee can use a null platform recipient.
- Database failures in event ledger and delivery outbox roll back receipt/transfer/job state. Retry and restart recover once.
- Concurrent delivery and review, frozen original HTML/customer values, unchanged original quote, retained history and restrictive foreign keys.
- Wrong asset, environment, amount, payer, recipient, terms, consent time or original version/content cannot release work.
- Final payment/settlement regressions and reversal observations remain held after apparent recovery.
- Provider read failures deny delivery while preserving a retryable order.
- Lost terms and refund-request responses retry the same durable request. Pending refunds deny release; missing refund references and unapproved destinations remain held. Partial and full confirmed refunds remain distinct from requests and delivery.

The final customer artifact passed overflow and original-total checks at 1440 and 390 pixels. Both screenshots and the exact HTML are included. Its $398.50 total is fictional equipment pricing, not a software charge or revenue.

## Corrections made during acceptance

Earlier isolated attempts are retained locally. They exposed a PostgreSQL startup readiness race, a roughly 60 millisecond host/database clock difference, an overly broad test matching the CSS word `margin`, and an invalid expiry test fixture. The application now records consent using the authenticated application server clock; strict payment timing rules remain unchanged. Private-field checks use visible content and an explicit allowed item-key set. Final acceptance passed after source formatting and the stricter local database guard.

LightSpace's bounded source review closed five findings before acceptance: global transfer uniqueness, sticky settlement reversal, approved refund recipient, pinned buyer organization and explicit zero-fee null platform recipient. Further tests cover pending/failed final-payment regressions, changed settlement records, immutable refund instructions and disappeared refund references.

## Remaining launch work

1. Portfolio CEO secures a named legal operator, actual asset and buyer acquisition/seller acceptance route, one approved buyer/seller/deliverable/token allocation/refund mandate, and a provider sandbox with a quoted bounded cost.
2. LightSpace implements and accepts the real operator adapter, canonical payment/refund/settlement reads, authenticated notification and credential custody. Local fixture extensions are not a real provider API.
3. DocuScout binds the actual operator checkout to original buyer/provider onboarding, adds audited hold resolution and operational reconciliation, and verifies the production runtime and schema/recovery procedure with the deployment owner.
4. After operator sandbox acceptance and transaction authorization, execute one bounded real order and reconcile token receipt, seller settlement, platform fee, costs, delivery and buyer review separately.

There is no environment flag to enable production. The default constructor stays closed. No shared-host deployment, new spending or paid transaction occurred. The November 25 growth review remains unchanged.
