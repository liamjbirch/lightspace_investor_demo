// Acceptance-only canonical reads/writes. Never included in production image.
const assert = require('node:assert/strict');
const path = require('node:path');
const { createHash } = require('node:crypto');
const url = new URL(process.env.DOCUSCOUT_FIXTURE_DATABASE_URL);
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/docuscout_saved_quote_fixture_checkout_[a-z0-9_]+$/);
assert.equal(process.env.STRIPE_SECRET_KEY, 'sk_test_original_checkout_fictional');
const root = process.env.DOCUSCOUT_FIXTURE_RUNTIME_ROOT || path.resolve(__dirname, '..');
if (root === '/app/backend') assert.equal(process.getuid(), 1000);
const { getPool } = require(path.join(root, 'dist/config/database'));
const stable = value => Array.isArray(value) ? value.map(stable) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, stable(value[key])])) : value;
const hash = value => createHash('sha256').update(JSON.stringify(stable(value))).digest('hex');
async function read(kind, id) {
  await getPool().query('INSERT INTO fixture_checkout_reads(kind,object_id) VALUES ($1,$2)', [kind, id]);
  const result = await getPool().query('SELECT body FROM fixture_checkout_objects WHERE kind=$1 AND object_id=$2', [kind, id]);
  assert.equal(result.rows.length, 1, 'Fictional canonical object must exist');
  return result.rows[0].body;
}
async function create(kind, params, key) {
  assert.match(key, /^docuscout:test:[0-9a-f-]+:(customer|checkout):v1$/);
  const client = await getPool().connect();
  let body, timeout = false;
  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', ['fictional-provider:' + key]);
    const prior = await client.query('SELECT * FROM fixture_checkout_operations WHERE operation_key=$1', [key]);
    if (prior.rows.length) {
      assert.equal(prior.rows[0].request_sha256, hash(params), 'Provider parameters must match idempotent original');
      await client.query('UPDATE fixture_checkout_operations SET attempts=attempts+1 WHERE operation_key=$1', [key]);
      body = (await client.query('SELECT body FROM fixture_checkout_objects WHERE kind=$1 AND object_id=$2', [kind, prior.rows[0].object_id])).rows[0].body;
    } else {
      const id = (kind === 'customer' ? 'cus_fixture_' : 'cs_test_fixture_') + hash(key).slice(0, 24);
      if (kind === 'customer') body = { object: 'customer', id, livemode: false, email: params.email, metadata: params.metadata };
      else {
        assert.equal(params.mode, 'subscription'); assert.deepEqual(params.payment_method_types, ['card']);
        assert.deepEqual(params.subscription_data.metadata, params.metadata);
        const price = (await client.query("SELECT body FROM fixture_checkout_objects WHERE kind='price' AND object_id=$1", [params.line_items[0].price])).rows[0].body;
        body = { object: 'checkout.session', id, livemode: false, mode: 'subscription', customer: params.customer,
          metadata: params.metadata, status: 'open', payment_status: 'unpaid', subscription: null,
          currency: price.currency, amount_subtotal: price.unit_amount, amount_total: price.unit_amount,
          line_items: { has_more: false, data: [{ price: { id: price.id }, quantity: 1 }] },
          url: 'https://checkout.stripe.com/c/pay/' + id };
      }
      await client.query('INSERT INTO fixture_checkout_objects(kind,object_id,body) VALUES ($1,$2,$3)', [kind, id, body]);
      await client.query('INSERT INTO fixture_checkout_operations(operation_key,kind,request_sha256,request_body,object_id,attempts) VALUES ($1,$2,$3,$4,$5,1)', [key, kind, hash(params), params, id]);
    }
    const fault = await client.query('UPDATE fixture_checkout_faults SET remaining=remaining-1 WHERE operation_key=$1 AND remaining>0 RETURNING operation_key', [key]);
    timeout = fault.rowCount > 0;
    await client.query('COMMIT');
  } catch (error) { await client.query('ROLLBACK'); throw error; }
  finally { client.release(); }
  if (timeout) throw new Error('Fictional timeout AFTER provider creation committed');
  return body;
}
const provider = { account: () => read('account', 'current'), customer: id => read('customer', id),
  checkout: id => read('checkout', id), subscription: id => read('subscription', id), price: id => read('price', id),
  invoice: id => read('invoice', id), charge: id => read('charge', id),
  portalConfiguration: id => read('portalConfiguration', id),
  createPortal: async params => {
    await getPool().query('INSERT INTO fixture_portal_sessions(customer_id,configuration_id,return_url) VALUES ($1,$2,$3)', [params.customer,params.configuration,params.return_url]);
    return { id:'bps_fixture', customer:params.customer, configuration:params.configuration, livemode:false, url:'https://billing.stripe.com/p/session/fixture' };
  },
  createCustomer: (params, key) => create('customer', params, key), createCheckout: (params, key) => create('checkout', params, key) };
require(path.join(root, 'dist/services/billingProvider')).getBillingProvider = () => provider;
require(path.join(root, 'dist/services/billingCheckoutProvider')).getCheckoutProvider = () => provider;
const operator = require(path.join(root, 'dist/services/billingCheckoutIntents'));
const prepare = operator.prepareCheckoutIntent;
operator.prepareCheckoutIntent = async (...args) => {
  try { return await prepare(...args); }
  catch (error) {
    // Fictional-only diagnostic; production CLI deliberately omits provider/SQL details.
    process.stderr.write('FIXTURE_OPERATOR_ERROR ' + JSON.stringify({ code: error.code, message: error.message }) + '\n');
    throw error;
  }
};
process.stderr.write('FICTIONAL_CHECKOUT_PROVIDER_READY\n');
