import { nativeAmount, type NativeTerms } from '../services/nativeOrders';
import { nativeDate } from '../services/nativeQuoteDisplay';

export default function NativeTermsReview({ terms, hash }: { terms: NativeTerms; hash: string }) {
  const values = [
    ['Terms identifier', terms.termsId], ['Environment', terms.environment], ['Network', terms.asset.networkId], ['Asset', terms.asset.assetId], ['Asset decimals', String(terms.asset.decimals)],
    ['Payer', terms.payerReference], ['Collection recipient', terms.collectionRecipient], ['Seller recipient', terms.sellerRecipient], ['Platform recipient', terms.platformRecipient ?? 'None'],
    ['Operator', terms.operatorId], ['Operator account', terms.operatorAccountId], ['Issued at', nativeDate(terms.issuedAt)], ['Expires at', nativeDate(terms.expiresAt)],
  ];
  return <section aria-label="Exact native terms" className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:p-6">
    <h3 className="text-xl font-bold">Exact fictional token terms</h3><p className="mt-2">These values come from the isolated fixture. They are not a real asset, exchange rate or instruction to send funds.</p>
    <dl className="mt-5 space-y-4">{[['Buyer total', terms.buyerTotalAtomic], ['Seller net', terms.sellerNetAtomic], ['Platform fee', terms.platformFeeAtomic]].map(([label, amount]) => <div key={label}><dt className="font-semibold">{label}</dt><dd className="mt-1 break-all"><span data-native-amount>{nativeAmount(amount, terms.asset.decimals)}</span> token units<p className="mt-1 break-all text-slate-600">{amount} atomic units</p></dd></div>)}</dl>
    <dl className="mt-5 space-y-4 border-t border-slate-200 pt-5">{values.map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd className="mt-1 break-all text-slate-700">{value}</dd></div>)}</dl>
    <details className="mt-6 border-t border-slate-200 pt-5"><summary className="cursor-pointer font-semibold">Terms, policy and scope references</summary><p className="mt-3">Fixture policy identifiers are shown for audit. Approved commercial and refund terms for a real order remain required.</p><dl className="mt-4 space-y-3">{[
      ['Terms digest', hash], ['Commercial policy', terms.commercialPolicyRef], ['Finality policy', terms.finalityPolicyRef], ['Refund policy', terms.refundPolicyRef], ['Settlement policy', terms.settlementPolicyRef], ...Object.entries(terms.binding),
    ].map(([label, value]) => <div key={label}><dt className="font-semibold">{label}</dt><dd className="break-all">{value}</dd></div>)}</dl></details>
  </section>;
}
