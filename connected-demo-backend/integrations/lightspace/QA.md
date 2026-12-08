# Local integration acceptance

November 12, 2026. Fictional records only. This is original-code integration evidence, not original production-data recovery, a hosted marketplace launch, provider fulfillment or payment acceptance.

## Accepted backend scope

- Backend TypeScript build passed.
- Eleven real HTTP/PostgreSQL acceptance stages passed in `backend/tests/lightspace/acceptance.cjs`. They cover concurrent create deduplication; strict buyer fields and role/origin guards; original quote/version persistence; withheld draft and customer-safe projection; revised scope and stale quote rejection; immutable concurrent acceptance; deduplicated sample delivery and review; audit/history records; expiry; shared rollback/fractional amounts; existing standalone quote caller commit/status/organization scoping.
- Existing quote profitability suite: 13 tests passed.
- Original lazy-pool idle cleanup regression: the unbound proxy left closed clients counted; the new test reproduced the failure on the original implementation. Binding methods to the real pool passes three idle-close/reconnect cycles. `node backend/tests/lightspace/pool-idle.cjs` exercises the real PostgreSQL connection.
- Exact accepted quote, sample document and review record survived API process and PostgreSQL container restart.
- Final outage test stopped only the dedicated fixture database, observed HTTP 503 health, then used the runner to restart its own unhealthy API and database. Health returned 200 and the final browser-created accepted quote, delivery and buyer review matched byte-for-byte after JSON normalization.
- The API subprocess's existing outbound guard allows only the dedicated fixture PostgreSQL socket. No provider, payment, AI, email or imagery call was made.

Evidence is retained locally in `integrations/lightspace/runtime.local/acceptance.json`. It records the passing stages, request/quote/version/work IDs, restart check and SHA-256 hashes of relevant source files. Runtime credentials, logs and fictional database contents are ignored by Git.

## Connected buyer journey

Independent `backend/tests/lightspace/browser.cjs` exercised the LightSpace-owned local mode at 1440px and 390px. Each journey created a BirdEye brief, simulated its sample delivery, added project actions, opened a follow-up request, prepared an original DocuScout quote, explicitly simulated provider review/issue, accepted the issued quote, simulated specialist delivery, reviewed the document, checked a single work task and returned to the same property's marketplace.

Desktop also edited scope and proved the previous issued quote could not be accepted until a revised quote was prepared and issued. Both journeys reloaded, then opened the work item in a brand-new browser context with no local storage. The reviewed server record was restored. No JavaScript errors, external requests or horizontal overflow were observed.

Initial independent browser artifacts: `runtime.local/browser-1794530655104/`. Final terms/visual acceptance: `runtime.local/browser-1794530960301/`, with verification JSON and desktop/phone screenshots. Both layouts display the expanded deliverables, exclusions and terms before acceptance; expiry is readable and original IDs are behind an optional record disclosure. The skip link stays outside the pointer flow until keyboard focus. These final checks use LightSpace revision `1e12b7f2a747e4b936df5db17c4f44d0198fbbf9`.

One intervening failed run is retained at `runtime.local/browser-1794530828615/`. The API had exhausted its original pool after idle cleanup. Its database logs and failing regression established the cause; the binding fix and final passing run supersede that attempt. `/health` now queries PostgreSQL rather than reporting readiness from an HTTP process alone.

To reproduce against the running local LightSpace build:

```sh
DOCUSCOUT_PLAYWRIGHT_MODULE=/path/to/playwright \
DOCUSCOUT_CHROMIUM_EXECUTABLE=/path/to/chromium \
node backend/tests/lightspace/browser.cjs
```

Omit the environment overrides where the backend's installed Playwright and browser are already paired. This workstation used its bundled Playwright module and Chromium headless shell 1248. The tests create explicit fictional QA records and leave evidence for inspection.

## Boundaries and next acceptance

The local app uses explicit simulated buyer/provider roles, not real identity or project authorization. It supports one fictional water-planning catalog package. The quote snapshot uses saved USD dollar amounts, one explicit package quantity and a seven-day validity window. Delivery is a generated sample planning document with evidence limitations. All accepted work remains unpaid and unscheduled, with collected cents fixed at zero.

The public LightSpace walkthrough is separately published browser-local software. It does not call this localhost server. Before a commercial hosted pilot, resolve real provider/catalog/terms, licensing, identity/project access, operational hosting/recovery and the marketplace seller/payment/refund model. Existing DocuScout software billing and its hosting budget do not automatically authorize those marketplace decisions.

Portfolio Company CEO reviewed the contract and requested a bounded asynchronous provider review as the next revenue step. `PROVIDER-PILOT-REVIEW.md` implements that guidance. No outreach, source transfer, payment activation or new spend was performed.
