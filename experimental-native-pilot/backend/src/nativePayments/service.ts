import { randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import pool from '../config/database';
import quotes from '../services/quotesService';
import { savedQuoteCustomerHTML } from './originalCustomerCopy';
import { Actor, NativePaymentProvider, NativePaymentError, requireValue as need, digest, bytesDigest, termsDigest, validateTerms, inspectSandboxReceipt, ScopeBinding, NativeTerms, CanonicalPayment, CanonicalRefund, CanonicalSettlement } from './contract';
const same = (a: any, b: any) => digest(a) === digest(b);
const at = (x: any) => new Date(x).toISOString();
const units = (x: any) => { need(typeof x === 'string' && /^(0|[1-9][0-9]{0,77})$/.test(x), 'Invalid atomic amount'); return BigInt(x); };
const instant = (x: any) => { need(typeof x === 'string' && Number.isFinite(Date.parse(x)), 'Invalid timestamp'); return Date.parse(x); };
const fresh = (x: string) => { const age = Date.now() - instant(x); need(age >= 0 && age <= 30000, 'Canonical observation is stale'); };
const literal = (x: any) => { need(typeof x === 'string' && x.length > 0 && x.length <= 512 && !/[\x00-\x1f]/.test(x), 'Invalid provider identifier'); return x; };
const parties = (e: any) => ({ sellerOrgId: e.seller_org_id, buyerOrgId: e.buyer_org_id, buyerId: e.buyer_user_id, providerId: e.provider_user_id,
    customerId: e.customer_id, operatorId: e.operator_id, operatorAccountId: e.operator_account_id,
    sellerId: e.seller_id, sellerRecipient: e.seller_recipient, refundRecipient: e.refund_recipient, platformRecipient: e.platform_recipient,
    offerReference: e.offer_reference, approvalReference: e.approval_reference, environment: e.environment });
export class NativePayments {
    constructor(private provider?: NativePaymentProvider) { }
    status() {
        return { available: false, paymentRail: 'lightspace_native', livePayments: false,
            implementation: this.provider ? 'local_fixture_only' : 'awaiting_operator',
            reason: 'A verified LightSpace issuer/operator, asset and commercial mandate are required.' };
    }
    private guard() {
        need(this.provider, 'Native payment operator is not connected', 503);
        const db = new URL(process.env.POSTGRES_URL || 'postgresql://invalid/invalid');
        need(this.provider.provenance === 'local-fixture' && process.env.NODE_ENV === 'test' && !process.env.FLY_APP_NAME
            && ['postgres:', 'postgresql:'].includes(db.protocol) && !db.search && !db.hash
            && db.hostname === '127.0.0.1' && /^\/docuscout_saved_quote_fixture_native_[a-z0-9_]+$/.test(db.pathname), 'Production and operator sandbox payment adapters have not been accepted', 503);
    }
    private async transaction<T>(fn: (c: PoolClient) => Promise<T>): Promise<T> {
        this.guard();
        const c = await pool.connect();
        try {
            await c.query('BEGIN');
            const result = await fn(c);
            await c.query('COMMIT');
            return result;
        }
        catch (e) {
            await c.query('ROLLBACK');
            throw e;
        }
        finally {
            c.release();
        }
    }
    private async enrollment(c: PoolClient, id: string, actor?: Actor, role?: 'buyer' | 'provider') {
        const e = (await c.query('SELECT * FROM native_payments.enrollments WHERE id=$1 FOR SHARE', [id])).rows[0];
        need(e && e.active && e.environment === 'fixture', 'Enrollment is unavailable', 403);
        need(e.operator_id === this.provider.operatorId && e.operator_account_id === this.provider.operatorAccountId, 'Operator enrollment mismatch', 503);
        const users = (await c.query(`SELECT u.id,u.org_id FROM users u JOIN organizations o ON o.id=u.org_id
      WHERE u.id=ANY($1::uuid[]) AND u.status='active' AND o.status='active' FOR SHARE OF u,o`, [[e.buyer_user_id, e.provider_user_id]])).rows;
        need(users.length === 2 && users.find(u => u.id === e.provider_user_id)?.org_id === e.seller_org_id && users.find(u => u.id === e.buyer_user_id)?.org_id === e.buyer_org_id && e.buyer_org_id !== e.seller_org_id, 'Participant membership is inactive', 403);
        need((await c.query('SELECT id FROM customers WHERE id=$1 AND org_id=$2', [e.customer_id, e.seller_org_id])).rowCount === 1, 'Customer enrollment mismatch', 403);
        if (actor) {
            need(users.some(u => u.id === actor.id && u.org_id === actor.organizationId), 'Order unavailable', 404);
            if (role)
                need(actor.id === e[role + '_user_id'], 'This action belongs to the assigned ' + role, 403);
        }
        return e;
    }
    private async order(c: PoolClient, id: string, actor?: Actor, role?: 'buyer' | 'provider') {
        const r = (await c.query('SELECT * FROM native_payments.orders WHERE id=$1 FOR UPDATE', [id])).rows[0];
        need(r, 'Order unavailable', 404);
        const e = await this.enrollment(c, r.enrollment_id, actor, role);
        need(same(r.parties, parties(e)), 'Approved participant or seller binding changed', 409);
        return r;
    }
    private deliverySource(r: any, amendment?: any) {
        return { orderId: r.id, correctionId: amendment?.id || null,
            originalScopeHash: r.scope_hash, scopeHash: amendment?.scope_hash || r.scope_hash,
            brief: r.brief, correctionRequest: amendment?.request_text || null,
            snapshot: amendment ? amendment.snapshot.correctedQuote : r.snapshot };
    }
    private async audit(c: PoolClient, id: string, event: string, detail: any = {}) {
        await c.query('INSERT INTO native_payments.audit(order_id,event,detail) VALUES($1,$2,$3)', [id, event, detail]);
    }
    private async original(c: PoolClient, r: any, quoteId: string, versionId: string) {
        const row = (await c.query('SELECT * FROM quotes WHERE id=$1 AND org_id=$2 FOR UPDATE', [quoteId, r.parties.sellerOrgId])).rows[0];
        need(row && row.customer_id === r.parties.customerId && row.current_version_id === versionId, 'Original quote identity changed');
        need(['approved', 'sent'].includes(row.status), 'The original quote requires internal approval');
        const version = (await c.query('SELECT version_number FROM quote_versions WHERE id=$1 AND quote_id=$2 FOR UPDATE', [versionId, quoteId])).rows[0];
        need(version, 'Original version unavailable');
        await c.query('SELECT id FROM quote_line_items WHERE quote_version_id=$1 FOR UPDATE', [versionId]);
        const q = await quotes.getQuoteById(r.parties.sellerOrgId, quoteId, c);
        need(q.lineItems.length >= 1 && q.lineItems.length <= 10, 'The pilot is limited to one to ten quote lines');
        // Reuse the original renderer and saved values; exclude email, costs, margins, prompts and metadata.
        const copy = { quoteNumber: q.quoteNumber, customerName: q.customerName, status: 'approved' as const, currency: q.currency,
            createdAt: at(q.createdAt), subtotal: q.subtotal, discountTotal: q.discountTotal, taxTotal: q.taxTotal, feesTotal: q.feesTotal, total: q.total,
            items: q.lineItems.map(i => ({ productName: i.name, productSku: i.sku || '', quantity: i.quantity, unitPrice: i.unitPrice, discount: i.lineDiscountTotal, total: i.lineTotal })) };
        const html = savedQuoteCustomerHTML({ ...copy, createdAt: new Date(copy.createdAt) });
        const artifactHash = bytesDigest(html), originalQuoteHash = digest({ quoteId, versionId, revision: version.version_number, customerCopy: copy });
        const snapshot = { quoteId, versionId, revision: version.version_number, originalQuoteHash, artifactHash, brief: r.brief, customerCopy: copy };
        return { snapshot, scopeHash: digest(snapshot), html, artifactHash };
    }
    private async currentScope(c: PoolClient, r: any) {
        need(r.snapshot && r.quote_id && r.version_id, 'No original quote has been issued');
        const current = await this.original(c, r, r.quote_id, r.version_id);
        need(current.scopeHash === r.scope_hash && current.artifactHash === r.artifact_hash, 'Original quote changed after issue');
        return current;
    }
    private binding(r: any): ScopeBinding {
        return { organizationId: r.parties.sellerOrgId, buyerId: r.parties.buyerId, providerId: r.parties.providerId,
            orderId: r.id, quoteId: r.quote_id, quoteVersionId: r.version_id, quoteRevision: r.snapshot.revision,
            quoteHash: r.snapshot.originalQuoteHash, scopeHash: r.scope_hash, scopeAcceptanceId: r.scope_acceptance_id };
    }
    private publicOrder(r: any) {
        return { id: r.id, brief: r.brief, scope: r.snapshot, scopeHash: r.scope_hash, quoteExpiresAt: r.quote_expires_at, scopeAcceptedAt: r.scope_accepted_at,
            terms: r.terms, termsHash: r.terms_hash, termsAcceptedAt: r.terms_accepted_at, paymentState: r.payment_state,
            payment: r.canonical_payment, sellerSettlement: r.canonical_settlement, refundRequestedAt: r.refund_requested_at,
            reviewedAt: r.reviewed_at, fulfillmentHold: r.blocked_reason, environment: 'local_fixture', livePayment: false,
            fulfillmentRule: 'A fresh canonical payment and settlement check is required before output release.' };
    }
    async create(actor: Actor, input: {
        enrollmentId: string;
        requestKey: string;
        brief: string;
    }) {
        return this.transaction(async (c) => {
            const e = await this.enrollment(c, input.enrollmentId, actor, 'buyer');
            await c.query(`INSERT INTO native_payments.orders(id,enrollment_id,request_key,brief,parties)
        VALUES($1,$2,$3,$4,$5) ON CONFLICT(enrollment_id,request_key) DO NOTHING`, [randomUUID(), e.id, input.requestKey, input.brief, parties(e)]);
            const r = (await c.query('SELECT * FROM native_payments.orders WHERE enrollment_id=$1 AND request_key=$2 FOR UPDATE', [e.id, input.requestKey])).rows[0];
            need(r.brief === input.brief && same(r.parties, parties(e)), 'Idempotency key was used for another brief');
            return this.publicOrder(r);
        });
    }
    async read(actor: Actor, id: string) {
        return this.transaction(async c => {
            const r = await this.order(c, id, actor);
            let scopeReviewRequired = false;
            if (r.snapshot) {
                try { await this.currentScope(c, r); }
                catch (e) { if (!(e instanceof NativePaymentError) || e.status !== 409) throw e; scopeReviewRequired = true; }
            }
            const delivery = (await c.query("SELECT delivered_at FROM native_payments.delivery_jobs WHERE order_id=$1 AND state='delivered'", [id])).rows[0];
            const closes = delivery?.delivered_at ? new Date(new Date(delivery.delivered_at).getTime() + 7 * 24 * 60 * 60 * 1000).toISOString() : null;
            return { ...this.publicOrder(r), scopeReviewRequired, viewerRole: actor.id === r.parties.buyerId ? 'buyer' : 'provider',
                deliveredAt: delivery?.delivered_at || null, correctionRequestClosesAt: closes,
                correctionRequestAvailable: !!closes && Date.now() <= Date.parse(closes) };
        });
    }
    async workspace(actor: Actor) {
        return this.transaction(async c => {
            const rows = (await c.query(`SELECT id FROM native_payments.enrollments WHERE active=true AND environment='fixture'
                AND ((buyer_user_id=$1 AND buyer_org_id=$2) OR (provider_user_id=$1 AND seller_org_id=$2)) ORDER BY id LIMIT 50`, [actor.id, actor.organizationId])).rows;
            const enrollments = [], orders = [];
            for (const row of rows) {
                const e = await this.enrollment(c, row.id, actor);
                const customer = (await c.query('SELECT name FROM customers WHERE id=$1 AND org_id=$2', [e.customer_id, e.seller_org_id])).rows[0];
                const viewerRole = actor.id === e.buyer_user_id ? 'buyer' : 'provider';
                enrollments.push({ id: e.id, customerName: customer.name, viewerRole });
                const existing = (await c.query('SELECT id,brief,created_at FROM native_payments.orders WHERE enrollment_id=$1 AND parties=$2::jsonb ORDER BY created_at DESC,id LIMIT 25', [e.id, parties(e)])).rows;
                orders.push(...existing.map(o => ({ id: o.id, brief: o.brief, createdAt: o.created_at, customerName: customer.name, viewerRole })));
            }
            return { enrollments, orders, environment: 'local_fixture', livePayment: false };
        });
    }
    async issueQuotes(actor: Actor, id: string) {
        return this.transaction(async c => {
            const r = await this.order(c, id, actor, 'provider');
            need(!r.scope_accepted_at, 'Accepted scope is immutable');
            const rows = (await c.query(`SELECT q.id,q.current_version_id FROM quotes q
                WHERE q.org_id=$1 AND q.customer_id=$2 AND q.status IN ('approved','sent') AND q.current_version_id IS NOT NULL
                AND (SELECT count(*) FROM quote_line_items WHERE quote_version_id=q.current_version_id) BETWEEN 1 AND 10
                AND NOT EXISTS(SELECT 1 FROM native_payments.orders WHERE quote_id=q.id AND id<>$3)
                AND NOT EXISTS(SELECT 1 FROM native_payments.corrections WHERE quote_id=q.id)
                ORDER BY q.updated_at DESC,q.id LIMIT 25`, [r.parties.sellerOrgId, r.parties.customerId, id])).rows;
            const candidates = [];
            for (const row of rows) candidates.push((await this.original(c, r, row.id, row.current_version_id)).snapshot);
            return { quotes: candidates };
        });
    }
    async issue(actor: Actor, id: string, input: {
        quoteId: string;
        versionId: string;
        expiresAt: string;
    }) {
        return this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'provider');
            need(!r.scope_accepted_at, 'Accepted scope is immutable');
            need(instant(input.expiresAt) > Date.now(), 'Quote validity has expired');
            const q = await this.original(c, r, input.quoteId, input.versionId);
            need(!(await c.query('SELECT 1 FROM native_payments.corrections WHERE quote_id=$1', [input.quoteId])).rowCount, 'A correction quote cannot fund another order');
            await c.query(`UPDATE native_payments.orders SET quote_id=$2,version_id=$3,snapshot=$4,scope_hash=$5,
        artifact_html=$6,artifact_hash=$7,quote_expires_at=$8,updated_at=now() WHERE id=$1`, [id, input.quoteId, input.versionId, q.snapshot, q.scopeHash, q.html, q.artifactHash, input.expiresAt]);
            await this.audit(c, id, 'original_quote_issued', { quoteId: input.quoteId, versionId: input.versionId, scopeHash: q.scopeHash });
            return this.publicOrder(await this.order(c, id, actor));
        });
    }
    async acceptScope(actor: Actor, id: string, scopeHash: string) {
        return this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'buyer');
            await this.currentScope(c, r);
            need(r.scope_hash === scopeHash, 'Stale scope acceptance');
            if (!r.scope_accepted_at) {
                need(new Date(r.quote_expires_at).getTime() > Date.now(), 'Quote expired');
                await c.query('UPDATE native_payments.orders SET scope_accepted_at=$3,scope_acceptance_id=$2 WHERE id=$1', [id, randomUUID(), new Date().toISOString()]);
                await this.audit(c, id, 'scope_accepted', { scopeHash });
            }
            return this.publicOrder(await this.order(c, id, actor));
        });
    }
    async prepareTerms(actor: Actor, id: string) {
        return this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'buyer');
            need(r.scope_accepted_at, 'Accept the original scope first');
            await this.currentScope(c, r);
            if (!r.terms) {
                const answer = await this.provider.issueTerms({ binding: this.binding(r), approvedMandateId: r.parties.approvalReference, idempotencyKey: id + ':' + r.scope_hash });
                const t = answer.terms;
                validateTerms(t);
                need(t.environment === 'sandbox' && t.operatorId === r.parties.operatorId && t.operatorAccountId === r.parties.operatorAccountId, 'Unapproved operator terms');
                need(same(t.binding, this.binding(r)) && t.commercialPolicyRef === r.parties.offerReference, 'Terms refer to another accepted offer');
                need(t.sellerRecipient === r.parties.sellerRecipient && t.platformRecipient === r.parties.platformRecipient, 'Unapproved settlement recipients');
                need(answer.termsDigest === termsDigest(t) && literal(answer.intentId), 'Invalid terms digest or intent');
                need(instant(t.issuedAt) <= Date.now() && instant(t.expiresAt) > Date.now() && instant(t.expiresAt) <= new Date(r.quote_expires_at).getTime(), 'Invalid term validity');
                await c.query('UPDATE native_payments.orders SET terms=$2,terms_hash=$3,intent_id=$4 WHERE id=$1', [id, t, answer.termsDigest, answer.intentId]);
                await this.audit(c, id, 'token_terms_prepared', { termsHash: answer.termsDigest });
            }
            else
                need(instant(r.terms.expiresAt) > Date.now(), 'Terms expired; a new reviewed order is required');
            return this.publicOrder(await this.order(c, id, actor));
        });
    }
    async acceptTerms(actor: Actor, id: string, hash: string) {
        return this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'buyer');
            await this.currentScope(c, r);
            need(r.terms && r.terms_hash === hash, 'Token terms have changed');
            if (!r.terms_accepted_at) {
                need(instant(r.terms.expiresAt) > Date.now(), 'Token terms expired');
                await c.query("UPDATE native_payments.orders SET terms_accepted_at=$2,payment_state='pending' WHERE id=$1", [id, new Date().toISOString()]);
                await this.audit(c, id, 'token_terms_accepted', { termsHash: hash });
            }
            return this.publicOrder(await this.order(c, id, actor));
        });
    }
    private async claim(c: PoolClient, r: any, key: string) {
        literal(key);
        await c.query("INSERT INTO native_payments.transfers(operator_id,environment,transfer_id,order_id) VALUES($1,'sandbox',$2,$3) ON CONFLICT DO NOTHING", [r.parties.operatorId, key, r.id]);
        need((await c.query("SELECT order_id FROM native_payments.transfers WHERE environment='sandbox' AND transfer_id=$1", [key])).rows[0]?.order_id === r.id, 'Transfer already claimed by another order');
    }
    private async observe(c: PoolClient, r: any) {
        if (!r.terms_accepted_at)
            return { eligible: false, state: r.payment_state };
        try {
            return await this.observeCanonical(c, r);
        }
        catch (e) {
            if (!(e instanceof NativePaymentError) || e.status === 503)
                throw e;
            await c.query("UPDATE native_payments.orders SET blocked_reason=COALESCE(blocked_reason,$2),payment_state='review_required' WHERE id=$1", [r.id, e.message]);
            await this.audit(c, r.id, 'reconciliation_held', { reason: e.message });
            return { eligible: false, state: 'review_required' };
        }
    }
    private async observeCanonical(c: PoolClient, r: any) {
        need(r.terms_accepted_at, 'Explicit token consent is required');
        const t = r.terms as NativeTerms;
        need(termsDigest(t) === r.terms_hash, 'Stored token terms changed');
        const p = await this.provider.readPayment(r.intent_id);
        fresh(p.observedAt);
        literal(p.evidenceRef);
        need(p.schema === 'lightspace.native.payment.v1' && p.environment === 'sandbox' && p.operatorId === t.operatorId
            && p.operatorAccountId === t.operatorAccountId && p.intentId === r.intent_id && p.termsId === t.termsId && p.termsDigest === r.terms_hash, 'Canonical payment identity mismatch');
        need(units(p.reconciliationRevision) > units(r.canonical_payment?.reconciliationRevision || '0'), 'Stale reconciliation revision');
        need(['pending', 'confirmed', 'failed', 'reversed'].includes(p.status) && ['pending', 'final', 'reversed'].includes(p.finality), 'Invalid payment status');
        if (r.canonical_payment?.status === 'confirmed' && r.canonical_payment?.finality === 'final') {
            need(p.status === 'confirmed' && p.finality === 'final', 'Previously final payment regressed');
            need(p.paidAt === r.canonical_payment.paidAt, 'Canonical payment time changed');
        }
        const refunded = units(p.cumulativeRefundedAtomic), total = units(t.buyerTotalAtomic);
        need(refunded <= total, 'Refund exceeds the payment');
        let state = 'pending';
        let eligible = false;
        let settlement: CanonicalSettlement | null = null;
        const identityMatches = same(p.asset, t.asset) && p.payerReference === t.payerReference && p.collectionRecipient === t.collectionRecipient && units(p.receivedAtomic) === total;
        if (p.status === 'failed')
            state = 'failed';
        if (p.status === 'reversed' || p.finality === 'reversed')
            state = 'reversed';
        if (p.status === 'confirmed') {
            state = 'review_required';
            if (identityMatches && p.finality === 'final') {
                need(p.transferKey, 'Missing canonical transfer identity');
                need(!r.canonical_payment?.transferKey || r.canonical_payment.transferKey === p.transferKey, 'Canonical payment transfer changed');
                await this.claim(c, r, p.transferKey);
                const refs = await this.provider.lifecycleReferences(r.intent_id);
                need(Array.isArray(refs.refundReferences) && new Set(refs.refundReferences).size === refs.refundReferences.length && refs.refundReferences.length <= 100, 'Invalid refund references');
                const priorRefunds = (await c.query('SELECT refund_reference FROM native_payments.refund_observations WHERE order_id=$1', [r.id])).rows;
                need(priorRefunds.every(f => refs.refundReferences.includes(f.refund_reference)), 'Canonical refund reference disappeared');
                let verifiedRefunds = 0n, pendingRefund = false;
                for (const ref of refs.refundReferences) {
                    const f = await this.provider.readRefund(ref);
                    this.validateRefund(f, r, t, p, ref);
                    const priorObservation = (await c.query('SELECT receipt FROM native_payments.refund_observations WHERE order_id=$1 AND refund_reference=$2', [r.id, ref])).rows[0]?.receipt;
                    if (priorObservation) {
                        need(units(f.reconciliationRevision) > units(priorObservation.reconciliationRevision), 'Stale refund revision');
                        need(f.amountAtomic === priorObservation.amountAtomic && f.recipient === priorObservation.recipient, 'Refund instruction changed');
                        if (priorObservation.status === 'confirmed')
                            need(f.status === 'confirmed' && f.transferKey === priorObservation.transferKey && f.confirmedAt === priorObservation.confirmedAt, 'Confirmed refund changed');
                    }
                    need(f.status !== 'reversed', 'Refund reversed');
                    pendingRefund = pendingRefund || ['requested', 'pending'].includes(f.status);
                    await c.query('INSERT INTO native_payments.refund_observations(order_id,refund_reference,receipt) VALUES($1,$2,$3) ON CONFLICT(order_id,refund_reference) DO UPDATE SET receipt=EXCLUDED.receipt', [r.id, ref, f]);
                    if (f.status === 'confirmed') {
                        verifiedRefunds += units(f.amountAtomic);
                        await this.claim(c, r, f.transferKey);
                        await c.query(`INSERT INTO native_payments.refund_receipts(operator_id,environment,transfer_id,order_id,receipt)
              VALUES($1,'sandbox',$2,$3,$4) ON CONFLICT DO NOTHING`, [t.operatorId, f.transferKey, r.id, f]);
                        const prior = (await c.query('SELECT * FROM native_payments.refund_receipts WHERE operator_id=$1 AND environment=$2 AND transfer_id=$3', [t.operatorId, 'sandbox', f.transferKey])).rows[0];
                        need(prior.order_id === r.id && prior.receipt.amountAtomic === f.amountAtomic && prior.receipt.refundReference === f.refundReference, 'Refund transfer reused or changed');
                    }
                }
                need(verifiedRefunds === refunded, 'Canonical refund reconciliation does not balance');
                settlement = await this.provider.readSettlement(refs.settlementReference);
                this.validateSettlement(settlement, r, t, refs.settlementReference, p);
                if (settlement.status === 'reversed') {
                    r.blocked_reason = r.blocked_reason || 'settlement_reversed';
                    await c.query("UPDATE native_payments.orders SET blocked_reason=COALESCE(blocked_reason,'settlement_reversed') WHERE id=$1", [r.id]);
                }
                if (settlement.status === 'settled')
                    for (const key of settlement.transferKeys)
                        await this.claim(c, r, key);
                if (refunded > 0n)
                    state = refunded === total ? 'refunded' : 'partially_refunded';
                else {
                    // The shared LightSpace contract checks the exact frozen scope, separate consent,
                    // atomic amount, timing, identity, finality and durable adapter revision.
                    try {
                        inspectSandboxReceipt({ terms: t, consent: { buyerId: r.parties.buyerId, termsDigest: r.terms_hash, acceptedAt: at(r.terms_accepted_at) },
                            receipt: p, expectedBinding: this.binding(r), expectedIntentId: r.intent_id, priorRevision: r.canonical_payment?.reconciliationRevision || '0',
                            claimedTransferKeys: new Set(), now: new Date().toISOString(), maximumObservationAgeMs: 30000 });
                        state = 'paid';
                        eligible = settlement.status === 'settled' && units(settlement.sellerReceivedAtomic) === units(t.sellerNetAtomic)
                            && units(settlement.platformReceivedAtomic) === units(t.platformFeeAtomic) && !r.refund_requested_at && !pendingRefund;
                    }
                    catch {
                        state = 'review_required';
                    }
                }
            }
        }
        // Terminal observations cannot be resurrected by a later higher-numbered adapter response.
        if (['reversed', 'refunded'].includes(r.payment_state) && state !== r.payment_state) {
            state = 'review_required';
            eligible = false;
        }
        if (r.canonical_payment && units(p.cumulativeRefundedAtomic) < units(r.canonical_payment.cumulativeRefundedAtomic)) {
            state = 'review_required';
            eligible = false;
        }
        if (r.blocked_reason)
            eligible = false;
        if (['review_required', 'partially_refunded', 'refunded', 'reversed'].includes(state))
            await c.query('UPDATE native_payments.orders SET blocked_reason=COALESCE(blocked_reason,$2) WHERE id=$1', [r.id, state]);
        await c.query('UPDATE native_payments.orders SET canonical_payment=$2,canonical_settlement=$3,payment_state=$4,verified_at=now() WHERE id=$1', [r.id, p, settlement, state]);
        if (eligible) {
            try {
                await this.currentScope(c, r);
            }
            catch {
                eligible = false;
                state = 'review_required';
                await c.query("UPDATE native_payments.orders SET payment_state='review_required',blocked_reason=COALESCE(blocked_reason,'original_scope_changed') WHERE id=$1", [r.id]);
            }
        }
        if (eligible)
            await c.query("INSERT INTO native_payments.delivery_jobs(order_id,artifact_hash,state) VALUES($1,$2,'queued') ON CONFLICT DO NOTHING", [r.id, r.artifact_hash]);
        await this.audit(c, r.id, 'canonical_reconciliation', { paymentState: state, paymentRevision: p.reconciliationRevision, settlementState: settlement?.status || 'unavailable', eligible });
        return { eligible, state };
    }
    private validateRefund(f: CanonicalRefund, r: any, t: NativeTerms, p: CanonicalPayment, ref: string) {
        need(f.refundReference === ref && f.paymentIntentId === r.intent_id && f.environment === 'sandbox' && f.termsDigest === r.terms_hash
            && same(f.asset, t.asset) && f.recipient === r.parties.refundRecipient, 'Refund identity mismatch');
        fresh(f.observedAt);
        literal(f.evidenceRef);
        units(f.reconciliationRevision);
        need(units(f.amountAtomic) > 0n, 'Empty refund');
        need(['requested', 'pending', 'confirmed', 'failed', 'reversed'].includes(f.status), 'Invalid refund status');
        if (f.status === 'confirmed')
            need(f.transferKey && f.transferKey !== p.transferKey && f.confirmedAt && instant(f.confirmedAt) >= instant(p.paidAt) && instant(f.confirmedAt) <= instant(f.observedAt), 'Invalid confirmed refund');
    }
    private validateSettlement(s: CanonicalSettlement, r: any, t: NativeTerms, ref: string, p: CanonicalPayment) {
        need(s.settlementReference === ref && s.paymentIntentId === r.intent_id && s.environment === 'sandbox' && s.termsDigest === r.terms_hash
            && same(s.asset, t.asset) && s.sellerRecipient === t.sellerRecipient && s.platformRecipient === t.platformRecipient, 'Seller settlement identity mismatch');
        fresh(s.observedAt);
        literal(s.evidenceRef);
        units(s.reconciliationRevision);
        need(['unavailable', 'pending', 'settled', 'reversed'].includes(s.status) && Array.isArray(s.transferKeys), 'Invalid settlement state');
        need(units(s.sellerReceivedAtomic) <= units(t.sellerNetAtomic) && units(s.platformReceivedAtomic) <= units(t.platformFeeAtomic), 'Unexpected settlement allocation');
        if (s.status === 'settled')
            need(s.transferKeys.length > 0 && new Set(s.transferKeys).size === s.transferKeys.length && s.transferKeys.every(literal)
                && s.settledAt && instant(s.settledAt) >= instant(p.paidAt) && instant(s.settledAt) <= instant(s.observedAt), 'Missing or inconsistent settlement evidence');
        if (r.canonical_settlement) {
            const prior = r.canonical_settlement;
            need(units(s.reconciliationRevision) > units(prior.reconciliationRevision), 'Stale settlement revision');
            if (prior.status === 'settled')
                need(s.status === 'settled' && same([...s.transferKeys].sort(), [...prior.transferKeys].sort())
                    && s.sellerReceivedAtomic === prior.sellerReceivedAtomic && s.platformReceivedAtomic === prior.platformReceivedAtomic && s.settledAt === prior.settledAt, 'Previously settled transfer changed');
        }
    }
    async reconcile(actor: Actor, id: string) { return this.transaction(async (c) => { const r = await this.order(c, id, actor); await this.observe(c, r); return this.publicOrder(await this.order(c, id, actor)); }); }
    async notification(raw: Buffer, signature: string) {
        this.guard();
        const event = await this.provider.verifyNotification(raw, signature);
        literal(event.eventId);
        return this.transaction(async (c) => {
            // Serialize event IDs before order locks to prevent concurrent cross-order claims.
            await c.query('SELECT pg_advisory_xact_lock(hashtextextended($1,0))', [this.provider.operatorId + ':' + event.eventId]);
            const r = await this.order(c, event.orderId);
            need(event.intentId === r.intent_id, 'Notification intent mismatch');
            const previous = (await c.query("SELECT * FROM native_payments.provider_events WHERE operator_id=$1 AND environment='sandbox' AND event_id=$2", [this.provider.operatorId, event.eventId])).rows[0];
            const payloadHash = bytesDigest(raw.toString('utf8'));
            if (previous) {
                need(previous.payload_hash === payloadHash && previous.order_id === r.id, 'Provider event identity conflict');
                return this.publicOrder(r);
            }
            await this.observe(c, r);
            await c.query("INSERT INTO native_payments.provider_events(operator_id,environment,event_id,payload_hash,order_id) VALUES($1,'sandbox',$2,$3,$4)", [this.provider.operatorId, event.eventId, payloadHash, r.id]);
            return this.publicOrder(await this.order(c, r.id));
        });
    }
    async deliver(actor: Actor, id: string) {
        const result = await this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'provider');
            const check = await this.observe(c, r);
            if (!check.eligible)
                return { denied: true } as any;
            const job = (await c.query('SELECT * FROM native_payments.delivery_jobs WHERE order_id=$1 FOR UPDATE', [id])).rows[0];
            need(job && job.artifact_hash === r.artifact_hash && bytesDigest(r.artifact_html) === r.artifact_hash, 'Frozen delivery changed');
            if (job.state !== 'delivered') {
                await c.query("UPDATE native_payments.delivery_jobs SET state='delivered',delivered_at=now() WHERE order_id=$1", [id]);
                await this.audit(c, id, 'output_delivered', { artifactHash: r.artifact_hash });
            }
            return { artifactHash: r.artifact_hash, delivered: true, livePayment: false };
        });
        need(!result.denied, 'Payment, refund or settlement prevents delivery');
        return result;
    }
    async download(actor: Actor, id: string) {
        const result = await this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'buyer');
            if (!(await this.observe(c, r)).eligible)
                return { denied: true } as any;
            const job = (await c.query("SELECT * FROM native_payments.delivery_jobs WHERE order_id=$1 AND state='delivered'", [id])).rows[0];
            need(job && job.artifact_hash === bytesDigest(r.artifact_html), 'Output is not delivered');
            return { html: r.artifact_html, hash: r.artifact_hash, source: this.deliverySource(r) };
        });
        need(!result.denied, 'Payment verification prevents output access');
        return result;
    }
    async review(actor: Actor, id: string, artifactHash: string) {
        return this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'buyer');
            need(artifactHash === r.artifact_hash && (await c.query("SELECT 1 FROM native_payments.delivery_jobs WHERE order_id=$1 AND state='delivered'", [id])).rowCount === 1, 'No matching delivered output');
            if (!r.reviewed_at) {
                await c.query('UPDATE native_payments.orders SET reviewed_at=now() WHERE id=$1', [id]);
                await this.audit(c, id, 'buyer_reviewed', { artifactHash });
            }
            return this.publicOrder(await this.order(c, id, actor));
        });
    }
    private publicCorrection(r: any, amendment: any) {
        if (!amendment) return null;
        return { id: amendment.id, orderId: r.id, request: amendment.request_text, requestedAt: amendment.requested_at,
            originalScopeHash: r.scope_hash, originalTermsHash: r.terms_hash, paymentIntentId: r.intent_id,
            scope: amendment.snapshot, scopeHash: amendment.scope_hash, artifactHash: amendment.artifact_hash,
            acceptedAt: amendment.accepted_at, deliveredAt: amendment.delivered_at, fulfillmentHold: amendment.blocked_reason,
            additionalChargeAtomic: '0', livePayment: false };
    }
    private async correction(c: PoolClient, id: string) {
        return (await c.query('SELECT * FROM native_payments.corrections WHERE order_id=$1 FOR UPDATE', [id])).rows[0];
    }
    private async correctionAction(actor: Actor, id: string, role: 'buyer' | 'provider', action: (c: PoolClient, r: any, amendment: any, deliveredAt: Date) => Promise<any>) {
        const result = await this.transaction(async c => {
            const r = await this.order(c, id, actor, role);
            const delivery = (await c.query("SELECT delivered_at,artifact_hash FROM native_payments.delivery_jobs WHERE order_id=$1 AND state='delivered'", [id])).rows[0];
            need(delivery?.delivered_at && delivery.artifact_hash === r.artifact_hash, 'Deliver the original output before requesting a correction');
            // Commit adverse observations even when a release is refused, just as original delivery does.
            if (!(await this.observe(c, r)).eligible) return { denied: 'Payment, refund or settlement prevents correction access' };
            const amendment = await this.correction(c, id);
            if (amendment?.blocked_reason) return { denied: 'Correction is held for review' };
            return action(c, r, amendment, delivery.delivered_at);
        });
        need(!result?.denied, result?.denied || 'Correction unavailable');
        return result;
    }
    private correctionSnapshot(r: any, amendment: any, quote: any) {
        return { schema: 'docuscout.free-correction.v1', orderId: r.id, correctionId: amendment.id,
            originalScopeHash: r.scope_hash, originalTermsHash: r.terms_hash, paymentIntentId: r.intent_id,
            request: amendment.request_text, requestedAt: at(amendment.requested_at),
            withinOriginalScope: true, additionalChargeAtomic: '0', correctedQuote: quote.snapshot };
    }
    private async currentCorrection(c: PoolClient, r: any, amendment: any) {
        need(amendment?.snapshot, 'No correction proposal has been issued');
        try {
            const quote = await this.original(c, r, amendment.quote_id, amendment.version_id);
            need(digest(amendment.snapshot) === amendment.scope_hash && digest(this.correctionSnapshot(r, amendment, quote)) === amendment.scope_hash
                && bytesDigest(amendment.artifact_html) === amendment.artifact_hash && quote.artifactHash === amendment.artifact_hash,
                'Correction changed after issue');
            return true;
        } catch (e) {
            if (!(e instanceof NativePaymentError) || e.status !== 409) throw e;
            await c.query("UPDATE native_payments.corrections SET blocked_reason='correction_scope_changed' WHERE order_id=$1", [r.id]);
            await this.audit(c, r.id, 'correction_held', { correctionId: amendment.id, reason: 'correction_scope_changed' });
            return false;
        }
    }
    async readCorrection(actor: Actor, id: string) {
        return this.transaction(async c => {
            const r = await this.order(c, id, actor);
            return { correction: this.publicCorrection(r, await this.correction(c, id)) };
        });
    }
    async correctionQuotes(actor: Actor, id: string) {
        return this.transaction(async c => {
            const r = await this.order(c, id, actor, 'provider');
            need(await this.correction(c, id), 'The buyer must request a correction first');
            const rows = (await c.query(`SELECT q.id,q.current_version_id FROM quotes q
                WHERE q.org_id=$1 AND q.customer_id=$2 AND q.status IN ('approved','sent') AND q.current_version_id IS NOT NULL
                AND (SELECT count(*) FROM quote_line_items WHERE quote_version_id=q.current_version_id) BETWEEN 1 AND 10
                AND NOT EXISTS(SELECT 1 FROM native_payments.orders WHERE quote_id=q.id)
                AND NOT EXISTS(SELECT 1 FROM native_payments.corrections WHERE quote_id=q.id AND order_id<>$3)
                ORDER BY q.updated_at DESC,q.id LIMIT 25`, [r.parties.sellerOrgId, r.parties.customerId, id])).rows;
            const candidates = [];
            for (const row of rows) {
                const quote = await this.original(c, r, row.id, row.current_version_id);
                candidates.push(quote.snapshot);
            }
            return { quotes: candidates };
        });
    }
    async requestCorrection(actor: Actor, id: string, input: { requestKey: string; request: string }) {
        return this.correctionAction(actor, id, 'buyer', async (c, r, amendment, deliveredAt) => {
            if (amendment) {
                need(amendment.request_key === input.requestKey && amendment.request_text === input.request, 'One free correction is available per order; retry the original request unchanged');
                return this.publicCorrection(r, amendment);
            }
            need(Date.now() <= new Date(deliveredAt).getTime() + 7 * 24 * 60 * 60 * 1000, 'The seven-day correction request window has ended');
            const created = (await c.query(`INSERT INTO native_payments.corrections(order_id,id,request_key,request_text,requested_at)
                VALUES($1,$2,$3,$4,$5) RETURNING *`, [id, randomUUID(), input.requestKey, input.request, new Date().toISOString()])).rows[0];
            await this.audit(c, id, 'correction_requested', { correctionId: created.id, requestKey: input.requestKey });
            return this.publicCorrection(r, created);
        });
    }
    async proposeCorrection(actor: Actor, id: string, input: { quoteId: string; versionId: string }) {
        return this.correctionAction(actor, id, 'provider', async (c, r, amendment) => {
            need(amendment, 'The buyer must request a correction first');
            need(!amendment.accepted_at, 'Accepted correction is immutable');
            need(input.quoteId !== r.quote_id, 'Use a separate original quote record to preserve the paid quote');
            const quote = await this.original(c, r, input.quoteId, input.versionId);
            need(quote.snapshot.customerCopy.items.length <= 10, 'The pilot correction is limited to ten quote lines');
            need(!(await c.query('SELECT 1 FROM native_payments.orders WHERE quote_id=$1', [input.quoteId])).rowCount, 'A paid-order quote cannot be reused as a correction');
            const snapshot = this.correctionSnapshot(r, amendment, quote), scopeHash = digest(snapshot);
            if (amendment.scope_hash !== scopeHash) {
                await c.query(`UPDATE native_payments.corrections SET quote_id=$2,version_id=$3,snapshot=$4,scope_hash=$5,
                    artifact_html=$6,artifact_hash=$7 WHERE order_id=$1`, [id, input.quoteId, input.versionId, snapshot, scopeHash, quote.html, quote.artifactHash]);
                await this.audit(c, id, 'correction_proposed', { correctionId: amendment.id, scopeHash, withinOriginalScope: true, additionalChargeAtomic: '0' });
            }
            return this.publicCorrection(r, await this.correction(c, id));
        });
    }
    async acceptCorrection(actor: Actor, id: string, scopeHash: string) {
        return this.correctionAction(actor, id, 'buyer', async (c, r, amendment) => {
            need(amendment?.scope_hash === scopeHash, 'Stale correction acceptance');
            if (!(await this.currentCorrection(c, r, amendment))) return { denied: 'Correction changed after issue' };
            if (!amendment.accepted_at) {
                await c.query('UPDATE native_payments.corrections SET accepted_at=$2 WHERE order_id=$1', [id, new Date().toISOString()]);
                await this.audit(c, id, 'correction_accepted', { correctionId: amendment.id, scopeHash });
            }
            return this.publicCorrection(r, await this.correction(c, id));
        });
    }
    async deliverCorrection(actor: Actor, id: string) {
        return this.correctionAction(actor, id, 'provider', async (c, r, amendment) => {
            need(amendment?.accepted_at, 'The buyer must accept the exact correction first');
            if (!(await this.currentCorrection(c, r, amendment))) return { denied: 'Correction changed after acceptance' };
            if (!amendment.delivered_at) {
                await c.query('UPDATE native_payments.corrections SET delivered_at=$2 WHERE order_id=$1', [id, new Date().toISOString()]);
                await this.audit(c, id, 'correction_delivered', { correctionId: amendment.id, artifactHash: amendment.artifact_hash });
            }
            return this.publicCorrection(r, await this.correction(c, id));
        });
    }
    async downloadCorrection(actor: Actor, id: string) {
        return this.correctionAction(actor, id, 'buyer', async (c, r, amendment) => {
            need(amendment?.delivered_at, 'The correction is not delivered');
            if (!(await this.currentCorrection(c, r, amendment))) return { denied: 'Correction changed after delivery' };
            return { html: amendment.artifact_html, hash: amendment.artifact_hash, source: this.deliverySource(r, amendment) };
        });
    }
    async requestRefund(actor: Actor, id: string, reason: string) {
        // Persist the request before an external attempt. Retry the same provider key after a crash.
        const request = await this.transaction(async (c) => {
            const r = await this.order(c, id, actor, 'buyer');
            need(r.canonical_payment?.status === 'confirmed', 'No confirmed payment to refund');
            if (!r.refund_request_id) {
                r.refund_request_id = randomUUID();
                await c.query('UPDATE native_payments.orders SET refund_request_id=$2,refund_requested_at=now(),refund_reason=$3 WHERE id=$1', [id, r.refund_request_id, reason]);
                await this.audit(c, id, 'refund_requested', { requestId: r.refund_request_id });
            }
            return { intentId: r.intent_id, requestId: r.refund_request_id };
        });
        await this.provider.requestRefund(request.intentId, request.requestId);
        return { requested: true, requestId: request.requestId, refunded: false };
    }
}
