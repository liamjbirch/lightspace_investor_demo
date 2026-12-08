const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');
const { chromium } = require(process.env.NATIVE_PLAYWRIGHT_MODULE || 'playwright');

module.exports = async function browserAcceptance(ctx) {
    const { db, api, makeOrder, confirm, quotes, provider, buyer, peer, intruder, enrollment, pass, evidence, out } = ctx;
    const browser = await chromium.launch({ headless: true, ...(process.env.NATIVE_CHROMIUM_PATH ? { executablePath: process.env.NATIVE_CHROMIUM_PATH } : {}) });
    const route = o => '/orders/' + o.id, uri = o => ctx.origin() + '/lightspace/orders/' + o.id + '/correction';
    const stages = [], pageErrors = [];
    const sha = bytes => createHash('sha256').update(bytes).digest('hex');
    const passed = name => { stages.push(name); pass(name); };
    // Exercise the actual frontend formatting utility, including precision beyond SQL's current two-decimal scale.
    function checkSavedPrecision() {
    const displaySource = fs.readFileSync(path.resolve(__dirname, '../../../src/services/nativeQuoteDisplay.ts'), 'utf8');
    const displayExports = {};
    require('node:vm').runInNewContext(require('typescript').transpileModule(displaySource, { compilerOptions: { module: 1 } }).outputText, { exports: displayExports });
    assert.equal(displayExports.nativeQuoteMoney(100.001, 'USD'), '$100.001');
    assert.equal(displayExports.nativeQuoteMoney(100.004, 'USD'), '$100.004');
    assert.equal(displayExports.nativeQuoteMoney(100.25, 'JPY'), '¥100.25');
    assert.equal(displayExports.nativeQuoteMoney(-0, 'USD'), '$0.00');
    assert.equal(displayExports.nativeQuoteQuantity(0.00000000000001), '0.00000000000001');
    }
    async function capture(page, name) {
        await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await page.screenshot({ path: path.join(out, name), fullPage: true });
    }
    async function pageFor(user, width = 1440) {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true });
        await context.addInitScript(({ token }) => { localStorage.setItem('accessToken', token); }, { token: ctx.token(user) });
        await context.route('**/*', r => new URL(r.request().url()).origin === ctx.origin() ? r.continue() : r.abort());
        const page = await context.newPage(); page.on('pageerror', error => pageErrors.push(error.message));
        return page;
    }
    async function open(page, o) {
        await page.goto(uri(o));
        await page.getByRole('heading', { name: 'Your delivered quote', exact: true }).waitFor();
    }
    async function refresh(page) {
        const response = page.waitForResponse(r => /\/correction$/.test(r.url()) && r.request().method() === 'GET');
        await page.getByRole('button', { name: 'Refresh order', exact: true }).click();
        await response;
    }
    async function postClick(page, label, suffix, status = 200) {
        const response = page.waitForResponse(r => r.url().endsWith(suffix) && r.request().method() === 'POST');
        await page.getByRole('button', { name: label, exact: true }).click();
        assert.equal((await response).status(), status);
    }
    async function quote(name = 'Fictional Corrected Sensor', customerId = enrollment.customer) {
        const q = await quotes.createQuote({ orgId: provider.org, customerId, customerName: 'Fictional Orchard Buyer', createdBy: provider.id,
            quoteNumber: 'UI-CORRECTION-' + randomUUID(), status: 'draft', currency: 'USD', subtotal: 299.5, discountTotal: 0, taxTotal: 0, feesTotal: 0, total: 299.5,
            lineItems: [{ name: 'Fictional Irrigation Kit', quantity: 2, unitPrice: 125, costBasis: 30, lineDiscountTotal: 0, lineTaxTotal: 0, lineTotal: 250 },
                { name, quantity: 1, unitPrice: 49.5, costBasis: 10, lineDiscountTotal: 0, lineTaxTotal: 0, lineTotal: 49.5 }] });
        await quotes.updateQuoteStatus(provider.org, q.id, 'approved', provider.id);
        return q;
    }
    async function deliveredOrder() {
        const o = await makeOrder(); await confirm(o); await api(provider, route(o) + '/deliver', { confirm: true }); return o;
    }
    async function request(page, o) {
        await page.getByLabel('What needs correcting?', { exact: true }).fill('Correct the original sensor quantity within the approved scope.');
        await postClick(page, 'Request included correction', '/correction-request');
        await page.getByRole('heading', { name: 'Correction requested', exact: true }).waitFor();
    }
    try {
        checkSavedPrecision();
        for (const width of [1440, 390]) {
            const o = await deliveredOrder(), q = await quote();
            const original = (await db.query('SELECT quote_id,version_id,scope_hash,terms_hash,intent_id,artifact_hash FROM native_payments.orders WHERE id=$1', [o.id])).rows;
            const bp = await pageFor(buyer, width), pp = await pageFor(provider, width);
            await open(bp, o); await request(bp, o);
            await bp.reload(); await bp.getByRole('heading', { name: 'Correction requested', exact: true }).waitFor();
            assert.equal(await bp.getByRole('button', { name: 'Request included correction' }).count(), 0);
            await pp.goto(uri(o));
            await pp.getByLabel('Approved quote for this customer', { exact: true }).selectOption(q.id);
            await pp.getByRole('checkbox').check();
            await refresh(pp);
            await pp.waitForFunction(() => document.querySelector('input[type="checkbox"]')?.checked === false);
            assert.ok(await pp.getByRole('button', { name: 'Send correction for review', exact: true }).isDisabled());
            await pp.getByRole('checkbox').check();
            assert.equal(await pp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
            await capture(pp, `provider-correction-${width}.png`);
            await postClick(pp, 'Send correction for review', '/correction-proposal');
            await refresh(bp); await bp.getByRole('heading', { name: 'Review your correction', exact: true }).waitFor();
            assert.equal(await bp.getByRole('region', { name: 'Original accepted quote' }).count(), 1);
            assert.equal(await bp.getByRole('region', { name: 'Proposed correction' }).count(), 1);
            assert.ok(await bp.getByRole('button', { name: 'Accept this correction', exact: true }).isDisabled());
            await capture(bp, `correction-review-${width}.png`);
            assert.equal(await bp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
            await bp.getByRole('checkbox').check();
            await postClick(bp, 'Accept this correction', '/accept-correction');
            await bp.getByRole('heading', { name: 'Correction accepted', exact: true }).waitFor();
            await refresh(pp); await pp.getByRole('button', { name: 'Deliver corrected quote', exact: true }).waitFor();
            await postClick(pp, 'Deliver corrected quote', '/deliver-correction');
            await refresh(bp); await bp.getByRole('heading', { name: 'Your corrected quote is ready', exact: true }).waitFor();
            const download = bp.waitForEvent('download');
            await bp.getByRole('button', { name: 'Download corrected quote', exact: true }).click();
            const file = await download, output = path.join(out, `browser-corrected-${width}.html`);
            await file.saveAs(output);
            const amendment = (await api(buyer, route(o) + '/correction')).correction;
            assert.equal(sha(fs.readFileSync(output)), amendment.artifactHash);
            assert.deepEqual((await db.query('SELECT quote_id,version_id,scope_hash,terms_hash,intent_id,artifact_hash FROM native_payments.orders WHERE id=$1', [o.id])).rows, original);
            assert.equal((await db.query("SELECT count(*) FROM native_fixture.intents WHERE terms->'binding'->>'orderId'=$1", [o.id])).rows[0].count, '1');
            await bp.getByRole('button', { name: 'Download corrected quote', exact: true }).waitFor({ state: 'visible' });
            await bp.getByRole('region', { name: 'Delivered correction', exact: true }).waitFor();
            await capture(bp, `correction-delivered-${width}.png`);
            passed(`Original app correction journey at ${width}px: request, provider selection, comparison, explicit acceptance, delivery, verified download and original payment preserved`);
            if (width === 390) {
                await ctx.restart(); await bp.goto(uri(o));
                await bp.getByRole('heading', { name: 'Your corrected quote is ready', exact: true }).waitFor();
                assert.equal((await api(buyer, route(o) + '/correction')).correction.artifactHash, amendment.artifactHash);
                passed('Original app reload and backend restart retain the accepted delivered correction');
                await api(buyer, route(o) + '/refund-request', { reason: 'other', confirm: true });
                await refresh(bp); await bp.getByRole('heading', { name: 'Order on hold', exact: true }).waitFor();
                assert.ok(await bp.getByRole('button', { name: 'Download corrected quote', exact: true }).isDisabled());
                assert.ok(await bp.getByRole('button', { name: 'Download original quote', exact: true }).isDisabled());
                await capture(bp, 'correction-refund-hold-390.png');
                passed('Original app refund hold disables both downloads after delivery');
            }
        }
        const expired = await deliveredOrder();
        await db.query("UPDATE native_payments.delivery_jobs SET delivered_at=now()-interval '8 days' WHERE order_id=$1", [expired.id]);
        const ep = await pageFor(buyer, 390); await open(ep, expired);
        await ep.getByText('The seven-day correction request window has ended.', { exact: false }).waitFor();
        assert.equal(await ep.getByRole('button', { name: 'Request included correction' }).count(), 0);
        passed('Original app expired correction window offers original retrieval without another request');
        for (const user of [peer, intruder]) {
            const page = await pageFor(user); await page.goto(uri(expired));
            await page.getByRole('alert').filter({ hasText: 'This order is unavailable to your account.' }).waitFor();
            assert.equal(await page.getByRole('region', { name: 'Original accepted quote' }).count(), 0);
            await api(user, route(expired) + '/correction-quotes', undefined, 404);
        }
        await api(buyer, route(expired) + '/correction-quotes', undefined, 403);
        passed('Original app rejects other buyers and organizations without rendering private quotes');

        const stale = await deliveredOrder(), first = await quote('Fictional first amendment'), second = await quote('Fictional revised amendment');
        const sp = await pageFor(buyer); await open(sp, stale); await request(sp, stale);
        const otherCustomer = randomUUID();
        await db.query('INSERT INTO customers(id,org_id,name) VALUES($1,$2,$3)', [otherCustomer, provider.org, 'Different Fictional Customer']);
        const wrongCustomer = await quote('Other customer private line', otherCustomer);
        const available = await api(provider, route(stale) + '/correction-quotes');
        assert.ok(available.quotes.some(q => q.quoteId === first.id));
        assert.ok(!available.quotes.some(q => q.quoteId === wrongCustomer.id || q.quoteId === stale.q.id));
        assert.ok(!/costBasis|cost_basis|customerEmail|private line/.test(JSON.stringify(available)));
        await api(provider, route(stale) + '/correction-proposal', { quoteId: first.id, versionId: first.currentVersionId, withinOriginalScope: true });
        await refresh(sp); await sp.getByRole('heading', { name: 'Review your correction', exact: true }).waitFor();
        await sp.getByRole('checkbox').check();
        await api(provider, route(stale) + '/correction-proposal', { quoteId: second.id, versionId: second.currentVersionId, withinOriginalScope: true });
        await postClick(sp, 'Accept this correction', '/accept-correction', 409);
        await sp.getByRole('alert').filter({ hasText: 'Stale correction acceptance' }).waitFor();
        await sp.getByText('Fictional revised amendment', { exact: true }).waitFor();
        assert.ok(await sp.getByRole('button', { name: 'Accept this correction', exact: true }).isDisabled());
        assert.equal((await api(buyer, route(stale) + '/correction')).correction.acceptedAt, null);
        passed('Original app stale amendment fails closed, reloads current proposal and requires fresh consent');
        const precise = await makeOrder(false);
        async function preciseQuote(sku, taxTotal, feesTotal) {
            const q = await quotes.createQuote({ orgId: provider.org, customerId: enrollment.customer, customerName: 'Fictional Orchard Buyer', createdBy: provider.id,
                quoteNumber: 'PRECISE-' + randomUUID(), status: 'draft', currency: 'JPY', subtotal: 100.25, discountTotal: 5.5, taxTotal, feesTotal, total: 100.75,
                lineItems: [{ name: 'Fictional precision sensor', sku, quantity: 1, unitPrice: 100.25, costBasis: 10, lineDiscountTotal: 5.5, lineTaxTotal: taxTotal, lineTotal: 94.75 }] });
            await quotes.updateQuoteStatus(provider.org, q.id, 'approved', provider.id);
            return q;
        }
        const originalPrecise = await preciseQuote('SENSOR-A', 2.25, 3.75), correctedPrecise = await preciseQuote('SENSOR-B', 3.75, 2.25);
        const issued = await api(provider, route(precise) + '/issue', { quoteId: originalPrecise.id, versionId: originalPrecise.currentVersionId, expiresAt: new Date(Date.now() + 3600000).toISOString() });
        await api(buyer, route(precise) + '/accept-scope', { scopeHash: issued.scopeHash, confirm: true });
        const terms = await api(buyer, route(precise) + '/terms', {});
        await api(buyer, route(precise) + '/accept-terms', { termsHash: terms.termsHash, confirm: true });
        await confirm(precise); await api(provider, route(precise) + '/deliver', { confirm: true });
        const fp = await pageFor(buyer, 390); await open(fp, precise);
        await fp.getByLabel('What needs correcting?', { exact: true }).fill('Correct the sensor SKU and allocation between tax and fees within the original scope.');
        await postClick(fp, 'Request included correction', '/correction-request');
        await fp.getByRole('heading', { name: 'Correction requested', exact: true }).waitFor();
        await api(provider, route(precise) + '/correction-proposal', { quoteId: correctedPrecise.id, versionId: correctedPrecise.currentVersionId, withinOriginalScope: true });
        await refresh(fp); await fp.getByRole('heading', { name: 'Review your correction', exact: true }).waitFor();
        const originalRegion = fp.getByRole('region', { name: 'Original accepted quote', exact: true }), correctedRegion = fp.getByRole('region', { name: 'Proposed correction', exact: true });
        async function visibleValues(region) {
            return region.evaluate(el => ({ sku: el.querySelector('[data-quote-sku]').textContent,
                values: Object.fromEntries([...el.querySelectorAll('dt')].map(term => [term.textContent, term.nextElementSibling.textContent])) }));
        }
        const originalValues = await visibleValues(originalRegion), correctedValues = await visibleValues(correctedRegion);
        assert.equal(originalValues.sku, 'SENSOR-A'); assert.equal(correctedValues.sku, 'SENSOR-B');
        assert.equal(originalValues.values.Tax, '¥2.25'); assert.equal(correctedValues.values.Tax, '¥3.75');
        assert.equal(originalValues.values.Fees, '¥3.75'); assert.equal(correctedValues.values.Fees, '¥2.25');
        assert.deepEqual(correctedValues.values, { Quantity: '1', 'Unit price': '¥100.25', 'Line discount': '¥5.50', 'Line total': '¥94.75', Subtotal: '¥100.25', Discount: '-¥5.50', Tax: '¥3.75', Fees: '¥2.25', 'Catalog quote total': '¥100.75' });
        assert.equal(await fp.getByRole('checkbox').isChecked(), false);
        assert.ok(await fp.getByRole('button', { name: 'Accept this correction', exact: true }).isDisabled());
        assert.equal(await fp.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        await capture(fp, 'correction-complete-values-390.png');
        await fp.setViewportSize({ width: 1440, height: 1000 });
        await capture(fp, 'correction-complete-values-1440.png');
        await fp.getByRole('checkbox').check();
        await postClick(fp, 'Accept this correction', '/accept-correction');
        await api(provider, route(precise) + '/deliver-correction', { confirm: true });
        await refresh(fp); await fp.getByRole('button', { name: 'Download corrected quote', exact: true }).waitFor();
        const download = fp.waitForEvent('download'); await fp.getByRole('button', { name: 'Download corrected quote', exact: true }).click();
        const artifactPath = path.join(out, 'browser-precise-correction.html'); await (await download).saveAs(artifactPath);
        const artifactPage = await browser.newPage(); await artifactPage.route('**/*', r => r.abort());
        await artifactPage.setContent(fs.readFileSync(artifactPath, 'utf8'));
        const artifactValues = await artifactPage.evaluate(() => ({ sku: document.querySelector('.sku').textContent,
            values: { ...Object.fromEntries([...document.querySelectorAll('[data-label]')].map(el => [el.dataset.label, el.textContent])),
                ...Object.fromEntries([...document.querySelectorAll('.totals dt')].map(el => [el.textContent === 'Total' ? 'Catalog quote total' : el.textContent, el.nextElementSibling.textContent])) } }));
        assert.deepEqual(artifactValues, correctedValues);
        await artifactPage.close();
        assert.equal((await api(buyer, route(precise))).termsHash, terms.termsHash);
        passed('Buyer sees complete saved SKU, line discount, subtotal, tax, fees and decimal precision before consent, matching delivered artifact');
        assert.deepEqual(pageErrors, []);
        evidence.browser = { passed: true, fixture: true, productionDeployed: false, realProvider: false,
            originalApplication: true, mockedApiResponses: false, externalRequestsAllowed: false, stages };
    } finally { await browser.close(); }
};
