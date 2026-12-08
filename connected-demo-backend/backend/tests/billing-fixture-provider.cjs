// Acceptance-only dependency replacement. Never copied into the production image.
const assert = require('node:assert/strict');
const path = require('node:path');
const url = new URL(process.env.DOCUSCOUT_FIXTURE_DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/docuscout_saved_quote_fixture_billing_[a-z0-9_]+$/);
assert.equal(process.env.STRIPE_SECRET_KEY, 'sk_test_original_fulfillment_fictional');
const root = process.env.DOCUSCOUT_FIXTURE_RUNTIME_ROOT || path.resolve(__dirname, '..');
const { getPool } = require(path.join(root, 'dist/config/database'));
async function read(kind, id) {
  await getPool().query('INSERT INTO fixture_billing_provider_reads(kind,object_id) VALUES ($1,$2)', [kind, id]);
  const result = await getPool().query('SELECT body, fail FROM fixture_billing_provider WHERE kind=$1 AND object_id=$2', [kind, id]);
  if (result.rows.length !== 1 || result.rows[0].fail) throw new Error('Fictional provider unavailable');
  return result.rows[0].body;
}
require(path.join(root, 'dist/services/billingProvider')).getBillingProvider = () => ({
  account: () => read('account', 'current'),
  customer: id => read('customer', id),
  checkout: id => read('checkout', id),
  subscription: id => read('subscription', id),
  price: id => read('price', id),
});
process.stderr.write('FICTIONAL_BILLING_PROVIDER_READY\n');
