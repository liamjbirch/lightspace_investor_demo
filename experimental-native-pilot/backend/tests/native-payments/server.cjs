const express = require('express'), http = require('node:http');
if (process.env.NATIVE_BROWSER_ACCEPTANCE === '1') {
    const assert = require('node:assert/strict'), database = new URL(process.env.POSTGRES_URL);
    assert.equal(process.env.NODE_ENV, 'test');
    assert.ok(!process.env.FLY_APP_NAME && ['postgres:', 'postgresql:'].includes(database.protocol) && !database.search && !database.hash);
    assert.equal(database.hostname, '127.0.0.1');
    assert.match(database.pathname, /^\/docuscout_saved_quote_fixture_native_[a-z0-9_]+$/);
}
const { authenticate } = require('../../dist/middleware/auth');
const { nativePaymentRouter } = require('../../dist/nativePayments/router');
const { NativePayments } = require('../../dist/nativePayments/service');
const { FixtureProvider } = require('./provider.cjs');
const pool = require('../../dist/config/database').default;
const app = express(), service = new NativePayments(new FixtureProvider());
app.post('/fixture-notification', express.raw({ type: 'application/json', limit: '16kb' }), async (req, res) => {
    try {
        res.json(await service.notification(req.body, req.get('x-fixture-signature')));
    }
    catch (e) {
        res.status(e.status || 503).json({ error: e.message });
    }
});
app.use(express.json({ limit: '16kb' }));
app.use('/api/native', authenticate, nativePaymentRouter(service));
app.use('/api/closed', authenticate, nativePaymentRouter());
if (process.env.NATIVE_BROWSER_ACCEPTANCE === '1') {
    // Explicit local acceptance entrypoint only. Production construction remains closed.
    app.use('/api/lightspace-native', authenticate, nativePaymentRouter(process.env.NATIVE_BROWSER_CLOSED === '1' ? undefined : service));
    app.use('/api/auth', require('../../dist/routes/auth').default);
    app.use('/api/quotes', authenticate, require('../../dist/routes/quotes').default);
    app.use('/api/products', authenticate, require('../../dist/routes/products').default);
    app.use('/api/user', authenticate, require('../../dist/routes/user').default);
    const path = require('node:path'), frontend = path.resolve(__dirname, '../../../dist');
    app.use(express.static(frontend));
    app.get(['/lightspace/orders', '/lightspace/orders/:id', '/lightspace/orders/:id/correction', '/quotes', '/login'], (_req, res) => res.sendFile(path.join(frontend, 'index.html')));
}
const server = http.createServer(app);
server.listen(0, '127.0.0.1', () => process.send?.({ port: server.address().port }));
process.on('SIGTERM', () => { server.closeIdleConnections(); server.close(async () => { await pool.end(); process.exit(0); }); server.closeAllConnections(); });
