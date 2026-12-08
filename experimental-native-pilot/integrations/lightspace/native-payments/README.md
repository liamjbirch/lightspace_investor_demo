# Original DocuScout native-payment integration

The original DocuScout quote service, versioned PostgreSQL records, JWT authentication and customer-copy renderer now support a durable LightSpace payment lifecycle in an isolated local fixture. This is a reviewable backend implementation. It is not an operator sandbox, live checkout or evidence of revenue.

The default production provider always returns `undefined`. No environment flag enables payments. The proposed schema is not a startup migration and has not been installed on the connected host. The anonymous LightSpace demo and original customer acquisition pages remain unchanged.

## What works

1. An enrolled buyer creates an idempotent project brief. Buyer and provider have separate original DocuScout users and organizations. Current database membership is checked on every action, beyond JWT claims.
2. The provider attaches an existing, internally approved original quote/version. The original service supplies the saved values. The same customer renderer produces a frozen artifact without costs, margins, prompts or private metadata.
3. The buyer accepts the exact quote/scope hash, then separately accepts the operator's immutable native terms. Token quantities are integer strings; the sample equipment quote's USD total never sets the software fee or a token conversion rate.
4. Canonical payment reads verify identity, asset, exact amount, accepted terms, finality, timing and monotonic revisions. Seller settlement and platform allocation are checked separately. Signed notifications only request reconciliation.
5. The verified receipt, globally unique transfer claims and one delivery job commit together. Provider delivery and buyer download each require a fresh read. Buyer review is recorded separately. Restart, retries and concurrent calls do not duplicate delivery.
6. Refund requests retain their provider request key across lost responses. Requested, pending and confirmed partial/full refunds remain distinct. Confirmed refunds use the enrolled destination. Payment/settlement regressions, changed original content, disappeared refund references and reversals preserve a hold. Delivered artifacts and review history remain recorded.
7. One buyer-requested free correction can be proposed, separately accepted and delivered against the existing paid order. It uses a separate internally approved original quote record and preserves the original quote, frozen artifact and payment terms. See [correction behavior and acceptance](CORRECTIONS.md).
8. The authenticated original app provides buyer/provider correction screens, quote comparison, explicit acceptance and verified downloads. See [the correction journey and browser evidence](CORRECTION-UI.md). The earlier operator checkout and live onboarding remain pending.

## Contract and ownership

- LightSpace source: `codex/lightspace-native-contract`, core contract commit `b4cec5e`.
- Vendored core: `backend/src/nativePayments/platformContract.ts`.
- SHA-256: `9597075e03fbf58878112dce7a2a6ad2e27728db43c9f435f81556e4eafc0f46`.
- `NativePaymentProvider` adds local fixture discovery, notification verification and idempotent refund request hooks. These are proposed extension points, not an implemented real operator API.
- `inspectSandboxReceipt` is a fixture compatibility check. Its successful result explicitly does not authorize production fulfillment or establish seller settlement.
- DocuScout owns original product integration and its acceptance. LightSpace owns the platform contract and actual operator integration. Portfolio CEO consolidates issuer, commercial mandate and funding decisions. The existing connected-host owner retains deployment ownership.

The original production entrypoint mounts authenticated `/api/lightspace-native`. With the default constructor, status reports unavailable and mutations return 503 before database access. The hosted fictional demo entrypoint does not mount these routes. No enrollment creation, real webhook, wallet connection, provider credential screen or live payment UI is exposed.

## Reproduce local acceptance

Use Node 22, existing backend dependencies and a fresh disposable PostgreSQL 17 database on `127.0.0.1`. Its name must begin `docuscout_saved_quote_fixture_native_`. Supply its connection URL through the environment without committing or printing it. Do not use a production database, demo database, provider credentials or customer data.

```sh
npm run build --prefix backend
NATIVE_ACCEPTANCE_OUTPUT=/absolute/path/to/new-evidence-directory \
  node backend/tests/native-payments/acceptance.cjs
```

`POSTGRES_URL` must already contain the disposable database URL. Acceptance refuses a nonempty public schema or an existing output directory. It applies the original schema/migrations and this additive proposal only there. Original migration 012 is excluded because the baseline schema already includes `products.description`. The child HTTP server binds loopback on an ephemeral port and preloads the existing outbound socket guard. Only its PostgreSQL socket is permitted. The parent harness communicates with that local server and database.

The fictional provider persists canonical observations and request IDs in a separate fixture schema. It issues no token and connects to no network/provider. Fixture money values have no market value. The suite is not run automatically in CI because it requires an explicitly isolated disposable database. The committed evidence records the tested files, runtime, stage results and visual output.

## Deployment and recovery boundary

There is no production enable switch. Connecting a real operator requires reviewed application changes, an authenticated provider implementation, actual operator sandbox acceptance and deployment by the existing host owner. The schema must receive a separate migration/recovery review before installation. Financial rows use restrictive foreign keys; never cascade or reset them to undo a release. Disabling a future provider must retain orders, receipts, refund history and delivery records.

External provider calls currently occur inside order transactions in the fixture implementation. A real adapter needs bounded deadlines, pool/load acceptance, reconciliation scheduling, recovery custody, observability and an audited manual hold-resolution process. No hold-resolution route is provided here. Real buyer onboarding and the customer token checkout UI must be bound to the approved operator flow. These remain implementation work after provider selection, not configuration tasks.

## First paying customer

The Portfolio CEO and LightSpace decision brief must supply three concrete packages:

| Decision | Required evidence | Accountable owner |
| --- | --- | --- |
| Operator and asset | Legal operator/issuer, responsible person, actual network/asset/decimals, issuance and custody authority, buyer acquisition and seller acceptance/redemption path | Portfolio CEO and LightSpace operator |
| One approved sale | Eligible buyer, legal seller, collection/seller/refund recipients, exact deliverable and deadline, token total, explicit platform fee including zero, seller allocation, settlement/refund/dispute terms | Seller and LightSpace operator |
| Execution | Accepted provider/RPC sandbox, credential custody, finality and order-binding semantics, quoted costs, gas/refund payer and hard budget, followed by authorization for a bounded real payment | Named operator through Portfolio CEO |

No token, price, exchange rate, provider budget or revenue claim is inferred. Existing fictional sample totals and proposed subscriptions are not this transaction's price. No new spend or shared-host change is requested for this local milestone. Preserve the November 25 growth review.

Next sequence: approve the three packages, implement the real adapter and checkout, pass the operator sandbox, then release and reconcile one separately authorized paid order through delivery and buyer review.
