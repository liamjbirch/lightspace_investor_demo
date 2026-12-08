// Reused original renderer. Verify against src/services/savedQuoteCustomerCopy.ts; only the type import differs.
import type { CustomerCopyQuote as Quote } from './contract';

const escapeHTML = (value: string) => value.replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]!));

// Display the saved decimal. Do not recalculate prices, discounts or totals.
const quantity = new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 });
const finite = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const text = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

const statuses: Record<Quote['status'], string> = {
  draft: 'Draft', pending_approval: 'Pending internal approval', approved: 'Approved internally',
  rejected: 'Rejected internally', sent: 'Marked as sent', expired: 'Expired',
};

const date = (value: Date) => {
  if (!(value instanceof Date) || Number.isNaN(value.getTime())) {
    throw new Error('The saved quote has an invalid date. Review the quote before making a customer copy.');
  }
  return value.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
};

/** Allowlisted customer output. Notes, prompts, rules, costs and metadata stay internal. */
export function savedQuoteCustomerHTML(quote: Quote): string {
  if (!text(quote.quoteNumber) || !text(quote.customerName) || !Object.hasOwn(statuses, quote.status)
    || !quote.items?.length || ![quote.subtotal, quote.discountTotal, quote.taxTotal, quote.feesTotal, quote.total].every(finite)
    || quote.items.some(item => !text(item.productName) || !finite(item.quantity) || item.quantity <= 0
      || ![item.unitPrice, item.discount, item.total].every(finite))) {
    throw new Error('The saved quote is incomplete. Review its customer, items and amounts before making a customer copy.');
  }

  if (!quote.currency || !/^[A-Z]{3}$/.test(quote.currency)) {
    throw new Error('The saved quote has no valid currency. Confirm its currency before making a customer copy.');
  }
  const decimal = new Intl.NumberFormat('en-US', {
    style: 'currency', currency: quote.currency, minimumFractionDigits: 2, maximumFractionDigits: 20,
  });
  const money = (value: number) => decimal.format(value === 0 ? 0 : value);

  const hasLineDiscounts = quote.items.some(item => item.discount !== 0);
  const rows = quote.items.map(item => `<tr>
    <td class="item"><strong>${escapeHTML(item.productName)}</strong>${text(item.productSku) ? `<span class="sku">${escapeHTML(item.productSku)}</span>` : ''}</td>
    <td data-label="Quantity">${quantity.format(item.quantity)}</td>
    <td data-label="Unit price">${money(item.unitPrice)}</td>
    ${hasLineDiscounts ? `<td data-label="Line discount">${money(item.discount)}</td>` : ''}
    <td data-label="Line total">${money(item.total)}</td>
  </tr>`).join('');
  const warning = quote.status === 'draft' || quote.status === 'pending_approval'
    ? 'This quote is awaiting internal approval.'
    : quote.status === 'rejected' || quote.status === 'expired'
      ? 'This quote is not available for acceptance. Request an updated quote.' : '';
  const summary = [
    ['Subtotal', money(quote.subtotal)], ['Discount', money(-quote.discountTotal)],
    ['Tax', money(quote.taxTotal)], ['Fees', money(quote.feesTotal)],
  ].map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('');

  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escapeHTML(quote.quoteNumber)} | Customer quote</title>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; color: #172033; background: #f2f4f7; font: 15px/1.55 Arial, sans-serif; }
  main { max-width: 900px; margin: 24px auto; padding: 40px; background: white; }
  header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 2px solid #172033; padding-bottom: 24px; }
  h1 { font-size: 32px; line-height: 1.2; margin: 4px 0 10px; }
  h2 { margin: 0 0 8px; font-size: 18px; }
  p { margin: 4px 0; }
  .eyebrow, .sku, footer { color: #596479; font-size: 12px; }
  .eyebrow { text-transform: uppercase; letter-spacing: .08em; }
  .identity { text-align: right; max-width: 55%; }
  .identity strong, .customer, .item, .terms { overflow-wrap: anywhere; }
  .status { display: inline-block; padding: 4px 10px; margin-top: 8px; background: #eef2f8; border: 1px solid #cbd5e1; border-radius: 6px; font-size: 12px; }
  .customer { margin: 28px 0; }
  .warning { border-left: 3px solid #a16207; padding: 12px 16px; background: #fff8e7; margin: 20px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 14px; }
  th { font-size: 12px; color: #596479; background: #f4f6f9; }
  th, td { text-align: right; padding: 12px 10px; border-bottom: 1px solid #dce2ea; vertical-align: top; }
  th:first-child, td:first-child { text-align: left; width: 42%; }
  .sku { display: block; margin-top: 3px; }
  tbody tr { break-inside: avoid; }
  .totals { width: 320px; max-width: 100%; margin: 24px 0 24px auto; break-inside: avoid; }
  .totals div { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; }
  dd { margin: 0; text-align: right; }
  .total { font-size: 22px; font-weight: bold; border-top: 2px solid #172033; margin-top: 8px; padding-top: 14px !important; }
  .terms { border-top: 1px solid #dce2ea; padding-top: 20px; white-space: pre-wrap; }
  footer { margin-top: 32px; padding-top: 16px; border-top: 1px solid #dce2ea; }
  @media screen and (max-width: 600px) {
    main { padding: 24px 18px; margin: 0; }
    header { flex-direction: column; gap: 12px; }
    .identity { text-align: left; max-width: 100%; }
    table, tbody, tr, td { display: block; width: 100%; }
    thead { display: none; }
    tr { padding: 14px 0; border-bottom: 1px solid #dce2ea; }
    td { display: flex; justify-content: space-between; gap: 12px; border: 0; padding: 4px 0; }
    td::before { content: attr(data-label); color: #596479; text-align: left; }
    td:first-child { display: block; width: 100%; padding-bottom: 10px; }
    td:first-child::before { content: none; }
    .totals { width: 100%; }
  }
  @page { size: auto; margin: 16mm; }
  @media print {
    body { background: white; font-size: 11pt; }
    main { margin: 0; padding: 0; max-width: none; }
    thead { display: table-header-group; }
    h2 { break-after: avoid; }
  }
</style></head><body><main>
  <header><div><p class="eyebrow">Customer copy</p><h1>Quote</h1><p class="status">${statuses[quote.status]}</p></div>
    <div class="identity"><strong>${escapeHTML(quote.quoteNumber)}</strong><p>Created ${date(quote.createdAt)}</p><p>Currency: ${quote.currency}</p>
    ${quote.validUntil ? `<p>Valid until ${date(quote.validUntil)}</p>` : ''}</div></header>
  ${warning ? `<p class="warning">${warning}</p>` : ''}
  <section class="customer"><p class="eyebrow">Prepared for</p><h2>${escapeHTML(quote.customerName)}</h2>
    ${text(quote.customerEmail) ? `<p>${escapeHTML(quote.customerEmail)}</p>` : ''}</section>
  <table aria-label="Quoted items"><thead><tr><th scope="col">Item</th><th scope="col">Quantity</th><th scope="col">Unit price</th>
    ${hasLineDiscounts ? '<th scope="col">Line discount</th>' : ''}<th scope="col">Line total</th></tr></thead><tbody>${rows}</tbody></table>
  <dl class="totals">${summary}<div class="total"><dt>Total</dt><dd>${money(quote.total)}</dd></div></dl>
  ${text(quote.terms) ? `<section class="terms"><h2>Terms</h2><p>${escapeHTML(quote.terms)}</p></section>` : ''}
  <footer>Prepared with DocuScout</footer>
</main></body></html>`;
}
