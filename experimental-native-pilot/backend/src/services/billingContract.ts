export class BillingContractError extends Error {
  constructor(public status: number, message: string, public code?: string) { super(message); }
}
export const authenticatedBilling = () => process.env.DOCUSCOUT_BILLING_CONTRACT === 'original-authenticated-v1';
export function billingLiveMode(): boolean {
  if (!authenticatedBilling()) return false;
  if (!['test', 'live'].includes(process.env.DOCUSCOUT_BILLING_MODE || '')) {
    throw new BillingContractError(503, 'Explicit billing mode required');
  }
  return process.env.DOCUSCOUT_BILLING_MODE === 'live';
}
export function requireBillingContract(): string {
  const live = billingLiveMode();
  const key = process.env.STRIPE_SECRET_KEY || '';
  if ((!authenticatedBilling() && process.env.DOCUSCOUT_BILLING_CONTRACT !== 'original-test-v1') ||
      !(live ? /^(sk|rk)_live_/ : /^(sk|rk)_test_/).test(key) ||
      !/^acct_[A-Za-z0-9_]+$/.test(process.env.DOCUSCOUT_BILLING_ACCOUNT_ID || '') ||
      (live && !process.env.DOCUSCOUT_BILLING_LIVE_RELEASE?.trim())) {
    throw new BillingContractError(503, 'Billing fulfillment is not configured');
  }
  return process.env.DOCUSCOUT_BILLING_ACCOUNT_ID!;
}
