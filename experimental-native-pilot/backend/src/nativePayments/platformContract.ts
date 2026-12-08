import { createHash } from 'node:crypto';

// Proposed internal server contract. No provider, route, wallet or production authority is installed.
export type PaymentEnvironment = 'sandbox' | 'production';
export type ScopeBinding = {
  organizationId: string; buyerId: string; providerId: string; orderId: string;
  quoteId: string; quoteVersionId: string; quoteRevision: number;
  quoteHash: string; scopeHash: string; scopeAcceptanceId: string;
};
export type NativeAsset = { networkId: string; assetId: string; decimals: number };
export type NativeTerms = {
  schema: 'lightspace.native.terms.v1'; environment: PaymentEnvironment;
  termsId: string; operatorId: string; operatorAccountId: string;
  issuedAt: string; expiresAt: string; binding: ScopeBinding; asset: NativeAsset;
  payerReference: string; collectionRecipient: string;
  sellerRecipient: string; platformRecipient: string | null;
  buyerTotalAtomic: string; platformFeeAtomic: string; sellerNetAtomic: string;
  commercialPolicyRef: string; finalityPolicyRef: string; refundPolicyRef: string; settlementPolicyRef: string;
};
export type TokenConsent = { buyerId: string; termsDigest: string; acceptedAt: string };
export type CanonicalPayment = {
  schema: 'lightspace.native.payment.v1'; environment: PaymentEnvironment;
  operatorId: string; operatorAccountId: string; intentId: string;
  termsId: string; termsDigest: string;
  // Assigned and persisted by the adapter. Timestamps never order canonical observations.
  reconciliationRevision: string; observedAt: string; evidenceRef: string;
  status: 'pending' | 'confirmed' | 'failed' | 'reversed';
  finality: 'pending' | 'final' | 'reversed';
  asset: NativeAsset; payerReference: string; collectionRecipient: string;
  receivedAtomic: string; cumulativeRefundedAtomic: string; paidAt: string | null;
  // The adapter derives a globally unique network transaction + event identity, not the browser.
  transferKey: string | null;
};
export type CanonicalRefund = {
  refundReference: string; paymentIntentId: string; environment: PaymentEnvironment;
  reconciliationRevision: string; observedAt: string; evidenceRef: string;
  status: 'requested' | 'pending' | 'confirmed' | 'failed' | 'reversed';
  termsDigest: string; asset: NativeAsset; amountAtomic: string; recipient: string;
  transferKey: string | null; confirmedAt: string | null;
};
export type CanonicalSettlement = {
  settlementReference: string; paymentIntentId: string; environment: PaymentEnvironment;
  reconciliationRevision: string; observedAt: string; evidenceRef: string;
  status: 'unavailable' | 'pending' | 'settled' | 'reversed';
  termsDigest: string; asset: NativeAsset; sellerRecipient: string; platformRecipient: string | null;
  sellerReceivedAtomic: string; platformReceivedAtomic: string;
  transferKeys: string[]; settledAt: string | null;
};
export interface NativeOperatorAdapter {
  issueTerms(input: { binding: ScopeBinding; approvedMandateId: string; idempotencyKey: string }): Promise<{ terms: NativeTerms; termsDigest: string; intentId: string }>;
  readPayment(intentId: string): Promise<CanonicalPayment>;
  readRefund(refundReference: string): Promise<CanonicalRefund>;
  readSettlement(settlementReference: string): Promise<CanonicalSettlement>;
}

function requireValue(condition: unknown, code: string): asserts condition {
  if (!condition) throw new Error(code);
}
function text(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 512 && !/[\u0000-\u001f]/.test(value);
}
function instant(value: unknown): number {
  requireValue(typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(value), 'invalid_timestamp');
  const n = Date.parse(value);
  requireValue(Number.isFinite(n) && new Date(n).toISOString() === value, 'invalid_timestamp');
  return n;
}
function atomic(value: unknown): bigint {
  requireValue(typeof value === 'string' && /^(0|[1-9][0-9]{0,77})$/.test(value), 'invalid_atomic_amount');
  return BigInt(value);
}
function validateAsset(asset: NativeAsset) {
  requireValue(asset && text(asset.networkId) && text(asset.assetId), 'missing_asset_identity');
  requireValue(Number.isInteger(asset.decimals) && asset.decimals >= 0 && asset.decimals <= 255, 'invalid_units');
}
function sameAsset(a: NativeAsset, b: NativeAsset) {
  return a.networkId === b.networkId && a.assetId === b.assetId && a.decimals === b.decimals;
}
function canonical(value: unknown): string {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return JSON.stringify(value);
  if (typeof value === 'number') { requireValue(Number.isSafeInteger(value), 'noncanonical_number'); return String(value); }
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  requireValue(value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype, 'noncanonical_object');
  return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical((value as Record<string, unknown>)[k])).join(',') + '}';
}
export function validateTerms(t: NativeTerms): void {
  requireValue(t && t.schema === 'lightspace.native.terms.v1', 'wrong_terms_schema');
  requireValue(['sandbox','production'].includes(t.environment), 'invalid_environment');
  for (const k of ['termsId','operatorId','operatorAccountId','payerReference','collectionRecipient','sellerRecipient','commercialPolicyRef','finalityPolicyRef','refundPolicyRef','settlementPolicyRef'] as const) requireValue(text(t[k]), 'missing_' + k);
  requireValue(t.binding && typeof t.binding === 'object', 'missing_binding');
  for (const k of ['organizationId','buyerId','providerId','orderId','quoteId','quoteVersionId','scopeAcceptanceId'] as const) requireValue(text(t.binding[k]), 'missing_' + k);
  requireValue(Number.isSafeInteger(t.binding.quoteRevision) && t.binding.quoteRevision > 0, 'invalid_quote_revision');
  requireValue(typeof t.binding.quoteHash === 'string' && /^[a-f0-9]{64}$/.test(t.binding.quoteHash), 'invalid_quote_hash');
  requireValue(typeof t.binding.scopeHash === 'string' && /^[a-f0-9]{64}$/.test(t.binding.scopeHash), 'invalid_scope_hash');
  validateAsset(t.asset);
  requireValue(instant(t.issuedAt) < instant(t.expiresAt), 'invalid_terms_window');
  const total = atomic(t.buyerTotalAtomic), fee = atomic(t.platformFeeAtomic), net = atomic(t.sellerNetAtomic);
  requireValue(total > 0n && net > 0n && total === fee + net, 'invalid_allocation');
  requireValue(t.platformRecipient === null || text(t.platformRecipient), 'invalid_platform_recipient');
  requireValue(fee === 0n || text(t.platformRecipient), 'missing_platform_recipient');
}
export function termsDigest(terms: NativeTerms): string {
  validateTerms(terms);
  return createHash('sha256').update('lightspace.native.terms.v1\n' + canonical(terms)).digest('hex');
}

// Fixture-only compatibility check. A successful match never authorizes production fulfillment.
// Authentication, signature/canonical reads, unique DB constraints and transactions belong to the backend.
export function inspectSandboxReceipt(input: {
  terms: NativeTerms; consent: TokenConsent; receipt: CanonicalPayment;
  expectedBinding: ScopeBinding; expectedIntentId: string; priorRevision: string;
  claimedTransferKeys: ReadonlySet<string>; now: string; maximumObservationAgeMs: number;
}) {
  const { terms: t, consent: c, receipt: r } = input;
  const digest = termsDigest(t);
  requireValue(t.environment === 'sandbox' && r.environment === 'sandbox', 'sandbox_only');
  requireValue(canonical(t.binding) === canonical(input.expectedBinding), 'scope_binding_changed');
  requireValue(c && c.buyerId === t.binding.buyerId && c.termsDigest === digest, 'token_consent_mismatch');
  const issued = instant(t.issuedAt), expiry = instant(t.expiresAt), consentAt = instant(c.acceptedAt), now = instant(input.now);
  requireValue(consentAt >= issued && consentAt < expiry && consentAt <= now, 'token_consent_outside_terms');
  requireValue(r.schema === 'lightspace.native.payment.v1' && r.termsId === t.termsId && r.termsDigest === digest, 'terms_mismatch');
  requireValue(r.operatorId === t.operatorId && r.operatorAccountId === t.operatorAccountId && r.intentId === input.expectedIntentId, 'operator_intent_mismatch');
  requireValue(atomic(r.reconciliationRevision) > atomic(input.priorRevision), 'stale_or_replayed_revision');
  requireValue(Number.isSafeInteger(input.maximumObservationAgeMs) && input.maximumObservationAgeMs > 0, 'invalid_freshness_policy');
  const observed = instant(r.observedAt);
  requireValue(observed <= now && now - observed <= input.maximumObservationAgeMs, 'stale_observation');
  requireValue(text(r.evidenceRef), 'missing_canonical_evidence');
  validateAsset(r.asset);
  requireValue(sameAsset(r.asset,t.asset) && r.payerReference === t.payerReference && r.collectionRecipient === t.collectionRecipient, 'transfer_identity_mismatch');
  requireValue(atomic(r.receivedAtomic) === atomic(t.buyerTotalAtomic), 'wrong_amount');
  requireValue(atomic(r.cumulativeRefundedAtomic) === 0n, 'refund_requires_hold');
  requireValue(r.status === 'confirmed' && r.finality === 'final', 'payment_not_final');
  requireValue(r.paidAt !== null && instant(r.paidAt) >= consentAt && instant(r.paidAt) < expiry && instant(r.paidAt) <= observed, 'payment_outside_terms');
  requireValue(text(r.transferKey) && !input.claimedTransferKeys.has(r.transferKey), 'transfer_already_claimed_or_missing');
  return { kind:'sandbox_contract_match' as const, termsDigest:digest, transferKey:r.transferKey,
    productionFulfillmentAllowed:false as const, settlementVerified:false as const };
}
