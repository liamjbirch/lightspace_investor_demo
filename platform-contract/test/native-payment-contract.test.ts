import test from 'node:test';
import assert from 'node:assert/strict';
import { inspectSandboxReceipt, termsDigest, validateTerms, type NativeTerms, type CanonicalPayment } from '../contracts/native-payment-v1.ts';

function fixture() {
  const terms: NativeTerms = {
    schema:'lightspace.native.terms.v1', environment:'sandbox', termsId:'fixture-terms-1', operatorId:'fixture-operator', operatorAccountId:'fixture-account',
    issuedAt:'2026-11-19T12:00:00.000Z', expiresAt:'2026-11-19T13:00:00.000Z',
    binding:{organizationId:'fixture-org',buyerId:'fixture-buyer',providerId:'fixture-provider',orderId:'fixture-order',quoteId:'fixture-quote',quoteVersionId:'fixture-version-1',quoteRevision:1,quoteHash:'a'.repeat(64),scopeHash:'c'.repeat(64),scopeAcceptanceId:'fixture-scope-acceptance'},
    asset:{networkId:'fixture:local-ledger',assetId:'fixture:unissued-token',decimals:6},
    payerReference:'fixture-payer',collectionRecipient:'fixture-merchant',sellerRecipient:'fixture-seller',platformRecipient:null,buyerTotalAtomic:'1000000',platformFeeAtomic:'0',sellerNetAtomic:'1000000',
    commercialPolicyRef:'fixture-policy',finalityPolicyRef:'fixture-finality',refundPolicyRef:'fixture-refund',settlementPolicyRef:'fixture-settlement',
  };
  const receipt: CanonicalPayment = {
    schema:'lightspace.native.payment.v1',environment:'sandbox',operatorId:terms.operatorId,operatorAccountId:terms.operatorAccountId,intentId:'fixture-intent',termsId:terms.termsId,termsDigest:termsDigest(terms),
    reconciliationRevision:'2',observedAt:'2026-11-19T12:11:00.000Z',evidenceRef:'fixture-canonical-read',status:'confirmed',finality:'final',asset:structuredClone(terms.asset),payerReference:terms.payerReference,collectionRecipient:terms.collectionRecipient,receivedAtomic:'1000000',cumulativeRefundedAtomic:'0',paidAt:'2026-11-19T12:10:00.000Z',transferKey:'fixture:local-ledger:transaction-1:event-0',
  };
  return {terms,receipt,consent:{buyerId:'fixture-buyer',termsDigest:receipt.termsDigest,acceptedAt:'2026-11-19T12:05:00.000Z'},expectedBinding:structuredClone(terms.binding),expectedIntentId:'fixture-intent',priorRevision:'1',claimedTransferKeys:new Set<string>(),now:'2026-11-19T12:12:00.000Z',maximumObservationAgeMs:120000};
}
test('exact sandbox match preserves terms and cannot authorize production or claim settlement',()=>{
 const f=fixture(),before=JSON.stringify(f.terms),r=inspectSandboxReceipt(f);
 assert.equal(r.kind,'sandbox_contract_match');assert.equal(r.productionFulfillmentAllowed,false);assert.equal(r.settlementVerified,false);assert.equal(JSON.stringify(f.terms),before);
});
test('terms digest ignores object-key insertion order and changes with token terms',()=>{
 const f=fixture(); const reordered=Object.fromEntries(Object.entries(f.terms).reverse()) as NativeTerms;
 assert.equal(termsDigest(reordered),termsDigest(f.terms));
 for(const change of [{collectionRecipient:'fixture-other'},{sellerRecipient:'fixture-other'},{platformFeeAtomic:'1',sellerNetAtomic:'999999',platformRecipient:'fixture-platform'},{asset:{...f.terms.asset,assetId:'fixture-other'}}]) assert.notEqual(termsDigest({...f.terms,...change}),termsDigest(f.terms));
});
const mismatches: [string,(f:ReturnType<typeof fixture>)=>void,RegExp][] = [
 ['different organization',f=>f.expectedBinding.organizationId='other',/scope_binding/],
 ['different buyer',f=>f.expectedBinding.buyerId='other',/scope_binding/],
 ['revised quote',f=>f.expectedBinding.quoteRevision=2,/scope_binding/],
 ['changed original quote hash',f=>f.expectedBinding.quoteHash='b'.repeat(64),/scope_binding/],
 ['changed scope artifact hash',f=>f.expectedBinding.scopeHash='d'.repeat(64),/scope_binding/],
 ['other accepted scope',f=>f.expectedBinding.scopeAcceptanceId='other',/scope_binding/],
 ['no token consent',f=>f.consent.termsDigest='',/token_consent/],
 ['wrong consenting buyer',f=>f.consent.buyerId='other',/token_consent/],
 ['consent before terms',f=>f.consent.acceptedAt='2026-11-19T11:59:00.000Z',/token_consent_outside/],
 ['wrong operator account',f=>f.receipt.operatorAccountId='other',/operator_intent/],
 ['other payment intent',f=>f.expectedIntentId='other',/operator_intent/],
 ['changed terms digest',f=>f.receipt.termsDigest='b'.repeat(64),/terms_mismatch/],
 ['duplicate reconciliation',f=>f.receipt.reconciliationRevision='1',/stale_or_replayed/],
 ['out of order observation',f=>f.receipt.reconciliationRevision='0',/stale_or_replayed/],
 ['stale provider read',f=>f.now='2026-11-19T12:20:00.000Z',/stale_observation/],
 ['future provider read',f=>f.receipt.observedAt='2026-11-19T12:13:00.000Z',/stale_observation/],
 ['wrong network',f=>f.receipt.asset.networkId='other',/transfer_identity/],
 ['wrong asset',f=>f.receipt.asset.assetId='other',/transfer_identity/],
 ['wrong decimal units',f=>f.receipt.asset.decimals=18,/transfer_identity/],
 ['wrong recipient',f=>f.receipt.collectionRecipient='other',/transfer_identity/],
 ['wrong payer binding',f=>f.receipt.payerReference='other',/transfer_identity/],
 ['underpayment',f=>f.receipt.receivedAtomic='999999',/wrong_amount/],
 ['overpayment',f=>f.receipt.receivedAtomic='1000001',/wrong_amount/],
 ['refund',f=>f.receipt.cumulativeRefundedAtomic='1',/refund_requires_hold/],
 ['pending payment',f=>f.receipt.status='pending',/payment_not_final/],
 ['reorganization',f=>f.receipt.finality='reversed',/payment_not_final/],
 ['failed payment',f=>f.receipt.status='failed',/payment_not_final/],
 ['payment before consent',f=>f.receipt.paidAt='2026-11-19T12:04:00.000Z',/payment_outside_terms/],
 ['payment at expiry',f=>{f.receipt.paidAt=f.terms.expiresAt;f.receipt.observedAt='2026-11-19T13:01:00.000Z';f.now='2026-11-19T13:02:00.000Z';},/payment_outside_terms/],
 ['transfer claimed by another order',f=>f.claimedTransferKeys.add(f.receipt.transferKey!),/transfer_already_claimed/],
 ['missing transfer identity',f=>f.receipt.transferKey=null,/transfer_already_claimed/],
 ['missing canonical evidence',f=>f.receipt.evidenceRef='',/missing_canonical/],
 ['production receipt',f=>f.receipt.environment='production',/sandbox_only/],
 ['production terms',f=>f.terms.environment='production',/sandbox_only/],
];
for (const [label,mutate,error] of mismatches) test('rejects '+label,()=>{const f=fixture();mutate(f);assert.throws(()=>inspectSandboxReceipt(f),error);});
test('late observation can reconcile an on-time payment without reusing expired consent',()=>{
 const f=fixture();f.receipt.observedAt='2026-11-19T14:00:00.000Z';f.now='2026-11-19T14:01:00.000Z';
 assert.equal(inspectSandboxReceipt(f).productionFulfillmentAllowed,false);
});
test('amounts reject float notation, leading zeros, negatives and imprecise numbers',()=>{
 for(const value of ['1.0','01','-1','1e6',1000000,'9'.repeat(79)]) {const f=fixture();(f.terms as unknown as Record<string,unknown>).buyerTotalAtomic=value;assert.throws(()=>validateTerms(f.terms),/invalid_atomic/);}
});
test('missing mandate fields and invalid allocation never default',()=>{
 const f=fixture();f.terms.asset.assetId='';assert.throws(()=>validateTerms(f.terms),/missing_asset/);
 const g=fixture();g.terms.platformFeeAtomic='1';assert.throws(()=>validateTerms(g.terms),/invalid_allocation/);
 const h=fixture();h.terms.commercialPolicyRef='';assert.throws(()=>validateTerms(h.terms),/missing_commercialPolicyRef/);
});
test('normalized timestamps reject impossible dates',()=>{
 const f=fixture();f.terms.issuedAt='2026-02-30T12:00:00.000Z';assert.throws(()=>validateTerms(f.terms),/invalid_timestamp/);
});
test('fee recipient requires explicit authority and remains in the token consent digest',()=>{
 const f=fixture();f.terms.platformFeeAtomic='1';f.terms.sellerNetAtomic='999999';
 assert.throws(()=>termsDigest(f.terms),/missing_platform_recipient/);
 f.terms.platformRecipient='fixture-approved-platform';
 assert.throws(()=>inspectSandboxReceipt(f),/token_consent_mismatch/);
});
