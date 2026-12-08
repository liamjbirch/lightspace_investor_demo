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
  harnessSha256: hash(fs.readFileSync(__filename)), providerFixtureSha256: hash(fs.readFileSync(path.join(__dirname, 'authenticated-billing-fixture-provider.cjs'))),
  guardSha256: hash(fs.readFileSync(path.join(__dirname, 'outbound-guard.cjs'))), image: image || null,
  qualification: 'Original HTTP routes, PostgreSQL, JWT and signed webhook with fictional provider only. No real Stripe, LIVE configuration, production rows or commercial approval.',
  schema: [], stages: [], appRuns: [], operatorRuns: [], startedAt: new Date().toISOString() };
let origin, port, app, appName, commonOffer;
let billingEnabled = false;
const offerFile = path.join(output, 'fictional-offer.json');
const headers = { 'x-forwarded-proto': 'https', 'content-type': 'application/json' };
function stage(name, info = {}) { evidence.stages.push({ name, ...info }); console.log('PASS', name); }
function environment() { return { NODE_ENV: 'production', PORT: String(port), DOCUSCOUT_SECRET_SOURCE: 'environment',
  POSTGRES_URL: databaseUrl, DOCUSCOUT_FIXTURE_DATABASE_URL: databaseUrl, JWT_SECRET: accessSecret,
  JWT_REFRESH_SECRET: 'original-checkout-fictional-refresh-secret-32', STRIPE_SECRET_KEY: 'sk_test_original_checkout_fictional',
  STRIPE_WEBHOOK_SECRET: signingSecret, DOCUSCOUT_BILLING_CONTRACT: billingEnabled ? 'original-authenticated-v1' : '', DOCUSCOUT_BILLING_MODE: 'test', DOCUSCOUT_BILLING_OFFER_FILE: offerFile, DOCUSCOUT_BILLING_ACCOUNT_ID: account,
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
    for (const file of ['outbound-guard.cjs', 'authenticated-billing-fixture-provider.cjs']) args.push('--mount', `type=bind,src=${path.join(__dirname, file)},dst=/fixture/${file},readonly`);
    args.push(...Object.entries(env).flatMap(([key, value]) => ['-e', `${key}=${value}`]), image, 'node',
      '--require', '/fixture/outbound-guard.cjs', '--require', '/fixture/authenticated-billing-fixture-provider.cjs', entry);
    if (kind !== 'app') args.push('/dev/stdin');
    child = spawn('docker', args, { stdio: ['pipe', 'pipe', 'pipe'] });
  } else child = spawn(process.execPath, ['--require', path.join(__dirname, 'outbound-guard.cjs'),
    '--require', path.join(__dirname, 'authenticated-billing-fixture-provider.cjs'), entry, ...(kind === 'app' ? [] : ['/dev/stdin'])],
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
  if (commonOffer) Object.assign(c, { planId:commonOffer.planId, priceId:commonOffer.priceId, productId:commonOffer.productId });
  await pool.query(`INSERT INTO billing_enrollments(org_id,payer_user_id,account_id,livemode,plan_id,intent_id,policy_reference,enrollment_reference)
    VALUES ($1,$2,$3,false,$4,$5,'fictional-policy-v1','fictional-explicit-reconciliation')`,[org,user,account,c.planId,requestId]);
  await pool.query('INSERT INTO billing_seats(org_id,user_id,slot) VALUES ($1,$2,1)',[org,user]);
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
  const sub = await object('subscription',subId);
  sub.latest_invoice.charge = 'ch_fixture_' + c.requestId;
  await object('subscription',subId,sub); await object('invoice',sub.latest_invoice.id,sub.latest_invoice);
  await object('charge',sub.latest_invoice.charge,{id:sub.latest_invoice.charge,object:'charge',livemode:false,customer:checkout.customer,
    invoice:sub.latest_invoice.id,paid:true,currency:'usd',amount:9900,amount_captured:9900,amount_refunded:0,disputed:false});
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

function token(c, overrides = {}) { return jwt.sign({ id:c.payerUserId,organizationId:c.organizationId,email:'not-an-ownership-key@example.invalid',role:'sales',...overrides }, accessSecret,
  {issuer:'docuscout-api',audience:'docuscout-client',expiresIn:'1h'}); }
async function request(c, route, body, options={}) {
  const r = await fetch(origin+route,{method:body===undefined?'GET':'POST',headers:{...headers,origin,authorization:'Bearer '+token(c),...options.headers},
    ...(body===undefined?{}:{body:JSON.stringify(body)}),...Object.fromEntries(Object.entries(options).filter(([k])=>k!=='headers'))});
  const text=await r.text(); let data=text; try{data=JSON.parse(text);}catch{}
  return {status:r.status,data};
}
const checkout = c => request(c,'/api/billing/create-checkout-session',{plan:'professional'});
const access = c => request(c,'/api/billing/access');
const portal = c => request(c,'/api/billing/create-portal-session',{});
async function member(c) {
  const user=randomUUID(); await pool.query("INSERT INTO users(id,org_id,name,email,status) VALUES ($1,$2,'Fixture member',$3,'active')",[user,c.organizationId,user+'@example.invalid']);
  return {...c,payerUserId:user};
}
async function updateSub(c, changes) {
  const sub=await object('subscription','sub_fixture_'+c.requestId);Object.assign(sub,changes);
  await object('subscription',sub.id,sub);return sub;
}
async function sendSubscription(c, changes) {return post(event(await updateSub(c,changes),'customer.subscription.updated'));}

(async()=>{
  assert.equal(Number((await pool.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count),0);
  const sql=['database/schema.sql',...fs.readdirSync(path.join(backend,'migrations')).filter(n=>n.endsWith('.sql')).sort().map(n=>'backend/migrations/'+n),
    'database/proposals/001_billing_fulfillment_test_contract.sql','database/proposals/002_checkout_intents_test_contract.sql','database/proposals/003_authenticated_billing.sql'];
  for(const file of sql){const bytes=fs.readFileSync(path.join(root,file)),applied=!file.endsWith('/012_add_product_description.sql');
    if(applied)await pool.query(bytes.toString());evidence.schema.push({file,sha256:hash(bytes),applied});}
  await pool.query(`CREATE TABLE fixture_checkout_objects(kind text,object_id text,body jsonb,PRIMARY KEY(kind,object_id));
    CREATE TABLE fixture_checkout_operations(operation_key text PRIMARY KEY,kind text,request_sha256 text,request_body jsonb,object_id text,attempts integer);
    CREATE TABLE fixture_checkout_faults(operation_key text PRIMARY KEY,remaining integer);
    CREATE TABLE fixture_checkout_reads(kind text,object_id text);
    CREATE TABLE fixture_portal_sessions(customer_id text,configuration_id text,return_url text)`);
  evidence.postgres=(await pool.query('SELECT version()')).rows[0].version;
  await object('account','current',{id:account,company:{name:seller}});
  const server=net.createServer();await new Promise(r=>server.listen(0,'127.0.0.1',r));port=server.address().port;
  await new Promise(r=>server.close(r));origin=`http://127.0.0.1:${port}`;
  const primary=await fixture('primary');
  commonOffer={version:'authenticated-v1',accountId:account,livemode:false,sellerLegalName:seller,evidenceReference:'fictional-provider-review',
    policyReference:'fictional-policy-v1',policy:'fixed-seats-current-period-v1',planId:primary.planId,planKey:'professional',
    productId:primary.productId,priceId:primary.priceId,currency:'usd',amountCents:9900,billingInterval:'monthly',seatsPurchased:2,
    applicationOrigin:origin,portalConfigurationId:'bpc_fixture_docuscout',recoveryWindowSeconds:3600};
  fs.writeFileSync(offerFile,JSON.stringify(commonOffer));
  const portalConfig={id:commonOffer.portalConfigurationId,active:true,livemode:false,features:{subscription_cancel:{enabled:true,mode:'at_period_end'},subscription_update:{enabled:false}}};
  await object('portalConfiguration',portalConfig.id,portalConfig);
  await start();assert.equal((await checkout(primary)).status,503);assert.equal((await portal(primary)).status,503);await noGrant(primary);
  stage('default-disabled-with-no-provider-writes');await stop();billingEnabled=true;await start();
  const other=await fixture('other'), colleague=await member(primary), third=await member(primary);
  assert.equal((await request(primary,'/api/billing/create-checkout-session',{plan:'professional'},{headers:{authorization:''}})).status,401);
  assert.equal((await request(primary,'/api/billing/create-checkout-session',{plan:'professional'},{headers:{origin:'https://attacker.invalid'}})).status,403);
  assert.equal((await checkout(colleague)).status,403);
  assert.equal((await checkout({...primary,payerUserId:other.payerUserId})).status,403);
  assert.equal((await request(primary,'/api/billing/create-checkout-session',{plan:'professional',priceId:'price_attacker'})).status,400);
  stage('authentication-origin-payer-tenant-and-price-input-enforced');
  const results=await Promise.all([checkout(primary),checkout(primary)]);
  assert.equal(results[0].status,200,JSON.stringify(results));assert.deepEqual(results[0],results[1]);assert.match(results[0].data.url,/^https:\/\/checkout.stripe.com\//);
  assert.equal((await noGrant(primary)).operations.length,2);assert.equal((await access(primary)).status,402);
  assert.equal((await request(primary,'/api/quotes',{})).status,402);assert.equal((await portal(primary)).status,409);
  stage('http-double-submit-persists-one-intent-customer-session-and-no-premature-access');
  await stop();await start();assert.deepEqual(await checkout(primary),results[0]);assert.equal((await snapshot(primary)).operations.length,2);
  stage('pending-purchase-resumes-after-process-restart');
  const paid=event(await pay(primary));assert.equal((await post(paid,'whsec_wrong')).status,400);await noGrant(primary);
  const delivered=await Promise.all([post(paid),post(paid)]);assert.ok(delivered.every(r=>r.status===200),JSON.stringify(delivered));
  assert.equal((await snapshot(primary)).subscriptions.length,1);assert.equal((await access(primary)).status,200);
  assert.equal((await post({...paid,data:{object:{...paid.data.object,metadata:{...paid.data.object.metadata,userId:other.payerUserId}}}})).status,409);
  stage('signed-concurrent-fulfillment-deduplicates-and-rejects-forged-ownership');
  await stop();await start();assert.equal((await access(primary)).status,200);assert.equal((await access(other)).status,402);
  assert.equal((await access(colleague)).status,403);assert.equal((await portal(colleague)).status,403);
  const p=await portal(primary);assert.equal(p.status,200,JSON.stringify(p));assert.match(p.data.url,/^https:\/\/billing.stripe.com\//);
  assert.deepEqual((await pool.query('SELECT * FROM fixture_portal_sessions')).rows,[{customer_id:(await snapshot(primary)).intent.customer_id,configuration_id:portalConfig.id,return_url:origin+'/profile'}]);
  await object('portalConfiguration',portalConfig.id,{...portalConfig,features:{...portalConfig.features,subscription_update:{enabled:true}}});
  assert.equal((await portal(primary)).status,409);assert.equal(Number((await pool.query('SELECT count(*) FROM fixture_portal_sessions')).rows[0].count),1);
  await object('portalConfiguration',portalConfig.id,portalConfig);stage('portal-uses-bound-customer-and-dedicated-fixed-plan-configuration');
  const seats=users=>request(primary,'/api/billing/seats',{userIds:users},{method:'PUT'});
  assert.equal((await seats([primary.payerUserId,colleague.payerUserId])).status,200);assert.equal((await access(colleague)).status,200);
  assert.equal((await seats([primary.payerUserId,colleague.payerUserId,third.payerUserId])).status,409);
  assert.equal((await seats([primary.payerUserId,other.payerUserId])).status,409);
  assert.equal((await seats([primary.payerUserId,primary.payerUserId])).status,409);
  assert.equal((await seats([primary.payerUserId])).status,200);assert.equal((await access(colleague)).status,403);
  stage('two-seat-limit-membership-and-seat-revocation-enforced');
  const chargeId='ch_fixture_'+primary.requestId;
  let charge=await object('charge',chargeId);charge.amount_refunded=1000;await object('charge',chargeId,charge);
  assert.equal((await post(event(charge,'charge.refunded'))).status,200);assert.equal((await access(primary)).status,200);
  charge.amount_refunded=9900;await object('charge',chargeId,charge);const refund=event(charge,'charge.refunded');
  assert.equal((await post(refund)).status,200);assert.equal((await access(primary)).status,402);
  assert.equal((await request(primary,'/api/quotes',{})).status,402);assert.equal((await request(primary,'/api/quotes')).status,200);
  assert.equal((await post(event(paid.data.object))).status,200);assert.equal((await access(primary)).status,402);
  await stop();await start();assert.equal((await access(primary)).status,402);assert.equal((await post(refund)).data.outcome,'duplicate');
  stage('partial-refund-retains-current-period-full-refund-revokes-and-history-survives-restart-replay');
  // A subsequent paid invoice establishes access again, never the old refunded invoice.
  let sub=await object('subscription','sub_fixture_'+primary.requestId);
  sub.latest_invoice={...sub.latest_invoice,id:'in_fixture_new_period',charge:'ch_fixture_new_period'};
  await object('subscription',sub.id,sub);await object('invoice',sub.latest_invoice.id,sub.latest_invoice);
  await object('charge',sub.latest_invoice.charge,{...charge,id:sub.latest_invoice.charge,invoice:sub.latest_invoice.id,amount_refunded:0});
  assert.equal((await post(event(sub.latest_invoice,'invoice.paid'))).status,200);assert.equal((await access(primary)).status,200);
  assert.equal((await post(event(charge,'charge.refunded'))).status,200);assert.equal((await access(primary)).status,200);
  stage('old-period-refund-cannot-revoke-new-canonical-paid-invoice');
  assert.equal((await sendSubscription(primary,{status:'past_due'})).status,200);assert.equal((await access(primary)).status,402);
  assert.equal((await sendSubscription(primary,{status:'active'})).status,200);assert.equal((await access(primary)).status,200);
  stage('failed-payment-and-canonical-recovery-update-access');
  await pool.query(`CREATE FUNCTION fixture_fail_receipt() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture receipt failure'; END $$;
    CREATE TRIGGER fixture_fail_receipt BEFORE INSERT ON billing_fulfillment_events FOR EACH ROW EXECUTE FUNCTION fixture_fail_receipt()`);
  const retry=event(await updateSub(primary,{cancel_at_period_end:true}),'customer.subscription.updated');
  assert.equal((await post(retry)).status,503);assert.equal((await access(primary)).status,503);
  await pool.query('DROP TRIGGER fixture_fail_receipt ON billing_fulfillment_events');
  assert.equal((await post(retry)).status,200);assert.equal((await access(primary)).status,200);
  assert.equal(Number((await pool.query('SELECT count(*) FROM billing_fulfillment_events WHERE event_id=$1',[retry.id])).rows[0].count),1);
  stage('receipt-write-failure-rolls-back-entitlement-and-valid-retry-recovers');
  assert.equal((await sendSubscription(primary,{status:'canceled'})).status,200);assert.equal((await access(primary)).status,402);
  assert.equal((await sendSubscription(primary,{status:'active'})).status,409);assert.equal((await access(primary)).status,503);
  stage('period-end-cancellation-retains-access-until-terminal-cancellation-and-never-revives');
  const uncertain=await fixture('timeout');await fault(uncertain,'checkout');assert.equal((await checkout(uncertain)).status,503);
  assert.equal((await snapshot(uncertain)).intent.checkout_id,null);
  const early=event(await pay(uncertain));assert.equal((await post(early)).status,503);await noGrant(uncertain);
  assert.equal((await checkout(uncertain)).status,200);assert.equal((await access(uncertain)).status,503);
  assert.equal((await post(early)).status,200);assert.equal((await access(uncertain)).status,200);
  assert.equal((await snapshot(uncertain)).operations.length,2);stage('http-timeout-after-provider-write-and-early-webhook-recover-without-duplicate-purchase');
  const historical=await fixture('historical');await pool.query(`INSERT INTO subscriptions(org_id,plan_id,status,seats_purchased,amount_cents,external_billing_id)
    VALUES ($1,$2,'active',2,9900,'sub_unreconciled_original')`,[historical.organizationId,historical.planId]);
  assert.equal((await checkout(historical)).status,409);assert.equal((await snapshot(historical)).operations.length,0);
  assert.equal((await snapshot(historical)).subscriptions.length,1);stage('existing-unbound-customer-history-preserved-and-no-provider-create');
  const signup=await fetch(origin+'/api/auth/signup',{method:'POST',headers:{...headers,origin},body:JSON.stringify({email:'new-owner@example.invalid',password:'FictionalPass1!Long',firstName:'New',lastName:'Owner'})});
  assert.equal(signup.status,201,await signup.text());
  const assigned=await pool.query(`SELECT e.payer_user_id,u.id FROM billing_enrollments e JOIN users u ON u.org_id=e.org_id WHERE u.email='new-owner@example.invalid'`);
  assert.equal(assigned.rows.length,1);assert.equal(assigned.rows[0].payer_user_id,assigned.rows[0].id);
  stage('new-organization-creator-enrolled-atomically-with-original-signup');
  await pool.query("UPDATE users SET status='deactivated' WHERE id=$1",[uncertain.payerUserId]);
  assert.equal((await access(uncertain)).status,403);assert.equal((await portal(uncertain)).status,403);
  stage('revoked-database-membership-overrides-still-valid-jwt');
  await stop();evidence.result='passed';evidence.completedAt=new Date().toISOString();
})().catch(error=>{evidence.result='failed';evidence.error={message:error.message,stack:error.stack};process.exitCode=1;console.error(error);})
  .finally(async()=>{try{await stop();}catch(e){evidence.stopError=e.message;process.exitCode=1;}await pool.end();fs.writeFileSync(path.join(output,'acceptance.json'),JSON.stringify(evidence,null,2));});
