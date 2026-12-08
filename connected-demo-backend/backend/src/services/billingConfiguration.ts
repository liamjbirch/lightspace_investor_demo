import fs from 'node:fs';
import { z } from 'zod';
import { authenticatedBilling, billingLiveMode, BillingContractError, requireBillingContract } from './billingContract';

// Server-owned offer. Browser input never supplies prices, seller, origin or IDs.
const schema = z.object({
  version: z.literal('authenticated-v1'), accountId: z.string().regex(/^acct_[A-Za-z0-9_]+$/), livemode: z.boolean(),
  sellerLegalName: z.string().trim().min(1).max(200), evidenceReference: z.string().trim().min(1).max(200),
  policyReference: z.string().trim().min(1).max(200), policy: z.literal('fixed-seats-current-period-v1'),
  planId: z.string().uuid(), planKey: z.literal('professional'), productId: z.string().regex(/^prod_/),
  priceId: z.string().regex(/^price_/), currency: z.string().regex(/^[a-z]{3}$/), amountCents: z.number().int().positive(),
  billingInterval: z.literal('monthly'), seatsPurchased: z.number().int().min(1).max(100),
  applicationOrigin: z.string().url(), portalConfigurationId: z.string().regex(/^bpc_/),
  recoveryWindowSeconds: z.number().int().min(60).max(23 * 3600),
}).strict();
export function billingOffer() {
  const account = requireBillingContract();
  if (!authenticatedBilling() || !process.env.DOCUSCOUT_BILLING_OFFER_FILE) {
    throw new BillingContractError(503, 'Authenticated billing is not configured');
  }
  let offer: z.infer<typeof schema>;
  try { offer = schema.parse(JSON.parse(fs.readFileSync(process.env.DOCUSCOUT_BILLING_OFFER_FILE, 'utf8'))); }
  catch { throw new BillingContractError(503, 'Complete server billing offer required'); }
  const origin = new URL(offer.applicationOrigin);
  if (offer.accountId !== account || offer.livemode !== billingLiveMode() || origin.origin !== offer.applicationOrigin ||
      (origin.protocol !== 'https:' && !(origin.protocol === 'http:' && origin.hostname === '127.0.0.1' && !offer.livemode)) ||
      (offer.livemode && process.env.DOCUSCOUT_BILLING_LIVE_RELEASE !== offer.evidenceReference)) {
    throw new BillingContractError(503, 'Billing offer does not match runtime');
  }
  return offer;
}
