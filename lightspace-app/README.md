# LightSpace investor demo

A responsive, navigable frontend illustrating the LightSpace regenerative real estate ecosystem. Built for investor walkthroughs, with fictional properties, providers, services and activity.

## Review locally

Requires Node.js 20.19+ or 22.12+.

```sh
npm ci
npm run dev
```

Open http://127.0.0.1:4173/tour for the guided entry, or http://127.0.0.1:4173/ to explore freely. These addresses work on the computer running the app. This repository is not a public investor deployment.

```sh
npm run build
npm run preview
```

Stop the dev server before starting preview on the same port. The production build is in `dist/`. Any future static host must serve `index.html` for application routes. No environment variables, API keys, backend, account creation or payment setup are required.

## Keep the preview available on macOS

A server started inside a temporary agent session may stop when that session ends. Use the background launcher for a review link that remains available after the chat finishes:

```sh
npm run build
npm run demo:start
```

This runs the production preview through macOS launchd, bound only to `127.0.0.1:4173`. It remains available until stopped or you sign out. It does not install a login item or expose the app publicly. Run `npm run demo:start` again after signing back in. Logs are in the ignored `.local/` directory.

```sh
npm run demo:stop
```

## Walkthroughs

### Share one portable file

```sh
npm run export:walkthrough
```

Share `exports/LightSpace-Interactive-Walkthrough.html` as a file. Recipients can save it and open it in a desktop browser. It starts at the world view and includes the whole interactive demo, images, fonts and styles. It works offline without a server, login, installation or external asset requests. Email and cloud file previews may not execute interactive HTML; download the file and open it in a browser.

The portable export uses hash-based navigation, so links and browser back/forward work from a local file. Demo changes stay in that browser; recipients get a fresh walkthrough. Use **Reset demo** to clear changes. The generated file is excluded from Git and can be rebuilt from source.

### Choose a journey

1. **Land steward:** Home → Explore the map → Cedar Grove Sanctuary → Water resilience blueprint → sample deliverable → demo order → confirmation → project workspace. Check off a task, review the sample budget and preview a progress report.
2. **Service provider:** Offer your services → introduce a fictional practice → shape an offering → preview → submit demo listing → provider studio. The listing remains a local, simulated review submission.
3. **Investor:** Take a tour → Follow the evidence → Earth Intelligence → source notes → record of care → project document → project workspace → progress report.
4. **Phone:** Open navigation → Explore or Saved collection → property → service → introduction or demo order → project workspace.

## What works

- Search and filter six fictional properties, with grid and schematic map views.
- Save properties and services to a browser-local collection.
- Match seven sample services to property goals using explicit, fixed demo rules.
- Inspect provider profiles, deliverables and sample documents.
- Edit a project brief, review it, and create a simulated order or inquiry.
- Carry the selected property and service into the correct workspace.
- Track tasks, service requests, sample costs, documents and activity.
- Download a plain-text illustrative progress report.
- Complete provider onboarding, preview a listing and simulate submission.
- Explore synthetic environmental trends, data-source notes and a property record.
- Try community circles, sample event interest, proposed memberships and an access-key concept.
- Reset all browser-local demo changes from the persistent demo notice.

## Boundaries of the static build

Every property, person, provider profile, event, transaction, activity entry, metric and outcome is illustrative. BirdEye Farm is a clearly marked proposed offering; its price, scope and participation are unapproved concepts. The separate dated historical example preserves its original source labels. This demo does not recover or connect the BirdEye Farm production system.

No messages are sent, purchases made, charges taken, escrow funded, accounts created, credentials verified, sensors queried, AI models run, or blockchain records written. Membership pricing illustrates the supplied concept, not a live offer. The interface is English only. The map and parcel overlay are schematic, not legal boundaries. Impact trends are manually authored demo data.

State is stored under `lightspace-demo-v1` in localStorage. It is not shared between browsers, devices or origins. Please use fictional information in forms. The app continues with in-memory state if browser storage is unavailable. Reset demo clears the app's local changes.

## Source direction

Product scope was informed by all three supplied LightSpace decks and the prior LightSpace Figma gift. The implementation brings discovery/matching, the marketplace, RegenOps, the property record and Earth Intelligence into connected demo journeys. Funding asks, company traction, partnerships, investment returns and conflicting launch forecasts are intentionally omitted from the product experience.

The source PDFs are private reference materials. They are not copied into this repository. `.gitignore` excludes PDFs, local references, credentials, build outputs and review artifacts.

## Code

- `src/data.ts`: fictional properties and service catalog.
- `src/state.tsx`: local demo state and reset behavior.
- `src/components.tsx`: reusable cards, dialogs, notices and controls.
- `src/discovery.tsx`: home, map, property profiles, marketplace, services and saved collection.
- `src/workflows.tsx`: orders, inquiries, project workspace and provider onboarding.
- `src/ecosystem.tsx`: investor walkthrough, intelligence, community and membership.
- `src/styles.css`: responsive design and interaction states.

React, TypeScript, Vite and React Router. Icons from Lucide. Fonts are self-hosted Fontsource packages. See `ASSETS.md` for image provenance and `QA.md` for validation.


## Native marketplace walkthrough, November 12

The public prototype stays at https://lightspace-walkthrough-20261112.heartypier64.chatgpt.site with the approved anyone-with-link audience. Its root now opens the world view; `/tour` remains available through the header. The source repository remains private.

The connected journey is: globe/list property selection → native marketplace → BirdEye land review → sample report → editable browser-saved brief → local request → explicitly simulated delivery → three deduplicated project tasks → selected provider and editable scope → revisioned demo quote → accepted, unpaid and unscheduled project work item → explicitly simulated specialist delivery → buyer review and completed project task. Saved services, back links, documents, task sources and project budgets retain the property context. Reset clears this browser's demo work.

The globe uses local authored silhouettes and approximate sample regions. It has equivalent list navigation and no autoplay, paid API, Google/Starlink dependency or live coverage claims. BirdEye's $99 price and three-working-day example remain unapproved concepts. Imagery dates, coverage and resolution remain unknown. No provider, payment, analysis or shared authentication is connected.

See `INTEGRATIONS.md` for the Bidgrove fixture mapping and the optional DocuScout provider adapter decision. Model invariants can be checked with `node --test test/marketplace-model.test.ts`.


## PipesXYZ property passport

The native Property Data Passport offering keeps the selected property through sample inspection, a saved demo inquiry, explicit sample delivery/review and three deduplicated project actions. Pricing is **By proposal**, with no instant purchase. The downloadable JSON includes the original PipesXYZ checks, exact fictional inputs and verifiable SHA-256 receipt. See `PIPESXYZ-HANDOFF.md` for source provenance and regeneration instructions.

## Geospatial discovery and connected builds, November 12

The world is the entry point: choose a property, inspect land/water/energy evidence, then carry that property into BirdEye Farm or another specialist. The BirdEye Farm historical example has its own synthetic Washington boundary, August 2025 dates, original provenance download and explicit limits. It is never presented as imagery of the selected fictional property.

`npm run build:hosted` creates the full LightSpace experience for the original DocuScout demo API on the same origin. Each anonymous visitor has a cookie-authenticated workspace. Initial BirdEye Farm briefs, quote revisions, accepted snapshots, sample delivery and review restore from the server. The static export remains independent. See `HOSTED-DOCUSCOUT.md`.

`npm run build:pilot` creates a separate authenticated frontend for Bidgrove at `/lightspace/`. Server configuration controls offers, seller, prices and checkout availability. It does not activate a merchant or approve a real offer. See `PAID-PILOT-UI.md`. The pinned local DocuScout preview remains unchanged at its documented source version.

## Current payment direction

James's November12 correction supersedes the earlier paid-pilot plan: LightSpace payments use its own platform-specific crypto. The coded demo and existing editable Figma payment screens now illustrate that direction. Amounts and mechanics remain to be defined, no real wallet or transfer is connected, and USD estimates are not converted to tokens. See `PLATFORM-PAYMENTS.md` for the current experience and the closed Bidgrove native-vendor interface.
