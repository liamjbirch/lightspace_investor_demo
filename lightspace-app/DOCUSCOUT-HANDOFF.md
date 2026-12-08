# LightSpace UI / original DocuScout working-demo contract

November 12, 2026. Current native marketplace UI is ready for final static publication. Keep the same buyer flow and public link. This document defines the bounded local server integration requested separately; it does not activate provider sends, payments, production data or paid infrastructure.

## Current UI ownership

LightSpace source: `src/birdeye.tsx`, `src/state.tsx`, `src/marketplace-model.ts`.

Routes: `/` globe; `/marketplace?property=<propertyId>`; `/services/land-review`; `/checkout/land-review?property=<propertyId>`; `/projects/<propertyId>/requests/<orderId>` BirdEye delivery; `/work-requests/<encoded workRequestId>` provider scope, quote, accepted work, simulated specialist delivery and buyer review; `/projects/<propertyId>?tab=Tasks|Documents|Budget`.

The public static walkthrough currently uses browser-local simulated quotes with explicit labels. It will publish without a server dependency. The local integration can select original DocuScout as the sole authoritative engine for requests created in that mode; do not route the same request through both engines. No runtime cross-repository import or localhost API is usable from an external phone through the public static URL.

## Recommended server response

Return a customer-safe object compatible with `WorkRequest` in `src/marketplace-model.ts`:

```
{
  id, propertyId, sourceOrderId, serviceId, brief, createdAt,
  quote?: {
    id, revision, serviceId, provider, scope,
    currency: "USD",
    lines: [{ description, quantity, unitPrice }],
    total, createdAt
  },
  accepted?: { id, acceptedAt, propertyId, quote: <detached issued snapshot> },
  delivery?: { deliveredAt, reviewedAt? }
}
```

Amounts in this UI shape are dollars. Preserve stored DocuScout decimal amounts and explicit fractional units. If the API returns integer cents, give conversion rules and use a separately named field. Add `engine: "docuscout-demo"`, `mode: "demo"`, `paymentStatus: "not_connected"`, `collectedCents: 0` and stable internal request mapping to the server envelope. Do not expose costs, margins, source metadata, arbitrary URLs or tenant credentials. The UI can display richer deliverable text through a clearly labeled customer-safe field.

## Desired operations

1. Create/upsert request using stable LightSpace request ID, sourceOrderId, propertyId, selected serviceId and brief. Treat incoming property/service/price fields as claims; resolve an allowed fictional project and provider/catalog on the server.
2. Revise requested scope/provider. Persist draft changes. Never revise an accepted work order.
3. Prepare and issue the current customer quote using the original DocuScout service and fixture catalog. UI supplies no prices. Return the canonical request and current quote snapshot; unresolved scope should return a review state with no acceptance.
4. Accept current quote ID/revision with explicit buyer confirmation. Return a stable accepted work ID and immutable customer snapshot. Reject changed/expired/stale versions and wrong projects. Repeated acceptance returns the same record.
5. Explicitly simulate specialist delivery for an accepted work item. Persist a customer-visible planning document referencing the accepted scope and original BirdEye evidence limits. Repeated operation must not duplicate delivery.
6. Explicit buyer review. Persist reviewedAt and keep accepted scope unchanged. Return the request so LightSpace can mark its one review task complete.
7. Get a request after reload; list property requests for workspace cards/documents/budget.

Please provide exact local base URL, endpoints, request/response fixtures, fixture identity/auth mechanism, CORS allowance for `http://127.0.0.1:4185`, and a single runnable start/test command. Keep API bound to loopback. The first supported provider can be fictional Terra Water Studio, `water`, one explicitly selected planning package at $2,400. Other static-demo offerings need not be represented as live DocuScout providers.

UI acceptance: property/source request preserved; original code prepares quote; revised scope invalidates prior acceptance; current issued quote accepted once; refreshed page reads canonical server state; simulated delivery document visible; review completes one project task; return to Marketplace retains property; all facts remain demo/unpaid with no sends.

## Publication boundary

This static public demo demonstrates the full journey now. A separately runnable local DocuScout integration can prove code reuse and persistence. Hosting a server reachable by external demo viewers needs a concrete deployment plan and must preserve the no-new-spend instruction. Do not claim the static public browser model already runs DocuScout, or promise live provider/merchant capability.
