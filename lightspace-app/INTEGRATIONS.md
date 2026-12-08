# LightSpace marketplace integration record

November 12, 2026. Working browser-local prototype, not a production service integration.

LightSpace owns property discovery, marketplace navigation and the project relationship. BirdEye is the first proposed offering. Its illustrative delivery can create three project tasks and seed a follow-up request. The buyer stays inside LightSpace through provider selection, brief edits, quote review, acceptance and project follow-through.

## Bidgrove coordination

Reference: private Bidgrove [PR 17](https://github.com/jamesdfinance-dev/bidgrove/pull/17), source revision `6383634b7afe2ab0b5b8d387656e429476418fc2`. Reviewed `integrations/lightspace/README.md` and `scenario.example.json`. The demo uses its own local model in `src/marketplace-model.ts`; it does not import the Bidgrove engine or make cross-product calls.

| LightSpace state | Contract meaning |
| --- | --- |
| `Order.id`, `propertyId`, `serviceId`, `brief`, `kind`, `createdAt` | Local first-service request |
| `Order.deliveredAt` | User explicitly simulated a sample delivery; no fulfilled service |
| `Order.tasksAddedAt`, stable `delivery:<order>:<action>` IDs | Three project actions, once per delivered request |
| `WorkRequest.id`, `sourceOrderId`, `propertyId` | Follow-up inquiry tied to its original property and BirdEye delivery |
| `WorkRequest.serviceId`, `brief` | Browser-persisted selected provider/service and editable requested scope |
| `DemoQuote.id`, `revision`, `provider`, `scope`, `lines`, `total` | Current customer-visible quote snapshot. Each revision has a new ID |
| `accepted.id`, `accepted.propertyId`, `accepted.quote` | Stable work ID and detached accepted quote. Scope/provider/price locked; unpaid and unscheduled |
| `projectTasks` and completion IDs | One accepted-work review task per request; linked back to quote and source delivery |

The water example is one explicit planning package at $2,400. Other providers use their selected illustrative catalog package. Quantities never derive from imagery. LightSpace amounts are dollars; the Bidgrove adapter's amounts are cents, so any future adapter must convert explicitly. Changing the provider or brief blocks acceptance until a new quote is generated. Repeated acceptance and delivery actions deduplicate by stable ID.

Sample evidence is explicitly illustrative. Acquisition date, cloud cover and resolution are unknown. No provider cost, margin, credential, raw geometry or actual customer data is included. Browser storage is a demonstration mechanism, not an authorization boundary or shared project database.

## Optional original DocuScout provider adapter

The DocuScout research proposal of November 12 recommends an optional provider quoting engine behind this same buyer flow. It is relevant for providers with a fuller catalog and internal review. Select one authoritative quote engine per provider/request. Keep the existing Bidgrove contract and avoid adding another buyer signup, checkout or dashboard.

The public walkthrough retains its browser-local quote simulation. A separate local-only mode now calls the original DocuScout service through an isolated fictional database. The tested source pair is frontend `1e12b7f2a747e4b936df5db17c4f44d0198fbbf9` and backend `968fc52e9fe040acd87e11aede921bb4924ef964` ([draft PR13](https://github.com/jamesdfinance-dev/docuscout/pull/13)). See `LOCAL-DOCUSCOUT.md`. Original production-data restoration and provider acceptance remain separate.

Before a production adapter: agree licensing for pre-existing products; authorize the tenant/provider/project server-side; expose an allowlisted customer quote without internal costs; preserve exact currency and fractional amounts; bind buyer acceptance to an immutable issued version; reject stale/expired responses; deduplicate request and acceptance atomically. Internal approval, buyer acceptance, payment, scheduling and delivery must remain separate facts. Merchant responsibility, payouts, refunds and platform fees need their own agreement. Existing software subscription pricing does not establish marketplace service pricing.

Recommendation: finish and review this product loop first. Then choose one willing provider, one repeatable service, one quote engine and a scoped commercial pilot. No real payments, vendor sends, shared authentication or production backend are enabled by this prototype.


The complete local work loop now includes `delivery.deliveredAt` and `delivery.reviewedAt`. The first is explicitly simulated; the second records a demo buyer review. Both are idempotent and retain the accepted quote snapshot and sourceOrderId. Review marks the one generated project review task complete, and the sample document is reachable from project Documents. All states remain illustrative and unpaid.


## PipesXYZ property evidence

`PIPESXYZ-HANDOFF.md` records the original-code fixture source, property-safe sample link and inquiry-only boundary. The public UI renders precomputed samples, with no runtime PipesXYZ or connected financial-data API. The source service remains independently owned. Download, simulated delivery, demo review and created project tasks are separate states.


## November 13: five-contribution release

The current public connected demo uses the original DocuScout same-origin demo API. Earlier local-only descriptions above are historical. See `HOSTED-DOCUSCOUT.md` for the current boundary. Frontend e3adf347e6aaddbe5cf4b44eab5f4698ee5a812b adds native read-only Bidgrove Quote Pack and Canopy Product Listing Clarity Pack previews and a five-contribution tour. These previews retain their original generator outputs and do not participate in the order/quote engine. `CONTRIBUTIONS-REVIEW.md` records independent review, phone checks and source provenance. `NATIVE-PAYMENT-HANDOFF.md` records the unresolved real payment requirements.
