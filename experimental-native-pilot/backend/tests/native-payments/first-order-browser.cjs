const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { chromium } = require(process.env.NATIVE_PLAYWRIGHT_MODULE || 'playwright');
module.exports = async function firstOrderAcceptance(ctx) {
    const { db, api, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence, makeOrder, confirm, patch } = ctx;
    const browser = await chromium.launch({ headless: true, ...(process.env.NATIVE_CHROMIUM_PATH ? { executablePath: process.env.NATIVE_CHROMIUM_PATH } : {}) });
    const stages = [], errors = [], originalEnrollment = enrollment.id;
    const route = o => '/orders/' + o.id, uri = o => ctx.origin() + '/lightspace/orders/' + o.id;
    const sha = x => createHash('sha256').update(x).digest('hex');
    const passed = name => { stages.push(name); pass(name); };
    async function pageFor(user, width = 390) {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true });
        await context.addInitScript(token => localStorage.setItem('accessToken', token), ctx.token(user));
        await context.route('**/*', r => new URL(r.request().url()).origin === ctx.origin() ? r.continue() : r.abort());
        const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message)); return page;
    }
    async function shot(page, name) {
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, 'No horizontal overflow');
        const small = await page.locator('main input, main textarea, main select, main p, main label, main dt, main dd, main button').evaluateAll(nodes => nodes.filter(n => Number.parseFloat(getComputedStyle(n).fontSize) < 16).map(n => n.textContent));
        assert.deepEqual(small, [], 'Essential text is at least 16px');
        await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
        await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
        await page.screenshot({ path: path.join(out, name), fullPage: true });
    }
    async function post(page, name, suffix, expected = 200, duplicate = false) {
        const result = page.waitForResponse(r => r.url().endsWith(suffix) && r.request().method() === 'POST');
        const button = page.getByRole('button', { name, exact: true });
        if (duplicate) await button.evaluate(b => { b.click(); b.click(); }); else await button.click();
        const res = await result; assert.equal(res.status(), expected, await res.text());
        await page.getByRole('button', { name: 'Refresh order', exact: true }).waitFor();
        await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Refresh order')?.disabled === false);
    }
    async function refresh(page) {
        await page.getByRole('button', { name: 'Refresh order', exact: true }).click();
        await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent === 'Refresh order')?.disabled === false);
    }
    async function savedQuote(customerId = enrollment.customer) {
        const q = await quotes.createQuote({ orgId: provider.org, customerId, customerName: 'Fictional Orchard Buyer', createdBy: provider.id,
            quoteNumber: 'FIRST-' + randomUUID(), status: 'draft', currency: 'JPY', subtotal: 100.25, discountTotal: 5.5, taxTotal: 2.25, feesTotal: 3.75, total: 100.75,
            lineItems: [{ name: 'Fictional precision sensor', sku: 'SENSOR-FIRST', quantity: 1, unitPrice: 100.25, costBasis: 1.5, lineDiscountTotal: 5.5, lineTaxTotal: 2.25, lineTotal: 94.75 }] });
        await quotes.updateQuoteStatus(provider.org, q.id, 'approved', provider.id); return q;
    }
    const values = region => region.evaluate(el => ({ sku: el.querySelector('[data-quote-sku]').textContent,
        values: Object.fromEntries([...el.querySelectorAll('dt')].map(t => [t.textContent, t.nextElementSibling.textContent])) }));
    try {
        const amountSource = fs.readFileSync(path.resolve(__dirname, '../../../src/services/nativeOrders.ts'), 'utf8').replace("import { getApiBaseUrl } from '../utils/env';", '');
        const exports = {};
        require('node:vm').runInNewContext(require('typescript').transpileModule(amountSource, { compilerOptions: { module: 1 } }).outputText, { exports });
        assert.equal(exports.nativeAmount('123450000000000000001', 18), '123.450000000000000001');
        assert.equal(exports.nativeAmount('1', 255), '0.' + '0'.repeat(254) + '1');
        assert.equal(exports.nativeAmount('0', 0), '0');
        assert.throws(() => exports.nativeAmount('1.1', 18));
        // A separate fictional zero-fee enrollment. Do not mutate the baseline enrollment or its orders.
        enrollment.id = randomUUID();
        await db.query(`INSERT INTO native_payments.enrollments SELECT $1,seller_org_id,buyer_org_id,provider_user_id,buyer_user_id,customer_id,environment,operator_id,operator_account_id,seller_id,seller_recipient,refund_recipient,NULL,offer_reference,approval_reference,active FROM native_payments.enrollments WHERE id=$2`, [enrollment.id, originalEnrollment]);
        for (const user of [peer, intruder]) assert.deepEqual((await api(user, '/workspace')).enrollments, []);
        const workspace = await api(buyer, '/workspace');
        assert.ok(workspace.enrollments.some(e => e.id === enrollment.id && e.viewerRole === 'buyer'));
        assert.ok(!/seller_recipient|operator_account|approval_reference|costBasis|email/.test(JSON.stringify(workspace)));
        passed('Read-only workspace restricts discovery to assigned participants and excludes internal enrollment fields');
        const otherCustomer = randomUUID();
        await db.query('INSERT INTO customers(id,org_id,name) VALUES($1,$2,$3)', [otherCustomer, provider.org, 'Different private customer']);
        const otherQuote = await savedQuote(otherCustomer);
        for (const width of [1440, 390]) {
            const q = await savedQuote(), bp = await pageFor(buyer, width), pp = await pageFor(provider, width);
            await bp.goto(ctx.origin() + '/lightspace/orders');
            await bp.getByLabel('Enrolled customer', { exact: true }).selectOption(enrollment.id);
            const brief = `Fictional ${width}px sensor quote: preserve the saved SKU, discount, tax, fees and fractional JPY values.`;
            await bp.getByLabel('Private project brief', { exact: true }).fill(brief);
            await shot(bp, `first-brief-${width}.png`);
            const created = bp.waitForResponse(r => r.url().endsWith('/lightspace-native/orders') && r.request().method() === 'POST');
            await bp.getByRole('button', { name: 'Save private brief', exact: true }).evaluate(b => { b.click(); b.click(); });
            const o = await (await created).json();
            await bp.getByRole('heading', { name: 'Your brief is saved', exact: true }).waitFor();
            assert.equal((await db.query('SELECT count(*) FROM native_payments.orders WHERE brief=$1', [brief])).rows[0].count, '1');
            const privateBeforeIssue = await api(provider, route(o) + '/issue-quotes');
            assert.ok(privateBeforeIssue.quotes.some(x => x.quoteId === q.id));
            assert.ok(!privateBeforeIssue.quotes.some(x => x.quoteId === otherQuote.id));
            assert.ok(!/costBasis|cost_basis|customerEmail/.test(JSON.stringify(privateBeforeIssue)));
            await api(buyer, route(o) + '/issue-quotes', undefined, 403);
            await pp.goto(uri(o));
            await pp.getByLabel('Approved original quote', { exact: true }).selectOption(q.id);
            await pp.getByRole('checkbox').check(); await refresh(pp);
            assert.equal(await pp.getByRole('checkbox').isChecked(), false);
            await pp.getByRole('checkbox').check(); await shot(pp, `first-provider-${width}.png`);
            await post(pp, 'Send scope for review', '/issue', 200, true);
            await refresh(bp); await bp.getByRole('heading', { name: 'Review the proposed scope', exact: true }).waitFor();
            const before = await values(bp.getByRole('region', { name: 'Proposed original quote', exact: true }));
            assert.equal(before.sku, 'SENSOR-FIRST');
            assert.deepEqual(before.values, { Quantity: '1', 'Unit price': '¥100.25', 'Line discount': '¥5.50', 'Line total': '¥94.75', Subtotal: '¥100.25', Discount: '-¥5.50', Tax: '¥2.25', Fees: '¥3.75', 'Catalog quote total': '¥100.75' });
            assert.equal(await bp.getByRole('checkbox').isChecked(), false);
            assert.ok(await bp.getByRole('button', { name: 'Accept original scope', exact: true }).isDisabled());
            await shot(bp, `first-scope-${width}.png`);
            await bp.getByRole('checkbox').check(); await post(bp, 'Accept original scope', '/accept-scope', 200, true);
            assert.equal((await api(buyer, route(o))).terms, null);
            await post(bp, 'Review fictional token terms', '/terms', 200, true);
            const terms = (await api(buyer, route(o))).terms, region = bp.getByRole('region', { name: 'Exact native terms', exact: true });
            for (const literal of [terms.asset.networkId, terms.asset.assetId, terms.payerReference, terms.collectionRecipient, terms.sellerRecipient, terms.buyerTotalAtomic, '123.450000000000000001', terms.operatorId]) assert.ok((await region.innerText()).includes(literal), literal);
            assert.equal(terms.platformFeeAtomic, '0'); assert.equal(terms.platformRecipient, null);
            assert.equal(await bp.getByRole('checkbox').isChecked(), false);
            assert.ok(await bp.getByRole('button', { name: 'Accept fictional token terms', exact: true }).isDisabled());
            await shot(bp, `first-terms-${width}.png`);
            await bp.getByRole('checkbox').check(); await refresh(bp); assert.equal(await bp.getByRole('checkbox').isChecked(), false);
            await bp.getByRole('checkbox').check(); await post(bp, 'Accept fictional token terms', '/accept-terms', 200, true);
            await post(bp, 'Check payment status', '/reconcile');
            assert.equal((await api(buyer, route(o))).paymentState, 'pending');
            await refresh(pp); assert.ok(await pp.getByRole('button', { name: 'Deliver original quote', exact: true }).isDisabled());
            await shot(bp, `first-pending-${width}.png`);
            // External fixture operator observation, never a browser success flag or real transaction.
            await confirm(o); await post(bp, 'Check payment status', '/reconcile'); await refresh(pp);
            await post(pp, 'Deliver original quote', '/deliver', 200, true); await refresh(bp);
            await bp.getByRole('heading', { name: 'Your quote is delivered', exact: true }).waitFor();
            const download = bp.waitForEvent('download'); await bp.getByRole('button', { name: 'Download original quote', exact: true }).click();
            const file = path.join(out, `first-original-${width}.html`); await (await download).saveAs(file);
            const record = (await db.query('SELECT * FROM native_payments.orders WHERE id=$1', [o.id])).rows[0];
            assert.equal(sha(fs.readFileSync(file)), record.artifact_hash);
            const artifact = await browser.newPage(); await artifact.route('**/*', r => r.abort()); await artifact.setContent(fs.readFileSync(file, 'utf8'));
            const delivered = await artifact.evaluate(() => ({ sku: document.querySelector('.sku').textContent,
                values: { ...Object.fromEntries([...document.querySelectorAll('[data-label]')].map(el => [el.dataset.label, el.textContent])),
                    ...Object.fromEntries([...document.querySelectorAll('.totals dt')].map(el => [el.textContent === 'Total' ? 'Catalog quote total' : el.textContent, el.nextElementSibling.textContent])) } }));
            assert.deepEqual(delivered, before); await artifact.close();
            assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1', [o.id])).rows[0].count, '1');
            assert.equal((await db.query("SELECT count(*) FROM native_fixture.intents WHERE terms->'binding'->>'orderId'=$1", [o.id])).rows[0].count, '1');
            await shot(bp, `first-delivered-${width}.png`);
            await bp.getByRole('link', { name: 'View included correction', exact: true }).click();
            await bp.getByRole('heading', { name: 'Your delivered quote', exact: true }).waitFor();
            passed(`Original first-order journey ${width}px: brief, provider selection, complete saved values, separate unchecked consents, exact token amounts, pending state, canonical delivery, byte-verified original download and correction link`);
            if (width === 390) {
                await ctx.restart(); await bp.goto(uri(o)); await bp.getByRole('heading', { name: 'Your quote is delivered', exact: true }).waitFor();
                assert.equal((await api(buyer, route(o))).termsHash, record.terms_hash);
                await api(provider, route(o) + '/deliver', { confirm: true });
                assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1', [o.id])).rows[0].count, '1');
                passed('Refresh, backend restart and repeated delivery retain one scope, intent and delivery');
                await api(buyer, route(o) + '/refund-request', { reason: 'other', confirm: true }); await refresh(bp);
                await bp.getByRole('heading', { name: 'Order on hold', exact: true }).waitFor();
                assert.ok(await bp.getByRole('button', { name: 'Download original quote', exact: true }).isDisabled()); await shot(bp, 'first-refund-hold-390.png');
                passed('Refund hold blocks original download after delivery');
            }
            await bp.context().close(); await pp.context().close();
        }
        const rebound = await makeOrder(false);
        await db.query('UPDATE native_payments.enrollments SET buyer_user_id=$2 WHERE id=$1', [enrollment.id, peer.id]);
        assert.equal((await api(peer, '/workspace')).orders.some(o => o.id === rebound.id), false);
        await api(peer, route(rebound), undefined, 409);
        await db.query('UPDATE native_payments.enrollments SET buyer_user_id=$2 WHERE id=$1', [enrollment.id, buyer.id]);
        passed('Reassigned enrollment cannot reveal an earlier buyer brief through workspace discovery');
        const stale = await makeOrder(false), sp = await pageFor(buyer);
        await sp.goto(uri(stale)); await sp.getByRole('checkbox').check();
        await db.query('UPDATE quote_line_items SET sku_snapshot=$2 WHERE quote_version_id=$1', [stale.q.currentVersionId, 'CHANGED-SINCE-REVIEW']);
        await post(sp, 'Accept original scope', '/accept-scope', 409);
        await sp.getByRole('heading', { name: 'Order on hold', exact: true }).waitFor();
        assert.equal(await sp.getByRole('checkbox').isChecked(), false);
        assert.ok(await sp.getByRole('button', { name: 'Accept original scope', exact: true }).isDisabled()); await shot(sp, 'first-stale-scope-390.png');
        passed('Scope changed during review rejects acceptance, clears consent and blocks further action');
        const expired = await makeOrder(false), ep = await pageFor(buyer);
        await db.query("UPDATE native_payments.orders SET quote_expires_at=now()-interval '1 second' WHERE id=$1", [expired.id]);
        await ep.goto(uri(expired)); await ep.getByText('This quote expired.', { exact: false }).waitFor();
        assert.ok(await ep.getByRole('button', { name: 'Accept original scope', exact: true }).isDisabled());
        await api(buyer, route(expired) + '/accept-scope', { scopeHash: expired.scopeHash, confirm: true }, 409);
        const timed = await makeOrder(false); await api(buyer, route(timed) + '/accept-scope', { scopeHash: timed.scopeHash, confirm: true });
        const issued = await api(buyer, route(timed) + '/terms', {}); issued.terms.issuedAt = new Date(Date.now() - 60000).toISOString(); issued.terms.expiresAt = new Date(Date.now() - 1000).toISOString();
        const digest = require('../../dist/nativePayments/contract').termsDigest(issued.terms);
        await db.query('UPDATE native_payments.orders SET terms=$2,terms_hash=$3 WHERE id=$1', [timed.id, issued.terms, digest]);
        await ep.goto(uri(timed)); await ep.getByText('Token terms expired.', { exact: false }).waitFor();
        assert.ok(await ep.getByRole('button', { name: 'Accept fictional token terms', exact: true }).isDisabled());
        await api(buyer, route(timed) + '/accept-terms', { termsHash: digest, confirm: true }, 409);
        passed('Expired scope and expired token terms visibly block consent and are rejected by the server');
        for (const user of [peer, intruder]) {
            const page = await pageFor(user); await page.goto(uri(timed));
            await page.getByRole('alert').filter({ hasText: 'This order is unavailable to your account.' }).waitFor();
            assert.equal(await page.getByRole('region', { name: 'Exact native terms', exact: true }).count(), 0);
            assert.equal(await page.getByRole('region', { name: 'Accepted original quote', exact: true }).count(), 0);
            await api(user, route(timed) + '/issue-quotes', undefined, 404);
        }
        passed('Other buyers and tenants cannot read private scope, terms, candidates or delivery');
        const adverse = await makeOrder(), ap = await pageFor(provider);
        await confirm(adverse); await api(buyer, route(adverse) + '/reconcile', {});
        await ap.goto(uri(adverse)); await ap.getByRole('button', { name: 'Deliver original quote', exact: true }).waitFor();
        assert.equal(await ap.getByRole('button', { name: 'Deliver original quote', exact: true }).isDisabled(), false);
        await patch(adverse, 'payment', { status: 'reversed', finality: 'reversed' });
        await post(ap, 'Deliver original quote', '/deliver', 409);
        await ap.getByRole('heading', { name: 'Order on hold', exact: true }).waitFor();
        assert.ok(await ap.getByRole('button', { name: 'Deliver original quote', exact: true }).isDisabled());
        assert.equal((await db.query("SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1 AND state='delivered'", [adverse.id])).rows[0].count, '0');
        await shot(ap, 'first-adverse-390.png'); passed('Adverse provider observation between display and release prevents delivery and persists a visible hold');
        const failed = await makeOrder(), fp = await pageFor(buyer);
        await db.query("UPDATE native_fixture.intents SET fault='read_failure' WHERE id=$1", ['fixture-intent:' + failed.id]);
        await fp.goto(uri(failed)); await post(fp, 'Check payment status', '/reconcile', 503);
        await fp.getByRole('alert').waitFor(); assert.equal(await fp.getByRole('button', { name: 'Download original quote', exact: true }).count(), 0);
        passed('Provider read failure shows an error without claiming payment or delivery success');
        await ctx.restart(true); const closed = await pageFor(buyer); await closed.goto(ctx.origin() + '/lightspace/orders');
        await closed.getByRole('heading', { name: 'Orders unavailable', exact: true }).waitFor();
        assert.equal(await closed.getByRole('button', { name: 'Save private brief', exact: true }).count(), 0);
        await shot(closed, 'first-real-terms-unavailable-390.png');
        passed('Default production provider visibly blocks orders and payment when real operator terms are unavailable');
        assert.deepEqual(errors, []);
        evidence.firstOrderBrowser = { passed: true, localFictionalOnly: true, originalApplication: true, mockedApiResponses: false, externalRequestsAllowed: false, realPayment: false, stages };
    } finally { enrollment.id = originalEnrollment; await browser.close(); }
};
