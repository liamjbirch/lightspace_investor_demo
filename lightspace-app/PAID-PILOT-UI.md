# LightSpace native vendor interface

The previous LightSpace Stripe pilot is superseded by James's November12 direction: platform-specific crypto only. See `PLATFORM-PAYMENTS.md` for the current contract, illustrative flow and explicit limits.

`npm run build:pilot` produces the separate Bidgrove native-vendor entry at `/lightspace/`. The interface remains closed, displays platform-token amount to be defined, and links to the illustrative LightSpace payment journey. Historical scope records remain available to an existing authenticated session; new writes are blocked before network access. There is no checkout, payment reconciliation, processor redirect, wallet connection or real transfer.

The backend owner maintains the matching closed config and removes former marketplace payment integrations. Standalone Bidgrove subscription billing is separate. A future real native payment system requires its actual approved platform contract and fulfillment terms.
