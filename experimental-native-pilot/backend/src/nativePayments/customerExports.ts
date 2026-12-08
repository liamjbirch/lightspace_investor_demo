import { chromium } from 'playwright';
import { NativePaymentError, requireValue as need } from './contract';

export interface DeliverySource {
    orderId: string; correctionId: string | null; originalScopeHash: string; scopeHash: string;
    brief: string; correctionRequest: string | null;
    snapshot: { quoteId: string; versionId: string; revision: number; customerCopy: {
        quoteNumber: string; customerName: string; currency: string; status: string; createdAt: string;
        subtotal: number; discountTotal: number; taxTotal: number; feesTotal: number; total: number;
        items: { productName: string; productSku: string; quantity: number; unitPrice: number; discount: number; total: number }[];
    } };
}
export interface DeliveredCopy { html: string; hash: string; source: DeliverySource }
const decimal = (n: number) => { need(typeof n === 'number' && Number.isFinite(n), 'Invalid saved decimal'); return String(n === 0 ? 0 : n); };
const escapeHTML = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Explicit customer allowlist. Never serialize a quote service record or broad export helper.
export function customerLineData(copy: DeliveredCopy) {
    const s = copy.source, q = s.snapshot, c = q.customerCopy;
    return {
        schema: 'docuscout.customer-lines.v1', decimalEncoding: 'base-10 number strings from the saved customer projection',
        kind: s.correctionId ? 'correction' : 'original', orderId: s.orderId, correctionId: s.correctionId,
        quoteId: q.quoteId, versionId: q.versionId, revision: q.revision,
        quoteNumber: c.quoteNumber, customerName: c.customerName, currency: c.currency, status: c.status, createdAt: c.createdAt,
        originalScopeHash: s.originalScopeHash, scopeHash: s.scopeHash, customerArtifactSha256: copy.hash,
        brief: s.brief, correctionRequest: s.correctionRequest,
        summary: { subtotal: decimal(c.subtotal), discountTotal: decimal(c.discountTotal), taxTotal: decimal(c.taxTotal), feesTotal: decimal(c.feesTotal), total: decimal(c.total) },
        lines: c.items.map((i, index) => ({ lineNumber: index + 1, productName: i.productName, productSku: i.productSku,
            quantity: decimal(i.quantity), unitPrice: decimal(i.unitPrice), discount: decimal(i.discount), total: decimal(i.total) })),
    };
}
export function customerLinesJSON(copy: DeliveredCopy) { return JSON.stringify(customerLineData(copy), null, 2) + '\n'; }

// RFC 4180 quoting from the original helper, with consistent reversible spreadsheet protection.
// Every data cell has ONE added leading apostrophe, including numeric/identifier cells.
// A machine reader removes precisely that prefix after CSV parsing; nothing is trimmed.
// Use JSON for unprefixed data. Formula-like input, whitespace and leading zeroes stay text.
export function customerLinesCSV(copy: DeliveredCopy) {
    const d = customerLineData(copy);
    const { lines, summary, ...identity } = d;
    const rows = lines.map(line => ({ ...identity, ...Object.fromEntries(Object.entries(summary).map(([k, v]) => ['quote_' + k, v])), ...line }));
    const columns = Object.keys(rows[0]);
    const cell = (value: unknown) => '"' + ("'" + (value === null ? '' : String(value))).replace(/"/g, '""') + '"';
    return '\ufeff' + columns.join(',') + '\r\n' + rows.map(row => columns.map(k => cell(row[k])).join(',')).join('\r\n') + '\r\n';
}

let rendering = false;
// One bounded local Chromium job at a time. No navigation, scripts, external fonts or PDF service.
export async function customerPDF(copy: DeliveredCopy): Promise<Buffer> {
    need(!rendering, 'A PDF is being prepared. Please try again shortly.', 503);
    need(Buffer.byteLength(copy.html) <= 262144, 'This quote is too large for PDF export');
    rendering = true;
    let browser: Awaited<ReturnType<typeof chromium.launch>>, deadline: ReturnType<typeof setTimeout>;
    try {
        browser = await chromium.launch({ headless: true, timeout: 10000,
            ...(process.env.DOCUSCOUT_PDF_CHROMIUM_PATH ? { executablePath: process.env.DOCUSCOUT_PDF_CHROMIUM_PATH } : {}),
            args: ['--disable-background-networking', '--disable-component-update', '--disable-default-apps', '--no-first-run'] });
        deadline = setTimeout(() => { void browser.close().catch(() => {}); }, 15000);
        const context = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: 'block', locale: 'en-US', timezoneId: 'UTC' });
        await context.route('**/*', r => r.abort());
        const page = await context.newPage(); page.setDefaultTimeout(10000);
        const s = copy.source, q = s.snapshot, kind = s.correctionId ? 'Delivered correction' : 'Delivered original quote';
        const metadata = `<section class="export-scope"><h2>Order scope and version</h2><p class="export-label">${kind}</p><dl>${[
            ['Order', s.orderId], ['Quote', q.quoteId], ['Version', q.versionId], ['Revision', String(q.revision)],
            ['Scope SHA256', s.scopeHash], ['Original scope SHA256', s.originalScopeHash], ['Customer artifact SHA256', copy.hash],
            ...(s.correctionId ? [['Correction', s.correctionId]] : []),
        ].map(([label, value]) => `<div><dt>${label}</dt><dd>${escapeHTML(value)}</dd></div>`).join('')}</dl><h2>Accepted project brief</h2><p class="export-text">${escapeHTML(s.brief)}</p>${s.correctionRequest ? `<h2>Accepted correction request</h2><p class="export-text">${escapeHTML(s.correctionRequest)}</p>` : ''}<p class="export-note">Catalog quote values describe the customer output. This document is not a payment receipt. Fictional local pilot.</p></section>`;
        const style = `<style>@page { size: A4; margin: 18mm 15mm; }
            body { background:white; } main { margin:0; padding:0; max-width:none; }
            table { table-layout:fixed; font-size:10pt; } th,td { overflow-wrap:anywhere; padding:9px 6px; }
            th:first-child,td:first-child { width:36%; } .item strong,.sku { white-space:pre-wrap; }
            .export-scope { break-before:page; font-size:11pt; } .export-scope h2 { margin:22px 0 10px; }
            .export-scope dl div { margin:10px 0; } .export-scope dt { font-weight:bold; }
            .export-scope dd { text-align:left; overflow-wrap:anywhere; font-size:10pt; }
            .export-text { white-space:pre-wrap; overflow-wrap:anywhere; }
            .export-note,.export-label { color:#596479; font-size:10pt; } .export-note { margin-top:24px; }
            </style>`;
        // The canonical stored HTML and hash remain untouched. Only this in-memory print derivative has metadata/styles.
        const html = copy.html.replace('</head>', style + '</head>').replace('</main>', metadata + '</main>');
        await page.setContent(html, { waitUntil: 'load', timeout: 10000 });
        const pdf = await page.pdf({ format: 'A4', preferCSSPageSize: true, printBackground: true, tagged: true,
            displayHeaderFooter: true,
            headerTemplate: `<div style="font:9px Arial;width:100%;margin:0 15mm;color:#596479">DocuScout | ${kind} | Revision ${q.revision}</div>`,
            footerTemplate: '<div style="font:9px Arial;width:100%;margin:0 15mm;text-align:right;color:#596479">Page <span class="pageNumber"></span> of <span class="totalPages"></span></div>' });
        need(pdf.subarray(0, 5).toString() === '%PDF-' && pdf.byteLength <= 8388608, 'PDF generation failed', 503);
        return pdf;
    } catch (e) {
        if (e instanceof NativePaymentError) throw e;
        throw new NativePaymentError(503, 'PDF could not be prepared. Your delivered quote remains unchanged; please try again.');
    } finally { clearTimeout(deadline); if (browser) await browser.close().catch(() => {}); rendering = false; }
}
