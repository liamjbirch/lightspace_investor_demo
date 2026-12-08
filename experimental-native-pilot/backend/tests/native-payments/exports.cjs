const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const { randomUUID, createHash } = require('node:crypto'), { execFileSync } = require('node:child_process');
const { chromium } = require(process.env.NATIVE_PLAYWRIGHT_MODULE || 'playwright');
module.exports = async function exportAcceptance(ctx) {
    const { db, api, makeOrder, confirm, patch, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence } = ctx;
    await ctx.restart();
    const browser = await chromium.launch({ headless: true, ...(process.env.NATIVE_CHROMIUM_PATH ? { executablePath: process.env.NATIVE_CHROMIUM_PATH } : {}) });
    const stages = [], errors = [], samples = [], sha = bytes => createHash('sha256').update(bytes).digest('hex');
    const route = o => '/orders/' + o.id, suffix = (corrected, format) => `/${corrected ? 'correction-copy' : 'customer-copy'}/${format}`;
    const passed = name => { stages.push(name); pass(name); };
    async function response(user, o, corrected, format, expected = 200) {
        const res = await fetch(ctx.origin() + '/api/native' + route(o) + suffix(corrected, format), { headers: { Authorization: 'Bearer ' + ctx.token(user) } });
        assert.equal(res.status, expected, res.status === expected ? undefined : await res.clone().text());
        if (expected === 200) {
            assert.match(res.headers.get('content-type'), new RegExp(format === 'pdf' ? '^application/pdf' : format === 'csv' ? '^text/csv' : '^application/json'));
            assert.match(res.headers.get('content-disposition'), /attachment; filename=/);
            assert.equal(res.headers.get('cache-control'), 'no-store'); assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
        } else assert.match(res.headers.get('content-type'), /application\/json/);
        return res;
    }
    async function pageFor(user, o, corrected, width = 390) {
        const context = await browser.newContext({ viewport: { width, height: 1000 }, acceptDownloads: true });
        await context.addInitScript(t => localStorage.setItem('accessToken', t), ctx.token(user));
        await context.route('**/*', r => new URL(r.request().url()).origin === ctx.origin() ? r.continue() : r.abort());
        const page = await context.newPage(); page.on('pageerror', e => errors.push(e.message));
        await page.goto(ctx.origin() + '/lightspace/orders/' + o.id + (corrected ? '/correction' : ''));
        await page.getByRole('button', { name: 'Refresh order', exact: true }).waitFor();
        await page.waitForFunction(() => [...document.querySelectorAll('button')].find(b => b.textContent.trim() === 'Refresh order')?.disabled === false);
        return page;
    }
    async function immutable(o) {
        const r = (await db.query('SELECT quote_id,version_id,snapshot,scope_hash,artifact_html,artifact_hash,terms,terms_hash,intent_id,scope_accepted_at,terms_accepted_at FROM native_payments.orders WHERE id=$1', [o.id])).rows[0];
        const a = (await db.query('SELECT id,quote_id,version_id,snapshot,scope_hash,artifact_html,artifact_hash,accepted_at,delivered_at FROM native_payments.corrections WHERE order_id=$1', [o.id])).rows;
        const ids = [r.quote_id, ...a.map(x => x.quote_id)];
        const originals = (await db.query('SELECT to_jsonb(q) AS q,to_jsonb(v) AS v FROM quotes q JOIN quote_versions v ON v.quote_id=q.id WHERE q.id=ANY($1::uuid[]) ORDER BY q.id,v.id', [ids])).rows;
        const lines = (await db.query('SELECT to_jsonb(l) FROM quote_line_items l JOIN quote_versions v ON v.id=l.quote_version_id WHERE v.quote_id=ANY($1::uuid[]) ORDER BY l.id', [ids])).rows;
        return sha(JSON.stringify({ r, a, originals, lines }));
    }
    async function quote(long = false, correction = false) {
        const names = long ? Array.from({ length: 10 }, (_, i) => `${i + 1}. ${correction ? 'Corrected' : 'Original'} orchard sensor, "Érable". 温度センサー. ${'A long customer description with installation constraints, field rows and clearances. '.repeat(2)}`.slice(0, 250)) : [correction ? 'Corrected Érable 温度 sensor, "approved"\nSecond customer line' : 'Original Érable 温度 sensor, "approved"\nSecond customer line'];
        const q = await quotes.createQuote({ orgId: provider.org, customerId: enrollment.customer, customerName: 'Fictional customer', createdBy: provider.id,
            quoteNumber: 'EXPORT-' + randomUUID(), status: 'draft', currency: 'JPY', subtotal: 100.25 * names.length, discountTotal: 5.5 * names.length, taxTotal: 2.25, feesTotal: 3.75, total: 94.75 * names.length + 6,
            lineItems: names.map((name, index) => ({ name, sku: index === 0 ? '=HYPERLINK("https://example.invalid","text")' : ['+SUM(1,2)', '-formula', '@formula', '\t=1', '\r=1', '00123', "'already quoted", 'SKU,"comma"\nnewline', '温度-10'][index - 1], quantity: 1, unitPrice: 100.25, costBasis: 987654.32, lineDiscountTotal: 5.5, lineTaxTotal: 0, lineTotal: 94.75 })) });
        await quotes.updateQuoteStatus(provider.org, q.id, 'approved', provider.id);
        await db.query("UPDATE quote_versions SET ruleset_snapshot=$2 WHERE id=$1", [q.currentVersionId, { internalOnly: 'NEVER_EXPORT_MARGIN_PROMPT' }]);
        return q;
    }
    async function order(long = false) {
        const q = await quote(long);
        const o = await api(buyer, '/orders', { enrollmentId: enrollment.id, requestKey: randomUUID(), brief: long ? 'Fictional approved ten-line scope.\n' + 'Use the customer-approved field plan, quantities and existing equipment only. '.repeat(35) : 'Fictional scope: preserve café, 温度, commas, "quotes" and\nnewlines in customer files.' });
        const issued = await api(provider, route(o) + '/issue', { quoteId: q.id, versionId: q.currentVersionId, expiresAt: new Date(Date.now() + 3600000).toISOString() });
        await api(buyer, route(o) + '/accept-scope', { scopeHash: issued.scopeHash, confirm: true });
        const t = await api(buyer, route(o) + '/terms', {}); await api(buyer, route(o) + '/accept-terms', { termsHash: t.termsHash, confirm: true });
        await confirm(o); await api(provider, route(o) + '/deliver', { confirm: true }); return { ...o, q };
    }
    async function corrected(o, long = false) {
        await api(buyer, route(o) + '/correction-request', { requestKey: randomUUID(), request: 'Fictional included correction: retain exact currency, values and Unicode names.', confirm: true });
        const q = await quote(long, true);
        const p = await api(provider, route(o) + '/correction-proposal', { quoteId: q.id, versionId: q.currentVersionId, withinOriginalScope: true });
        await api(buyer, route(o) + '/accept-correction', { scopeHash: p.scopeHash, confirm: true });
        await api(provider, route(o) + '/deliver-correction', { confirm: true }); return q;
    }
    function parseCSV(csv) {
        // Independent character-state parser, including embedded CR/LF and doubled quotes.
        const rows = [], fields = []; let value = '', quoted = false;
        csv = csv.replace(/^\ufeff/, '');
        for (let i = 0; i < csv.length; i++) {
            const c = csv[i];
            if (c === '"') { if (quoted && csv[i + 1] === '"') { value += '"'; i++; } else quoted = !quoted; }
            else if (!quoted && c === ',') { fields.push(value); value = ''; }
            else if (!quoted && c === '\r' && csv[i + 1] === '\n') { fields.push(value); rows.push([...fields]); fields.length = 0; value = ''; i++; }
            else value += c;
        }
        assert.equal(quoted, false); assert.equal(value, ''); return rows;
    }
    async function verifyData(o, correction, data, csv) {
        const record = await api(buyer, route(o)), amendment = correction ? (await api(buyer, route(o) + '/correction')).correction : null;
        const snapshot = amendment ? amendment.scope.correctedQuote : record.scope, copy = snapshot.customerCopy;
        assert.equal(data.quoteId, snapshot.quoteId); assert.equal(data.versionId, snapshot.versionId); assert.equal(data.revision, snapshot.revision);
        assert.equal(data.scopeHash, amendment?.scopeHash || record.scopeHash); assert.equal(data.originalScopeHash, record.scopeHash);
        assert.equal(data.quoteNumber, copy.quoteNumber); assert.equal(data.customerName, copy.customerName); assert.equal(data.currency, copy.currency);
        assert.equal(data.brief, record.brief); assert.equal(data.correctionRequest, amendment?.request || null);
        for (const key of ['subtotal', 'discountTotal', 'taxTotal', 'feesTotal', 'total']) assert.equal(data.summary[key], String(copy[key]));
        assert.deepEqual(data.lines, copy.items.map((i, n) => ({ lineNumber: n + 1, productName: i.productName, productSku: i.productSku, quantity: String(i.quantity), unitPrice: String(i.unitPrice), discount: String(i.discount), total: String(i.total) })));
        const [header, ...rows] = parseCSV(csv); assert.equal(rows.length, data.lines.length);
        const { lines, summary, ...identity } = data;
        rows.forEach((row, i) => {
            assert.equal(row.length, header.length); row.forEach(cell => assert.ok(cell.startsWith("'"), 'Every CSV data cell is protected text'));
            const decoded = Object.fromEntries(header.map((k, n) => [k, row[n].slice(1)]));
            const expected = { ...identity, ...Object.fromEntries(Object.entries(summary).map(([k, v]) => ['quote_' + k, v])), ...lines[i] };
            assert.deepEqual(decoded, Object.fromEntries(Object.entries(expected).map(([k, v]) => [k, v === null ? '' : String(v)])));
        });
        assert.ok(!/NEVER_EXPORT_MARGIN_PROMPT|private-export-contact|987,?654\.32|costBasis|marginPercent|customerEmail|ruleset_snapshot/.test(JSON.stringify(data) + csv));
        return data;
    }
    function pdfRead(file, data) {
        const bytes = fs.readFileSync(file); assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
        const info = execFileSync('pdfinfo', [file], { encoding: 'utf8' }); const pages = Number(info.match(/^Pages:\s+(\d+)/m)[1]); assert.ok(pages >= 2);
        const text = execFileSync(process.env.NATIVE_PDF_PYTHON || 'python3', ['-c', "from pypdf import PdfReader; import sys; print('\\n'.join(p.extract_text() for p in PdfReader(sys.argv[1]).pages))", file], { encoding: 'utf8' }), compact = text.replace(/DocuScout \| Delivered (?:original quote|correction) \| Revision \d+/g, '').replace(/Page \d+ of \d+/g, '').replace(/\s/g, '');
        for (let n = 1; n <= pages; n++) assert.ok(text.includes(`Page ${n} of ${pages}`));
        assert.ok(!/NEVER_EXPORT_MARGIN_PROMPT|private-export-contact|987,?654\.32/.test(text));
        for (const v of [data.quoteNumber, data.customerName, data.quoteId, data.versionId, data.scopeHash, data.originalScopeHash, data.currency]) assert.ok(compact.includes(v.replace(/\s/g, '')), 'PDF contains ' + v);
        for (const line of data.lines) { assert.ok(compact.includes(line.productName.replace(/\s/g, '')), 'PDF name and Unicode'); assert.ok(compact.includes(line.productSku.replace(/\s/g, '')), 'PDF SKU'); }
        assert.ok(text.includes('100.25') && text.includes('5.50') && text.includes('94.75') && text.includes('2.25') && text.includes('3.75'));
        assert.ok(compact.includes(data.brief.replace(/\s/g, ''))); if (data.correctionRequest) assert.ok(compact.includes(data.correctionRequest.replace(/\s/g, '')));
        fs.writeFileSync(file.replace(/\.pdf$/, '.txt'), text);
        execFileSync('pdftoppm', ['-scale-to', '1400', '-png', file, file.replace(/\.pdf$/, '-page')]);
        samples.push({ file: path.basename(file), pages, sha256: sha(bytes), dataSha256: sha(JSON.stringify(data)) });
    }
    async function captureExports(o, correction, width, label) {
        const page = await pageFor(buyer, o, correction, width), word = correction ? 'corrected' : 'original';
        const data = await (await response(buyer, o, correction, 'json')).json();
        const csv = await (await response(buyer, o, correction, 'csv')).text(); await verifyData(o, correction, data, csv);
        fs.writeFileSync(path.join(out, `${label}.json`), JSON.stringify(data, null, 2)); fs.writeFileSync(path.join(out, `${label}.csv`), csv);
        for (const format of ['pdf', 'csv', 'json']) {
            const download = page.waitForEvent('download').catch(e => ({ testError: e.message })), res = page.waitForResponse(r => r.url().endsWith(suffix(correction, format))).catch(e => ({ testError: e.message }));
            console.log('EXPORT', label, format);
            await page.getByRole('button', { name: `Download ${word} ${format.toUpperCase()}`, exact: true }).click();
            const result = await res; if (result.testError) { await page.screenshot({ path: path.join(out, 'failed-download.png'), fullPage: true }); throw Error(result.testError + '\n' + await page.locator('main').last().innerText()); } assert.equal(result.status(), 200); assert.match(result.headers()['content-type'], new RegExp(format === 'pdf' ? '^application/pdf' : format === 'csv' ? '^text/csv' : '^application/json'));
            const file = path.join(out, `${label}.${format}`); const received = await download; if (received.testError) { await page.screenshot({ path: path.join(out, 'failed-download.png'), fullPage: true }); throw Error(received.testError + '\n' + await page.locator('main').last().innerText()); } await received.saveAs(file);
            if (format === 'pdf') pdfRead(file, data);
            else if (format === 'json') assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), data);
            else await verifyData(o, correction, data, fs.readFileSync(file, 'utf8'));
        }
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
        const region = page.getByRole('region', { name: word + ' delivery exports', exact: true }); await region.scrollIntoViewIfNeeded();
        await page.screenshot({ path: path.join(out, `${label}-screen.png`), fullPage: true });
        await page.context().close(); return data;
    }
    async function denies(o, corrected, status = 409, user = buyer) { for (const format of ['pdf', 'csv', 'json']) await response(user, o, corrected, format, status); }
    try {
        await db.query('UPDATE customers SET primary_email=$2 WHERE id=$1', [enrollment.customer, 'private-export-contact@example.invalid']);
        for (const width of [1440, 390]) {
            const o = await order(); await corrected(o); const before = await immutable(o);
            await captureExports(o, false, width, `original-${width}`); await captureExports(o, true, width, `corrected-${width}`);
            assert.equal(await immutable(o), before);
            for (const user of [peer, intruder]) { await denies(o, false, 404, user); await denies(o, true, 404, user); const p = await pageFor(user, o, false, width); await p.getByRole('alert').waitFor(); assert.equal(await p.getByRole('button', { name: /Download .* (PDF|CSV|JSON)$/ }).count(), 0); await p.context().close(); }
            await denies(o, false, 403, provider); await denies(o, true, 403, provider);
            assert.equal((await db.query("SELECT count(*) FROM native_fixture.intents WHERE terms->'binding'->>'orderId'=$1", [o.id])).rows[0].count, '1');
            passed(`Original and correction PDF/CSV/JSON browser downloads at ${width}px: actual PDF MIME/bytes, extracted values, reversible formula-safe CSV, exact JSON, original records and one intent preserved, wrong accounts denied`);
            if (width === 390) {
                await ctx.restart(); for (const corrected of [false, true]) for (const format of ['pdf', 'csv', 'json']) await response(buyer, o, corrected, format);
                assert.equal(await immutable(o), before); passed('Repeat downloads after backend restart preserve original quote, correction, payment and delivery records');
                await api(buyer, route(o) + '/refund-request', { reason: 'other', confirm: true }); await denies(o, false); await denies(o, true);
                for (const correction of [false, true]) { const p = await pageFor(buyer, o, correction); for (const b of await p.getByRole('button', { name: /Download .* (PDF|CSV|JSON)$/ }).all()) assert.ok(await b.isDisabled()); await p.context().close(); }
                passed('Refund hold blocks all original and corrected export formats in API and mobile screens');
            }
        }
        const ten = await order(true); await corrected(ten, true); await captureExports(ten, false, 1440, 'original-ten-lines'); await captureExports(ten, true, 390, 'corrected-ten-lines');
        passed('Ten-line long-text original and corrected outputs preserve Unicode, fractional JPY, quoted multiline identifiers and full scope across actual rendered PDF pages');
        const pending = await makeOrder(); await denies(pending, false); await denies(pending, true);
        const pp = await pageFor(buyer, pending, false); assert.equal(await pp.getByRole('button', { name: /Download .* (PDF|CSV|JSON)$/ }).count(), 0); await pp.context().close();
        passed('Pending payment cannot export output through API or browser');
        const stale = await order(); const cq = await corrected(stale);
        await db.query('UPDATE quote_line_items SET name_snapshot=$2 WHERE quote_version_id=$1', [cq.currentVersionId, 'Changed correction after delivery']); await denies(stale, true);
        await db.query('UPDATE quote_line_items SET name_snapshot=$2 WHERE quote_version_id=$1', [stale.q.currentVersionId, 'Changed original after delivery']); await denies(stale, false);
        passed('Changed accepted original or corrected quote cannot be exported');
        const adverse = await order(); await corrected(adverse); const ap = await pageFor(buyer, adverse, false);
        await patch(adverse, 'payment', { status: 'reversed', finality: 'reversed' });
        const denied = ap.waitForResponse(r => r.url().endsWith('/customer-copy/pdf')); await ap.getByRole('button', { name: 'Download original PDF', exact: true }).click(); assert.equal((await denied).status(), 409);
        await ap.getByRole('heading', { name: 'Order on hold', exact: true }).waitFor(); assert.ok(await ap.getByRole('button', { name: 'Download original PDF', exact: true }).isDisabled()); await denies(adverse, false); await denies(adverse, true); await ap.context().close();
        passed('Adverse canonical payment after display prevents all export bytes and updates the visible hold');
        const unavailable = await order(), savedPath = process.env.DOCUSCOUT_PDF_CHROMIUM_PATH;
        process.env.DOCUSCOUT_PDF_CHROMIUM_PATH = '/missing-fictional-pdf-browser';
        await ctx.restart(); const up = await pageFor(buyer, unavailable, false);
        const failed = up.waitForResponse(r => r.url().endsWith('/customer-copy/pdf'));
        await up.getByRole('button', { name: 'Download original PDF', exact: true }).click(); assert.equal((await failed).status(), 503);
        await up.getByRole('alert').filter({ hasText: 'PDF could not be prepared' }).waitFor();
        assert.equal((await api(buyer, route(unavailable))).paymentState, 'paid');
        await response(buyer, unavailable, false, 'json'); await up.context().close();
        if (savedPath) process.env.DOCUSCOUT_PDF_CHROMIUM_PATH = savedPath; else delete process.env.DOCUSCOUT_PDF_CHROMIUM_PATH;
        await ctx.restart(); await response(buyer, unavailable, false, 'pdf');
        passed('Unavailable PDF renderer returns a clear retryable browser error while original delivery and portable data remain intact');
        // Deterministic race: exercise the actual router with a renderer seam while changing canonical state.
        // The renderer itself is separately exercised above; this verifies the second authorization check.
        const raced = await order(), originalPdf = require('../../dist/nativePayments/customerExports').customerPDF;
        const exportedModule = require('../../dist/nativePayments/customerExports');
        exportedModule.customerPDF = async copy => { await api(buyer, route(raced) + '/refund-request', { reason: 'other', confirm: true }); return originalPdf(copy); };
        const express = require('express'), server = express(); server.use((req, _res, next) => { req.user = { id: buyer.id, organizationId: buyer.org }; next(); });
        server.use(require('../../dist/nativePayments/router').nativePaymentRouter(new (require('../../dist/nativePayments/service').NativePayments)(new (require('./provider.cjs').FixtureProvider)())));
        const listener = await new Promise(resolve => { const x = server.listen(0, '127.0.0.1', () => resolve(x)); });
        try { const res = await fetch(`http://127.0.0.1:${listener.address().port}/orders/${raced.id}/customer-copy/pdf`, { headers: { authorization: 'Bearer fixture' } }); assert.equal(res.status, 409); assert.match(res.headers.get('content-type'), /application\/json/); }
        finally { exportedModule.customerPDF = originalPdf; await new Promise(resolve => listener.close(resolve)); }
        passed('Refund introduced during PDF rendering is rejected by the second release check before any PDF bytes are sent');
        assert.deepEqual(errors, []);
        evidence.exports = { passed: true, fixtureOnly: true, realFundsMoved: false, browserApiResponsesMocked: false, raceTest: 'Router-level renderer seam; full browser samples use real JWT/auth/database and Chromium', samples, stages };
    } finally { await browser.close(); }
};
