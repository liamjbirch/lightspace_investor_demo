/* Original application + signed HTTP + real PostgreSQL + fictional canonical reads.
 * Refuses nonlocal/nonempty databases and existing evidence. No Stripe requests.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { createHash, randomUUID } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { Pool } = require('pg');
const Stripe = require('stripe');
const jwt = require('jsonwebtoken');
const root = path.resolve(__dirname, '../..');
const backend = path.join(root, 'backend');
const databaseUrl = process.env.DOCUSCOUT_FIXTURE_DATABASE_URL;
const url = new URL(databaseUrl);
assert.equal(url.hostname, '127.0.0.1');
assert.match(url.pathname, /^\/docuscout_saved_quote_fixture_billing_[a-z0-9_]+$/);
const output = path.resolve(process.env.DOCUSCOUT_ACCEPTANCE_OUTPUT);
assert.ok(!fs.existsSync(output), 'Preserve prior evidence; provide a new directory');
fs.mkdirSync(output, { recursive: true });
const image = process.env.DOCUSCOUT_ACCEPTANCE_IMAGE;
const pool = new Pool({ connectionString: databaseUrl });
const stripe = new Stripe('sk_test_original_fulfillment_fictional');
const signingSecret = 'whsec_original_fulfillment_fictional';
const accessSecret = 'original-fulfillment-fictional-access-secret-32';
const accountId = 'acct_original_fulfillment_fictional';
const hash = value => createHash('sha256').update(value).digest('hex');
const evidence = {
  source: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  workingDiffSha256: hash(execFileSync('git', ['diff', 'HEAD'], { cwd: root })),
  harnessSha256: hash(fs.readFileSync(__filename)),
  providerFixtureSha256: hash(fs.readFileSync(path.join(__dirname, 'billing-fixture-provider.cjs'))),
  outboundGuardSha256: hash(fs.readFileSync(path.join(__dirname, 'outbound-guard.cjs'))),
  qualification: 'Fictional TEST bindings and canonical provider records only. No real seller, price, charge, provider delivery, feature-access enforcement, deployment or revenue acceptance.',
  image: image || null, schema: [], stages: [], processRuns: [], startedAt: new Date().toISOString(),
};
const headers = { 'x-forwarded-proto': 'https', 'content-type': 'application/json' };
let app, name, origin, port, planId;
function stage(name, result = {}) { evidence.stages.push({ name, ...result }); console.log('PASS', name); }
async function start(configured) {
  const env = { NODE_ENV: 'production', PORT: String(port), DOCUSCOUT_SECRET_SOURCE: 'environment',
    POSTGRES_URL: databaseUrl, DOCUSCOUT_FIXTURE_DATABASE_URL: databaseUrl,
    JWT_SECRET: accessSecret, JWT_REFRESH_SECRET: 'original-fulfillment-fictional-refresh-secret-32',
    STRIPE_SECRET_KEY: 'sk_test_original_fulfillment_fictional', STRIPE_WEBHOOK_SECRET: signingSecret,
    DOCUSCOUT_BILLING_CONTRACT: configured ? 'original-test-v1' : '', DOCUSCOUT_BILLING_ACCOUNT_ID: accountId,
    SKIP_MIGRATIONS: 'true', SKIP_DB_INIT: 'true', LOG_STDOUT_ONLY: 'true', LOG_LEVEL: 'error',
    AWS_EC2_METADATA_DISABLED: 'true', FRONTEND_URL: origin, ALLOWED_ORIGINS: origin,
    DOCUSCOUT_WEB_ROOT: image ? '/app/web' : path.join(root, 'dist'),
    DOCUSCOUT_FIXTURE_RUNTIME_ROOT: image ? '/app/backend' : backend };
  const run = { configured, number: evidence.processRuns.length + 1, output: '', memoryBytes: image ? 536870912 : null, cpus: image ? 1 : null };
  evidence.processRuns.push(run);
  if (image) {
    name = `docuscout-billing-fixture-${randomUUID()}`;
    app = spawn('docker', ['run', '--name', name, '--network', 'host', '--memory', '512m', '--cpus', '1',
      '--read-only', '--tmpfs', '/tmp',
      '--mount', `type=bind,src=${path.join(__dirname, 'outbound-guard.cjs')},dst=/fixture/outbound-guard.cjs,readonly`,
      '--mount', `type=bind,src=${path.join(__dirname, 'billing-fixture-provider.cjs')},dst=/fixture/billing-fixture-provider.cjs,readonly`,
      ...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]), image,
      'node', '--require', '/fixture/outbound-guard.cjs', '--require', '/fixture/billing-fixture-provider.cjs', 'dist/standalone.js'],
    { stdio: ['ignore', 'pipe', 'pipe'] });
  } else app = spawn(process.execPath, ['--require', path.join(__dirname, 'outbound-guard.cjs'),
    '--require', path.join(__dirname, 'billing-fixture-provider.cjs'), 'dist/standalone.js'],
  { cwd: backend, env: { PATH: process.env.PATH, HOME: output, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
  app.stdout.on('data', chunk => { run.output += chunk; });
  app.stderr.on('data', chunk => { run.output += chunk; });
  app.on('exit', (code, signal) => { run.exitCode = code; run.signal = signal; });
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw new Error('App exited before readiness; see process log');
    try {
      if ((await fetch(origin + '/ready', { headers })).status === 200) {
        assert.match(run.output, /FIXTURE_OUTBOUND_GUARD_READY/);
        assert.match(run.output, /FICTIONAL_BILLING_PROVIDER_READY/);
        if (image) {
          run.imageId = execFileSync('docker', ['inspect', name, '--format', '{{.Image}}'], { encoding: 'utf8' }).trim();
          run.platform = execFileSync('docker', ['image', 'inspect', run.imageId, '--format', '{{.Os}}/{{.Architecture}}'], { encoding: 'utf8' }).trim();
          run.uid = execFileSync('docker', ['exec', name, 'id', '-u'], { encoding: 'utf8' }).trim();
          assert.equal(run.uid, '1000');
          run.fulfillmentSha256 = execFileSync('docker', ['exec', name, 'sha256sum', '/app/backend/dist/services/billingFulfillment.js'], { encoding: 'utf8' }).trim().split(' ')[0];
        }
        return;
      }
    } catch (error) { if (error.code === 'ERR_ASSERTION') throw error; }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('Readiness timeout');
}
async function stop() {
  if (!app) return;
  if (app.exitCode === null) {
    const exit = new Promise(resolve => app.once('exit', resolve));
    if (image) execFileSync('docker', ['stop', '--time', '15', name], { stdio: 'ignore' }); else app.kill('SIGTERM');
    await exit;
  }
  const code = app.exitCode;
  if (image) execFileSync('docker', ['rm', name], { stdio: 'ignore' });
  app = null;
  assert.equal(code, 0);
}
async function request(route, { token, event, secret = signingSecret, timestamp, raw, method } = {}) {
  const body = event ? JSON.stringify(event, null, 2) + '\n' : raw;
  const response = await fetch(origin + route, { method: method || (body ? 'POST' : 'GET'), headers: {
    ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}),
    ...(body ? { 'stripe-signature': stripe.webhooks.generateTestHeaderString({ payload: body, secret, ...(timestamp ? { timestamp } : {}) }) } : {}),
  }, body });
  const text = await response.text(); let data = text; try { data = JSON.parse(text); } catch {}
  return { status: response.status, data };
}
const post = (event, options = {}) => request('/api/billing/webhook', { event, ...options });
const clone = value => JSON.parse(JSON.stringify(value));
function token(user, org) { return jwt.sign({ id: user, organizationId: org, email: 'fictional@example.invalid', role: 'sales' }, accessSecret,
  { issuer: 'docuscout-api', audience: 'docuscout-client', expiresIn: '1h' }); }
async function providerRecord(kind, objectId, body) {
  await pool.query(`INSERT INTO fixture_billing_provider(kind,object_id,body) VALUES ($1,$2,$3)
    ON CONFLICT(kind,object_id) DO UPDATE SET body=EXCLUDED.body,fail=false`, [kind, objectId, body]);
}
async function saveProvider(f) {
  for (const kind of ['customer', 'checkout', 'subscription', 'price']) await providerRecord(kind, f[kind].id, f[kind]);
}
async function fixture(label) {
  const org = randomUUID(), user = randomUUID(), binding = randomUUID(), suffix = randomUUID().replaceAll('-', '');
  await pool.query('INSERT INTO organizations(id,name) VALUES ($1,$2)', [org, `Fictional ${label}`]);
  await pool.query("INSERT INTO users(id,org_id,email,name,status) VALUES ($1,$2,$3,$4,'active')", [user, org, `${suffix}@example.invalid`, 'Fictional payer']);
  const customerId = `cus_fixture_${suffix}`, checkoutId = `cs_test_fixture_${suffix}`, subId = `sub_fixture_${suffix}`;
  const priceId = `price_fixture_${suffix}`, productId = `prod_fixture_${suffix}`, invoiceId = `in_fixture_${suffix}`;
  await pool.query(`INSERT INTO billing_bindings(id,org_id,payer_user_id,plan_id,plan_key,account_id,livemode,
    customer_id,checkout_id,provider_subscription_id,product_id,price_id,currency,seats_purchased)
    VALUES ($1,$2,$3,$4,'professional',$5,false,$6,$7,$8,$9,$10,'usd',2)`,
  [binding, org, user, planId, accountId, customerId, checkoutId, subId, productId, priceId]);
  const metadata = { organizationId: org, userId: user, plan: 'professional' };
  const start = Math.floor(Date.now() / 1000) - 60, end = start + 30 * 86400;
  const line = { price: { id: priceId }, quantity: 1, period: { start, end } };
  const list = data => ({ object: 'list', has_more: false, data: [data] });
  const f = { org, user, binding, token: token(user, org),
    customer: { object: 'customer', id: customerId, livemode: false, metadata },
    checkout: { object: 'checkout.session', id: checkoutId, livemode: false, mode: 'subscription', status: 'complete',
      payment_status: 'paid', customer: customerId, subscription: subId, metadata,
      currency: 'usd', amount_subtotal: 9900, amount_total: 9900, line_items: list(line) },
    subscription: { object: 'subscription', id: subId, livemode: false, status: 'active', customer: customerId,
      metadata, items: list(line), current_period_start: start, current_period_end: end, start_date: start,
      cancel_at_period_end: false, cancel_at: null,
      latest_invoice: { object: 'invoice', id: invoiceId, livemode: false, subscription: subId, customer: customerId,
        status: 'paid', paid: true, currency: 'usd', total: 9900, amount_paid: 9900, amount_remaining: 0, lines: list(line) } },
    price: { object: 'price', id: priceId, livemode: false, active: true, type: 'recurring', currency: 'usd', unit_amount: 9900,
      product: { id: productId, object: 'product', active: true, livemode: false },
      recurring: { usage_type: 'licensed', interval: 'month', interval_count: 1 } },
  };
  await saveProvider(f); return f;
}
function event(f, type = 'checkout.session.completed') {
  const object = type.startsWith('checkout.') ? f.checkout : type.startsWith('customer.') ? f.subscription : f.subscription.latest_invoice;
  return { object: 'event', id: `evt_fixture_${randomUUID()}`, api_version: '2023-10-16', livemode: false,
    created: 1700000000, type, data: { object: clone(object) } };
}
async function snapshot(f) {
  return {
    subscriptions: (await pool.query('SELECT * FROM subscriptions WHERE org_id=$1 ORDER BY id', [f.org])).rows,
    events: (await pool.query('SELECT event_id,projected_status FROM billing_fulfillment_events WHERE binding_id=$1 ORDER BY event_id', [f.binding])).rows,
    binding: (await pool.query('SELECT subscription_id,reconciliation_required,terminal_cancelled FROM billing_bindings WHERE id=$1', [f.binding])).rows[0],
  };
}
async function current(f) { return request('/api/billing/subscription', { token: f.token }); }
async function persist(f, type, status) {
  const e = event(f, type), response = await post(e);
  assert.deepEqual(response, { status: 200, data: { received: true, outcome: 'persisted', status } });
  assert.equal((await snapshot(f)).subscriptions[0].status, status); return e;
}

(async () => {
  assert.equal(Number((await pool.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count), 0);
  const sql = ['database/schema.sql', ...fs.readdirSync(path.join(backend, 'migrations')).filter(n => n.endsWith('.sql')).sort().map(n => `backend/migrations/${n}`), 'database/proposals/001_billing_fulfillment_test_contract.sql'];
  for (const file of sql) {
    const bytes = fs.readFileSync(path.join(root, file)); const applied = !file.endsWith('/012_add_product_description.sql');
    if (applied) await pool.query(bytes.toString());
    else assert.equal((await pool.query("SELECT data_type FROM information_schema.columns WHERE table_name='products' AND column_name='description'")).rows[0].data_type, 'text');
    evidence.schema.push({ file, sha256: hash(bytes), applied });
  }
  await pool.query(`CREATE TABLE fixture_billing_provider(kind text,object_id text,body jsonb,fail boolean NOT NULL DEFAULT false,PRIMARY KEY(kind,object_id));
    CREATE TABLE fixture_billing_provider_reads(kind text,object_id text)`);
  planId = (await pool.query("INSERT INTO plans(name,billing_interval,price_cents,seat_limit) VALUES ('Fictional original Professional','monthly',9900,2) RETURNING id")).rows[0].id;
  await providerRecord('account', 'current', { id: accountId });
  evidence.postgres = (await pool.query('SELECT version()')).rows[0].version;
  const socket = net.createServer(); await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve)); port = socket.address().port;
  await new Promise(resolve => socket.close(resolve)); origin = `http://127.0.0.1:${port}`;
  const f = await fixture('primary');
  await start(false);
  assert.equal((await post(event(f))).status, 503);
  assert.equal((await current(f)).status, 503);
  for (const route of ['create-checkout-session', 'create-portal-session']) {
    assert.equal((await request('/api/billing/' + route, { token: f.token, method: 'POST' })).status, 503);
    assert.equal((await request('/api/billing/' + route, { method: 'POST' })).status, 401);
  }
  assert.equal(Number((await pool.query('SELECT count(*) FROM fixture_billing_provider_reads')).rows[0].count), 0);
  stage('activation-closed-without-reviewed-test-contract');
  await stop(); await start(true);
  const paid = await persist(f, 'checkout.session.completed', 'active');
  let saved = await snapshot(f);
  assert.equal(saved.subscriptions.length, 1); assert.equal(saved.subscriptions[0].plan_id, planId);
  assert.equal(saved.subscriptions[0].seats_purchased, 2); assert.equal(saved.subscriptions[0].amount_cents, 9900);
  assert.equal((await current(f)).data.subscription.plan, 'professional');
  stage('paid-checkout-persists-original-organization-subscription', { org: f.org, user: f.user, subscription: saved.subscriptions[0].id, amountCents: 9900, fictional: true });
  await stop(); await start(true);
  assert.deepEqual(await snapshot(f), saved); assert.equal((await current(f)).data.subscription.plan, 'professional');
  stage('entitlement-record-and-read-survive-process-restart');
  const responses = await Promise.all(Array.from({ length: 6 }, () => post(paid)));
  for (const r of responses) assert.deepEqual(r, { status: 200, data: { received: true, outcome: 'duplicate' } });
  assert.deepEqual(await snapshot(f), saved);
  await persist(f, 'customer.subscription.created', 'active');
  assert.equal((await snapshot(f)).subscriptions.length, 1);
  stage('concurrent-duplicates-and-semantic-repeats-do-not-double-grant');
  const conflict = clone(paid); conflict.data.object.metadata.fictionalConflict = 'different bytes, same event ID';
  assert.equal((await post(conflict)).status, 409);
  stage('conflicting-event-id-is-rejected');

  const mismatches = [
    ['forged-signature', e => e, { secret: 'whsec_wrong_fictional' }, 400],
    ['stale-signature', e => e, { timestamp: Math.floor(Date.now() / 1000) - 600 }, 400],
    ['event-live-mode', e => { e.livemode = true; }, {}, 409],
    ['event-other-account', e => { e.account = 'acct_other_fictional'; }, {}, 409],
    ['event-wrong-org', e => { e.data.object.metadata.organizationId = randomUUID(); }, {}, 409],
    ['event-wrong-user', e => { e.data.object.metadata.userId = randomUUID(); }, {}, 409],
    ['event-wrong-customer', e => { e.data.object.customer = 'cus_other'; }, {}, 409],
    ['event-wrong-subscription', e => { e.data.object.subscription = 'sub_other'; }, {}, 409],
    ['unpaid-checkout', e => { e.data.object.payment_status = 'unpaid'; }, {}, 409],
    ['wrong-checkout-mode', e => { e.data.object.mode = 'payment'; }, {}, 409],
    ['unbound-checkout', e => { e.data.object.id = 'cs_test_unbound'; }, {}, 409],
    ['unreviewed-api-version', e => { e.api_version = '2026-10-28.endive'; }, {}, 409],
  ];
  saved = await snapshot(f);
  for (const [label, change, opts, status] of mismatches) {
    const e = event(f); change(e); assert.equal((await post(e, opts)).status, status, label);
    assert.deepEqual(await snapshot(f), saved, label); stage(label);
  }
  const priceEvent = event(f, 'customer.subscription.updated'); priceEvent.data.object.items.data[0].price.id = 'price_other';
  assert.equal((await post(priceEvent)).status, 409); assert.deepEqual(await snapshot(f), saved); stage('event-wrong-price');
  const other = await fixture('other');
  const otherState = await snapshot(other);
  assert.equal((await request('/api/billing/subscription', { token: token(f.user, other.org) })).status, 409);
  assert.equal((await current(other)).status, 503); assert.deepEqual(await snapshot(other), otherState);
  stage('tenant-and-user-membership-isolation');

  f.subscription.cancel_at = f.subscription.current_period_end; await saveProvider(f);
  await persist(f, 'customer.subscription.updated', 'active');
  const scheduled = (await current(f)).data.subscription;
  assert.equal(scheduled.plan, 'professional'); assert.equal(scheduled.cancelAtPeriodEnd, false);
  assert.equal(scheduled.cancelAt, new Date(f.subscription.cancel_at * 1000).toISOString());
  stage('scheduled-cancel-date-preserved-with-active-paid-period');
  f.subscription.status = 'past_due'; Object.assign(f.subscription.latest_invoice, { status: 'open', paid: false, amount_paid: 0, amount_remaining: 9900 });
  await saveProvider(f); await persist(f, 'invoice.payment_failed', 'past_due');
  assert.equal((await current(f)).data.subscription.plan, 'free');
  await persist(f, 'checkout.session.completed', 'past_due');
  assert.equal((await current(f)).data.subscription.plan, 'free');
  stage('payment-failure-and-delayed-checkout-preserve-inactive-status');
  f.subscription.status = 'active'; Object.assign(f.subscription.latest_invoice, { status: 'paid', paid: true, amount_paid: 9900, amount_remaining: 0 });
  await saveProvider(f); await persist(f, 'invoice.payment_succeeded', 'active');
  stage('canonical-paid-recovery-restores-original-subscription');
  const oldActive = event(f, 'customer.subscription.updated');
  f.subscription.status = 'canceled'; await saveProvider(f); await persist(f, 'customer.subscription.deleted', 'cancelled');
  assert.equal((await current(f)).data.subscription.plan, 'free');
  assert.equal((await post(oldActive)).data.status, 'cancelled');
  assert.equal((await post(paid)).data.outcome, 'duplicate');
  assert.equal((await snapshot(f)).subscriptions[0].status, 'cancelled');
  stage('out-of-order-active-and-checkout-events-cannot-revive-cancellation');
  f.subscription.status = 'active'; await saveProvider(f);
  const badRevival = event(f, 'customer.subscription.updated');
  assert.equal((await post(badRevival)).status, 409);
  assert.equal((await snapshot(f)).subscriptions[0].status, 'cancelled'); assert.equal((await current(f)).status, 503);
  f.subscription.status = 'canceled'; await saveProvider(f);
  assert.equal((await post(badRevival)).data.status, 'cancelled');
  stage('terminal-cancellation-rejects-stale-canonical-revival-and-retries');

  const unresolved = await fixture('provider-failure'), retry = event(unresolved);
  await pool.query("UPDATE fixture_billing_provider SET fail=true WHERE kind='subscription' AND object_id=$1", [unresolved.subscription.id]);
  assert.equal((await post(retry)).status, 503);
  let state = await snapshot(unresolved); assert.equal(state.events.length, 0); assert.equal(state.subscriptions.length, 0);
  assert.equal((await current(unresolved)).status, 503);
  await saveProvider(unresolved); assert.equal((await post(retry)).data.status, 'active');
  stage('provider-failure-is-retriable-without-consuming-event');
  const dbFailure = await fixture('database-failure'), dbEvent = event(dbFailure);
  await pool.query(`CREATE FUNCTION fixture_reject_billing_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fictional database failure'; END $$;
    CREATE TRIGGER fixture_reject_billing_write BEFORE INSERT OR UPDATE ON subscriptions FOR EACH ROW EXECUTE FUNCTION fixture_reject_billing_write()`);
  assert.equal((await post(dbEvent)).status, 503);
  state = await snapshot(dbFailure); assert.equal(state.events.length, 0); assert.equal(state.subscriptions.length, 0);
  await pool.query('DROP TRIGGER fixture_reject_billing_write ON subscriptions; DROP FUNCTION fixture_reject_billing_write()');
  assert.equal((await post(dbEvent)).data.status, 'active');
  assert.equal((await snapshot(dbFailure)).subscriptions.length, 1);
  stage('database-failure-rolls-back-grant-and-event-then-retries-once');

  const ledgerFailure = await fixture('ledger-failure'), ledgerEvent = event(ledgerFailure);
  await pool.query(`CREATE FUNCTION fixture_reject_event_write() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fictional ledger failure'; END $$;
    CREATE TRIGGER fixture_reject_event_write BEFORE INSERT ON billing_fulfillment_events FOR EACH ROW EXECUTE FUNCTION fixture_reject_event_write()`);
  assert.equal((await post(ledgerEvent)).status, 503);
  state = await snapshot(ledgerFailure); assert.equal(state.events.length, 0); assert.equal(state.subscriptions.length, 0);
  assert.equal(state.binding.subscription_id, null); assert.equal(state.binding.reconciliation_required, true);
  await pool.query('DROP TRIGGER fixture_reject_event_write ON billing_fulfillment_events; DROP FUNCTION fixture_reject_event_write()');
  assert.equal((await post(ledgerEvent)).data.status, 'active');
  stage('event-ledger-failure-rolls-back-already-written-subscription');
  await stop(); await start(true);
  assert.equal((await current(ledgerFailure)).data.subscription.plan, 'professional');
  const expiration = await fixture('expiry'); expiration.subscription.cancel_at = Math.floor(Date.now() / 1000) - 1;
  await saveProvider(expiration); await persist(expiration, 'customer.subscription.updated', 'expired');
  assert.equal((await current(expiration)).data.subscription.plan, 'free');
  stage('paid-record-does-not-outlive-canonical-cancel-date');

  const invalidCanonical = [
    ['canonical-seller', f => providerRecord('account', 'current', { id: 'acct_wrong' })],
    ['canonical-customer', f => { f.subscription.customer = 'cus_wrong'; }],
    ['canonical-mode', f => { f.subscription.livemode = true; }],
    ['canonical-price', f => { f.subscription.items.data[0].price.id = 'price_wrong'; }],
    ['canonical-org', f => { f.checkout.metadata.organizationId = randomUUID(); }],
    ['canonical-unpaid', f => { f.checkout.payment_status = 'unpaid'; }],
    ['canonical-invoice-period', f => { f.subscription.latest_invoice.lines.data[0].period.end -= 86400; }],
    ['canonical-paginated-items', f => { f.subscription.items.has_more = true; }],
  ];
  for (const [label, corrupt] of invalidCanonical) {
    const bad = await fixture(label), e = event(bad); await corrupt(bad); await saveProvider(bad);
    assert.equal((await post(e)).status, 409, label);
    const snap = await snapshot(bad); assert.equal(snap.subscriptions.length, 0); assert.equal(snap.events.length, 0);
    assert.equal((await current(bad)).status, 503); stage(label);
    await providerRecord('account', 'current', { id: accountId });
  }
  saved = await snapshot(f); await stop(); await start(true);
  assert.deepEqual(await snapshot(f), saved); assert.equal((await current(f)).data.subscription.plan, 'free');
  assert.equal((await current(dbFailure)).data.subscription.plan, 'professional');
  stage('paid-and-cancelled-records-survive-final-restart');
  evidence.finalPrimary = saved;
  evidence.providerReads = Number((await pool.query('SELECT count(*) FROM fixture_billing_provider_reads')).rows[0].count);
  evidence.eventCount = Number((await pool.query('SELECT count(*) FROM billing_fulfillment_events')).rows[0].count);
  evidence.subscriptionCount = Number((await pool.query('SELECT count(*) FROM subscriptions')).rows[0].count);
  evidence.result = 'passed';
})().catch(error => {
  evidence.result = 'failed'; evidence.error = { message: error.message, stack: error.stack };
  console.error(error); process.exitCode = 1;
}).finally(async () => {
  try { await stop(); } catch (error) { evidence.cleanupError = error.message; process.exitCode = 1; }
  await pool.end();
  for (const run of evidence.processRuns) {
    fs.writeFileSync(path.join(output, `process-${run.number}.log`), run.output);
    run.guardReady = run.output.includes('FIXTURE_OUTBOUND_GUARD_READY');
    run.guardBlocks = (run.output.match(/FIXTURE_OUTBOUND_BLOCKED/g) || []).length;
    delete run.output;
  }
  evidence.finishedAt = new Date().toISOString();
  fs.writeFileSync(path.join(output, 'acceptance.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log('Evidence:', output);
});
