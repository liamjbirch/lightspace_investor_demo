const { requireBillingContract } = require('../dist/services/billingFulfillment');
const original = { ...process.env };
afterEach(() => { process.env = { ...original }; });
function configured(key) {
  process.env.DOCUSCOUT_BILLING_CONTRACT = 'original-test-v1';
  process.env.DOCUSCOUT_BILLING_ACCOUNT_ID = 'acct_explicit_fictional';
  process.env.STRIPE_SECRET_KEY = key;
}
test.each(['sk_live_fictional', 'rk_live_fictional', '', 'sk_unknown_fictional'])(
  'rejects non-TEST credential mode %s before any provider or database call', key => {
    configured(key); expect(() => requireBillingContract()).toThrow('not configured');
  });
test('requires an explicit account and reviewed contract even with a TEST credential', () => {
  configured('rk_test_fictional'); delete process.env.DOCUSCOUT_BILLING_ACCOUNT_ID;
  expect(() => requireBillingContract()).toThrow('not configured');
  configured('rk_test_fictional'); delete process.env.DOCUSCOUT_BILLING_CONTRACT;
  expect(() => requireBillingContract()).toThrow('not configured');
});
test.each(['sk_test_fictional', 'rk_test_fictional'])('admits explicitly bound TEST credentials %s', key => {
  configured(key); expect(requireBillingContract()).toBe('acct_explicit_fictional');
});
