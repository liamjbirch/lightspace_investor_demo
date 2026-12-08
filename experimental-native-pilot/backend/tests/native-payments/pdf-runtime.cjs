// Pipe into the built nonroot production image with --network none. Fictional renderer smoke only.
const assert = require('node:assert/strict');
assert.equal(process.getuid(), 1000);
const { savedQuoteCustomerHTML } = require('./dist/nativePayments/originalCustomerCopy');
const { customerPDF } = require('./dist/nativePayments/customerExports');
const { createHash } = require('node:crypto');
const copy = { quoteNumber: 'FICTIONAL-RUNTIME-PDF', customerName: 'Fictional Érable 温度', status: 'approved', currency: 'JPY', createdAt: new Date('2026-11-20T00:00:00Z'), subtotal: 100.25, discountTotal: 5.5, taxTotal: 2.25, feesTotal: 3.75, total: 100.75,
    items: [{ productName: 'Fictional sensor', productSku: '00123', quantity: 1, unitPrice: 100.25, discount: 5.5, total: 94.75 }] };
const html = savedQuoteCustomerHTML(copy), hash = createHash('sha256').update(html).digest('hex');
customerPDF({ html, hash, source: { orderId: 'fictional-runtime-order', correctionId: null, originalScopeHash: 'a'.repeat(64), scopeHash: 'a'.repeat(64), brief: 'Fictional runtime rendering check. No order, provider, account or payment exists.', correctionRequest: null,
    snapshot: { quoteId: 'fictional-runtime-quote', versionId: 'fictional-runtime-version', revision: 1, customerCopy: { ...copy, createdAt: copy.createdAt.toISOString() } } } })
    .then(pdf => { assert.equal(pdf.subarray(0, 5).toString(), '%PDF-'); process.stdout.write(pdf); })
    .catch(error => { console.error(error); process.exitCode = 1; });
