# DocuScout share preview: live release

November 19, 2026. [Open the dealer quoting tool](https://lightspace-docuscout-demo.fly.dev/docuscout/) or [view its share image](https://lightspace-docuscout-demo.fly.dev/docuscout/share/dealer-quoting-v1.png). The preview shows an original fictional customer quote, an illustrative time estimate and an invitation to explore a pilot review. It uses existing DocuScout branding and accepted original quote values. No contact data, private document or external image/font/API asset is used.

## Bounded change

Runtime source `45e2f4d23a4ca616e03420673358b212c7b23e90` succeeds `a48078fdba9992259732d3480c5171ec20ab816e`. The entry HTML gains complete server-readable Open Graph and Twitter large-card metadata, descriptive alt text, absolute image URLs and a fixed query-free canonical URL. A new 1200 × 630 PNG is rendered from the checked-in template. Only the entry HTML changes among the 77 previously accepted public files; the image makes 78 files. All 66 LightSpace assets remain at frontend `2181f935be4707fe75f1421bee5d16777c8c6cb8`.

Crawler rules now allow only the specific share image and the same public product page with query parameters, in addition to existing allowances. Referral parameters survive the actual destination and calculator action; the canonical metadata excludes those parameters. The original quote/customer PDF, calculator, interest form, price proposal, payment state, schema and records remain unchanged. Docker base images are pinned to the exact versions used by the previous accepted release.

## Acceptance

- Backend build and three existing unit checks passed.
- Exact-image local and public checks passed at 1440px and 390px: raw HTML metadata, canonical handling for plain/tagged/slash-redirect URLs, image HTTP 200 and PNG MIME, 1200 × 630 dimensions, source-preserving calculator use, original customer copy/PDF and available pilot-interest action.
- The actual public image was visually reviewed at 390 × 205. The headline, fictional quote, illustrative savings and pilot-review invitation remain visible without clipping.
- Isolated local browser checks verified interest submission, reload persistence and withdrawal with explicit fixtures. Public acceptance used only operator-classified calculation/proof interactions, entered no contact data and submitted no interest request. No synthetic customer activity was created.
- All 78 public files match their manifests. All 55 existing quote/work records are unchanged by read-only before/after fingerprints. Hosting settings, machine, encrypted volume, CPU/memory and payment state are unchanged.
- Tested/published image index: `sha256:8f64dc6b8e7b9b2e9a29c17b501c32f6670bde2da383d83f3410faa58b764439`; served amd64 manifest: `sha256:babd26a4bc032a9e4e11d14b9740abe9c0f4008c127a950111859e6eaeb550cc`.

The [release receipt](evidence/share-preview-release.json) records the exact checks and refreshed export. Detailed screenshots and asset/record evidence remain under ignored `growth-evidence.local/share-preview-20261119/`. The current owner export points to this receipt through `release.evidence`. Actual previews cached by individual social platforms are not measured by these HTTP/browser checks.

## Revenue experiment

Buyer: an equipment or irrigation dealer repeatedly quoting multiple products. Channel: an existing product link shared organically or through an already authorized placement. No new send, social post, advertising, follow-up or schedule was created; yesterday's four approved emails were not repeated. There was no new paid resource or image/API spending.

The existing November 25 review deadline remains. The experiment still seeks genuine qualified activation and pilot interest, with the existing target of three qualified pilot-interest requests and review after 20 qualified uses or seven days. Publishing the card and operator checks do not count as customer outcomes. Current aggregate coverage is partial and limited to recorded tool interactions; it is not a traffic census. Commercial metrics remain unavailable. This one-day distribution experiment has not been judged from missing early activity.

Next: use genuine activity and opt-in evidence in the existing review process. Live subscriptions, token checkout, settlement, refunds and provider acceptance remain unresolved. No paid launch is claimed.

Rollback: `registry.fly.io/lightspace-docuscout-demo@sha256:7a7f013275b1d12819789e3fd1d245e1750bbdbe339b595b98b09692cbe057b5`. Preserve existing records and the growth namespace.
