const fs = require('node:fs'), path = require('node:path'), assert = require('node:assert/strict');
const { randomUUID, createHash, createHmac } = require('node:crypto'), { fork } = require('node:child_process');
const { Pool } = require('pg');
const root = path.resolve(__dirname, '../../..'), out = process.env.NATIVE_ACCEPTANCE_OUTPUT, url = process.env.POSTGRES_URL;
const address = new URL(url);
assert.equal(address.hostname, '127.0.0.1');
assert.match(address.pathname, /^\/docuscout_saved_quote_fixture_native_[a-z0-9_]+$/);
assert(out && !fs.existsSync(out));
fs.mkdirSync(out, { recursive: true });
process.env.NODE_ENV = 'test';
process.env.DOCUSCOUT_FIXTURE_DATABASE_URL = url;
process.env.LOG_STDOUT_ONLY = 'true';
process.env.LOG_LEVEL = 'error';
process.env.JWT_SECRET = 'fixture-access-' + randomUUID();
process.env.JWT_REFRESH_SECRET = 'fixture-refresh-' + randomUUID();
process.env.NATIVE_FIXTURE_SIGNING_KEY = randomUUID();
const db = new Pool({ connectionString: url, max: 8 }), stages = [], evidence = { passed: false, checkedAt: new Date().toISOString(), mode: 'local_fixture_only', operatorSandbox: false, productionPayment: false, stages };
let server, origin, log, quotes, originalPool, provider, buyer, peer, intruder, enrollment;
const sha = x => createHash('sha256').update(x).digest('hex');
const pass = (name, detail = {}) => { stages.push({ name, ...detail }); console.log('PASS ' + name); };
const token = user => require('../../dist/middleware/auth').generateAccessToken({ id: user.id, email: user.email, role: 'user', organizationId: user.org });
async function start() {
    log = fs.openSync(path.join(out, 'server-' + Date.now() + '.log'), 'a');
    server = fork(path.join(__dirname, 'server.cjs'), [], { env: { ...process.env, DB_POOL_MAX: '16' }, execArgv: ['--require', path.join(__dirname, '../outbound-guard.cjs')], stdio: ['ignore', log, log, 'ipc'] });
    origin = await new Promise((resolve, reject) => { const timer = setTimeout(() => reject(Error('HTTP fixture startup timeout')), 20000); server.once('message', m => { clearTimeout(timer); resolve('http://127.0.0.1:' + m.port); }); server.once('exit', code => { clearTimeout(timer); reject(Error('HTTP fixture exited ' + code)); }); });
}
async function stop() { if (server && server.exitCode === null) {
    const exited = new Promise(r => server.once('exit', r));
    server.kill('SIGTERM');
    await exited;
} if (log) {
    fs.closeSync(log);
    log = null;
} }
async function api(user, route, body, expected = 200) {
    const res = await fetch(origin + '/api/native' + route, { method: body === undefined ? 'GET' : 'POST', headers: { Authorization: 'Bearer ' + token(user), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
    const data = await res.json();
    assert.equal(res.status, expected, JSON.stringify(data));
    return data;
}
async function notification(o, eventId = 'event:' + randomUUID(), extra = {}) {
    const intentId = 'fixture-intent:' + o.id, raw = JSON.stringify({ eventId, orderId: o.id, intentId, sentAt: new Date().toISOString(), ...extra });
    const signature = createHmac('sha256', process.env.NATIVE_FIXTURE_SIGNING_KEY).update(raw).digest('hex');
    const res = await fetch(origin + '/fixture-notification', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-fixture-signature': signature }, body: raw });
    return { status: res.status, data: await res.json(), raw, signature };
}
async function fixture(o) { return (await db.query('SELECT * FROM native_fixture.intents WHERE id=$1', ['fixture-intent:' + o.id])).rows[0]; }
async function patch(o, column, changes) { assert.ok(['payment', 'settlement'].includes(column)); await db.query(`UPDATE native_fixture.intents SET ${column}=${column}||$2::jsonb WHERE id=$1`, ['fixture-intent:' + o.id, changes]); }
async function makeOrder(prepare = true) {
    const q = await quotes.createQuote({ orgId: provider.org, customerId: enrollment.customer, customerName: 'Fictional Orchard Buyer', createdBy: provider.id,
        quoteNumber: 'NATIVE-' + randomUUID(), status: 'draft', currency: 'USD', subtotal: 398.5, discountTotal: 0, taxTotal: 0, feesTotal: 0, total: 398.5,
        lineItems: [{ name: 'Fictional Irrigation Kit', quantity: 2, unitPrice: 125, costBasis: 30, lineDiscountTotal: 0, lineTaxTotal: 0, lineTotal: 250 },
            { name: 'Fictional Sensor', quantity: 3, unitPrice: 49.5, costBasis: 10, lineDiscountTotal: 0, lineTaxTotal: 0, lineTotal: 148.5 }] });
    await quotes.updateQuoteStatus(provider.org, q.id, 'approved', provider.id);
    const o = await api(buyer, '/orders', { enrollmentId: enrollment.id, requestKey: randomUUID(), brief: 'Fictional buyer requests the original saved customer quote copy.' });
    const issued = await api(provider, '/orders/' + o.id + '/issue', { quoteId: q.id, versionId: q.currentVersionId, expiresAt: new Date(Date.now() + 3600000).toISOString() });
    if (!prepare)
        return { ...issued, q };
    await api(buyer, '/orders/' + o.id + '/accept-scope', { scopeHash: issued.scopeHash, confirm: true });
    const t = await api(buyer, '/orders/' + o.id + '/terms', {});
    await api(buyer, '/orders/' + o.id + '/accept-terms', { termsHash: t.termsHash, confirm: true });
    return { ...t, q };
}
async function confirm(o, { settled = true, transferKey = 'fixture:network:tx:' + randomUUID() + ':event:0' } = {}) {
    const f = await fixture(o), now = new Date().toISOString();
    await patch(o, 'payment', { status: 'confirmed', finality: 'final', receivedAtomic: f.terms.buyerTotalAtomic, paidAt: f.payment.paidAt || now, transferKey });
    if (settled)
        await patch(o, 'settlement', { status: 'settled', sellerReceivedAtomic: f.terms.sellerNetAtomic, platformReceivedAtomic: f.terms.platformFeeAtomic, transferKeys: ['fixture:settlement:' + randomUUID()], settledAt: now });
    return transferKey;
}
async function heldCase(name, change) { const o = await makeOrder(); await confirm(o); await change(o); const r = await api(buyer, '/orders/' + o.id + '/reconcile', {}); assert.ok(r.fulfillmentHold || r.paymentState !== 'paid'); await api(provider, '/orders/' + o.id + '/deliver', { confirm: true }, 409); assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1 AND state=$2', [o.id, 'delivered'])).rows[0].count, '0'); pass(name); return o; }
(async () => {
    assert.equal((await db.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count, '0');
    for (const f of ['database/schema.sql', ...fs.readdirSync(path.join(root, 'backend/migrations')).filter(f => f.endsWith('.sql') && !f.startsWith('012_')).sort().map(f => 'backend/migrations/' + f)])
        await db.query(fs.readFileSync(path.join(root, f), 'utf8'));
    await db.query(fs.readFileSync(path.join(root, 'integrations/lightspace/native-payments/schema.sql'), 'utf8'));
    await db.query(`CREATE SCHEMA native_fixture;CREATE TABLE native_fixture.intents(id text PRIMARY KEY,idempotency_key text UNIQUE NOT NULL,terms jsonb NOT NULL,payment jsonb NOT NULL,settlement jsonb NOT NULL,refunds jsonb NOT NULL DEFAULT '[]',payment_revision bigint NOT NULL DEFAULT 0,settlement_revision bigint NOT NULL DEFAULT 0,fault text);CREATE TABLE native_fixture.refund_requests(id uuid PRIMARY KEY,intent_id text UNIQUE NOT NULL);`);
    const source = fs.readFileSync(path.join(root, 'src/services/savedQuoteCustomerCopy.ts'), 'utf8');
    assert.equal(fs.readFileSync(path.join(root, 'backend/src/nativePayments/originalCustomerCopy.ts'), 'utf8').split('\n').slice(1).join('\n'), source.replace("import type { Quote } from '../types';", "import type { CustomerCopyQuote as Quote } from './contract';"));
    evidence.platformContractSha256 = sha(fs.readFileSync(path.join(root, 'backend/src/nativePayments/platformContract.ts')));
    assert.equal(evidence.platformContractSha256, '9597075e03fbf58878112dce7a2a6ad2e27728db43c9f435f81556e4eafc0f46');
    for (const name of ['provider', 'buyer', 'peer', 'intruder']) {
        const org = name === 'peer' ? buyer.org : randomUUID(), u = { id: randomUUID(), org, email: name + '@example.invalid' };
        if (name !== 'peer')
            await db.query('INSERT INTO organizations(id,name) VALUES($1,$2)', [org, 'Fictional ' + name]);
        await db.query("INSERT INTO users(id,org_id,email,name,status) VALUES($1,$2,$3,$4,'active')", [u.id, org, u.email, 'Fictional ' + name]);
        if (name === 'provider')
            provider = u;
        if (name === 'buyer')
            buyer = u;
        if (name === 'peer')
            peer = u;
        if (name === 'intruder')
            intruder = u;
    }
    enrollment = { id: randomUUID(), customer: randomUUID() };
    await db.query('INSERT INTO customers(id,org_id,name) VALUES($1,$2,$3)', [enrollment.customer, provider.org, 'Fictional Orchard Buyer']);
    await db.query(`INSERT INTO native_payments.enrollments(id,seller_org_id,buyer_org_id,provider_user_id,buyer_user_id,customer_id,environment,operator_id,operator_account_id,seller_id,seller_recipient,refund_recipient,platform_recipient,offer_reference,approval_reference,active)
 VALUES($1,$2,$6,$3,$4,$5,'fixture','fixture-operator','fixture-account','fixture-seller-company','fixture-seller','fixture-approved-refund-destination','fixture-platform','fixture-offer','fixture-approved-mandate',true)`, [enrollment.id, provider.org, provider.id, buyer.id, enrollment.customer, buyer.org]);
    quotes = require('../../dist/services/quotesService').default;
    originalPool = require('../../dist/config/database').default;
    await start();
    if (process.env.NATIVE_EXPORT_ONLY === '1') {
        assert.equal(process.env.NATIVE_BROWSER_ACCEPTANCE, '1');
        await require('./exports.cjs')({ db, api, makeOrder, confirm, patch, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence,
            origin: () => origin, token, restart: async () => { await stop(); process.env.NATIVE_BROWSER_CLOSED = '0'; await start(); } });
        evidence.passed = true;
        return;
    }
    if (process.env.NATIVE_FIRST_ORDER_ONLY === '1') {
        assert.equal(process.env.NATIVE_BROWSER_ACCEPTANCE, '1');
        await require('./first-order-browser.cjs')({ db, api, makeOrder, confirm, patch, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence,
            origin: () => origin, token, restart: async (closed = false) => { await stop(); process.env.NATIVE_BROWSER_CLOSED = closed ? '1' : '0'; await start(); } });
        evidence.passed = true;
        return;
    }
    if (process.env.NATIVE_BROWSER_ONLY === '1') {
        assert.equal(process.env.NATIVE_BROWSER_ACCEPTANCE, '1');
        await require('./browser.cjs')({ db, api, makeOrder, confirm, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence,
            origin: () => origin, token, restart: async () => { await stop(); await start(); } });
        evidence.passed = true;
        return;
    }
    const closed = await fetch(origin + '/api/closed/orders', { method: 'POST', headers: { Authorization: 'Bearer ' + token(buyer), 'Content-Type': 'application/json' }, body: JSON.stringify({ enrollmentId: enrollment.id, requestKey: randomUUID(), brief: 'Original production construction stays closed.' }) });
    assert.equal(closed.status, 503);
    const unauth = await fetch(origin + '/api/native/orders/' + randomUUID());
    assert.equal(unauth.status, 401);
    pass('Production factory closed; original JWT authentication required; original renderer and shared contract reused exactly');
    const key = randomUUID(), body = { enrollmentId: enrollment.id, requestKey: key, brief: 'Concurrent fictional brief creates one durable order.' };
    const creates = await Promise.all(Array.from({ length: 5 }, () => api(buyer, '/orders', body)));
    assert.equal(new Set(creates.map(x => x.id)).size, 1);
    await api(buyer, '/orders', { ...body, brief: 'Changed meaning under the same request key.' }, 409);
    await api(provider, '/orders', body, 403);
    await api(peer, '/orders', body, 404);
    await api(intruder, '/orders', body, 404);
    pass('Durable idempotent brief and independently enrolled buyer/provider identity');
    const main = await makeOrder(false), route = '/orders/' + main.id;
    await api(peer, route, undefined, 404);
    await api(intruder, route, undefined, 404);
    await api(buyer, route + '/issue', { quoteId: main.q.id, versionId: main.q.currentVersionId, expiresAt: new Date(Date.now() + 3600000).toISOString() }, 403);
    await api(provider, route + '/deliver', { confirm: true }, 409);
    await api(buyer, route + '/accept-scope', { scopeHash: '0'.repeat(64), confirm: true }, 409);
    await api(buyer, route + '/accept-scope', { scopeHash: main.scopeHash, confirm: false }, 400);
    const accepts = await Promise.all(Array.from({ length: 4 }, () => api(buyer, route + '/accept-scope', { scopeHash: main.scopeHash, confirm: true })));
    assert.equal(new Set(accepts.map(a => a.scopeAcceptedAt)).size, 1);
    await api(provider, route + '/issue', { quoteId: main.q.id, versionId: main.q.currentVersionId, expiresAt: new Date(Date.now() + 3600000).toISOString() }, 409);
    const t = await api(buyer, route + '/terms', {});
    assert.equal(t.terms.buyerTotalAtomic, '123450000000000000001');
    assert.equal(t.scope.customerCopy.total, 398.5);
    await api(buyer, route + '/accept-terms', { termsHash: '0'.repeat(64), confirm: true }, 409);
    await api(buyer, route + '/accept-terms', { termsHash: t.termsHash, confirm: true, paid: true }, 400);
    await api(buyer, route + '/accept-terms', { termsHash: t.termsHash, confirm: true });
    assert.equal((await api(buyer, route + '/reconcile', {})).paymentState, 'pending');
    await api(provider, route + '/deliver', { confirm: true }, 409);
    pass('Original quote/version approval, immutable scope, separate exact token consent, no USD conversion or client paid flag');
    const transfer = await confirm(main, { settled: false });
    const pendingSettlement = await api(buyer, route + '/reconcile', {});
    assert.equal(pendingSettlement.paymentState, 'paid');
    assert.equal(pendingSettlement.sellerSettlement.status, 'pending');
    await api(provider, route + '/deliver', { confirm: true }, 409);
    await confirm(main, { transferKey: transfer });
    const beforeOriginal = (await db.query('SELECT to_jsonb(q) AS row FROM quotes q WHERE id=$1', [main.q.id])).rows;
    await db.query(`CREATE FUNCTION native_fixture.fail_event() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.event_id='rollback-event' THEN RAISE EXCEPTION 'fixture ledger failure'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_event BEFORE INSERT ON native_payments.provider_events FOR EACH ROW EXECUTE FUNCTION native_fixture.fail_event();`);
    const failed = await notification(main, 'rollback-event');
    assert.equal(failed.status, 503);
    assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1', [main.id])).rows[0].count, '0');
    assert.equal((await db.query('SELECT count(*) FROM native_payments.provider_events WHERE event_id=$1', ['rollback-event'])).rows[0].count, '0');
    await db.query('DROP TRIGGER fail_event ON native_payments.provider_events');
    const event = await notification(main, 'successful-event');
    assert.equal(event.status, 200);
    const replays = await Promise.all(Array.from({ length: 5 }, () => fetch(origin + '/fixture-notification', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-fixture-signature': event.signature }, body: event.raw })));
    assert.ok(replays.every(r => r.status === 200));
    assert.equal((await notification(main, 'successful-event', { extra: true })).status, 409);
    const forged = await fetch(origin + '/fixture-notification', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-fixture-signature': '0'.repeat(64) }, body: event.raw });
    assert.equal(forged.status, 401);
    assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1', [main.id])).rows[0].count, '1');
    pass('Payment differs from settlement; authenticated notification, atomic rollback, replay protection and one durable outbox job');
    await stop();
    await start();
    assert.equal((await api(buyer, route)).termsHash, t.termsHash);
    const deliveries = await Promise.all(Array.from({ length: 4 }, () => api(provider, route + '/deliver', { confirm: true })));
    assert.equal(new Set(deliveries.map(d => d.artifactHash)).size, 1);
    const download = await fetch(origin + '/api/native' + route + '/customer-copy', { headers: { Authorization: 'Bearer ' + token(buyer) } });
    assert.equal(download.status, 200);
    const html = await download.text();
    assert.ok(html.includes('$398.50'));
    const visible = html.replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '');
    for (const privateKey of ['costBasis', 'margin', 'profit', 'metadata'])
        assert.ok(!visible.includes(privateKey));
    assert.deepEqual(Object.keys(t.scope.customerCopy.items[0]).sort(), ['discount', 'productName', 'productSku', 'quantity', 'total', 'unitPrice'].sort());
    assert.equal(sha(html), deliveries[0].artifactHash);
    fs.writeFileSync(path.join(out, 'original-customer-copy.html'), html);
    await api(buyer, route + '/review', { artifactHash: deliveries[0].artifactHash, confirm: true });
    await api(buyer, route + '/review', { artifactHash: deliveries[0].artifactHash, confirm: true });
    assert.equal((await db.query("SELECT count(*) FROM native_payments.audit WHERE order_id=$1 AND event='output_delivered'", [main.id])).rows[0].count, '1');
    assert.deepEqual((await db.query('SELECT to_jsonb(q) AS row FROM quotes q WHERE id=$1', [main.q.id])).rows, beforeOriginal);
    pass('Restart resumes original accepted output; concurrent delivery and review remain single; original quote untouched');
    await heldCase('Wrong asset cannot release output', o => patch(o, 'payment', { asset: { networkId: 'wrong', assetId: 'wrong', decimals: 18 } }));
    await heldCase('Wrong atomic amount cannot release output', o => patch(o, 'payment', { receivedAtomic: '123' }));
    await heldCase('Wrong recipient cannot release output', o => patch(o, 'payment', { collectionRecipient: 'unapproved' }));
    await heldCase('Wrong payer binding cannot release output', o => patch(o, 'payment', { payerReference: 'another-buyer' }));
    await heldCase('Production-labelled fixture receipt cannot release output', o => patch(o, 'payment', { environment: 'production' }));
    await heldCase('Stale reconciliation revision is held', o => db.query("UPDATE native_fixture.intents SET fault='stale_revision' WHERE id=$1", ['fixture-intent:' + o.id]));
    await heldCase('Payment before consent is held', o => patch(o, 'payment', { paidAt: '2000-01-01T00:00:00.000Z' }));
    await heldCase('Seller-recipient mismatch is held', o => patch(o, 'settlement', { sellerRecipient: 'unapproved-seller' }));
    await heldCase('Settlement before payment is held', o => patch(o, 'settlement', { settledAt: '2000-01-01T00:00:00.000Z' }));
    const expiring = await makeOrder(false);
    await db.query("UPDATE native_payments.orders SET quote_expires_at='2000-01-01' WHERE id=$1", [expiring.id]);
    await api(buyer, '/orders/' + expiring.id + '/accept-scope', { scopeHash: expiring.scopeHash, confirm: true }, 409);
    pass('Expired original quote cannot be accepted');
    const timeout = await makeOrder(false);
    await api(buyer, '/orders/' + timeout.id + '/accept-scope', { scopeHash: timeout.scopeHash, confirm: true });
    await db.query(`CREATE FUNCTION native_fixture.lose_terms() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN NEW.fault='terms_timeout'; RETURN NEW; END $$; CREATE TRIGGER lose_terms BEFORE INSERT ON native_fixture.intents FOR EACH ROW EXECUTE FUNCTION native_fixture.lose_terms();`);
    await api(buyer, '/orders/' + timeout.id + '/terms', {}, 503);
    const issuedTerms = await fixture(timeout);
    assert.equal((await api(buyer, '/orders/' + timeout.id)).terms, null);
    await db.query('DROP TRIGGER lose_terms ON native_fixture.intents');
    await db.query('UPDATE native_fixture.intents SET fault=NULL WHERE id=$1', [issuedTerms.id]);
    const retryTerms = await api(buyer, '/orders/' + timeout.id + '/terms', {});
    assert.deepEqual(retryTerms.terms, issuedTerms.terms);
    assert.equal((await db.query('SELECT count(*) FROM native_fixture.intents WHERE id=$1', [issuedTerms.id])).rows[0].count, '1');
    pass('Lost terms response retries the same provider intent and immutable terms');
    const expiredTerms = { ...retryTerms.terms, issuedAt: new Date(Date.now() - 2000).toISOString(), expiresAt: new Date(Date.now() - 1000).toISOString() };
    const expiredHash = require('../../dist/nativePayments/platformContract').termsDigest(expiredTerms);
    await db.query('UPDATE native_payments.orders SET terms=$2,terms_hash=$3 WHERE id=$1', [timeout.id, expiredTerms, expiredHash]);
    await api(buyer, '/orders/' + timeout.id + '/accept-terms', { termsHash: expiredHash, confirm: true }, 409);
    pass('Expired token terms cannot receive buyer consent');
    const late = await makeOrder();
    await confirm(late, { settled: false });
    await patch(late, 'payment', { paidAt: new Date(Date.parse(late.terms.expiresAt) + 1).toISOString() });
    assert.equal((await api(buyer, '/orders/' + late.id + '/reconcile', {})).paymentState, 'review_required');
    await api(provider, '/orders/' + late.id + '/deliver', { confirm: true }, 409);
    pass('Payment after term expiry cannot release output');
    await heldCase('Altered accepted token terms remain held', o => db.query("UPDATE native_payments.orders SET terms=jsonb_set(terms,'{binding,buyerId}',to_jsonb($2::text)) WHERE id=$1", [o.id, intruder.id]));
    await heldCase('Another order terms digest cannot release output', o => patch(o, 'payment', { termsDigest: 'f'.repeat(64) }));
    const outbox = await makeOrder();
    await confirm(outbox);
    await db.query(`CREATE FUNCTION native_fixture.fail_job() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'fixture outbox failure'; END $$; CREATE TRIGGER fail_job BEFORE INSERT ON native_payments.delivery_jobs FOR EACH ROW EXECUTE FUNCTION native_fixture.fail_job();`);
    await api(buyer, '/orders/' + outbox.id + '/reconcile', {}, 503);
    assert.equal((await db.query('SELECT canonical_payment FROM native_payments.orders WHERE id=$1', [outbox.id])).rows[0].canonical_payment, null);
    assert.equal((await db.query('SELECT count(*) FROM native_payments.transfers WHERE order_id=$1', [outbox.id])).rows[0].count, '0');
    await db.query('DROP TRIGGER fail_job ON native_payments.delivery_jobs');
    await api(provider, '/orders/' + outbox.id + '/deliver', { confirm: true });
    pass('Outbox failure rolls receipt and transfer claims back; retry delivers once');
    for (const state of ['pending', 'failed']) {
        const regressed = await makeOrder();
        await confirm(regressed);
        await api(buyer, '/orders/' + regressed.id + '/reconcile', {});
        await patch(regressed, 'payment', { status: state, finality: 'pending' });
        assert.ok((await api(buyer, '/orders/' + regressed.id + '/reconcile', {})).fulfillmentHold);
        await patch(regressed, 'payment', { status: 'confirmed', finality: 'final' });
        await api(provider, '/orders/' + regressed.id + '/deliver', { confirm: true }, 409);
    }
    pass('Final payment regressions stay held after apparent recovery');
    const settlementRegression = await makeOrder();
    await confirm(settlementRegression);
    await api(buyer, '/orders/' + settlementRegression.id + '/reconcile', {});
    await patch(settlementRegression, 'settlement', { status: 'pending' });
    assert.ok((await api(buyer, '/orders/' + settlementRegression.id + '/reconcile', {})).fulfillmentHold);
    await patch(settlementRegression, 'settlement', { status: 'settled' });
    await api(provider, '/orders/' + settlementRegression.id + '/deliver', { confirm: true }, 409);
    pass('Settled seller transfer cannot regress and automatically reopen delivery');
    const newVersion = await makeOrder();
    await confirm(newVersion);
    await db.query('UPDATE quotes SET current_version_id=NULL WHERE id=$1', [newVersion.q.id]);
    assert.equal((await api(buyer, '/orders/' + newVersion.id + '/reconcile', {})).paymentState, 'review_required');
    await api(provider, '/orders/' + newVersion.id + '/deliver', { confirm: true }, 409);
    pass('Changed original current-version pointer holds delivery');
    const changed = await makeOrder();
    await confirm(changed);
    await db.query('UPDATE quote_line_items SET unit_price=999 WHERE quote_version_id=$1', [changed.q.currentVersionId]);
    assert.equal((await api(buyer, '/orders/' + changed.id + '/reconcile', {})).paymentState, 'review_required');
    await api(provider, '/orders/' + changed.id + '/deliver', { confirm: true }, 409);
    pass('Changed original content under same version holds delivery');
    const reused = await makeOrder();
    await confirm(reused, { transferKey: transfer });
    assert.equal((await api(buyer, '/orders/' + reused.id + '/reconcile', {})).paymentState, 'review_required');
    await assert.rejects(db.query("INSERT INTO native_payments.transfers(operator_id,environment,transfer_id,order_id) VALUES('another-operator-alias','sandbox',$1,$2)", [transfer, reused.id]), e => e.code === '23505');
    pass('Global network transfer identity cannot fund another order or operator alias');
    const reversal = await makeOrder();
    await confirm(reversal);
    await api(buyer, '/orders/' + reversal.id + '/reconcile', {});
    await patch(reversal, 'settlement', { status: 'reversed' });
    await api(buyer, '/orders/' + reversal.id + '/reconcile', {});
    await patch(reversal, 'settlement', { status: 'settled' });
    assert.ok((await api(buyer, '/orders/' + reversal.id + '/reconcile', {})).fulfillmentHold);
    await api(provider, '/orders/' + reversal.id + '/deliver', { confirm: true }, 409);
    const reversedPayment = await makeOrder();
    await confirm(reversedPayment);
    await api(buyer, '/orders/' + reversedPayment.id + '/reconcile', {});
    await patch(reversedPayment, 'payment', { status: 'reversed', finality: 'reversed' });
    await api(buyer, '/orders/' + reversedPayment.id + '/reconcile', {});
    await patch(reversedPayment, 'payment', { status: 'confirmed', finality: 'final' });
    await api(provider, '/orders/' + reversedPayment.id + '/deliver', { confirm: true }, 409);
    pass('Payment and seller-settlement reversal holds survive higher-revision apparent recovery');
    const outage = await makeOrder();
    await confirm(outage);
    await db.query("UPDATE native_fixture.intents SET fault='read_failure' WHERE id=$1", ['fixture-intent:' + outage.id]);
    await api(provider, '/orders/' + outage.id + '/deliver', { confirm: true }, 503);
    assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1', [outage.id])).rows[0].count, '0');
    await db.query('UPDATE native_fixture.intents SET fault=NULL WHERE id=$1', ['fixture-intent:' + outage.id]);
    await api(provider, '/orders/' + outage.id + '/deliver', { confirm: true });
    pass('Provider outage denies delivery without losing a retryable order');
    await db.query("UPDATE users SET status='deactivated' WHERE id=$1", [buyer.id]);
    await api(buyer, route, undefined, 403);
    await db.query("UPDATE users SET status='active' WHERE id=$1", [buyer.id]);
    pass('Current database membership is checked beyond signed JWT claims');
    await db.query('UPDATE users SET org_id=$2 WHERE id=$1', [buyer.id, intruder.org]);
    await api({ ...buyer, org: intruder.org }, route, undefined, 403);
    await db.query('UPDATE users SET org_id=$2 WHERE id=$1', [buyer.id, buyer.org]);
    pass('Buyer organization transfer remains blocked with a newly signed valid JWT');
    const originalEnrollment = enrollment.id, zeroId = randomUUID();
    await db.query(`INSERT INTO native_payments.enrollments SELECT $1,seller_org_id,buyer_org_id,provider_user_id,buyer_user_id,customer_id,environment,operator_id,operator_account_id,seller_id,seller_recipient,refund_recipient,NULL,offer_reference,approval_reference,active FROM native_payments.enrollments WHERE id=$2`, [zeroId, enrollment.id]);
    enrollment.id = zeroId;
    const zeroOrder = await makeOrder();
    assert.equal(zeroOrder.terms.platformRecipient, null);
    assert.equal(zeroOrder.terms.platformFeeAtomic, '0');
    await confirm(zeroOrder);
    await api(provider, '/orders/' + zeroOrder.id + '/deliver', { confirm: true });
    enrollment.id = originalEnrollment;
    pass('Explicit zero-fee enrollment permits a null platform recipient');
    await require('./corrections.cjs')({ db, api, makeOrder, confirm, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence,
        origin: () => origin, token, restart: async () => { await stop(); await start(); } });
    if (process.env.NATIVE_BROWSER_ACCEPTANCE === '1')
        await require('./browser.cjs')({ db, api, makeOrder, confirm, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence,
            origin: () => origin, token, restart: async () => { await stop(); await start(); } });
    await db.query("UPDATE native_fixture.intents SET fault='refund_timeout' WHERE id=$1", ['fixture-intent:' + main.id]);
    await api(buyer, route + '/refund-request', { reason: 'other', confirm: true }, 503);
    await db.query('UPDATE native_fixture.intents SET fault=NULL WHERE id=$1', ['fixture-intent:' + main.id]);
    const refund = await api(buyer, route + '/refund-request', { reason: 'other', confirm: true });
    assert.equal(refund.refunded, false);
    assert.equal((await db.query('SELECT count(*) FROM native_fixture.refund_requests WHERE intent_id=$1', ['fixture-intent:' + main.id])).rows[0].count, '1');
    await api(provider, route + '/deliver', { confirm: true }, 409);
    const pendingRefund = await makeOrder();
    await confirm(pendingRefund);
    const pf = await fixture(pendingRefund);
    const pendingRef = { refundReference: 'pending:' + pendingRefund.id, paymentIntentId: pf.id, environment: 'sandbox', evidenceRef: 'fixture:pending-refund', status: 'pending', termsDigest: pendingRefund.termsHash, asset: pf.terms.asset, amountAtomic: '100', recipient: 'fixture-approved-refund-destination', transferKey: null, confirmedAt: null };
    await db.query('UPDATE native_fixture.intents SET refunds=$2 WHERE id=$1', [pf.id, JSON.stringify([pendingRef])]);
    await api(provider, '/orders/' + pendingRefund.id + '/deliver', { confirm: true }, 409);
    await db.query("UPDATE native_fixture.intents SET refunds='[]' WHERE id=$1", [pf.id]);
    assert.ok((await api(buyer, '/orders/' + pendingRefund.id + '/reconcile', {})).fulfillmentHold);
    await api(provider, '/orders/' + pendingRefund.id + '/deliver', { confirm: true }, 409);
    pass('Pending operator refund prevents release; a disappeared refund reference stays held');
    const wrongRefund = await makeOrder();
    await confirm(wrongRefund);
    const wf = await fixture(wrongRefund);
    await db.query('UPDATE native_fixture.intents SET refunds=$2 WHERE id=$1', [wf.id, JSON.stringify([{ ...pendingRef, refundReference: 'wrong:' + wrongRefund.id, paymentIntentId: wf.id, termsDigest: wrongRefund.termsHash, recipient: 'unapproved-refund-recipient' }])]);
    assert.ok((await api(buyer, '/orders/' + wrongRefund.id + '/reconcile', {})).fulfillmentHold);
    await api(provider, '/orders/' + wrongRefund.id + '/deliver', { confirm: true }, 409);
    pass('Unapproved refund destination cannot release output');
    const f = await fixture(main), makeRefund = (ref, amount) => ({ refundReference: ref, paymentIntentId: f.id, environment: 'sandbox', evidenceRef: 'fixture:refund', status: 'confirmed', termsDigest: t.termsHash, asset: f.terms.asset, amountAtomic: amount, recipient: 'fixture-approved-refund-destination', transferKey: 'fixture:refund:' + ref, confirmedAt: new Date().toISOString() });
    const partial = makeRefund('partial', '100');
    await db.query('UPDATE native_fixture.intents SET refunds=$2 WHERE id=$1', [f.id, JSON.stringify([partial])]);
    await patch(main, 'payment', { cumulativeRefundedAtomic: '100' });
    assert.equal((await api(buyer, route + '/reconcile', {})).paymentState, 'partially_refunded');
    const rest = makeRefund('remaining', (BigInt(f.terms.buyerTotalAtomic) - 100n).toString());
    await db.query('UPDATE native_fixture.intents SET refunds=$2 WHERE id=$1', [f.id, JSON.stringify([partial, rest])]);
    await patch(main, 'payment', { cumulativeRefundedAtomic: f.terms.buyerTotalAtomic });
    assert.equal((await api(buyer, route + '/reconcile', {})).paymentState, 'refunded');
    await patch(main, 'payment', { cumulativeRefundedAtomic: '0' });
    await db.query("UPDATE native_fixture.intents SET refunds='[]' WHERE id=$1", [f.id]);
    assert.ok((await api(buyer, route + '/reconcile', {})).fulfillmentHold);
    await api(provider, route + '/deliver', { confirm: true }, 409);
    assert.equal((await db.query("SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1 AND state='delivered'", [main.id])).rows[0].count, '1');
    assert.ok((await api(buyer, route)).reviewedAt);
    await assert.rejects(db.query('DELETE FROM quotes WHERE id=$1', [main.q.id]), e => e.code === '23503');
    pass('Durable refund request, separate partial/full confirmed refunds, approved refund recipient, permanent hold and retained delivery/history');
    evidence.mainOrderId = main.id;
    evidence.originalQuoteId = main.q.id;
    evidence.artifactSha256 = sha(html);
    if (process.env.NATIVE_BROWSER_ACCEPTANCE === '1')
        await require('./first-order-browser.cjs')({ db, api, makeOrder, confirm, patch, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence,
            origin: () => origin, token, restart: async (closed = false) => { await stop(); process.env.NATIVE_BROWSER_CLOSED = closed ? '1' : '0'; await start(); } });
    if (process.env.NATIVE_BROWSER_ACCEPTANCE === '1') {
        await require('./exports.cjs')({ db, api, makeOrder, confirm, patch, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence,
            origin: () => origin, token, restart: async () => { await stop(); process.env.NATIVE_BROWSER_CLOSED = '0'; await start(); } });
    }
    evidence.passed = true;
})().catch(e => { evidence.error = e.stack; console.error(e.stack); process.exitCode = 1; }).finally(async () => { await stop(); await db.end(); if (originalPool)
    await originalPool.end(); fs.writeFileSync(path.join(out, 'acceptance.json'), JSON.stringify(evidence, null, 2) + '\n'); });
