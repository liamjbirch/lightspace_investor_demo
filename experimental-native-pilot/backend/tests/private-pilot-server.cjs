const assert = require('node:assert/strict'), path = require('node:path');
const root = process.env.PILOT_SOURCE_ROOT;
const database = new URL(process.env.POSTGRES_URL);
assert.equal(process.env.NODE_ENV, 'test');
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/docuscout_saved_quote_fixture_native_pilot_[a-z0-9_]+$/);
assert.ok(!process.env.FLY_APP_NAME && !database.search && !database.hash);
const express = require('express'), app = express();
app.use(require('cookie-parser')());
app.use(express.json({ limit: '64kb' }));
const load = p => require(path.join(root, 'backend/dist', p));
const { authenticate } = load('middleware/auth');
if (!process.env.PILOT_BASELINE) app.use('/api', load('services/privatePilot').privatePilotSurface);
app.use('/api/auth', load('routes/auth').default);
app.use('/api', authenticate);
if (!process.env.PILOT_BASELINE) app.use('/api', load('services/privatePilot').privatePilotParticipant);
app.use('/api/products', load('routes/products').default);
app.use('/api/quotes', load('middleware/paidAccess').paidQuoteAccess, load('routes/quotes').default);
app.use('/api/user', load('routes/user').default);
const { NativePayments } = load('nativePayments/service');
const { nativePaymentRouter } = load('nativePayments/router');
const { FixtureProvider } = require(path.join(root, 'backend/tests/native-payments/provider.cjs'));
app.use('/api/lightspace-native', nativePaymentRouter(new NativePayments(new FixtureProvider())));
app.use('/api/closed', nativePaymentRouter());
if (process.env.PILOT_BROWSER_REHEARSAL === '1') {
  const frontend = path.join(root, 'dist');
  app.use(express.static(frontend));
  app.get(['/login', '/dashboard', '/rules', '/quotes', '/lightspace/orders', '/lightspace/orders/:id'],
    (_req, res) => res.sendFile(path.join(frontend, 'index.html')));
}
const server = app.listen(0, '127.0.0.1', () => process.send({ port: server.address().port }));
process.on('SIGTERM', () => {
  server.closeIdleConnections();
  server.close(async () => { await load('config/database').default.end(); process.exit(0); });
  server.closeAllConnections();
});
