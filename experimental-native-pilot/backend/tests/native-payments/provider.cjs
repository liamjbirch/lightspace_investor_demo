// Isolated, fictional canonical provider. PostgreSQL persists observations and request keys across restarts.
const { createHmac, timingSafeEqual } = require('node:crypto');
const pool = require('../../dist/config/database').default;
const { termsDigest } = require('../../dist/nativePayments/platformContract');
const { NativePaymentError } = require('../../dist/nativePayments/contract');
class FixtureProvider {
    provenance = 'local-fixture';
    operatorId = 'fixture-operator';
    operatorAccountId = 'fixture-account';
    async issueTerms({ binding, approvedMandateId, idempotencyKey }) {
        if (approvedMandateId !== 'fixture-approved-mandate')
            throw Error('Unapproved fixture mandate');
        const enrollment = (await pool.query('SELECT e.* FROM native_payments.enrollments e JOIN native_payments.orders o ON o.enrollment_id=e.id WHERE o.id=$1', [binding.orderId])).rows[0];
        const zero = enrollment.platform_recipient === null;
        const now = new Date(), asset = { networkId: 'fixture:local-only', assetId: 'fixture:unissued-lightspace', decimals: 18 };
        const terms = { schema: 'lightspace.native.terms.v1', environment: 'sandbox', termsId: 'fixture-terms:' + binding.orderId,
            operatorId: this.operatorId, operatorAccountId: this.operatorAccountId, issuedAt: now.toISOString(), expiresAt: new Date(+now + 300000).toISOString(), binding, asset,
            payerReference: 'fixture-buyer:' + binding.buyerId, collectionRecipient: 'fixture-collection', sellerRecipient: 'fixture-seller', platformRecipient: enrollment.platform_recipient,
            buyerTotalAtomic: '123450000000000000001', platformFeeAtomic: zero ? '0' : '1000000000000000000', sellerNetAtomic: zero ? '123450000000000000001' : '122450000000000000001',
            commercialPolicyRef: 'fixture-offer', finalityPolicyRef: 'fixture-finality', refundPolicyRef: 'fixture-refunds', settlementPolicyRef: 'fixture-settlement' };
        const intentId = 'fixture-intent:' + binding.orderId, hash = termsDigest(terms);
        const payment = { schema: 'lightspace.native.payment.v1', environment: 'sandbox', operatorId: this.operatorId, operatorAccountId: this.operatorAccountId,
            intentId, termsId: terms.termsId, termsDigest: hash, evidenceRef: 'fixture:canonical-payment', status: 'pending', finality: 'pending', asset,
            payerReference: terms.payerReference, collectionRecipient: terms.collectionRecipient, receivedAtomic: '0', cumulativeRefundedAtomic: '0', paidAt: null, transferKey: null };
        const settlement = { settlementReference: 'fixture-settlement:' + binding.orderId, paymentIntentId: intentId, environment: 'sandbox', evidenceRef: 'fixture:canonical-settlement',
            status: 'pending', termsDigest: hash, asset, sellerRecipient: 'fixture-seller', platformRecipient: enrollment.platform_recipient, sellerReceivedAtomic: '0', platformReceivedAtomic: '0', transferKeys: [], settledAt: null };
        await pool.query(`INSERT INTO native_fixture.intents(id,idempotency_key,terms,payment,settlement) VALUES($1,$2,$3,$4,$5) ON CONFLICT(id) DO NOTHING`, [intentId, idempotencyKey, terms, payment, settlement]);
        const row = (await pool.query('SELECT * FROM native_fixture.intents WHERE id=$1', [intentId])).rows[0];
        if (row.idempotency_key !== idempotencyKey)
            throw Error('Idempotency conflict');
        if (row.fault === 'terms_timeout')
            throw new NativePaymentError(503, 'Fixture terms response lost');
        return { intentId, terms: row.terms, termsDigest: termsDigest(row.terms) };
    }
    async readPayment(id) {
        const r = (await pool.query('UPDATE native_fixture.intents SET payment_revision=payment_revision+1 WHERE id=$1 RETURNING *', [id])).rows[0];
        if (r.fault === 'read_failure')
            throw new NativePaymentError(503, 'Fixture provider unavailable');
        return { ...r.payment, reconciliationRevision: r.fault === 'stale_revision' ? '0' : String(r.payment_revision), observedAt: new Date().toISOString() };
    }
    async lifecycleReferences(id) { const r = (await pool.query('SELECT * FROM native_fixture.intents WHERE id=$1', [id])).rows[0]; return { settlementReference: r.settlement.settlementReference, refundReferences: r.refunds.map(f => f.refundReference) }; }
    async readSettlement(reference) { const r = (await pool.query("UPDATE native_fixture.intents SET settlement_revision=settlement_revision+1 WHERE settlement->>'settlementReference'=$1 RETURNING *", [reference])).rows[0]; return { ...r.settlement, reconciliationRevision: String(r.settlement_revision), observedAt: new Date().toISOString() }; }
    async readRefund(reference) { const r = (await pool.query(`SELECT * FROM native_fixture.intents WHERE refunds @> $1::jsonb`, [JSON.stringify([{ refundReference: reference }])])).rows[0]; return { ...r.refunds.find(f => f.refundReference === reference), reconciliationRevision: String(r.payment_revision), observedAt: new Date().toISOString() }; }
    async requestRefund(intentId, requestId) {
        await pool.query('INSERT INTO native_fixture.refund_requests(id,intent_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [requestId, intentId]);
        const r = (await pool.query('SELECT * FROM native_fixture.intents WHERE id=$1', [intentId])).rows[0];
        if (r.fault === 'refund_timeout')
            throw new NativePaymentError(503, 'Fixture refund response lost');
    }
    async verifyNotification(raw, signature) {
        const expected = createHmac('sha256', process.env.NATIVE_FIXTURE_SIGNING_KEY).update(raw).digest('hex');
        if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected)))
            throw new NativePaymentError(401, 'Invalid fixture signature');
        const body = JSON.parse(raw);
        if (!Number.isFinite(Date.parse(body.sentAt)) || Math.abs(Date.now() - Date.parse(body.sentAt)) > 300000)
            throw new NativePaymentError(401, 'Expired fixture notification');
        return { eventId: body.eventId, orderId: body.orderId, intentId: body.intentId };
    }
}
module.exports = { FixtureProvider };
