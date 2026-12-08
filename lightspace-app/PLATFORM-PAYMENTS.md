# LightSpace native payment direction

James's November 12 correction supersedes the earlier LightSpace Stripe pilot. LightSpace uses its own platform-specific crypto. This implementation illustrates that direction; it does not define or implement an asset or payment rail.

## Product behavior

- The world, geospatial services, BirdEye Farm, property context, quote acceptance, sample delivery and buyer review remain connected.
- Initial order review identifies platform-specific crypto and a token amount **to be defined**. Existing USD catalog/quote amounts are explicitly reference estimates. No conversion rate or token quantity is inferred.
- An accepted quote exposes a payment-review step. The viewer must explicitly acknowledge that the action is a simulation before recording it. The result reads **Simulation recorded** and **No settlement occurred**.
- The simulation is keyed by property, request, accepted work, quote/revision and original quote version/content hash (or the complete immutable local quote snapshot). It lives only in the existing browser namespace, which is scoped by hosted visitor session. Reset clears it. Canonical rehydration prunes simulations without owned accepted work.
- This record has `tokenAmount:null` and `settlement:not_connected`. It changes no canonical quote, payment status, delivery authority or provider balance. There is no wallet SDK, address field, private key, chain call, transaction signature or funds transfer.
- `/payments` explains the direction and links into accepted work or BirdEye Farm. The static fallback includes the same walkthrough.

## Separate Bidgrove native-vendor frontend

The pilot build now identifies Bidgrove as a native LightSpace vendor and always stays closed. There are no checkout/reconciliation requests, processor redirect helpers or payment receipt destinations. Historical records can be read by existing authenticated sessions. All new order/provider/payment writes are rejected before the browser makes a network request; logout and existing sign-in verification are the only allowed writes.

Public config can describe `paymentRail:lightspace_native`, `settlementAvailable:false`, and `vendor.displayName:Bidgrove`. No native payment API exists to integrate. The backend owner removes the former marketplace payment adapter and routes while preserving standalone Bidgrove subscription billing.

The token name, asset, network, contract, decimal units, exchange rate, custody, finality, refund mechanics, seller settlement and real first offer remain undefined. No real paid launch is implied.

## Existing editable design

File: https://www.figma.com/design/oa41jHTak5XIROdvcfZsnM

- `4:1326`: desktop platform-token payment preview.
- `4:1370`: desktop simulation recorded.
- `5:515`: phone platform-token payment preview.
- `5:540`: phone simulation recorded.

Existing buttons still navigate to the corresponding recorded state, then project workspace. Native editable text, components, styles and prototype connections are preserved. The two source generators in `BirdEye Farm/design/lightspace-gift-20261110/` were updated as well. Screenshots are retained in `.local/qa/crypto-20261112/`.

## Checks completed before release

Eleven model/receipt/native-payment checks pass. The static browser journey passed at desktop and390px: order review, quote acceptance, token review/consent, local simulation with zero network requests, reload, specialist delivery and buyer review. No overflow or console warnings/errors were observed in the inspected payment state. Final connected/public readback is recorded in QA.md after deployment.

## Published references

Main demo: https://lightspace-docuscout-demo.fly.dev

Public share link: https://lightspace-walkthrough-20261112.heartypier64.chatgpt.site

Browser-only fallback: https://lightspace-walkthrough-20261112.heartypier64.chatgpt.site/walkthrough/

Frontend `b7c0ba2a4074eb92552b337f77fcd7d7263e598e` is live on the connected demo and Sites version5. QA.md records exact deployment provenance and public phone/desktop acceptance. All token states remain illustrative.


## November 13 owner confirmation

James answered the Portfolio CEO’s existing operator question: “doesn’t exist.” Native payment infrastructure is unbuilt, rather than an unidentified integration. The public simulation and closed ordering remain valid. No redesign or deployment is needed for this record correction. A real payment system is a separately scoped, owned and funded platform project, not authorized by the answer. No token, wallet, custody, transfer, spending or card-payment fallback is commissioned. See `NATIVE-PAYMENT-HANDOFF.md` for the decision and restart criteria. Earlier release notes above remain historical.
