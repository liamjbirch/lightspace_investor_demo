const http = require('node:http');
const express = require('express');
const Stripe = require('stripe');

// Synthetic fixtures only. Keep production boot behavior, but never load AWS
// credentials, migrate a database or initialize unrelated integration clients.
process.env.NODE_ENV = 'production';
process.env.JWT_SECRET = 'local-test-access-secret-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'local-test-refresh-secret-at-least-32-characters';
process.env.STRIPE_SECRET_KEY = 'sk_test_local_callback_fixture';
process.env.STRIPE_WEBHOOK_SECRET = 'whsec_local_callback_fixture';
process.env.SKIP_MIGRATIONS = 'true';
process.env.SKIP_DB_INIT = 'true';

jest.mock('../dist/config/secrets', () => ({
  initializeSecrets: jest.fn().mockResolvedValue({}),
}));
jest.mock('../dist/services/billingFulfillment', () => ({
  fulfillBillingEvent: jest.fn().mockResolvedValue({ outcome: 'persisted' }),
  readBillingSubscription: jest.fn(),
  BillingContractError: class extends Error {},
}));
jest.mock('../dist/utils/logger', () => ({
  logger: { info: jest.fn(), warn: jest.fn(), error: jest.fn(), debug: jest.fn() },
}));

// Keep the real application initializer, authentication/security middleware,
// billing route and Stripe signature verifier. Fulfillment is a spy here; the
// separate signed PostgreSQL acceptance uses the real persistence service. Unrelated route modules
// are replaced, so no customer data or provider connection is needed.
for (const route of [
  'auth', 'ai', 'voice', 'sms', 'slack', 'teams', 'connect', 'quotes',
  'health', 'products', 'integrations', 'postgresIntegration', 'rules',
  'customerTiers', 'channels', 'voiceQuote', 'user', 'admin', 'aiBusinessRules',
]) {
  jest.doMock(`../dist/routes/${route}`, () => {
    const router = express.Router();
    router.get('/', (_req, res) => res.json({ fixture: route }));
    return { __esModule: true, default: router };
  });
}

const { fulfillBillingEvent } = require('../dist/services/billingFulfillment');
const { generateAccessToken } = require('../dist/middleware/auth');
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY);
const event = {
  id: 'evt_local_callback_fixture',
  object: 'event',
  type: 'checkout.session.completed',
  data: { object: { id: 'cs_local_fixture', customer: 'cus_local_fixture', metadata: {} } },
};
// Whitespace and non-ASCII content ensure parsing/stringifying cannot replace
// the exact bytes Stripe signed.
const payload = JSON.stringify({ ...event, fixture: 'café 🌱' }, null, 2) + '\n';
const token = generateAccessToken({ id: 'test-user', email: 'test@example.invalid', role: 'user' });
let server;
let origin;

function signature(body = payload, timestamp = Math.floor(Date.now() / 1000), secret = process.env.STRIPE_WEBHOOK_SECRET) {
  return stripe.webhooks.generateTestHeaderString({ payload: body, timestamp, secret });
}

async function request(path, { method = 'POST', body = payload, headers = {} } = {}) {
  const response = await fetch(origin + path, {
    method,
    body: method === 'GET' ? undefined : body,
    headers: { 'content-type': 'application/json', 'x-forwarded-proto': 'https', ...headers },
    redirect: 'manual',
  });
  const text = await response.text();
  let parsed = text;
  try { parsed = JSON.parse(text); } catch {}
  return { status: response.status, body: parsed };
}

beforeAll(async () => {
  // The original initializer starts a listener. Suppress just that listener;
  // serve the returned original Express app on an isolated loopback port.
  const listen = jest.spyOn(express.application, 'listen').mockImplementation(() => ({}));
  let app;
  try { app = await require('../dist/index').initializeApp(); }
  finally { listen.mockRestore(); }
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
beforeEach(() => jest.clearAllMocks());

test('accepts a legitimately signed Stripe callback without a customer session', async () => {
  expect(await request('/api/billing/webhook', { headers: { 'stripe-signature': signature() } }))
    .toEqual({ status: 200, body: { received: true, outcome: 'persisted' } });
  expect(fulfillBillingEvent).toHaveBeenCalledWith(expect.objectContaining({ id: event.id }));
});

test('verifies the exact signed bytes even when a valid customer session is present', async () => {
  expect(await request('/api/billing/webhook', {
    headers: { 'stripe-signature': signature(), authorization: `Bearer ${token}` },
  })).toEqual({ status: 200, body: { received: true, outcome: 'persisted' } });
});

test.each([
  ['missing signature', () => ({}), payload],
  ['wrong signing secret', () => ({ 'stripe-signature': signature(payload, Math.floor(Date.now() / 1000), 'whsec_wrong_fixture') }), payload],
  ['modified signed bytes', () => ({ 'stripe-signature': signature() }), payload.replace('café', 'tampered')],
  ['stale replay', () => ({ 'stripe-signature': signature(payload, Math.floor(Date.now() / 1000) - 600) }), payload],
])('rejects %s before processing the event', async (_name, headers, body) => {
  const response = await request('/api/billing/webhook', { headers: headers(), body });
  expect(response.status).toBe(400);
  expect(response.body).toMatch(/Webhook Error:/);
  if (_name === 'stale replay') expect(response.body).toMatch(/Timestamp outside the tolerance zone/);
  expect(fulfillBillingEvent).not.toHaveBeenCalled();
});

test('rejects a request when the JSON parser did not capture a raw body', async () => {
  const response = await request('/api/billing/webhook', {
    headers: { 'content-type': 'text/plain', 'stripe-signature': signature() },
  });
  expect(response.status).toBe(400);
  expect(fulfillBillingEvent).not.toHaveBeenCalled();
});

test('preserves acknowledgement of legitimate freshly signed Stripe retries', async () => {
  for (let delivery = 0; delivery < 2; delivery++) {
    expect(await request('/api/billing/webhook', { headers: { 'stripe-signature': signature() } }))
      .toEqual({ status: 200, body: { received: true, outcome: 'persisted' } });
  }
  // This verifies the existing response contract, not durable event deduplication
  // or paid fulfillment; those are covered by separate real-PostgreSQL acceptance.
});

test('fails closed if the configured signing secret is missing', async () => {
  const header = signature();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  delete process.env.STRIPE_WEBHOOK_SECRET;
  try {
    expect(await request('/api/billing/webhook', { headers: { 'stripe-signature': header } }))
      .toEqual({ status: 500, body: 'Webhook secret not configured' });
  } finally { process.env.STRIPE_WEBHOOK_SECRET = secret; }
  expect(fulfillBillingEvent).not.toHaveBeenCalled();
});

test.each([
  ['/api/billing/create-checkout-session', 'POST'],
  ['/api/billing/create-portal-session', 'POST'],
  ['/api/billing/subscription', 'GET'],
  ['/api/quotes', 'GET'],
  ['/api/billing/webhook/extra', 'POST'],
  ['/api/billing/webhook', 'GET'],
])('keeps session authentication on %s %s', async (path, method) => {
  expect((await request(path, { method })).status).toBe(401);
});

test('continues to admit a valid customer session to protected application routes', async () => {
  expect(await request('/api/quotes', { method: 'GET', headers: { authorization: `Bearer ${token}` } }))
    .toEqual({ status: 200, body: { fixture: 'quotes' } });
});
