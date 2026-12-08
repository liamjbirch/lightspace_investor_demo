# LightSpace local original DocuScout demo API

Base: `http://127.0.0.1:4318`. LightSpace UI origin allowed: `http://127.0.0.1:4185`.
Headers: `Content-Type: application/json`, `X-DocuScout-Demo: lightspace-v1`, `X-Demo-Role: buyer` or `provider`.
Roles are explicit fictional simulation, not real identity/authentication. Server binds loopback, validates Host/Origin and refuses nonfixture databases. Never point the public static walkthrough at this API.

All mutation responses and GET detail return the canonical WorkRequest directly. List returns an array. No envelope. Errors are `{error: string}` with 400 invalid fields, 403 wrong role/origin, 404 unknown request, 409 stale/locked/invalid lifecycle, 422 missing catalog.

## Operations

- `POST /api/lightspace/requests` buyer: `{id,propertyId,sourceOrderId,serviceId:"water",brief,expectedRevision:0}`. Initial create or revise. Use current top-level revision for edits. Stable IDs accept alphanumerics/colon/underscore/hyphen, 1–160 chars. Brief 15–2000 chars. Same exact request retries return same record. Changed accepted scope returns 409. Only the six existing LightSpace property IDs are allowed. No buyer prices/tenant/cost/approval fields accepted.
- `GET /api/lightspace/requests/:id` either role. Buyer gets no `quote` while pending approval. Provider gets the safe prepared quote. Both roles see stage and revision.
- `GET /api/lightspace/requests?propertyId=lakehaven` either role. Canonical property records after reload.
- `POST /api/lightspace/requests/:id/issue` provider: `{propertyId,quoteId,revision,versionId,contentHash}` taken from the prepared quote. Explicit internal approve/issue transitions run original DocuScout status/history service. Buyer can now see quote.
- `POST /api/lightspace/requests/:id/accept` buyer: same identity fields plus `confirm:true`. Freezes quote snapshot into stable `accepted.id = work:<requestId>`. Repeat is idempotent; wrong project, stale identity/hash/revision, pending and expired quotes fail.
- `POST /api/lightspace/requests/:id/deliver` provider: `{propertyId,confirm:true}`. Creates one persistent sample planning document after acceptance.
- `POST /api/lightspace/requests/:id/review` buyer: `{propertyId,confirm:true}`. Records one buyer review after delivery.

For provider issue/delivery the local UI may explicitly offer “Simulate provider review and issue” and “Simulate provider delivery”, with role header set for that action. There are no vendor messages or charges. Alternatively use the DocuScout console at the base URL to perform provider actions.

## Response fields

Existing WorkRequest fields preserved: `id,propertyId,sourceOrderId,serviceId,brief,createdAt,quote?,accepted?,delivery?`.

Additional top-level fields: `revision`, `stage` (`pending_approval|issued|accepted|delivered|reviewed`), `engine:"docuscout-demo"`, `mode:"demo"`, `paymentStatus:"not_connected"`, `collectedCents:0`, optional `issuedAt`.

Quote: existing `{id,revision,serviceId,provider,scope,currency,lines,total,createdAt}` plus `versionId,contentHash,validUntil,terms,deliverables:string[],exclusions:string[],subtotal,discountTotal,taxTotal,feesTotal`. Line fields: `description,quantity,unitPrice,lineTotal`. Monetary values are USD dollars read from original persisted decimal columns. Quantity is one explicit catalog package. Buyer never supplies amounts. Marketplace revision increments across replacement original quotes; `versionId` identifies the original quote version. Do not describe marketplace revision as DocuScout's internal version number.

Accepted: `{id,acceptedAt,propertyId,quote}` with detached snapshot. Delivery: `{id,deliveredAt,reviewedAt?,title,content,contentHash}`. Render content as plain text, never raw HTML. It is a sample document based on the accepted brief with explicit BirdEye evidence limits, deliverables and exclusions. No costs, margins, internal metadata or arbitrary URLs are returned.

Implementation: `backend/src/demo/lightspace.ts` calls original `quotesService.createQuote/getQuoteById/updateQuoteStatus` within the same transaction as integration state and audit events. No production route is mounted. State is PostgreSQL, not browser-local. Provider catalog and customer records are fictional.
