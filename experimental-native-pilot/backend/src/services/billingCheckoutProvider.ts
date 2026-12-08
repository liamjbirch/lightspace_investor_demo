import Stripe from 'stripe';
import { BILLING_API_VERSION, BillingProvider, getBillingProvider } from './billingProvider';

export interface CheckoutProvider extends BillingProvider {
  portalConfiguration(id: string): Promise<any>;
  createPortal(params: Stripe.BillingPortal.SessionCreateParams): Promise<any>;
  createCustomer(params: Stripe.CustomerCreateParams, key: string): Promise<any>;
  createCheckout(params: Stripe.Checkout.SessionCreateParams, key: string): Promise<any>;
}

// Only the internal reviewed TEST operator calls these writes. Public billing
// routes remain closed. Acceptance replaces this factory with a local double.
export function getCheckoutProvider(): CheckoutProvider {
  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY, {
    apiVersion: BILLING_API_VERSION, timeout: 10000, maxNetworkRetries: 0,
  });
  return {
    ...getBillingProvider(),
    portalConfiguration: id => stripe.billingPortal.configurations.retrieve(id),
    createPortal: params => stripe.billingPortal.sessions.create(params),
    createCustomer: (params, key) => stripe.customers.create(params, { idempotencyKey: key }),
    createCheckout: (params, key) => stripe.checkout.sessions.create(params, { idempotencyKey: key }),
  };
}
