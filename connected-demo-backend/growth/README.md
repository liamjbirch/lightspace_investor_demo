# Original DocuScout growth system

The acquisition path is dealer guide or LightSpace → editable quoting economics → original saved-record/customer-copy proof → explicit pilot interest. It uses the accepted original DocuScout outputs, not the replacement quote desk. No original application wrapper, production data, billing provider or AI service is deployed by this page.

Public product URL: https://lightspace-docuscout-demo.fly.dev/docuscout/. Public guide: `/docuscout/dealer-quoting-guide.html`. Only these two pages are eligible for indexing. Search indexing or traffic is not claimed by sitemap publication.

## Working value

The calculator uses editable weekly volume, current minutes, hypothesized saving, staff-time value and monthly software cost. It exposes zero/negative payback and lets the visitor download their exact assumptions. The reusable guide includes a five-line workflow measurement checklist. The original $398.50 fictional quote and its exact HTML/PDF are independently hash-pinned in `evidence/original-output-provenance.json`. The saved record survived the earlier accepted original-app restart; its history/details screenshot is explicitly historical fictional proof. No new customer quote or original production record is created on this public page.

## Conversion and privacy

A visitor calculates a workflow, opens the saved-record step and inspects a customer copy before submitting business name, work email, one bottleneck and explicit consent for a pilot reply. No automatic email, newsletter, order or subscription follows. The server stores contact and consent in the separate `docuscout_growth` namespace on the existing encrypted volume, with a 30-day visit/request lifetime. The original `lightspace_demo` and production-schema tables are not modified. Browser cookies are HttpOnly, SameSite=Lax and Secure in public hosting; mutations require same-origin JSON. The form has strict bounds, a honeypot, per-visit idempotency and per-IP/session capacity limits. Visitors can withdraw their own active request from the same browser. Provider snapshots follow existing retention; withdrawal removes the active contact record, not prior infrastructure snapshots.

## Evidence rules

- Unknown visits become self-attested customer population only after an explicit business-use declaration and at least 10 weekly quotes. This remains partial prospect evidence, not verified identity or willingness to pay.
- A qualified use counts once per visit. Activation additionally requires the saved-record and customer-copy steps. A qualified lead is an explicitly consented, qualified activated interest request, still awaiting owner validation.
- Operator/fixture visits never become customers. Use `?audience=operator` for every internal public review. Headless/bot user agents and `.invalid` contact addresses also exclude test activity. Exclusion persists when query parameters change. Unknown and mixed populations do not enter customer metrics.
- Source, medium and campaign are allowlisted. No raw referring URLs or arbitrary UTM strings are stored. First-touch attribution stays fixed for the visit. No paid analytics or advertising identifier.
- Financial metrics are null/unavailable until an actual accepted live payment source exists. Neither sample totals nor the proposed subscription become cash or MRR.
- Retention limits the export to the last 30 days of retained records. Withdrawn interest is removed from lead counts. All periods are explicit.

## Daily operation

Use the existing Portfolio CEO daily process. Do not create a second schedule.

1. Read only new private opt-ins since the last review using the existing host. The private owner command is `node /app/growth/scripts/interests.cjs <ISO-last-review-time>` through `flyctl ssh console -a lightspace-docuscout-demo`. This prints contact data for owner review only. Never put this output in the portfolio export, GitHub, public evidence or logs.
2. Inspect new buyer replies through the approved `contact@mbridgeadvisory.com` route. The already approved Rain-Flo email was sent once on November 18. Do not resend or automatically follow up. Its receipt remains in original showcase PR17.
3. For a genuine request, verify role, weekly volume, baseline minutes, bottleneck and useful output. Prepare one clarification or one five-line original-app comparison. A decline stops contact. A consented request permits review; respect the exact communication authority before sending. No charge or production-service promise while launch gates are open.
4. Run `node growth/scripts/export.cjs` from this repository. It reads the live host's aggregate-only query, checks runtime revision against public health, saves `growth/evidence/latest-aggregate.json` and atomically writes only `/Users/jamesdykstra/Documents/jamesos/data/growth/owner-exports/docuscout.json`. Failures preserve the existing portfolio export. No names, emails, raw documents or session IDs leave in that export.
5. Review after 20 qualified uses or seven days. Target three qualified pilot interests, then validate actual repeat value before a subscription build decision. Founder minutes and delivery costs remain unmeasured until recorded from real work.

## Deployment and tests

Same existing Fly app/machine/volume and USD20/month aggregate DocuScout ceiling. The schema is additive and idempotent; earlier images can roll back while leaving growth data untouched. A rolled-back image cannot accept new growth requests. Do not drop the namespace during rollback. No new external resources or paid integrations.

`npm --prefix backend run build` and `node --test growth/tests/unit.cjs` verify assumptions and export classification. `growth/tests/api.cjs` exercises consent, workflow prerequisites, same-origin/cookie boundary, idempotency, private endpoint refusal, withdrawal and tenant isolation. `growth/tests/browser.cjs` checks desktop/phone original-output inspection, calculator, downloadable assumptions, private opt-in, refresh persistence, withdrawal and guide navigation. Every browser/API fixture is marked operator or fixture and uses an `.invalid` address. Only its own request is withdrawn. Existing LightSpace saved brief/accepted quote/delivery is preserved across deployment.

The LightSpace frontend remains separately owned. Import only its frozen narrow handoff and record exact source/assets. No source changes are made in that owner's checkout.
