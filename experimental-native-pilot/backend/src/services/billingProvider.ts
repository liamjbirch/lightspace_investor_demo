import Stripe from 'stripe';

// Matches the original SDK/API contract. No provider credentials or IDs default.
export const BILLING_API_VERSION = '2023-10-16' as const;
export interface BillingProvider {
  account(): Promise<any>;
  checkout(id: string): Promise<any>;
  subscription(id: string): Promise<any>;
  customer(id: string): Promise<any>;
  price(id: string): Promise<any>;
  invoice?(id: string): Promise<any>;
  charge?(id: string): Promise<any>;
}

export function getBillingProvider(): BillingProvider {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, { apiVersion: BILLING_API_VERSION });
  return {
    invoice: id => stripe.invoices.retrieve(id),
    charge: id => stripe.charges.retrieve(id),
    account: () => stripe.accounts.retrieve(),
    checkout: id => stripe.checkout.sessions.retrieve(id, { expand: ['line_items'] }),
    subscription: id => stripe.subscriptions.retrieve(id, { expand: ['latest_invoice'] }),
    customer: id => stripe.customers.retrieve(id),
    price: id => stripe.prices.retrieve(id, { expand: ['product'] }),
  };
}
