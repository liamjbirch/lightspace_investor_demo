const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const { randomUUID, createHash } = require('node:crypto');

module.exports = async function corrections(ctx) {
    const { db, api, makeOrder, confirm, quotes, provider, buyer, peer, intruder, enrollment, pass, out, evidence } = ctx;
    const route = o => '/orders/' + o.id;
    const requestBody = () => ({ requestKey: randomUUID(), request: 'Correct the sensor quantity in the original approved quote scope.', confirm: true });
    const proposeBody = q => ({ quoteId: q.id, versionId: q.currentVersionId, withinOriginalScope: true });
    const sha = x => createHash('sha256').update(x).digest('hex');
    async function makeQuote(customer = enrollment.customer, count = 2) {
        const q = await quotes.createQuote({ orgId: provider.org, customerId: customer, customerName: 'Fictional Orchard Buyer', createdBy: provider.id,
            quoteNumber: 'CORRECTION-' + randomUUID(), status: 'draft', currency: 'USD', subtotal: 299.5, discountTotal: 0, taxTotal: 0, feesTotal: 0, total: 299.5,
            lineItems: Array.from({ length: count }, (_, i) => ({ name: i ? 'Fictional Sensor' : 'Fictional Irrigation Kit', quantity: i ? 1 : 2,
                unitPrice: i ? 49.5 : 125, costBasis: 10, lineDiscountTotal: 0, lineTaxTotal: 0, lineTotal: i ? 49.5 : 250 })) });
        await quotes.updateQuoteStatus(provider.org, q.id, 'approved', provider.id);
        return q;
    }
    async function deliveredOrder() {
        const o = await makeOrder();
        await confirm(o);
        await api(provider, route(o) + '/deliver', { confirm: true });
        return o;
    }
    async function preparedCorrection() {
        const o = await deliveredOrder(), q = await makeQuote();
        await api(buyer, route(o) + '/correction-request', requestBody());
        const proposal = await api(provider, route(o) + '/correction-proposal', proposeBody(q));
        await api(buyer, route(o) + '/accept-correction', { scopeHash: proposal.scopeHash, confirm: true });
        return { o, q, proposal };
    }
    async function download(o, user = buyer, suffix = '/correction-copy') {
        return fetch(ctx.origin() + '/api/native' + route(o) + suffix, { headers: { Authorization: 'Bearer ' + ctx.token(user) } });
    }
    const unpaid = await makeOrder();
    await api(buyer, route(unpaid) + '/correction-request', requestBody(), 409);
    const o = await deliveredOrder(), base = route(o), request = requestBody();
    const originalRow = (await db.query('SELECT to_jsonb(q) AS row FROM quotes q WHERE id=$1', [o.q.id])).rows;
    const originalFrozen = (await db.query('SELECT quote_id,version_id,snapshot,scope_hash,artifact_hash,artifact_html,terms,terms_hash,intent_id,scope_accepted_at,terms_accepted_at FROM native_payments.orders WHERE id=$1', [o.id])).rows;
    const originalHtml = await (await download(o, buyer, '/customer-copy')).text();
    assert.equal((await api(buyer, base + '/correction')).correction, null);
    await api(peer, base + '/correction', undefined, 404);
    await api(intruder, base + '/correction-request', request, 404);
    await api(provider, base + '/correction-request', request, 403);
    await api(buyer, base + '/correction-request', { ...request, additionalChargeAtomic: '1' }, 400);
    await api(buyer, base + '/correction-request', { ...request, confirm: false }, 400);
    await api(buyer, base + '/correction-request', { ...request, request: 'x'.repeat(2001) }, 400);
    pass('Correction requires delivered original, assigned buyer and bounded explicit request');

    const requests = await Promise.all(Array.from({ length: 4 }, () => api(buyer, base + '/correction-request', request)));
    assert.equal(new Set(requests.map(x => x.id)).size, 1);
    await api(buyer, base + '/correction-request', requestBody(), 409);
    await api(buyer, base + '/correction-request', { ...request, request: 'Different correction under the same request key.' }, 409);
    const expired = await deliveredOrder();
    await db.query("UPDATE native_payments.delivery_jobs SET delivered_at=now()-interval '8 days' WHERE order_id=$1", [expired.id]);
    await api(buyer, route(expired) + '/correction-request', requestBody(), 409);
    assert.equal((await api(buyer, route(expired) + '/correction')).correction, null);
    // A timely request remains retryable after its initial seven-day submission window closes.
    await db.query("UPDATE native_payments.delivery_jobs SET delivered_at=now()-interval '8 days' WHERE order_id=$1", [o.id]);
    assert.equal((await api(buyer, base + '/correction-request', request)).id, requests[0].id);
    pass('One free correction, concurrent idempotency and seven-day first-request deadline');

    const q = await makeQuote();
    await api(provider, base + '/correction-proposal', proposeBody(o.q), 409);
    const otherCustomer = randomUUID();
    await db.query('INSERT INTO customers(id,org_id,name) VALUES($1,$2,$3)', [otherCustomer, provider.org, 'Another Fictional Customer']);
    await api(provider, base + '/correction-proposal', proposeBody(await makeQuote(otherCustomer)), 409);
    await api(provider, base + '/correction-proposal', proposeBody(await makeQuote(enrollment.customer, 11)), 409);
    await api(provider, base + '/correction-proposal', { ...proposeBody(q), withinOriginalScope: false }, 400);
    await api(buyer, base + '/correction-proposal', proposeBody(q), 403);
    await api(provider, base + '/correction-proposal', proposeBody(unpaid.q), 409);
    await quotes.updateQuoteStatus(provider.org, q.id, 'draft', provider.id);
    await api(provider, base + '/correction-proposal', proposeBody(q), 409);
    await quotes.updateQuoteStatus(provider.org, q.id, 'approved', provider.id);
    const proposal = await api(provider, base + '/correction-proposal', proposeBody(q));
    assert.equal((await api(provider, base + '/correction-proposal', proposeBody(q))).scopeHash, proposal.scopeHash);
    assert.equal(proposal.additionalChargeAtomic, '0');
    assert.equal(proposal.originalScopeHash, o.scopeHash);
    assert.equal(proposal.originalTermsHash, o.termsHash);
    assert.equal(proposal.scope.correctedQuote.customerCopy.total, 299.5);
    const publicJson = JSON.stringify(proposal);
    assert.ok(!/costBasis|cost_basis|customerEmail|provider@example|buyer@example/.test(publicJson));
    const reused = await makeOrder(false);
    await api(provider, route(reused) + '/issue', { quoteId: q.id, versionId: q.currentVersionId, expiresAt: new Date(Date.now() + 3600000).toISOString() }, 409);
    pass('Correction uses a separately approved original quote for the same customer, ten-line cap and zero new charge');

    assert.equal((await download(o)).status, 409);
    await api(provider, base + '/deliver-correction', { confirm: true }, 409);
    await api(buyer, base + '/accept-correction', { scopeHash: '0'.repeat(64), confirm: true }, 409);
    await api(buyer, base + '/accept-correction', { scopeHash: proposal.scopeHash, confirm: false }, 400);
    await api(provider, base + '/accept-correction', { scopeHash: proposal.scopeHash, confirm: true }, 403);
    const accepted = await Promise.all(Array.from({ length: 3 }, () => api(buyer, base + '/accept-correction', { scopeHash: proposal.scopeHash, confirm: true })));
    assert.equal(new Set(accepted.map(x => x.acceptedAt)).size, 1);
    await api(provider, base + '/correction-proposal', proposeBody(await makeQuote()), 409);
    await api(buyer, base + '/deliver-correction', { confirm: true }, 403);
    pass('Buyer accepts the exact amendment separately; accepted correction is immutable');

    await db.query(`CREATE FUNCTION native_fixture.fail_correction_delivery() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
        IF NEW.event='correction_delivered' THEN RAISE EXCEPTION 'fixture correction audit failure'; END IF; RETURN NEW; END $$;
        CREATE TRIGGER fail_correction_delivery BEFORE INSERT ON native_payments.audit FOR EACH ROW EXECUTE FUNCTION native_fixture.fail_correction_delivery();`);
    await api(provider, base + '/deliver-correction', { confirm: true }, 503);
    assert.equal((await api(buyer, base + '/correction')).correction.deliveredAt, null);
    await db.query('DROP TRIGGER fail_correction_delivery ON native_payments.audit');
    pass('Correction delivery and its audit commit together; failure remains retryable');
    await ctx.restart();
    const delivered = await Promise.all(Array.from({ length: 4 }, () => api(provider, base + '/deliver-correction', { confirm: true })));
    assert.equal(new Set(delivered.map(x => x.deliveredAt)).size, 1);
    const res = await download(o), html = await res.text();
    assert.equal(res.status, 200);
    assert.ok(res.headers.get('content-security-policy').includes("default-src 'none'"));
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('cache-control'), 'no-store');
    assert.equal(sha(html), proposal.artifactHash);
    assert.ok(html.includes('$299.50'));
    assert.notEqual(sha(html), sha(originalHtml));
    assert.equal((await download(o, provider)).status, 403);
    assert.equal((await download(o, peer)).status, 404);
    assert.equal((await download(o, intruder)).status, 404);
    assert.equal(await (await download(o, buyer, '/customer-copy')).text(), originalHtml);
    assert.deepEqual((await db.query('SELECT to_jsonb(q) AS row FROM quotes q WHERE id=$1', [o.q.id])).rows, originalRow);
    assert.deepEqual((await db.query('SELECT quote_id,version_id,snapshot,scope_hash,artifact_hash,artifact_html,terms,terms_hash,intent_id,scope_accepted_at,terms_accepted_at FROM native_payments.orders WHERE id=$1', [o.id])).rows, originalFrozen);
    assert.equal((await db.query('SELECT count(*) FROM native_fixture.intents WHERE terms->\'binding\'->>\'orderId\'=$1', [o.id])).rows[0].count, '1');
    for (const event of ['correction_requested', 'correction_proposed', 'correction_accepted', 'correction_delivered'])
        assert.equal((await db.query('SELECT count(*) FROM native_payments.audit WHERE order_id=$1 AND event=$2', [o.id, event])).rows[0].count, '1');
    assert.equal((await db.query('SELECT count(*) FROM native_payments.delivery_jobs WHERE order_id=$1', [o.id])).rows[0].count, '1');
    fs.writeFileSync(path.join(out, 'corrected-customer-output.html'), html);
    evidence.correction = { orderId: o.id, correctionId: proposal.id, originalQuoteId: o.q.id, correctedQuoteId: q.id,
        scopeHash: proposal.scopeHash, artifactSha256: sha(html), originalScopeHash: o.scopeHash, originalTermsHash: o.termsHash, additionalChargeAtomic: '0' };
    pass('Restart and concurrent correction delivery preserve original scope, consent, quote, artifact and one payment intent');

    const mutation = await preparedCorrection();
    await db.query('UPDATE quote_line_items SET quantity=77 WHERE quote_version_id=$1', [mutation.q.currentVersionId]);
    await api(provider, route(mutation.o) + '/deliver-correction', { confirm: true }, 409);
    assert.equal((await api(buyer, route(mutation.o) + '/correction')).correction.fulfillmentHold, 'correction_scope_changed');
    await db.query('UPDATE quote_line_items SET quantity=CASE WHEN name_snapshot=$2 THEN 2 ELSE 1 END WHERE quote_version_id=$1', [mutation.q.currentVersionId, 'Fictional Irrigation Kit']);
    await api(provider, route(mutation.o) + '/deliver-correction', { confirm: true }, 409);
    pass('Changed correction content remains held even after apparent restoration');

    const reissued = await deliveredOrder();
    await api(buyer, route(reissued) + '/correction-request', requestBody());
    const priorProposal = await api(provider, route(reissued) + '/correction-proposal', proposeBody(await makeQuote()));
    const currentProposal = await api(provider, route(reissued) + '/correction-proposal', proposeBody(await makeQuote()));
    assert.notEqual(priorProposal.scopeHash, currentProposal.scopeHash);
    await api(buyer, route(reissued) + '/accept-correction', { scopeHash: priorProposal.scopeHash, confirm: true }, 409);
    await db.query("UPDATE native_payments.corrections SET snapshot=jsonb_set(snapshot,'{additionalChargeAtomic}','\"1\"') WHERE order_id=$1", [reissued.id]);
    await api(buyer, route(reissued) + '/accept-correction', { scopeHash: currentProposal.scopeHash, confirm: true }, 409);
    assert.equal((await api(buyer, route(reissued) + '/correction')).correction.fulfillmentHold, 'correction_scope_changed');
    pass('Stale proposal consent is rejected and altered stored correction snapshot is held');

    const originalMutation = await preparedCorrection();
    await db.query('UPDATE quotes SET current_version_id=NULL WHERE id=$1', [originalMutation.o.q.id]);
    await api(provider, route(originalMutation.o) + '/deliver-correction', { confirm: true }, 409);
    assert.ok((await api(buyer, route(originalMutation.o))).fulfillmentHold);
    pass('Correction cannot bypass a changed original paid scope');

    const refund = await preparedCorrection();
    await api(buyer, route(refund.o) + '/refund-request', { reason: 'other', confirm: true });
    await api(provider, route(refund.o) + '/deliver-correction', { confirm: true }, 409);
    await api(buyer, base + '/refund-request', { reason: 'other', confirm: true });
    assert.equal((await download(o)).status, 409);
    await api(buyer, base + '/correction-request', request, 409);
    pass('Refund request blocks correction delivery and later artifact access');

    const outage = await preparedCorrection();
    await db.query("UPDATE native_fixture.intents SET fault='read_failure' WHERE id=$1", ['fixture-intent:' + outage.o.id]);
    await api(provider, route(outage.o) + '/deliver-correction', { confirm: true }, 503);
    assert.equal((await api(buyer, route(outage.o) + '/correction')).correction.deliveredAt, null);
    await db.query('UPDATE native_fixture.intents SET fault=NULL WHERE id=$1', ['fixture-intent:' + outage.o.id]);
    await api(provider, route(outage.o) + '/deliver-correction', { confirm: true });
    await db.query('UPDATE quotes SET current_version_id=NULL WHERE id=$1', [outage.q.id]);
    assert.equal((await download(outage.o)).status, 409);
    assert.equal((await api(buyer, route(outage.o) + '/correction')).correction.fulfillmentHold, 'correction_scope_changed');
    await assert.rejects(db.query('DELETE FROM quotes WHERE id=$1', [outage.q.id]), e => e.code === '23503');
    pass('Provider outage stays retryable; changed delivered amendment denies access and retains audit history');
};
