# Original-app correction journey

November 20, 2026. Local fictional acceptance only. The production provider remains closed. No hosted application, production schema, token, wallet, real customer or payment was changed.

An authenticated buyer or assigned provider opens `/lightspace/orders/:orderId` in the original DocuScout application. The existing auth context checks the original bearer session. The native API derives the actor's role from the enrolled original users and organizations; the client does not choose its role.

The buyer sees the original accepted quote and its correction deadline, submits the included correction, then compares the original and proposed quote. A separate unchecked confirmation is required before accepting the exact amendment. A provider prepares and internally approves a separate quote in the existing Quotes editor, refreshes the order, selects an eligible quote, confirms the scope and sends it for buyer review. After buyer acceptance, the provider releases it. The buyer can retrieve the corrected and original HTML independently, without another charge.

The quote picker is a new read-only native endpoint, `GET /orders/:id/correction-quotes`. It checks the assigned provider, seller organization, enrolled customer, approval status, current version, one-to-ten lines and prior order/correction bindings. At most 25 recent candidates are returned, using the customer-safe original quote projection. It exposes no costs, margin, contact details or unrelated customer quotes.

The order read adds the server-derived viewer role, initial delivery timestamp and seven-day request deadline. Expired requests have no submission control. A refund or scope hold blocks action and downloads. The server still verifies every release, so a stale browser cannot bypass a changed amendment, payment or refund. Stale acceptance reloads the current proposal and clears its checkbox. Refreshing also clears the provider confirmation so a refreshed quote requires a new explicit scope confirmation. Failed access clears the rendered private quote. Reloads and server restarts read durable records, not local success flags.

## Evidence

The full HTTP/PostgreSQL acceptance suite passed 52 stages, including the 45 existing native and correction stages and seven original-application browser stages. After frontend finishing, fixture-startup hardening and the consent-fidelity review fix, the final eight browser stages passed on fresh data. The backend application sources are unchanged from the passing full run. Both receipts retain their tested source hashes in `ui-evidence/`.

The browser uses the built original React application, original auth middleware and `/auth/me`, original organization records and real local HTTP/database calls. No API response is mocked. External browser requests are blocked, and the server's outbound guard permits only its isolated PostgreSQL socket. Fixture startup refuses a non-local or non-fixture database before importing application modules.

Acceptance covers the complete correction journey at 1440 and 390 pixels, explicit unchecked consent, byte-verified downloaded artifacts, no overflow, original quote/scope/intent preservation, one payment intent, reload, backend restart, expiry, other buyers/organizations, refund holds and a proposal changed while the buyer was reviewing it. The candidate query also excludes another customer's quote and internal cost fields. No uncaught browser page errors occurred. The frontend and backend builds passed; targeted frontend lint passed without warnings.

The new provider picker is exercised through the browser. Its input quote is seeded and internally approved through the original quote service. This does not claim a new end-to-end acceptance of every field in the existing Quotes editor, live onboarding or wallet ownership.

Screenshots include buyer comparison, provider selection, delivered output and a mobile refund hold. All customers and quoted equipment are fictional. The equipment total is distinct from the $99 software reference target and establishes no token exchange rate.

## Reproduction

Use the disposable local setup described in `README.md`. Build the original frontend with `VITE_API_GATEWAY_URL_PROD=/api npm run build` and the backend with `npm run build --prefix backend`. Set `NATIVE_BROWSER_ACCEPTANCE=1` when running the acceptance harness. Set `NATIVE_BROWSER_ONLY=1` for the eight browser journeys after an already-passing unchanged backend. Supply `NATIVE_CHROMIUM_PATH` and `NATIVE_PLAYWRIGHT_MODULE` only when using an existing local browser/library; otherwise the installed Playwright defaults apply.

The test-only server mounts the original auth/quote/product/user routers and serves the built frontend solely for isolated acceptance. It does not replace the production entrypoint or bypass production billing. Original enrollment and a valid signed original session are required. No demo login, public account or production feature flag was added.

## Remaining first-order work

The correction journey is complete locally for an already authenticated, enrolled order. Live issuer authority, funding and acquisition/redemption terms, a consenting buyer, wallet ownership, actual operator integration, the earlier brief/scope/token-checkout screens, customer onboarding, private catalog intake, PDF/export, 30-day retrieval policy, SLA tracking, audited hold recovery and the approved production rollout remain separate gates. This change grants no token or funds authority.

## Complete values before consent

Both quote comparisons include saved SKU, quantity, unit price, line discount and line total, plus subtotal, quote discount, tax, fees, total, currency and original approval/creation details. The original brief is available in the same screen. Amounts and quantities use the original renderer's saved-decimal precision rather than currency-default rounding. Nothing is recalculated for display.

A browser regression uses the unchanged original database schema and a saved JPY100.25 price, a nonzero line/quote discount, different SENSOR-A/SENSOR-B SKUs and swapped tax/fee allocations with the same grand total. It verifies every visible line/summary value before the initially unchecked consent, then compares them with the delivered original-renderer artifact. Five assertions against the actual frontend display utility also distinguish USD100.001 from USD100.004, preserve tiny quantities and normalize negative zero. No database precision widening or mocked API response is used.
