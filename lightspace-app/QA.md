# LightSpace demo validation

Reviewed November 11, 2026 in Chrome using the local Vite server. This is demo acceptance testing, not production or accessibility certification.

## Build and source checks

- TypeScript strict build and Vite production compilation.
- No backend configuration, secrets, source PDFs or private reference documents included in tracked files.
- Fonts and images served from the app itself, without runtime external image or font requests.

## Actual browser journeys

- Desktop: map marker selection → Cedar Grove property → save → water service → sample document → demo checkout → consent validation → review → confirmation → workspace.
- Verified the order appears in the workspace, sample budget includes $2,400, task progress changes to 40%, and both order and task status persist after reload.
- Phone: navigation → saved collection → Cedar Grove → BirdEye concept service → introduction → change project to Fernwood → editable brief → confirmation → Fernwood workspace. Verified the inquiry follows the selected property.
- Provider: practice details → service scope → listing preview → consent → simulated submission → pending-review studio.
- Discovery: no-results state, clear filters, regional filtering with two European properties, schematic map selections.
- Record and intelligence: layer switch, synthetic source notes, direct record-of-care navigation, document preview and progress report preview.
- Reset: confirmed that the demo reset clears saved items and returns the app to a fresh walkthrough.
- Community and membership: join a demo circle, save sample event interest, select Professional, and inspect the access-key concept.
- Report download: Chrome saved the sample plain-text project report. File readback confirmed fictional-data notice, property, task count, request count and sample budget. The browser automation download-event listener did not detect the download; the resulting local file was verified directly.

## Responsive review

21 route/state combinations checked at 1440px and 390px widths. No horizontal document overflow or broken loaded images observed. Additional checks across eight representative routes at 360px, 768px and 1024px also found no horizontal overflow.

Screenshots were inspected for desktop home and phone home/workspace. Additional screenshot evidence covers map, checkout, provider studio, service and intelligence states. Local review images and machine-readable width checks are in ignored `.local/qa/`.

## Limits

The demo uses native form validation, keyboard-accessible controls, focus outlines, dialog focus trapping, a skip link, and reduced-motion styles. A formal accessibility audit and device/browser matrix were not performed. No backend, billing, provider availability, geospatial accuracy, identity, credential, environmental-data or security-infrastructure behavior is claimed.

## Local preview availability fix

The initial agent-owned server stopped after the build chat ended. Replaced that launch path with `npm run demo:start`, a macOS launchd-managed production preview. Verified the service remains alive after its launcher exits, serves `/tour` with HTTP 200, and loads the complete investor walkthrough after a fresh Chrome reload. The launcher can be run again without starting a duplicate service.
# Portable walkthrough export

The single-file HTML export was checked in Chrome with networking disabled. All 18 route states passed at 1440px and 390px widths: no page overflow, broken images, JavaScript exceptions or HTTP requests. Both bundled font families loaded. Evidence is in `.local/qa/portable-results.json` and the portable tour screenshots.

The steward flow passed from property to service, sample deliverable, demo order, confirmation and project workspace, including downloading the sample report. The provider flow passed through practice, offering, preview, simulated submission and studio. Investor entry, browser back/forward, reload persistence and reset also passed. These checks validate the offline simulation, not a backend or real transaction.

`npm run export:walkthrough`, `npm run build` and `git diff --check` passed. The deliverable is `exports/LightSpace-Interactive-Walkthrough.html`. Open the downloaded file in a desktop browser; mail and cloud previews may not execute HTML. Phone layout was checked in desktop Chrome at a phone-sized viewport, not in a mobile file viewer.


## Integrated marketplace validation, November 12

- Production TypeScript/Vite build and five focused model tests pass. Tests cover task identity and deduplication across properties, stale quote/provider/scope rejection, detached accepted snapshots, repeat acceptance, and invalid totals/quantities.
- CUA desktop journey at 1440px: globe region/list selects Lakehaven; featured BirdEye CTA, provider profile, sample report, edited brief and reload; request, simulated delivery, three tasks, source links and Documents entry; provider/scope revision from $2,400 water to $3,200 energy; stale acceptance blocked, accepted fields locked and persisted; nine project tasks (five seeded plus three delivery plus one work order).
- CUA phone viewport at 390×844: globe, marketplace, offering, provider modal, report, checkout property change from Cedar Grove to Fernwood, edited brief/reload, request/delivery, tasks, $1,800 WildRoot quote, acceptance and project tasks/reload. Inspected routes had no horizontal overflow or broken images. No browser warning/error logs captured in this journey.
- Saved BirdEye opens for the active property. Water category returns one service; unmatched search shows useful reset. Cedar Grove retains only its five seed tasks while Lakehaven and Fernwood hold their own generated work.
- Fixed a real hit-target failure: the featured land artwork could expand beyond its grid track and cover its CTA. Constrained artwork width and grid sizing, then exercised the actual hero button. Removed the duplicated legacy homepage introduction.
- Used isolated preview origin `127.0.0.1:4185` for persistence checks because other sessions were also testing/resetting the shared `4173` origin. This keeps concurrent test resets from overwriting each other's browser-local data.
- Local evidence: `.local/qa/marketplace-20261112/layout-results.json`, `phone-project.jpg`. These are QA artifacts, not user data or production acceptance.
- Limits: phone checks use a browser viewport, not a physical iOS/Android device. All prices, properties, provider activity, evidence and quote acceptance are simulated; no live integration, payment, actual imagery or service fulfillment was tested.

- Final specialist loop passed at desktop 1440px and phone 390px: accepted quote → simulated specialist delivery → visible scope-linked planning brief → explicit buyer review → reload → completed project review task and Documents entry → return to Marketplace with the same property. Repeated delivery/review is covered by the fifth model test.
- Final phone case used Alpine Commons and Solara Systems; the return link remained `property=alpine-commons`. No overflow, broken images or warning/error logs in the checked states. Added `desktop-specialist-delivery.jpg` and `phone-reviewed-delivery.jpg` evidence locally.

## Separate original DocuScout local mode

See `LOCAL-DOCUSCOUT.md` for startup, API/source ownership, separate browser namespace and exact request/quote evidence. Original server persistence, provider issue, quote revision, buyer acceptance, delivery/review and project task synchronization passed. The published static version 2 remains independently available. The DocuScout owner independently verified desktop/phone and fresh-browser/server restoration. Final quote UI exposes terms/deliverables/exclusions before acceptance, formats expiry and collapses technical record IDs. The skip link remains hidden on ordinary mouse navigation and appears for keyboard focus.


## PipesXYZ native marketplace, November 12

- Seven model/receipt tests pass: original checks/input hashes for all six properties, task deduplication and isolation, plus the existing five quote/work lifecycle tests. Production build and portable export pass.
- Desktop Moss House: globe selection, marketplace category, offering, sample and actual JSON download, inquiry, simulated delivery, explicit review, three tasks and reload passed. Downloaded bytes match the original fixture and its SHA-256 receipt verifies.
- Phone viewport 390px, Alpine Commons: property selection, inquiry/edit/review, delivery, passport review, three tasks and reload passed. Exactly eight tasks (five seed plus three passport) and a correctly labeled PipesXYZ Documents link. Same-property external sample link. No horizontal overflow, broken images or captured warning/error logs.
- Source samples contain one intentionally rejected ledger row; passing checks are not evidence of real-world accuracy. Pricing remains By proposal; inquiry mode is forced even for a direct checkout route. No provider request or external financial-data call is made.
- Evidence remains local under `.local/qa/marketplace-20261112/`: `passport-tasks-desktop.jpg`, `passport-reviewed-phone.jpg`. Physical mobile devices were not tested.

- Reset returned Alpine Commons to its five seed tasks. The tracked fixture generator reproduced all six original samples byte-for-byte at their original timestamp.

## Geospatial and hosted candidate, November 12

- World need selection carries the chosen property and layer into intelligence, provider offerings and PipesXYZ evidence. Desktop and 390px views passed. BirdEye Farm's historical provenance downloaded through the browser and matched the original file byte-for-byte, SHA-256 `2009025088f1c8dbf5a80cbc89702aec34218f13c36270511501136048ed1b9a`.
- Same-origin original DocuScout candidate at `127.0.0.1:4320`: Lakehaven initial brief, explicit sample delivery, three project actions, quote revision/issue, stale acceptance rejection, revised acceptance, provider sample delivery, buyer review and completed work task passed.
- Clearing only this disposable QA origin's localStorage while retaining the session cookie restored the full original brief, quote snapshot, delivery and canonical task. Source and work pages at 390px had no horizontal overflow.
- Reset of this disposable visitor workspace returned a fresh world view. A stale second tab then attempted reset and was rejected by the server; the UI removed its previous workspace and showed the session-ended gate. The new visitor workspace remained intact.
- The backend owner independently reported visitor isolation, lifecycle/reset, cookie-only restoration, desktop/phone checks and bounded memory acceptance. Those backend reports are distinct from this frontend browser pass.
- One early 401 followed an owner-managed API/container replacement during the test. Reloading the current bundle restored the cookie-owned work. No further unexpected 401 occurred in the stable candidate pass.
- Evidence: `.local/qa/marketplace-20261112/geospatial-world-final.jpg` and `hosted-phone-restored-brief.jpg`. Phone means a desktop-browser viewport; no physical device or real provider/payment acceptance is claimed. Public hosting acceptance is recorded separately after deployment.

## Separate paid-pilot rehearsal

The Bidgrove owner tested this frontend against its isolated API rehearsal at ports 4190 (test) and 4191 (closed). These are owner-reported browser results, not live Stripe acceptance:

- Project and brief creation, quote revision, stale-scope acceptance disabled, frozen accepted order and unpaid checkout handoff passed. Returning from the deliberately fake Stripe URL did not mark an order paid.
- Canonical fixture reconciliation marked payment, the authorized operator queue accepted a delivery, and the buyer reviewed it with persistence after reload at 390px. A buyer could not access provider work. Other buyers saw no records.
- Refund request remained held until the fixture provider reported an actual refund. Closed mode exposed no login, offer or payment actions. No horizontal overflow, broken images or application console errors were reported; the fake Stripe URL produced its expected external error.
- Fixed same-tab magic links and later token redemption without reload. The owner then verified both, including cleared unsent drafts and separate buyer records. Cleared the obsolete email notice when verification starts.
- The merchant remains unactivated and the first actual offer/fulfillment decision is outstanding in the owner chat. This frontend release does not enable a live purchase.

- Final paid notice cleanup was then verified by the backend owner after restarting only its isolated fixture: a same-tab link signed in without reload and removed the stale notice. Imported frontend `eeefba305dd5817bf7c2393d37b24eb563fd61c7`, with all 66 asset hashes matched.

## Public connected release, November 12

- Hosted frontend: `115e6c6a3c3834a4aca545391af2fdaa2feae15c`. Original DocuScout backend: `36c1296028bdff7d1b2e24df3006bee111af0894`. Public origin: `https://lightspace-docuscout-demo.fly.dev`.
- Backend owner verified public API lifecycle/isolation and desktop/phone flows. Actual Fly stop/autostart preserved the full source brief, quote/version, acceptance, sample delivery and review; the same single machine resumed on HTTPS in 5.64 seconds. The independent parent check reported 23 public API assertions passed and reached reviewed delivery with canonical project tasks in the phone browser.
- This frontend pass checked public world → vegetation intelligence → BirdEye Farm offering/sample → separate historical evidence at 390px. Correct property context and August 2025/synthetic Washington labels; no horizontal overflow, broken images or captured warning/error logs. The shared IAB profile reused its existing session; this pass made no orders or reset.
- Existing Sites version 4 deployed successfully at `2026-11-13T01:49:21Z` (November 12 local). Hosting source: `0130784f3da4691a45fc27b59e4de5add0fdcb0a`. Deployment: `appgdep_6af66c9aa2e48191ac48a32a727ab618`.
- Reload of `https://lightspace-walkthrough-20261112.heartypier64.chatgpt.site` visibly redirected to the connected world. Its `/walkthrough/` fallback rendered independently and navigated to BirdEye Farm through hash routes without broken images or captured browser warnings/errors. Existing public audience retained.
- Screenshot: `.local/qa/marketplace-20261112/public-shared-entry-world.jpg`. No real imagery acquisition, provider communication, paid checkout or fulfillment occurred.

## Platform-specific crypto correction, November12

James rejected LightSpace Stripe functionality. The existing four desktop/phone payment Figma frames and source generators were updated to platform-token review and a clearly labeled recorded simulation. Native editable layers and existing button destinations were checked; no Stripe/card-data copy remains in the file. Final visual review corrected two wrapping labels. Frame IDs and patch source are in `design/native-payment-frames.json` and `design/update-native-payment-frames.js`.

Eleven tests pass, including accepted-work requirement, exact original quote/version/hash identity, no token amount, unchanged canonical quote and blocking all new native-vendor writes before network access. Static browser desktop/390px passed consent, zero network requests on simulate, receipt reload, specialist delivery/review and no overflow or warning/error logs.

Original DocuScout owner independently tested candidate4323 at desktop1440px/phone390px. Its evidence confirms: payment preview absent before acceptance, explicit consent, amountnull, settlementnot_connected, unchanged complete canonical server record, browser receipt persistence, cookie-only server-work restoration without a local receipt, reset clearing old-session simulation, quote revision/delivery/review/source tasks intact, no external requests or browser errors/overflow. Evidence is in `docuscout-lightspace-hosted/hosted-evidence.local/browser-1794544517360` in the backend owner's workspace. Public acceptance follows the matching pinned release.

Connected token candidate acceptance: localhost4323 completed BirdEye request → follow-up → provider issue → buyer acceptance → explicit token consent → local simulation → provider delivery → buyer review. The token action emitted zero network requests. Reload retained the simulation. At390×844, document width and scrollWidth both measured390. Readable screenshots: `connected-payment-phone.png`, `connected-payment-phone-consent.png`, `connected-payment-phone-recorded.png`, and `connected-payment-desktop.png` under `.local/qa/crypto-20261112/`. No warning/error console entries. Final immutable sample-document copy adds a surrounding USD-reference explanation without changing server document content or hashes.

## Native-token public release accepted, November 12, 2026

- Frozen frontend: `b7c0ba2a4074eb92552b337f77fcd7d7263e598e`. Manifest SHA256 `8324804b33de8e031676e2ee17f33ca01627d3eedc3e88033a80b792396083ef`; all133 files verified.
- Connected public app: https://lightspace-docuscout-demo.fly.dev . Owner confirmed runtime `af0bd8474381c2822d113fd902070a6fde8d0658`, exact HTML/JS/CSS hashes, unchanged machine/database/config, public1440px/390px complete flow, existing-record preservation, canonical isolation, cookie-only restoration, local receipt reload and reset. Backend evidence: `hosted-evidence.local/browser-1794544997410`.
- Independent IAB public readback: existing Moss House revision2 accepted work and reviewed delivery remained intact. Token consent/simulation succeeded and the USD reference note rendered beside the original sample document. Actual390×844 viewport had width=scrollWidth=390, no console warnings/errors. Screenshots: `public-payment-phone-consent.png`, `public-payment-phone-recorded.png`, `public-payment-desktop.png`, and `public-world.png` in `.local/qa/crypto-20261112/`.
- Existing public share entry automatically reaches the connected app. Sites version5 source `30568926f918af8252944894859a3b7920f87262`, version `appgprj_6af6002fae888191af62cfb80b2ccdbe~appgver_4e33b6b0e03481918473a18f20a08bc5`, deployment `appgdep_6af6958bdfec8191ae0872ad8a33823f` succeeded2026-11-13T04:44:02Z. Public audience retained.
- Browser-only fallback https://lightspace-walkthrough-20261112.heartypier64.chatgpt.site/walkthrough/ renders the world, BirdEye order review, reference USD estimate and token amount to be defined. Payment navigation uses hash routing; no console warnings/errors. Its frozen implementation already passed the complete local static simulation/delivery/review flow.
- Existing Figma desktop/phone frames and their connections were updated and visually reviewed. Original source generators were aligned. No wallet, transfer, settlement, invented asset or exchange rate is connected.

Separate native-vendor public acceptance: https://bidgrove-pilot.fly.dev/lightspace/ shows Bidgrove, platform-specific crypto, token amount to be defined and closed new orders. Independent IAB390×844 width=scrollWidth=390; no warning/error logs; screenshot `public-native-vendor-phone.png`. Backend owner reports all129 automated and16 browser tests passing, all four former marketplace payment endpoints returning410 and unchanged database. Standalone Bidgrove subscription billing remains separate.
