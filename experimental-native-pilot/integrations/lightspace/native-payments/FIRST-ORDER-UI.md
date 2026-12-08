# Original DocuScout first-order journey

November 20, 2026. Local fictional acceptance only. This draft increment builds on accepted correction UI commit `9865f9c1184ee71fc61758440b41a95c29aa1152`. The original application, authenticated users, quote service, customer renderer, payment/correction linkage and shared native platform contract are retained. Production construction remains closed. No deployment, token issuance, wallet, funds movement or outreach is part of this change.

## Customer and provider flow

Already authenticated, enrolled users enter `/lightspace/orders`. The buyer submits a private brief and resumes existing orders. The assigned provider opens `/lightspace/orders/:orderId`, selects an eligible internally approved original quote and confirms the version and review window. The buyer sees the complete saved customer quote, including SKU, quantity, unit price, line discount, line total, subtotal, quote discount, tax, fees, total, currency, revision and creation date. No amount is recalculated or rounded to currency-default precision. Scope acceptance uses an unchecked confirmation and the exact stored scope hash.

After scope acceptance, the buyer requests and separately reviews fictional native terms. The screen displays the actual fixture network, asset, decimals, payer, recipients, operator, issue/expiry, exact buyer total, seller net and platform fee. Atomic strings are never converted to floating point. Policy and scope-binding references remain inspectable. A second unchecked confirmation submits the exact terms hash. The original catalog total is distinct from the DocuScout software reference price and establishes no token exchange rate.

Payment consent cannot mark an order paid. The screen reads saved canonical payment, finality, settlement and refund observations. Its status check invokes the existing provider reconciliation. A provider can release output only after fresh server checks. Each authenticated buyer download also rechecks eligibility and returns the original customer HTML. A delivered order links to `/lightspace/orders/:orderId/correction`, preserving the accepted correction journey. Its existing browser tests now use that explicit correction route; the accepted earlier evidence is unchanged.

The fixture notice and unavailable-real-terms message stay visible throughout. There is no wallet-send control, client payment-success flag, real exchange rate or fabricated live party. The default production provider returns unavailable, including on the new workspace endpoint. Body text, labels, help and form inputs in these screens are at least 16px.

## Bounded server additions

- `GET /workspace` discovers only active enrollments assigned to the current original user and organization, with at most 50 enrollments and 25 recent orders per enrollment. Each listed order must still match the complete frozen enrollment parties. Reassigning enrollment cannot expose an earlier buyer's brief. No wallet, mandate or internal enrollment fields are returned.
- `GET /orders/:id/issue-quotes` is restricted to the assigned provider. It returns up to 25 approved/sent current original quotes for the enrolled customer, with one to ten lines, excluding other orders and corrections. It uses the same customer-safe original projection as issuance, with no costs, margins or contact details.
- The authenticated order read checks whether the original issued scope still matches the saved version. A changed scope becomes visibly unavailable for further consent. Actual mutations and release still use the existing server checks.

No enrollment provisioning, schema change, new payment adapter or commercial authority was added. The existing create, issue, scope/terms acceptance, reconciliation, delivery and download services remain authoritative. Mutations are protected against repeated browser events; retries of an uncertain brief retain the same request key while the page remains open. Reloaded orders read durable state from the service. The underlying database enforces intent, transfer and delivery uniqueness.

## Acceptance and reproduction

`first-order-evidence/acceptance.json` records 65 passing stages on fresh, isolated local PostgreSQL: 45 native/correction API stages, all eight existing correction browser journeys and 12 new first-order browser/API/database stages. Frontend and backend builds passed, and targeted frontend lint passed without warnings. The receipt records source and artifact SHA256 digests, runtime and exact base lineage.

New acceptance covers complete 1440px and 390px brief-to-download journeys, provider selection, complete saved fractional JPY values matching the delivered artifact, exact 18-decimal token amounts, zero-fee enrollment, separate unchecked consents, refresh/reset, restart, repeated clicks/requests, one intent/delivery, expired scopes/terms, wrong buyer/tenant, reassigned enrollment, stale scope, pending payment, adverse observations between display and release, refund hold and provider outage. The default provider is also exercised in the actual frontend and visibly blocks order/payment actions. Four direct assertions on the actual atomic display helper preserve precision and reject malformed input. The shared quote helper's five precision assertions and original renderer equality remain in the full regression.

The Playwright runner uses the built original React app, original JWT authentication and `/auth/me`, original database records and real local HTTP. API responses are not mocked. All browser requests outside the local origin are blocked. The test server's outbound guard permits only the isolated PostgreSQL socket. Fictional confirmations are written by the test operator harness, never by a browser success action. The test-only server closes HTTP connections on restart so the persistence check does not depend on browser keep-alive timing.

Build with `VITE_API_GATEWAY_URL_PROD=/api npm run build` and `npm run build --prefix backend`. Use the isolated database setup in `README.md`. Set `NATIVE_BROWSER_ACCEPTANCE=1` to run the complete harness. `NATIVE_FIRST_ORDER_ONLY=1` selects the new first-order journeys for follow-up verification. Optional `NATIVE_PLAYWRIGHT_MODULE` and `NATIVE_CHROMIUM_PATH` reuse an installed Playwright/browser. The `NATIVE_BROWSER_CLOSED` switch exists only in the test entrypoint and selects the unchanged closed production provider for the unavailable-state test; it cannot activate production payments.

## Remaining gates

Account/enrollment provisioning, private catalog intake, PDF and portable line-item output, the 30-day retrieval policy, SLA tracking and audited recovery remain separate work. Original quote preparation is seeded through the existing service for these tests; this does not claim new acceptance of every original editor field. This UI increment is not a real operator sandbox, deployment or commercial checkout approval.

Actual issuer authority/funding, a consenting buyer, native asset and exact amount, verified wallets, acquisition/redemption/refund terms, contract/security/operator acceptance, backups/recovery and James's final exact-version live-order authorization remain required. The $100 gas reserve is conditional with $0 released. The already-sent Maryn email must not be repeated.
