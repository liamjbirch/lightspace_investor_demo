# LightSpace | Full handoff

Prepared for Ben Droz and Maryn Ryan Soref. Liam Birch copied for technical review.
December 3, 2026 | From James Dykstra

## What this is

LightSpace brings property discovery, land evidence, scoped services and delivery records into one experience. The code package preserves the current demonstration and the separate experimental work so the team can review, run and develop it.

Open the walkthrough: [LightSpace product tour](https://lightspace-docuscout-demo.fly.dev/tour).

The tour and health endpoint responded successfully on December 3. The hosted service identifies itself as a demo with payments not connected. The current link opens a website; the ZIP is a developer source package. Use the website or this PDF on a phone.

## Five-minute walkthrough

1. Open the tour and select a walkthrough property. Choose **Start with the world**. Explore a place and its property page.
2. Open **BirdEye Farm land review**. Review its land evidence, then the historical imagery example. The example is dated and does not describe the selected fictional property.
3. Return to **Explore five company offers**. Open **PipesXYZ Property Data Passport** to see source checks and missing information.
4. Open **DocuScout Project Scope & Delivery Record**, then its sample. Follow the brief, revised quote, accepted scope and delivery review.
5. Open the **Bidgrove Quote Pack** and **Canopy Product Listing Clarity Pack** previews. These support the businesses serving the property market.
6. For the interactive work loop, start a sample land-review request, simulate its delivery, add the project actions and follow the request through a demo quote and review. Read each simulation label before continuing.

## What is ready to review

The website demonstrates discovery and the project workflow. It does not accept a real paid LightSpace order. Company listings are proposals or samples, with separate product destinations where available. DocuScout remains a potential future marketplace offering. The experimental native-payment code is included for technical review; no token or settlement service is live.

Read this guide first. Older component documents remain historical engineering records. Their dates, local paths, proposed terms and past deployment links should not be treated as current commercial commitments.

<!-- page -->
# Product and contribution status

## The operating idea

World -> property -> evidence -> useful service -> agreed scope -> delivery record.

The commercial opportunity is to keep that relationship with LightSpace while specialist providers deliver defined work. A marketplace fee or ongoing coordination subscription is a proposed model. The demo does not establish conversion, revenue or an active provider agreement.

## Five contributions

| Company | What is included | Current boundary |
| --- | --- | --- |
| BirdEye Farm | Land-review journey and original dated evidence example | Synthetic Washington boundary with August 2025 observations. No current imagery feed or analysis of the selected property. |
| PipesXYZ | Property Data Passport, precomputed source checks and sample downloads | Fictional exports. Custom work requires a separate proposal. No connected financial-data service. |
| DocuScout | Saved quote versions, scope acceptance and delivery review in the connected demo; frozen project-record sample | Anonymous fictional workspace. No real provider fulfillment, customer payment or commercial mandate. |
| Bidgrove | Original Quote Pack sample and links to its separate own-rate quoting experience | Read-only native listing. Sample work amounts are not an order price or a service fee. |
| Canopy Rankings | Original Product Listing Clarity Pack sample and separate product links | Vendor support. No store edits, purchases or property assessment from LightSpace. |

## Keep these distinctions visible

The six properties, illustrative specialists and monitoring numbers are fictional. World shapes and property locations are presentation elements, not surveyed parcels. The BirdEye example keeps its own geography and dates. No engineering, title, agronomic or insurance conclusion should be inferred from it.

The public connected mode persists some demonstration work on the server. Other marketplace interactions remain browser-local. The separate native-pilot app uses another authentication and data model. These are three distinct environments, not one production platform.

The package includes the contribution samples used by LightSpace. It does not include the complete independent BirdEye, PipesXYZ, Bidgrove or Canopy codebases, their accounts or any transfer of their commercial rights.

<!-- page -->
# Source package and architecture

## Package map

| Folder | Purpose | Source commit |
| --- | --- | --- |
| lightspace-app | React, TypeScript and Vite buyer experience; five-company samples | 7cfa4f7e98d8 |
| connected-demo-backend | Original DocuScout quote engine, dedicated demo API, SQL and container recipe | 1eb775049333 |
| experimental-native-pilot | Separate original DocuScout app and backend with private-pilot and native fixture code | 13837a48f316 |
| platform-contract | Shared TypeScript terms/receipt contract and sandbox tests | 5cf340db3531 |
| static-preview | Compiled browser-local LightSpace app plus a local preview server | Built December 3 |
| handoff | Source revisions, current validation and selected historical evidence | See manifests |

Full commit IDs are in `handoff/SOURCE-REVISIONS.json`. `SHA256SUMS.txt` lists every packaged file except itself. Source files are copied from committed snapshots. Dependencies, Git history, environment files, production data, private correspondence and old deployment archives are excluded.

## How the connected demo works

Browser -> same-origin demo API -> original quote services -> isolated PostgreSQL database.

`POST /api/lightspace/session` creates an anonymous fictional visitor workspace and an HttpOnly cookie. The cookie is the credential. A session-ID header detects stale tabs; it is not a replacement credential. The server checks workspace ownership, write origin, expiry and limits.

Quote acceptance binds the issued quote, revision, original saved version and content hash. Delivery and buyer review are separate persisted events. Provider issue and delivery controls are explicitly simulated. The API's outbound guard limits it to its dedicated database socket.

The published health response identifies runtime revision `45e2f4d23a4ca616e03420673358b212c7b23e90`. The packaged backend snapshot is newer documentation/source history. A successful source build is not proof that every bundled byte is deployed.

## Where to edit

In `lightspace-app/src`, start with `world.tsx`, `geospatial.ts` and `data.ts` for discovery; `birdeye*` and `passport.tsx` for evidence; `company-offers.ts` and `vendor-offers.tsx` for listings; `state.tsx`, `marketplace-model.ts` and `workflows.tsx` for projects; and `docuscout-api.ts`, `docuscout-work.tsx` and `hosted-session.tsx` for the connected flow. Fixture provenance is in `design/contribution-sources.json`.

<!-- page -->
# Run and rebuild the interface

## Fast local preview

Unzip the package. With Python 3 installed, run this from its root:

```sh
python3 static-preview/serve.py
```

Open `http://127.0.0.1:4173/tour`. Stop with Ctrl+C. This serves only the compiled browser-local demonstration on your computer. Do not open `index.html` as a file or send a localhost link to someone on a phone. Use the hosted tour for sharing.

## Rebuild from source

Use Node 24 and npm. From the package root:

```sh
cd lightspace-app
npm ci
npm run build
node --test test/*.test.ts
npm run preview
```

Open `http://127.0.0.1:4173/tour`. This mode needs no application credentials or database. `npm ci` downloads the locked dependencies. The package was validated using existing local dependencies, not a fresh installation.

## Build modes

| Command | Use |
| --- | --- |
| npm run build | Browser-local demonstration; output dist/ |
| npm run build:docuscout | Local demo API at loopback; output .local/docuscout-dist/ |
| npm run build:hosted | Same-origin hosted demo API; output .local/hosted-dist/ |
| npm run build:pilot | Separate pilot interface; does not activate a service or payment provider |

`npm run preview:docuscout` serves the local connected frontend on port 4185. The local backend must be running separately on 4318. The macOS `demo:start` scripts use launchctl and are optional workstation conveniences; use the ordinary preview commands for a portable handoff.

## Update the connected build

From `lightspace-app`, run `npm run build:hosted`. Copy the contents of `.local/hosted-dist/` into the sibling `connected-demo-backend/hosted-web.local/` directory. A compiled copy is already included. Build the container from `connected-demo-backend`:

```sh
docker build -f Dockerfile.lightspace -t lightspace-demo:handoff .
```

This image build may download dependencies and base images. No container build, cloud deployment or new hosting was performed for this handoff. The existing Fly configuration is a reference, not an instruction to deploy over the current app.

<!-- page -->
# Backend and experimental payment work

## Local connected demo

Use Node 24, Docker and PostgreSQL 17. Install backend dependencies from the lockfile. The local runner expects the postgres:17 image already available and free ports 4318 and 55438. On a new workstation, set `LIGHTSPACE_DOCKER_HOST` and `LIGHTSPACE_DOCKER_CONFIG` for its Docker environment instead of using the original Colima defaults. Inspect the runner configuration before starting.

```sh
cd connected-demo-backend
npm --prefix backend ci
node integrations/lightspace/demo.cjs start
node integrations/lightspace/demo.cjs status
```

Pair this with the frontend's `build:docuscout` and `preview:docuscout` commands. The provider simulation console is `http://127.0.0.1:4318`. `node integrations/lightspace/demo.cjs stop` stops the demo while preserving its dedicated fictional volume. Do not substitute an existing customer database. `integrations/lightspace/API.md` and `README.md` describe the API and fixture runner.

The hosted container expects a dedicated `/data` volume. Its supervisor starts PostgreSQL, creates local demo credentials and applies the demo schema only to the isolated store. Real operations still need an agreed host, access, backup, recovery and support plan.

## Experimental native-pilot snapshot

This folder is a separate development line. It includes original login, scoped private enrollment, catalog import, saved quotes, accepted scope, separate token-term consent and fixture delivery exports. Its real payment provider is unconfigured. Fixture receipt reconciliation does not issue tokens, move funds or prove settlement.

To compile, from `experimental-native-pilot`:

```sh
npm ci
VITE_API_GATEWAY_URL_PROD=/api npm run build
npm --prefix backend ci
npm --prefix backend run build
```

These commands compile only. The local browser rehearsal depended on retained fictional identities and an isolated fixture database. Those credentials and database are not included, so it is not a ready-made production onboarding flow.

## Payment contract boundary

`platform-contract/contracts/native-payment-v1.ts` is a TypeScript interface and sandbox validator. It is not an on-chain token contract. Run its tests with Node 24 from `platform-contract`: `node --test test/native-payment-contract.test.ts`.

Real issuance and settlement require exact asset/network, atomic amounts, authorized operator and issuer, buyer consent, wallet/custody roles, acquisition/redemption, refund terms and verifiable canonical receipts. Those decisions and a real adapter remain open. James must review the exact live-order terms before token issuance or movement of funds.

<!-- page -->
# Verification and operating limits

## Checked for this handoff

The package includes the December 3 validation receipt. LightSpace static and hosted builds, the connected backend build, and the separate experimental frontend and backend builds were checked from the staged source. The LightSpace model/fixture tests and shared-contract tests were run with Node 24. See `handoff/validation-2026-12-03.json` for exact commands and results.

These checks used existing installed dependencies. They do not constitute a fresh dependency audit, container deployment, database acceptance run or complete browser journey. A first test attempt used an older Node runtime; the final receipt records the corrected Node 24 run.

Read-only HTTP checks on December 3 returned 200 for the hosted tour and `/health`. Health reported `ready`, `mode: demo` and `paymentStatus: not_connected`. Availability at that time does not establish service capacity or an SLA.

## Historical evidence included

The November 22 private-browser rehearsal recorded five passing stages: original login and inactive-assignment denial; rejection of a 51-row import with no writes; successful 50-row import; saving ten quote lines; and scope, fixture consent, delivery/download and unauthorized-access handling. This was local fictional testing, not a real operator or customer launch.

The saved review covers a 1440px provider view and 390px buyer view. Download checks compared ten CSV lines and totals with JSON; the original review records three PDF pages inspected and no phone overflow. These are historical results, not new browser tests on December 3.

Selected evidence is in `handoff/evidence/`. The customer quote PDF is fictional. Evidence records may contain original local paths or IDs that are not portable. Not every historical screenshot, runtime, database or test artifact is included.

## Before production

Separate demo roles from real buyer/provider authorization. Confirm tenancy boundaries and access recovery. Review dependency and application security, rate limits, file handling, audit logs, retention and backups. Exercise failure recovery and exact-source release checks in the chosen deployment environment.

Confirm who owns the service relationship, who supplies each source dataset, what customers may upload and what may be retained. Agree licensing for pre-existing products before commercial integration. Source delivery itself does not establish an IP assignment or provider contract.

Treat approval, payment, delivery and collected revenue as separate facts. No tokens, wallets, money movements, live orders or deployments were created by this handoff.

<!-- page -->
# Decisions and next steps

## Recommended path

Use the working experience to choose one buyer problem and one deliverable. Keep the land and geospatial journey as the entry point. A defined BirdEye land-evidence review is a natural candidate; confirm actual provider capacity, data rights, scope and willingness to pay before offering it. DocuScout can support the future quoting and delivery record if the parties agree its role.

## Three decisions to resolve

| Decision | Recommendation | Required result |
| --- | --- | --- |
| First commercial service | One provider, one deliverable, one real buyer; avoid launching five services together | Written scope, seller, inputs, delivery date, acceptance and refund terms |
| Product and operations | Use this package for a bounded technical review, then scope the production gap | Named technical owner, licensing, real authentication, host/support/recovery plan and costed work |
| LightSpace native token | Keep live payments closed until the issuer and operator model is agreed | Exact live-order terms, asset and wallet roles, funding, real adapter and independent acceptance before issuance or funds move |

## Commercial status

Earlier work recorded James's authorization of a $99 DocuScout pilot proposal, a 0% first-order platform fee, $0 testnet spending and a conditional gas cap of $100. These were bounded internal decisions. They do not establish Ben or Maryn's agreement, available funding, an order, a live token or collected revenue. No funds were released by this handoff.

The November 23 clarification frames DocuScout as a potential future marketplace offering. This delivery is the code and technical handoff. It is not an invoice, funding request or instruction to activate the earlier proposal. Native settlement costs and production implementation costs remain unpriced here; the old $100k-$200k agentic-backend estimate is not a budget or comparison supported by this package.

## What to do next

Ben and Maryn: click through the tour and confirm the first buyer problem, the service LightSpace should own, and the intended commercial relationship with its providers.

Liam: start with the local source build, inspect the connected-demo boundary and review the production gap. Treat the experimental native branch as a separate workstream until its architecture and terms are agreed.

Return one concrete launch proposal: buyer, provider, deliverable, price, accountable owners, implementation cost and acceptance criteria. Bring the complete live-order terms back to James before issuing tokens or moving funds.
