# Original DocuScout inside the local LightSpace demo

The separate local mode uses the original DocuScout quote service and an isolated fictional PostgreSQL database. The published Sites walkthrough remains an independent browser-local prototype. The tested local UI stays pinned to `1e12b7f2a747e4b936df5db17c4f44d0198fbbf9`, paired with original DocuScout backend `968fc52e9fe040acd87e11aede921bb4924ef964` ([draft PR13](https://github.com/jamesdfinance-dev/docuscout/pull/13)). The running local build is preserved while later public marketplace changes proceed.

## Start on this Mac

1. In `/Users/jamesdykstra/Documents/ChatGPT/DocuScout/docuscout-lightspace-demo`, run `node integrations/lightspace/demo.cjs start`. API/provider console: `http://127.0.0.1:4318`. The backend owner maintains its fixture database and acceptance harness.
2. In this LightSpace repo, run `npm run build:docuscout`, then `npm run demo:docuscout:start`.
3. Open `http://127.0.0.1:4185/`. Choose a property, create a BirdEye demo order, simulate its sample delivery, and select Request follow-up work.
4. Edit the scope and prepare the DocuScout quote. Inspect it as the simulated provider, explicitly issue it, then review the customer-visible scope, deliverables, exclusions, terms, price and expiry before accepting.
5. Simulate provider delivery, inspect the persisted sample document and explicitly review it. The linked project review task completes once. Reload reads the canonical server record.

`npm run demo:docuscout:start` uses macOS launchctl label `com.lightspace.docuscout-demo` so the preview survives this chat. Stop only this preview with `npm run demo:docuscout:stop`. The original static preview on 4173 has its own label and is unchanged. On other systems, use `npm run preview:docuscout` in a terminal. Logs are `.local/docuscout-preview.log` and `.local/docuscout-preview.error.log`.

Local storage key: `lightspace-docuscout-demo-v1`, separate from public/portable and ordinary local demo state. Reset in this mode clears saved selections and preserves canonical requests/work. The backend is loopback-only and cannot be reached from another person's phone through the public Sites URL. Phone QA uses browser viewport emulation.

## Authority and behavior

`src/docuscout-api.ts` defines the explicit local-only mode and loopback API. `src/docuscout-work.tsx` replaces the browser quote editor only in that mode. Prices come exclusively from the server's fictional Terra Water Studio catalog. The UI supplies scope and current revision, never amounts. Provider and buyer role headers are explicit fixture simulation, not authentication.

The buyer cannot accept a prepared/unissued quote. Editing scope disables acceptance and requires a new prepared quote and provider issue. Acceptance includes current quote ID, marketplace revision, original version and content hash. Server responses synchronize the project work item and completion state. Initial server list hydration and detail refresh restore work in fresh browser sessions. Source references remain visible even when the original browser-local BirdEye brief is absent; the interface labels its fallback report template as illustrative rather than claiming to recover original evidence.

Delivery content is rendered as plain text. Quote record hashes/version IDs are in an optional disclosure; readable commercial scope and terms appear before acceptance. No costs, margins, private production records, provider sends, live payments, paid AI or real fulfillment are part of this mode.

## Verified evidence

- Our integrated Lakehaven request: `followup:afcc4078-b8e4-4983-99ac-2a14ccd0cb65`. Issued revision 2, original quote `e68f88d8-97bc-45b1-8d15-62b6e66f31e9`, original version `3c52e046-ecae-4a25-aef2-83434feb7888`. API readback confirmed `stage: reviewed`, `engine: docuscout-demo`, zero collected amount, and stable delivery ID.
- UI checks passed pending quote withheld, explicit provider issue, stale scope blocked, revision, acceptance lock/reload, persisted delivery/review, completed task and same-property return. No captured warning/error logs. Local mobile layout was checked at actual 390px with tab-specific metrics, then restored.
- The DocuScout owner independently tested desktop 1440px and phone 390px in fresh browser contexts, including no-local-storage restoration. Its evidence at `integrations/lightspace/runtime.local/browser-1794530655104/verification.json` was read back here: passed, no errors or external requests, Fernwood revision 2 and Río Verde revision 1 both reviewed.
- Local LightSpace evidence: `.local/qa/marketplace-20261112/docuscout-canonical-record.json`, `docuscout-reviewed-phone.jpg`, `docuscout-issued-terms-desktop.jpg`, and `layout-results.json`.

Backend production readiness, actual provider agreement, licensing, hosting, funds flow and original-data recovery remain separate decisions. This is working local integration evidence, not production acceptance.


Final backend-owner closeout was read back from `DocuScout/research/lightspace-integration-20261112/IMPLEMENTED.md` and `runtime.local/browser-1794530960301/verification.json`: desktop/phone passed, terms visible, fresh-browser restoration passed, errors and external requests empty. The backend owner fixed an original lazy Pool binding defect after reproducing idle connection exhaustion. Its 11 HTTP/database stages, idle/reconnect regression and deliberate outage/restart recovery passed. No production acceptance is inferred.
