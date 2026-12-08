# One free correction on the original paid order

November 20, 2026. This backend implementation is accepted in a local fixture only. No actual operator, token issuance, customer account, production schema or hosted application was changed. The production provider remains closed. It adds no wallet or payment UI.

The approved finite pilot includes one correction requested within seven calendar days of initial delivery. The buyer submits an explicit request of 10 to 2,000 characters. A unique request key allows retries; a different request cannot consume a second free correction. A timely request remains retryable after the submission deadline. The provider confirms that the amendment stays within the original scope. Scope judgment remains the provider's responsibility.

The provider creates and internally approves a separate quote record with the original DocuScout service. It must belong to the same seller and enrolled customer and contain at most ten lines. It cannot be the original paid quote or another order's quote. A quote used for a correction cannot be issued as a separately paid order. The paid original quote's current version is preserved, so the original scope and receipt binding remain valid.

The correction snapshot binds its request, original scope hash, original token-terms hash, payment intent and new original quote/version. The additional charge is fixed at zero. The buyer separately accepts its exact hash. A proposal may change before acceptance; stale consent is rejected. Accepted corrections cannot be replaced. Concurrent requests, acceptance and delivery serialize on the original order, with one durable amendment and one delivery audit.

Every correction action and artifact download requires fresh payment, refund and seller-settlement verification. A changed original scope, refund request, pending refund or reconciliation hold prevents release. Changed correction content or its frozen snapshot produces a persistent correction hold. Restoring the content does not automatically clear that hold. Provider unavailability denies release while preserving retryability. Delivery and its audit commit together.

## Authenticated endpoints

All paths are below `/api/lightspace-native/orders/:id`, behind the existing original JWT session and enrolled actor checks. The local test harness mounts the same router at `/api/native`.

| Method / suffix | Actor | Explicit input |
| --- | --- | --- |
| GET `/correction` | Assigned buyer or provider | None; safe snapshot and state only |
| POST `/correction-request` | Buyer | `requestKey`, `request`, `confirm: true` |
| POST `/correction-proposal` | Provider | `quoteId`, `versionId`, `withinOriginalScope: true` |
| POST `/accept-correction` | Buyer | `scopeHash`, `confirm: true` |
| POST `/deliver-correction` | Provider | `confirm: true` |
| GET `/correction-copy` | Buyer | None; delivered correction HTML only |

The original `/customer-copy` retains the original artifact. The correction copy reuses the original customer renderer and includes no cost basis, internal margin or private customer contact fields. Its download uses no-store, attachment, nosniff and a restrictive content security policy.

## Acceptance evidence

The full local HTTP/PostgreSQL suite passed 45 stages: all 34 existing payment stages plus 11 correction stages. Backend TypeScript compilation passed. [Evidence](correction-evidence/acceptance.json) records source hashes, fixture identities and runtime. The shared LightSpace core remains byte-identical to SHA-256 `9597075e03fbf58878112dce7a2a6ad2e27728db43c9f435f81556e4eafc0f46`.

Checks cover assigned actors, invalid/oversized requests, original delivery prerequisite, the seven-day request deadline, concurrent idempotency, wrong customer, draft/unapproved quotes, ten-line limit, quote reuse, stale consent, immutable acceptance, audit failure rollback, restart, unchanged original quote/scope/payment/artifact, one payment intent, changed content and snapshot, refund holds, provider outage and retained history. The corrected fictional HTML was checked at 1440 and 390 pixels with no external network requests or overflow. Its $299.50 total is fictional equipment pricing, not a software charge or revenue.

The initial test attempt stopped before schema installation because a restarted local Docker container had a different ephemeral loopback port. The runner now discovers the current port from that named fixture container. The final evidence comes from a new disposable database after the completed source changes. Earlier attempt records remain local.

## Remaining launch work

This implements the correction API and durable records. The [original-app correction screens](CORRECTION-UI.md) now have separate local browser acceptance. The real customer flow still needs the operator adapter, wallet ownership and enrollment, earlier checkout screens, private bounded catalog intake, PDF/export and 30-day retrieval behavior, SLA tracking, audited hold resolution, and operator/deployment/recovery acceptance. No correction SLA scheduler or production migration was added here. Retaining the amendment is not evidence of a paid customer or customer satisfaction.

The schema file remains an additive proposal installed only in the disposable fixture database. It is not an automatic startup migration. An actual rollout must review schema installation, rollback and recovery with the existing deployment owner. This branch is stacked on the original native-payment implementation, with no merge or deployment implied.
