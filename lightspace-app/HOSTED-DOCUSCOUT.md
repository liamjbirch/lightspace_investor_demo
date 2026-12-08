# Connected LightSpace demo

Build with `npm run build:hosted`. Output is `.local/hosted-dist`, intended for the same origin as the original DocuScout demo API. The existing static and local builds remain separate. The backend owner maintains the original quote service, isolated visitor workspaces and data, deployment and recovery.

## Browser session

Before mounting the workspace, `POST /api/lightspace/session` with `{demo:true}` establishes an anonymous fictional workspace. The server returns a non-secret session ID and expiry and sets an HttpOnly cookie. Browser storage is namespaced by that ID. Hosted non-bootstrap requests include the same ID in `X-LightSpace-Session` to detect another tab replacing the cookie. The cookie remains the authorization credential. The UI never sends fixture role headers, a workspace ID or a bearer token.

The server enforces exact Origin on JSON writes, cookie ownership, expiry, per-session limits and the session-ID consistency check. A 401 unmounts the workspace and requires a new session bootstrap. A 403 is an explicit failed action, not a role switch. Failed workspace hydration blocks the workspace view and offers retry. Reset deletes only the visitor sandbox, removes that browser namespace and starts again. No old static or local state is imported.

## Persistent path

1. World and property context lead to BirdEye Farm's illustrative land review.
2. A fictional initial brief is saved through `POST /orders`. A stable browser-generated request ID makes an uncertain retry reuse the same ID. The server owns creation/delivery timestamps.
3. Explicit sample delivery and project actions call `/orders/:id/sample-delivery` and `/project-actions`.
4. A follow-up request references that owned source order. The original DocuScout engine prepares the quote. Provider review, issue and delivery use explicitly named simulation endpoints.
5. Acceptance binds the issued revision, original quote version and content hash. Server delivery/review updates the project's work item.
6. Reload fetches the visitor's original orders and canonical work. Canonical work/tasks are replaced from the server response, not accumulated from old cached records.

Other illustrative marketplace workflows remain browser-local. The five company identities are real, while their listings and outputs are explicitly labeled previews or samples. All orders and payment status in this mode are demonstrations. No provider messages, actual fulfillment or payments are enabled. The separate paid-pilot build uses a different API, session system, catalog and source of truth.

## Geospatial direction

World discovery now offers imagery/vegetation, water/resilience, energy/infrastructure and property evidence. Layer selection and provider navigation retain the selected property. BirdEye Farm is named throughout the product.

The separate historical BirdEye Farm example preserves `recovery/fixtures/provenance/provenance.json` from the original repository. Producer: `791ee247656850e983b2bea5904259543c966857`. SHA-256: `2009025088f1c8dbf5a80cbc89702aec34218f13c36270511501136048ed1b9a`. It has a synthetic Washington boundary and August 2025 observations. It is not relabeled as any LightSpace property, current monitoring, a title record or an agronomic recommendation. Its source scene/raster truth was not independently revalidated in this task.

## Native payment correction

James's November12 direction is platform-specific crypto only. The hosted frontend now adds a browser-local token-payment preview tied to exact accepted quote identity, with amount to be defined, explicit simulation consent and no settlement claim. Original DocuScout USD quotes remain unchanged reference estimates. No payment API or provider action is called by this preview. See `PLATFORM-PAYMENTS.md`.

## Five-company investor review

Frontend18c44af6cd60cba3b38197cab2f3a1d53a27f1a3 gives BirdEye Farm, PipesXYZ, DocuScout, Bidgrove and Canopy Rankings distinct marketplace offers. Fictional specialist providers have a separate collection. Existing property-match links continue to select specialists. Each company offer retains property context and exposes scope, input requirements, exclusions, pricing status and a truthful next step.

The new DocuScout listing uses frozen original-engine output from source db1d436e388067e0e34c27570eae9efe16b1df52. Its archived quote, acceptance and delivery record does not replace or write to the visitor's current work. Three downloads preserve exact provider artifact bytes. Checkout for this preview is blocked alongside Bidgrove and Canopy; the existing fictional workflow remains separately accessible.

Native payments are confirmed unbuilt. The investor tour labels working demo features, proposed commercial operations and unbuilt settlement separately. See INVESTOR-REVIEW.md for the five-offer acceptance matrix and publication evidence.
