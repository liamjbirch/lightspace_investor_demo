import express from 'express';
import { z, ZodError } from 'zod';
import { NativePayments } from './service';
import { NativePaymentError, productionProvider, digest, requireValue as need } from './contract';
import { customerPDF, customerLinesCSV, customerLinesJSON } from './customerExports';
// Mounted behind the original JWT authentication. The default service cannot make a payment.
export function nativePaymentRouter(service = new NativePayments(productionProvider())) {
    const router = express.Router(), id = z.string().uuid(), hash = z.string().regex(/^[a-f0-9]{64}$/);
    router.use((req, res, next) => {
        res.setHeader('Cache-Control', 'no-store');
        if (!req.user || !req.get('authorization')?.startsWith('Bearer ')) {
            res.status(401).json({ error: 'Authenticated bearer session required' });
            return;
        }
        next();
    });
    const run = (fn: any) => (req: any, res: any, next: any) => Promise.resolve().then(() => fn(req, res)).catch(next);
    const orderId = (req: any) => id.parse(req.params.id);
    router.get('/status', run((_req: any, res: any) => res.json(service.status())));
    router.get('/workspace', run(async (req: any, res: any) => res.json(await service.workspace(req.user))));
    router.post('/orders', run(async (req: any, res: any) => res.json(await service.create(req.user, z.object({ enrollmentId: id, requestKey: id, brief: z.string().trim().min(10).max(4000) }).strict().parse(req.body) as any))));
    router.get('/orders/:id', run(async (req: any, res: any) => res.json(await service.read(req.user, orderId(req)))));
    router.get('/orders/:id/issue-quotes', run(async (req: any, res: any) => res.json(await service.issueQuotes(req.user, orderId(req)))));
    router.post('/orders/:id/issue', run(async (req: any, res: any) => res.json(await service.issue(req.user, orderId(req), z.object({ quoteId: id, versionId: id, expiresAt: z.string().datetime() }).strict().parse(req.body) as any))));
    router.post('/orders/:id/accept-scope', run(async (req: any, res: any) => {
        const b = z.object({ scopeHash: hash, confirm: z.literal(true) }).strict().parse(req.body);
        res.json(await service.acceptScope(req.user, orderId(req), b.scopeHash));
    }));
    router.post('/orders/:id/terms', run(async (req: any, res: any) => { z.object({}).strict().parse(req.body); res.json(await service.prepareTerms(req.user, orderId(req))); }));
    router.post('/orders/:id/accept-terms', run(async (req: any, res: any) => {
        const b = z.object({ termsHash: hash, confirm: z.literal(true) }).strict().parse(req.body);
        res.json(await service.acceptTerms(req.user, orderId(req), b.termsHash));
    }));
    router.post('/orders/:id/reconcile', run(async (req: any, res: any) => { z.object({}).strict().parse(req.body); res.json(await service.reconcile(req.user, orderId(req))); }));
    router.post('/orders/:id/deliver', run(async (req: any, res: any) => { z.object({ confirm: z.literal(true) }).strict().parse(req.body); res.json(await service.deliver(req.user, orderId(req))); }));
    router.get('/orders/:id/customer-copy', run(async (req: any, res: any) => {
        const output = await service.download(req.user, orderId(req));
        res.type('html');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
        res.setHeader('Content-Disposition', 'attachment; filename="docuscout-customer-quote.html"');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(output.html);
    }));
    router.post('/orders/:id/review', run(async (req: any, res: any) => {
        const b = z.object({ artifactHash: hash, confirm: z.literal(true) }).strict().parse(req.body);
        res.json(await service.review(req.user, orderId(req), b.artifactHash));
    }));
    router.get('/orders/:id/correction', run(async (req: any, res: any) => res.json(await service.readCorrection(req.user, orderId(req)))));
    router.get('/orders/:id/correction-quotes', run(async (req: any, res: any) => res.json(await service.correctionQuotes(req.user, orderId(req)))));
    router.post('/orders/:id/correction-request', run(async (req: any, res: any) => {
        const b = z.object({ requestKey: id, request: z.string().trim().min(10).max(2000), confirm: z.literal(true) }).strict().parse(req.body);
        res.json(await service.requestCorrection(req.user, orderId(req), b as any));
    }));
    router.post('/orders/:id/correction-proposal', run(async (req: any, res: any) => {
        const b = z.object({ quoteId: id, versionId: id, withinOriginalScope: z.literal(true) }).strict().parse(req.body);
        res.json(await service.proposeCorrection(req.user, orderId(req), b as any));
    }));
    router.post('/orders/:id/accept-correction', run(async (req: any, res: any) => {
        const b = z.object({ scopeHash: hash, confirm: z.literal(true) }).strict().parse(req.body);
        res.json(await service.acceptCorrection(req.user, orderId(req), b.scopeHash));
    }));
    router.post('/orders/:id/deliver-correction', run(async (req: any, res: any) => {
        z.object({ confirm: z.literal(true) }).strict().parse(req.body);
        res.json(await service.deliverCorrection(req.user, orderId(req)));
    }));
    router.get('/orders/:id/correction-copy', run(async (req: any, res: any) => {
        const output = await service.downloadCorrection(req.user, orderId(req));
        res.type('html');
        res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'");
        res.setHeader('Content-Disposition', 'attachment; filename="docuscout-corrected-quote.html"');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.send(output.html);
    }));
    for (const corrected of [false, true]) {
        router.get(`/orders/:id/${corrected ? 'correction-copy' : 'customer-copy'}/:format`, run(async (req: any, res: any) => {
            const format = z.enum(['pdf', 'csv', 'json']).parse(req.params.format), id = orderId(req);
            const read = () => corrected ? service.downloadCorrection(req.user, id) : service.download(req.user, id);
            const before = await read();
            const bytes = format === 'pdf' ? await customerPDF(before) : format === 'csv' ? customerLinesCSV(before) : customerLinesJSON(before);
            // PDF generation is asynchronous. Recheck eligibility and the exact source before sending any bytes.
            const after = await read();
            need(before.hash === after.hash && digest(before.source) === digest(after.source), 'Delivered quote changed during export');
            res.type(format === 'pdf' ? 'application/pdf' : format === 'csv' ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8');
            res.setHeader('Content-Disposition', `attachment; filename="docuscout-${corrected ? 'corrected' : 'original'}-quote.${format}"`);
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'");
            res.send(bytes);
        }));
    }
    router.post('/orders/:id/refund-request', run(async (req: any, res: any) => {
        const b = z.object({ reason: z.enum(['output-unavailable', 'output-does-not-match', 'duplicate-payment', 'other']), confirm: z.literal(true) }).strict().parse(req.body);
        res.json(await service.requestRefund(req.user, orderId(req), b.reason));
    }));
    router.use((e: any, _req: any, res: any, _next: any) => {
        const status = e instanceof ZodError ? 400 : e instanceof NativePaymentError ? e.status : 503;
        res.status(status).json({ error: e instanceof ZodError ? 'Invalid native payment request' : e instanceof NativePaymentError ? e.message : 'Native payment verification is temporarily unavailable' });
    });
    return router;
}
