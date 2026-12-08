/* Internal TEST intent + fictional provider writes + original signed fulfillment.
 * No real provider transport. Fresh local PostgreSQL only. Preserve every run.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), net = require('node:net');
const { spawn, execFileSync } = require('node:child_process');
const { randomUUID, createHash } = require('node:crypto');
const { Pool } = require('pg');
const Stripe = require('stripe'), jwt = require('jsonwebtoken');
const root = path.resolve(__dirname, '../..'), backend = path.join(root, 'backend');
const databaseUrl = process.env.DOCUSCOUT_FIXTURE_DATABASE_URL, url = new URL(databaseUrl);
assert.equal(url.hostname, '127.0.0.1'); assert.match(url.pathname, /^\/docuscout_saved_quote_fixture_checkout_[a-z0-9_]+$/);
const output = path.resolve(process.env.DOCUSCOUT_ACCEPTANCE_OUTPUT); assert.ok(!fs.existsSync(output)); fs.mkdirSync(output, { recursive: true });
const pool = new Pool({ connectionString: databaseUrl }), image = process.env.DOCUSCOUT_ACCEPTANCE_IMAGE;
const account = 'acct_original_checkout_fictional', seller = 'Fictional Original Seller LLC';
const accessSecret = 'original-checkout-fictional-access-secret-32', signingSecret = 'whsec_original_checkout_fictional';
const stripe = new Stripe('sk_test_original_checkout_fictional');
const hash = data => createHash('sha256').update(data).digest('hex');
const evidence = { source: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
  workingDiffSha256: hash(execFileSync('git', ['diff', 'HEAD'], { cwd: root })),
  harnessSha256: hash(fs.readFileSync(__filename)), providerFixtureSha256: hash(fs.readFileSync(path.join(__dirname, 'checkout-fixture-provider.cjs'))),
  guardSha256: hash(fs.readFileSync(path.join(__dirname, 'outbound-guard.cjs'))), image: image || null,
  qualification: 'Fictional operator approvals, merchant contract, provider writes, payer and database only. No actual commercial authority, Stripe request, charge, public purchase authorization or paid-feature enforcement.',
  schema: [], stages: [], appRuns: [], operatorRuns: [], startedAt: new Date().toISOString() };
let origin, port, app, appName;
const headers = { 'x-forwarded-proto': 'https', 'content-type': 'application/json' };
function stage(name, info = {}) { evidence.stages.push({ name, ...info }); console.log('PASS', name); }
function environment() { return { NODE_ENV: 'production', PORT: String(port), DOCUSCOUT_SECRET_SOURCE: 'environment',
  POSTGRES_URL: databaseUrl, DOCUSCOUT_FIXTURE_DATABASE_URL: databaseUrl, JWT_SECRET: accessSecret,
  JWT_REFRESH_SECRET: 'original-checkout-fictional-refresh-secret-32', STRIPE_SECRET_KEY: 'sk_test_original_checkout_fictional',
  STRIPE_WEBHOOK_SECRET: signingSecret, DOCUSCOUT_BILLING_CONTRACT: 'original-test-v1', DOCUSCOUT_BILLING_ACCOUNT_ID: account,
  DOCUSCOUT_CHECKOUT_INTENTS: 'operator-test-v1', SKIP_MIGRATIONS: 'true', SKIP_DB_INIT: 'true',
  LOG_STDOUT_ONLY: 'true', LOG_LEVEL: 'error', AWS_EC2_METADATA_DISABLED: 'true', FRONTEND_URL: origin, ALLOWED_ORIGINS: origin,
  DOCUSCOUT_WEB_ROOT: image ? '/app/web' : path.join(root, 'dist'), DOCUSCOUT_FIXTURE_RUNTIME_ROOT: image ? '/app/backend' : backend }; }
function launch(kind, input) {
  const env = environment(), record = { number: kind === 'app' ? evidence.appRuns.length + 1 : evidence.operatorRuns.length + 1,
    kind, stdout: '', stderr: '', memoryBytes: image ? 536870912 : null, cpus: image ? 1 : null };
  (kind === 'app' ? evidence.appRuns : evidence.operatorRuns).push(record);
  let child;
  const entry = kind === 'app' ? 'dist/standalone.js' : 'dist/billingCheckoutOperator.js';
  if (image) {
    const name = `docuscout-checkout-${kind}-${randomUUID()}`; record.container = name;
    const args = ['run', '--name', name, '--network', 'host', '--read-only', '--tmpfs', '/tmp', '--memory', '512m', '--cpus', '1'];
    if (kind !== 'app') args.push('--rm', '-i');
    for (const file of ['outbound-guard.cjs', 'checkout-fixture-provider.cjs']) args.push('--mount', `type=bind,src=${path.join(__dirname, file)},dst=/fixture/${file},readonly`);
    args.push(...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]), image, 'node',
      '--require', '/fixture/outbound-guard.cjs', '--require', '/fixture/checkout-fixture-provider.cjs', entry);
    if (kind !== 'app') args.push('/dev/stdin');
    child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
  } else child = spawn(process.execPath, ['--require', path.join(__dirname, 'outbound-guard.cjs'),
    '--require', path.join(__dirname, 'checkout-fixture-provider.cjs'), entry, ...(kind === 'app' ? [] : ['/dev/stdin'])],
  { cwd: backend, env: { PATH: process.env.PATH, HOME: output, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  child.stdout.on('data', data => { record.stdout += data; }); child.stderr.on('data', data => { record.stderr += data; });
  child.once('exit', (code, signal) => { record.exitCode = code; record.signal = signal; });
  if (input) child.stdin.end(JSON.stringify(input)); else child.stdin.end();
  return { child, record };
}
async function start() {
  const launched = launch('app'); app = launched.child; const record = launched.record; appName = record.container;
  for (let i = 0; i < 100; i++) {
    if (app.exitCode !== null) throw new Error('App exited before readiness');
    try { if ((await fetch(origin + '/ready', { headers })).status === 200) {
      assert.match(record.stderr, /FIXTURE_OUTBOUND_GUARD_READY/); assert.match(record.stderr, /FICTIONAL_CHECKOUT_PROVIDER_READY/);
      if (image) {
        const a = JSON.parse(execFileSync('docker', ['inspect', appName], { encoding: 'utf8' }))[0];
        record.imageId = a.Image; record.readonlyRootfs = a.HostConfig.ReadonlyRootfs;
        record.memoryBytes = a.HostConfig.Memory; record.nanoCpus = a.HostConfig.NanoCpus;
        record.platform = execFileSync('docker', ['image', 'inspect', a.Image, '--format', '{{.Os}}/{{.Architecture}}'], { encoding: 'utf8' }).trim();
        record.uid = execFileSync('docker', ['exec', appName, 'id', '-u'], { encoding: 'utf8' }).trim();
        assert.equal(record.uid, '1000'); assert.equal(record.memoryBytes, 536870912); assert.equal(record.nanoCpus, 1000000000); assert.equal(record.readonlyRootfs, true);
        record.intentModuleSha256 = execFileSync('docker', ['exec', appName, 'sha256sum', '/app/backend/dist/services/billingCheckoutIntents.js'], { encoding: 'utf8' }).split(' ')[0];
      }
      return;
    } } catch (error) { if (error.code === 'ERR_ASSERTION') throw error; }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('Readiness timeout');
}
async function stop() {
  if (!app) return;
  if (app.exitCode === null) {
    const done = new Promise(resolve => app.once('exit', resolve));
    if (image) execFileSync('docker', ['stop', '--time', '15', appName], { stdio: 'ignore' }); else app.kill('SIGTERM');
    await done;
  }
  const code = app.exitCode; if (image) execFileSync('docker', ['rm', appName], { stdio: 'ignore' }); app = null; assert.equal(code, 0);
}
async function prepare(contract, expectedStatus = 0) {
  const { child, record } = launch('operator', contract);
  await new Promise(resolve => child.once('exit', resolve));
  assert.equal(record.exitCode, expectedStatus, record.stderr);
  assert.match(record.stderr, /FIXTURE_OUTBOUND_GUARD_READY/); assert.match(record.stderr, /FICTIONAL_CHECKOUT_PROVIDER_READY/);
  const lines = (expectedStatus ? record.stderr : record.stdout).trim().split('\n');
  const result = JSON.parse(lines.filter(line => line.startsWith('{')).at(-1)); record.result = result; return result;
}
const copy = value => JSON.parse(JSON.stringify(value));
async function object(kind, id, body) {
  if (body) await pool.query(`INSERT INTO fixture_checkout_objects(kind,object_id,body) VALUES ($1,$2,$3)
    ON CONFLICT(kind,object_id) DO UPDATE SET body=EXCLUDED.body`, [kind, id, body]);
  return (await pool.query('SELECT body FROM fixture_checkout_objects WHERE kind=$1 AND object_id=$2', [kind, id])).rows[0]?.body;
}
async function fixture(label) {
  const org = randomUUID(), user = randomUUID(), plan = randomUUID(), requestId = randomUUID();
  await pool.query('INSERT INTO organizations(id,name) VALUES ($1,$2)', [org, 'Fictional ' + label]);
  await pool.query("INSERT INTO users(id,org_id,name,email,status) VALUES ($1,$2,'Fictional payer',$3,'active')", [user, org, `${user}@example.invalid`]);
  await pool.query("INSERT INTO plans(id,name,billing_interval,price_cents,seat_limit) VALUES ($1,$2,'monthly',9900,2)", [plan, `Fictional ${label} ${plan}`]);
  const c = { version: 'operator-test-v1', requestId, operatorApprovalReference: 'fictional-local-operator-approval',
    sellerLegalName: seller, merchantIdentityEvidenceReference: 'fictional-local-canonical-record', accountId: account,
    livemode: false, apiVersion: '2023-10-16', organizationId: org, payerUserId: user, planId: plan, planKey: 'professional',
    productId: 'prod_fixture_' + requestId, priceId: 'price_fixture_' + requestId, currency: 'usd', amountCents: 9900,
    billingInterval: 'monthly', seatsPurchased: 2, applicationOrigin: origin, recoveryWindowSeconds: 3600,
    publicCheckoutApproved: false, portalApproved: false, liveApproved: false, paidFeaturePolicyApproved: false, commercialPolicyReference: null };
  await object('price', c.priceId, { id: c.priceId, object: 'price', livemode: false, active: true, type: 'recurring',
    currency: c.currency, unit_amount: c.amountCents, product: { id: c.productId, active: true, livemode: false },
    recurring: { interval: 'month', interval_count: 1, usage_type: 'licensed' } });
  return c;
}
async function snapshot(c) {
  return { intent: (await pool.query('SELECT * FROM billing_checkout_intents WHERE id=$1', [c.requestId])).rows[0],
    bindings: (await pool.query('SELECT * FROM billing_bindings WHERE org_id=$1', [c.organizationId])).rows,
    subscriptions: (await pool.query('SELECT * FROM subscriptions WHERE org_id=$1', [c.organizationId])).rows,
    operations: (await pool.query("SELECT * FROM fixture_checkout_operations WHERE operation_key LIKE $1 ORDER BY kind", [`docuscout:test:${c.requestId}:%`])).rows };
}
async function pay(c) {
  const op = (await snapshot(c)).operations.find(op => op.kind === 'checkout'); assert.ok(op);
  const checkout = await object('checkout', op.object_id), subId = 'sub_fixture_' + c.requestId;
  const start = Math.floor(Date.now() / 1000) - 1, end = start + 30 * 86400;
  const line = { price: { id: c.priceId }, quantity: 1, period: { start, end } }, list = { data: [line], has_more: false };
  checkout.status = 'complete'; checkout.payment_status = 'paid'; checkout.subscription = subId; checkout.url = null;
  await object('checkout', checkout.id, checkout);
  await object('subscription', subId, { id: subId, object: 'subscription', customer: checkout.customer, metadata: checkout.metadata,
    livemode: false, status: 'active', start_date: start, current_period_start: start, current_period_end: end,
    cancel_at: null, cancel_at_period_end: false, items: list, latest_invoice: { object: 'invoice', id: 'in_fixture_' + c.requestId,
      customer: checkout.customer, subscription: subId, livemode: false, currency: 'usd', total: 9900, amount_paid: 9900,
      amount_remaining: 0, status: 'paid', paid: true, lines: list } });
  return checkout;
}
function event(body, type = 'checkout.session.completed') {
  return { id: 'evt_fixture_' + randomUUID(), object: 'event', type, api_version: '2023-10-16', livemode: false,
    created: 1700000000, data: { object: copy(body) } };
}
async function post(e, secret = signingSecret) {
  const body = JSON.stringify(e, null, 2) + '\n', signature = stripe.webhooks.generateTestHeaderString({ payload: body, secret });
  const r = await fetch(origin + '/api/billing/webhook', { method: 'POST', headers: { ...headers, 'stripe-signature': signature }, body });
  const text = await r.text(); let data = text; try { data = JSON.parse(text); } catch {} return { status: r.status, data };
}
async function fault(c, operation) { await pool.query('INSERT INTO fixture_checkout_faults(operation_key,remaining) VALUES ($1,1)', [`docuscout:test:${c.requestId}:${operation}:v1`]); }
async function noGrant(c) { const s = await snapshot(c); assert.equal(s.bindings.length, 0); assert.equal(s.subscriptions.length, 0); return s; }

(async () => {
  assert.equal(Number((await pool.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count), 0);
  const sql = ['database/schema.sql', ...fs.readdirSync(path.join(backend, 'migrations')).filter(n => n.endsWith('.sql')).sort().map(n => 'backend/migrations/' + n),
    'database/proposals/001_billing_fulfillment_test_contract.sql', 'database/proposals/002_checkout_intents_test_contract.sql'];
  for (const file of sql) {
    const bytes = fs.readFileSync(path.join(root, file)), applied = !file.endsWith('/012_add_product_description.sql');
    if (applied) await pool.query(bytes.toString());
    evidence.schema.push({ file, sha256: hash(bytes), applied });
  }
  await pool.query(`CREATE TABLE fixture_checkout_objects(kind text,object_id text,body jsonb,PRIMARY KEY(kind,object_id));
    CREATE TABLE fixture_checkout_operations(operation_key text PRIMARY KEY,kind text,request_sha256 text,request_body jsonb,object_id text,attempts integer);
    CREATE TABLE fixture_checkout_faults(operation_key text PRIMARY KEY,remaining integer);
    CREATE TABLE fixture_checkout_reads(kind text,object_id text)`);
  evidence.postgres = (await pool.query('SELECT version()')).rows[0].version;
  await object('account', 'current', { id: account, company: { name: seller } });
  const server = net.createServer(); await new Promise(resolve => server.listen(0, '127.0.0.1', resolve)); port = server.address().port;
  await new Promise(resolve => server.close(resolve)); origin = `http://127.0.0.1:${port}`; await start();
  const primary = await fixture('primary');
  const results = await Promise.all([prepare(primary), prepare(primary)]);
  assert.deepEqual(results[0], results[1]); assert.equal(results[0].state, 'awaiting_payment');
  let s = await noGrant(primary); assert.equal(s.operations.length, 2); assert.ok(s.operations.every(x => x.attempts === 1));
  assert.equal(s.intent.binding_id, null); assert.equal((await object('checkout', s.intent.checkout_id)).subscription, null);
  stage('double-submit-creates-one-customer-and-session-without-fake-subscription', { intentId: primary.requestId, customerId: s.intent.customer_id, checkoutId: s.intent.checkout_id });
  await stop(); await start(); assert.deepEqual(await prepare(primary), results[0]);
  assert.equal((await snapshot(primary)).operations.length, 2); stage('pending-intent-resumes-after-restart-without-provider-writes');
  const other = await fixture('other');
  for (const [label, changes] of [
    ['changed-payer', { payerUserId: other.payerUserId }], ['changed-org', { organizationId: other.organizationId, payerUserId: other.payerUserId }],
    ['changed-plan', { planId: other.planId }], ['changed-price', { priceId: other.priceId }], ['changed-review', { operatorApprovalReference: 'different-approval' }],
    ['changed-account', { accountId: 'acct_unapproved_fictional' }], ['missing-seller', { sellerLegalName: null }],
    ['public-authority-not-inferred', { publicCheckoutApproved: true }], ['live-authority-not-inferred', { liveApproved: true }],
  ]) {
    const before = await snapshot(primary); await prepare({ ...primary, ...changes }, 1); assert.deepEqual(await snapshot(primary), before); stage(label);
  }
  await prepare({ ...primary, requestId: randomUUID() }, 1); assert.equal((await snapshot(primary)).operations.length, 2);
  stage('different-request-id-cannot-start-second-org-checkout');
  const token = jwt.sign({ id: primary.payerUserId, organizationId: primary.organizationId, email: 'fixture@example.invalid', role: 'sales' }, accessSecret,
    { issuer: 'docuscout-api', audience: 'docuscout-client', expiresIn: '1h' });
  for (const route of ['create-checkout-session', 'create-portal-session']) {
    assert.equal((await fetch(origin + '/api/billing/' + route, { method: 'POST', headers: { ...headers, authorization: 'Bearer ' + token } })).status, 503);
  }
  stage('public-checkout-and-portal-remain-closed');

  const historical = await fixture('existing-original-subscription');
  await pool.query(`INSERT INTO subscriptions(org_id,plan_id,status,seats_purchased,amount_cents,external_billing_id)
    VALUES ($1,$2,'active',2,9900,'sub_fictional_unbound_history')`, [historical.organizationId, historical.planId]);
  await prepare(historical, 1); assert.equal((await snapshot(historical)).operations.length, 0);
  assert.equal((await snapshot(historical)).intent, undefined); assert.equal((await snapshot(historical)).subscriptions.length, 1);
  stage('unbound-original-subscription-blocks-provider-creates');

  const customerTimeout = await fixture('customer-timeout'); await fault(customerTimeout, 'customer'); await prepare(customerTimeout, 1);
  s = await noGrant(customerTimeout); assert.equal(s.intent.customer_id, null); assert.ok(s.intent.customer_attempted_at); assert.equal(s.operations.length, 1);
  await prepare(customerTimeout); s = await noGrant(customerTimeout); assert.equal(s.operations.length, 2);
  assert.equal(s.operations.find(o => o.kind === 'customer').attempts, 2); stage('timeout-after-customer-create-recovers-with-same-key');

  const sessionTimeout = await fixture('session-timeout'); await fault(sessionTimeout, 'checkout'); await prepare(sessionTimeout, 1);
  s = await noGrant(sessionTimeout); assert.equal(s.intent.checkout_id, null); assert.ok(s.intent.checkout_attempted_at);
  const early = event(await pay(sessionTimeout)); const operationsBeforeEarly = s.operations;
  assert.equal((await post(early)).status, 503); await noGrant(sessionTimeout);
  assert.deepEqual((await snapshot(sessionTimeout)).operations, operationsBeforeEarly); stage('early-webhook-does-not-create-provider-objects-or-ack-lost-fulfillment');
  const recovered = await prepare(sessionTimeout); assert.equal(recovered.state, 'bound');
  s = await snapshot(sessionTimeout); assert.equal(s.bindings.length, 1); assert.equal(s.subscriptions.length, 0);
  assert.equal(s.operations.find(o => o.kind === 'checkout').attempts, 2); stage('operator-recovery-binds-real-canonical-subscription-without-granting');
  assert.equal((await post(early)).data.status, 'active'); assert.equal((await post(early)).data.outcome, 'duplicate');
  assert.equal((await snapshot(sessionTimeout)).subscriptions.length, 1); stage('accepted-signed-fulfillment-retries-once-after-binding');

  const commitFailure = await fixture('commit-failure');
  await pool.query(`CREATE FUNCTION fixture_fail_intent_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.id='${commitFailure.requestId}'::uuid AND NEW.checkout_id IS NOT NULL THEN RAISE EXCEPTION 'fictional local commit failure'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER fixture_fail_intent_commit BEFORE UPDATE ON billing_checkout_intents FOR EACH ROW EXECUTE FUNCTION fixture_fail_intent_commit()`);
  await prepare(commitFailure, 1); s = await noGrant(commitFailure); assert.equal(s.intent.checkout_id, null); assert.equal(s.operations.length, 2);
  await pool.query('DROP TRIGGER fixture_fail_intent_commit ON billing_checkout_intents; DROP FUNCTION fixture_fail_intent_commit()');
  await prepare(commitFailure); assert.equal((await snapshot(commitFailure)).operations.length, 2);
  stage('failed-local-session-commit-recovers-without-second-provider-session');
  const commitEvent = event(await pay(commitFailure));
  await pool.query(`CREATE FUNCTION fixture_fail_binding_commit() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
    IF NEW.id='${commitFailure.requestId}'::uuid AND NEW.binding_id IS NOT NULL THEN RAISE EXCEPTION 'fictional binding commit failure'; END IF; RETURN NEW; END $$;
    CREATE TRIGGER fixture_fail_binding_commit BEFORE UPDATE ON billing_checkout_intents FOR EACH ROW EXECUTE FUNCTION fixture_fail_binding_commit()`);
  assert.equal((await post(commitEvent)).status, 503); await noGrant(commitFailure);
  await pool.query('DROP TRIGGER fixture_fail_binding_commit ON billing_checkout_intents; DROP FUNCTION fixture_fail_binding_commit()');
  assert.equal((await post(commitEvent)).data.status, 'active'); assert.equal((await snapshot(commitFailure)).subscriptions.length, 1);
  stage('failed-final-binding-commit-rolls-back-and-callback-retry-fulfills');

  const primaryPaid = event(await pay(primary));
  const wrong = copy(primaryPaid); wrong.data.object.metadata.organizationId = other.organizationId;
  assert.equal((await post(wrong)).status, 409); await noGrant(primary);
  assert.equal((await post(primaryPaid, 'whsec_forged')).status, 400); await noGrant(primary);
  const unknown = copy(primaryPaid); unknown.data.object.subscription = 'sub_wrong_fixture';
  assert.equal((await post(unknown)).status, 409); await noGrant(primary); stage('prebinding-callback-retains-accepted-signature-and-ownership-checks');
  assert.equal((await post(primaryPaid)).data.status, 'active');
  const bindingBefore = (await snapshot(primary)).bindings[0]; assert.equal(bindingBefore.checkout_intent_id, primary.requestId);
  assert.equal((await post(primaryPaid)).data.outcome, 'duplicate');
  const subscription = await object('subscription', primaryPaid.data.object.subscription); subscription.status = 'canceled'; await object('subscription', subscription.id, subscription);
  assert.equal((await post(event(subscription, 'customer.subscription.deleted'))).data.status, 'cancelled');
  assert.equal((await post(event(primaryPaid.data.object))).data.status, 'cancelled');
  assert.equal((await snapshot(primary)).subscriptions[0].status, 'cancelled');
  const originalOperationCount = (await snapshot(primary)).operations.length; assert.equal((await prepare(primary)).state, 'bound');
  assert.equal((await snapshot(primary)).operations.length, originalOperationCount); stage('late-callbacks-and-operator-replay-cannot-revive-or-repurchase-cancelled-binding');
  await prepare({ ...primary, requestId: randomUUID() }, 1);
  assert.equal((await snapshot(primary)).operations.length, originalOperationCount);
  stage('existing-binding-rejects-new-purchase-intent-before-provider-write');

  for (const kind of ['payer', 'org', 'plan']) {
    const changed = await fixture('changed-' + kind); await prepare(changed); const e = event(await pay(changed));
    if (kind === 'payer') await pool.query("UPDATE users SET status='deactivated' WHERE id=$1", [changed.payerUserId]);
    if (kind === 'org') await pool.query('UPDATE users SET org_id=$2 WHERE id=$1', [changed.payerUserId, other.organizationId]);
    if (kind === 'plan') await pool.query('UPDATE plans SET price_cents=price_cents+1 WHERE id=$1', [changed.planId]);
    assert.equal((await post(e)).status, 409); await noGrant(changed); stage('changed-' + kind + '-after-provider-create-cannot-bind');
  }
  const expiry = await fixture('expired-recovery'); await fault(expiry, 'customer'); await prepare(expiry, 1);
  await pool.query("UPDATE billing_checkout_intents SET customer_attempted_at=NOW()-INTERVAL '2 hours' WHERE id=$1", [expiry.requestId]);
  const oldOps = (await snapshot(expiry)).operations; const expired = await prepare(expiry, 1); assert.equal(expired.status, 409);
  assert.deepEqual((await snapshot(expiry)).operations, oldOps); assert.equal((await snapshot(expiry)).intent.state, 'recovery_required');
  stage('expired-idempotency-window-stops-uncertain-provider-recreation');
  const badSeller = await fixture('seller-mismatch'); await object('account', 'current', { id: account, company: { name: 'Other fictional seller' } });
  await prepare(badSeller, 1); assert.equal((await snapshot(badSeller)).operations.length, 0); await noGrant(badSeller);
  await object('account', 'current', { id: account, company: { name: seller } }); stage('unverified-canonical-seller-blocks-before-provider-write');
  await stop(); await start();
  assert.equal((await post(primaryPaid)).data.outcome, 'duplicate'); assert.equal((await snapshot(primary)).subscriptions[0].status, 'cancelled');
  assert.equal((await post(early)).data.outcome, 'duplicate'); assert.equal((await snapshot(sessionTimeout)).subscriptions.length, 1);
  stage('intent-binding-and-entitlement-survive-final-restart');
  evidence.primary = await snapshot(primary); evidence.timeoutRecovery = await snapshot(sessionTimeout);
  evidence.providerObjects = (await pool.query('SELECT kind,count(*) FROM fixture_checkout_objects GROUP BY kind ORDER BY kind')).rows;
  evidence.providerOperations = (await pool.query('SELECT kind,count(*) AS created,sum(attempts) AS attempts FROM fixture_checkout_operations GROUP BY kind ORDER BY kind')).rows;
  evidence.result = 'passed';
})().catch(error => { evidence.result = 'failed'; evidence.error = { message: error.message, stack: error.stack }; console.error(error); process.exitCode = 1; })
.finally(async () => {
  try { await stop(); } catch (error) { evidence.cleanupError = error.message; process.exitCode = 1; }
  await pool.end();
  for (const record of [...evidence.appRuns, ...evidence.operatorRuns]) {
    const log = record.stdout + record.stderr; fs.writeFileSync(path.join(output, `${record.kind}-${record.number}.log`), log);
    record.guardReady = log.includes('FIXTURE_OUTBOUND_GUARD_READY'); record.guardBlocks = (log.match(/FIXTURE_OUTBOUND_BLOCKED/g) || []).length;
    delete record.stdout; delete record.stderr;
  }
  evidence.finishedAt = new Date().toISOString(); fs.writeFileSync(path.join(output, 'acceptance.json'), JSON.stringify(evidence, null, 2) + '\n'); console.log('Evidence:', output);
});
