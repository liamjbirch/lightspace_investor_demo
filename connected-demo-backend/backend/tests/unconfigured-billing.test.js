const http = require('node:http');
process.env.NODE_ENV = 'production';
process.env.DOCUSCOUT_SECRET_SOURCE = 'environment';
// initializeApp skips database access. This URL is a fixture, never contacted.
process.env.POSTGRES_URL = 'postgresql://fixture:fixture@127.0.0.1:1/docuscout_restore_fixture';
process.env.JWT_SECRET = 'unconfigured-fixture-access-secret-at-least-32';
process.env.JWT_REFRESH_SECRET = 'unconfigured-fixture-refresh-secret-at-least-32';
process.env.SKIP_MIGRATIONS = 'true';
process.env.SKIP_DB_INIT = 'true';
process.env.LOG_STDOUT_ONLY = 'true';
process.env.LOG_LEVEL = 'error';
process.env.AWS_EC2_METADATA_DISABLED = 'true';
delete process.env.STRIPE_SECRET_KEY;
delete process.env.STRIPE_WEBHOOK_SECRET;
let server, origin, token;
beforeAll(async () => {
  const app = await require('../dist/index').initializeApp({ listen: false });
  token = require('../dist/middleware/auth').generateAccessToken({
    id: 'fixture', email: 'fixture@example.invalid', role: 'sales',
  });
  server = http.createServer(app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
});
afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
});
test('starts the complete original API when the archived Stripe configuration is empty', async () => {
  const response = await fetch(origin + '/api/health', { headers: { 'x-forwarded-proto': 'https' } });
  expect(response.status).toBe(200);
});
test('rejects callbacks explicitly instead of inventing payment credentials', async () => {
  const response = await fetch(origin + '/api/billing/webhook', { method: 'POST', headers: { 'x-forwarded-proto': 'https' } });
  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({ error: 'Billing is not configured' });
});
test('retains customer authentication before the billing availability check', async () => {
  const anonymous = await fetch(origin + '/api/billing/subscription', { headers: { 'x-forwarded-proto': 'https' } });
  expect(anonymous.status).toBe(401);
  const authenticated = await fetch(origin + '/api/billing/subscription', {
    headers: { 'x-forwarded-proto': 'https', authorization: `Bearer ${token}` },
  });
  expect(authenticated.status).toBe(503);
});
