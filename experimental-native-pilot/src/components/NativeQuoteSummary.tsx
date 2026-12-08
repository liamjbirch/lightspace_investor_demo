import type { QuoteSnapshot } from '../services/nativeOrders';
import { nativeQuoteMoney as money, nativeQuoteQuantity as quantity } from '../services/nativeQuoteDisplay';

export default function NativeQuoteSummary({ title, quote }: { title: string; quote: QuoteSnapshot }) {
  const copy = quote.customerCopy;
  return <section aria-label={title} className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-7">
    <p className="text-base font-semibold uppercase tracking-wider text-blue-700">{title}</p>
    <h2 className="mt-3 break-words text-xl font-bold text-slate-950">{copy.quoteNumber}</h2>
    <p className="mt-2 text-base text-slate-600">{copy.customerName} · Version {quote.revision}</p>
    <p className="mt-2 text-base text-slate-600">Approved internally · Currency: {copy.currency}</p>
    <p className="mt-1 text-base text-slate-500">Created <time dateTime={copy.createdAt}>{new Date(copy.createdAt).toLocaleString('en-US', { timeZone: 'UTC', timeZoneName: 'short' })}</time></p>
    <ul className="mt-5 divide-y divide-slate-200">
      {copy.items.map((item, index) => <li key={index} className="py-4">
        <p className="break-words font-semibold text-slate-900">{item.productName}</p>
        <p className="mt-1 break-words text-base text-slate-600">SKU: <span data-quote-sku>{item.productSku || 'Not provided'}</span></p>
        <dl className="mt-3 space-y-2 text-base text-slate-600">
          {[['Quantity', quantity(item.quantity)], ['Unit price', money(item.unitPrice, copy.currency)], ['Line discount', money(item.discount, copy.currency)], ['Line total', money(item.total, copy.currency)]].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2"><dt>{label}</dt><dd className="font-medium text-slate-900">{value}</dd></div>)}
        </dl>
      </li>)}
    </ul>
    <dl className="mt-3 space-y-2 border-t border-slate-200 pt-4 text-base">
      {[['Subtotal', money(copy.subtotal, copy.currency)], ['Discount', money(-copy.discountTotal, copy.currency)], ['Tax', money(copy.taxTotal, copy.currency)], ['Fees', money(copy.feesTotal, copy.currency)]].map(([label, value]) => <div key={label} className="flex flex-wrap justify-between gap-2"><dt>{label}</dt><dd>{value}</dd></div>)}
      <div className="flex flex-wrap justify-between gap-2 border-t-2 border-slate-900 pt-4 text-base font-bold"><dt>Catalog quote total</dt><dd>{money(copy.total, copy.currency)}</dd></div>
    </dl>
    <p className="mt-3 text-base text-slate-500">These are catalog prices. They do not change your DocuScout payment.</p>
  </section>;
}

