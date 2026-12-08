const { readFileSync, readdirSync } = require('node:fs');
const path = require('node:path');
const http = require('node:http');
const { Pool } = require('pg');
const { randomUUID } = require('node:crypto');

// These tests write fixtures. Require an explicitly named local disposable DB.
const fixtureUrl = process.env.DOCUSCOUT_FIXTURE_DATABASE_URL;
if (!fixtureUrl) throw new Error('Set DOCUSCOUT_FIXTURE_DATABASE_URL to a new local docuscout_restore_fixture database');
const dbUrl = new URL(fixtureUrl);
if (!['127.0.0.1', 'localhost'].includes(dbUrl.hostname) || dbUrl.pathname !== '/docuscout_restore_fixture') {
  throw new Error('Fixture tests refuse nonlocal or nonfixture databases');
}
process.env.NODE_ENV = 'production';
process.env.DOCUSCOUT_SECRET_SOURCE = 'environment';
process.env.POSTGRES_URL = fixtureUrl;
process.env.JWT_SECRET = 'fixture-only-access-secret-at-least-32-characters';
process.env.JWT_REFRESH_SECRET = 'fixture-only-refresh-secret-at-least-32-characters';
process.env.STRIPE_SECRET_KEY = 'sk_test_standalone_fixture_no_provider_calls';
process.env.SKIP_MIGRATIONS = 'true';
process.env.SKIP_DB_INIT = 'true';
process.env.LOG_STDOUT_ONLY = 'true';
process.env.LOG_LEVEL = 'error';
process.env.AWS_EC2_METADATA_DISABLED = 'true';
process.env.DOCUSCOUT_WEB_ROOT = path.resolve(__dirname, '../../dist');

let runtime, server, origin, token, productId, quoteId;
let databaseClosed = false;
const fixtureEmail = `restoration-${randomUUID()}@example.invalid`;
const fixturePassword = 'RestorationFixture-Only-928!';
const quoteNumber = `RESTORE-${randomUUID()}`;

async function request(route, { method = 'GET', body, authenticated = false, headers = {} } = {}) {
  const response = await fetch(origin + route, {
    method, redirect: 'manual',
    headers: {
      'x-forwarded-proto': 'https', 'content-type': 'application/json',
      ...(authenticated ? { authorization: `Bearer ${token}` } : {}), ...headers,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let data = text;
  try { data = JSON.parse(text); } catch {}
  return { status: response.status, headers: response.headers, data };
}

beforeAll(async () => {
  const fixture = new Pool({ connectionString: fixtureUrl });
  try {
    const existing = await fixture.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'");
    if (Number(existing.rows[0].count) !== 0) throw new Error('Fixture DB must be empty; no automatic cleanup is performed');
    // Original installs use the base schema, then the unmodified incremental SQL.
    await fixture.query(readFileSync(path.resolve(__dirname, '../../database/schema.sql'), 'utf8'));
    // Execute the actual recovered SQL files, unmodified, in the disposable DB only.
    for (const filename of readdirSync(path.resolve(__dirname, '../migrations')).filter(name => name.endsWith('.sql')).sort()) {
      // The recovered base schema already contains this non-idempotent addition.
      if (filename === '012_add_product_description.sql') {
        const column = await fixture.query("SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='description'");
        expect(column.rows).toEqual([{ data_type: 'text' }]);
        continue;
      }
      await fixture.query(readFileSync(path.resolve(__dirname, '../migrations', filename), 'utf8'));
    }
  } finally { await fixture.end(); }
  runtime = await require('../dist/standalone').createStandaloneApp();
  server = http.createServer(runtime.app);
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
}, 30000);

afterAll(async () => {
  if (server) {
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
  if (runtime && !databaseClosed) await runtime.closeDatabase();
});

test('starts the complete original app in production without loading AWS secrets or startup migrations', async () => {
  expect((await request('/ready')).data).toEqual({ status: 'ready' });
  expect((await request('/api/health')).status).toBe(200);
  const { getPool } = require('../dist/config/database');
  expect((await getPool().query('SELECT count(*) FROM schema_migrations')).rows[0].count).toBe('0');
  expect((await getPool().query('SELECT count(*) FROM organizations')).rows[0].count).toBe('0');
});

test('serves the original frontend and deep links with security headers', async () => {
  const expected = readFileSync(path.resolve(__dirname, '../../dist/index.html'), 'utf8');
  for (const route of ['/', '/login', '/signup', '/dashboard']) {
    const response = await request(route);
    expect(response.status).toBe(200);
    expect(response.data).toBe(expected);
    expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  }
  expect((await request('/assets/absent.js')).status).toBe(404);
  const insecure = await request('/', { headers: { 'x-forwarded-proto': 'http' } });
  expect(insecure.status).toBe(301);
});

test('retains authentication on catalog, quotes and customer billing', async () => {
  for (const route of ['/api/products', '/api/quotes', '/api/billing/subscription', '/api/absent']) {
    expect((await request(route)).status).toBe(401);
  }
});

test('creates an original account and signs in against real PostgreSQL', async () => {
  const signup = await request('/api/auth/signup', { method: 'POST', body: {
    email: fixtureEmail, password: fixturePassword, firstName: 'Recovery', lastName: 'Fixture',
    organizationName: 'Disposable restoration acceptance fixture',
  }});
  expect(signup.status).toBe(201);
  expect(signup.headers.get('set-cookie')).toMatch(/HttpOnly/);
  const login = await request('/api/auth/login', { method: 'POST', body: { email: fixtureEmail, password: fixturePassword } });
  expect(login.status).toBe(200);
  token = login.data.accessToken;
  expect(typeof token).toBe('string');
  expect((await request('/api/auth/me', { authenticated: true })).status).toBe(200);
});

test('creates and reads a catalog product using the original database service', async () => {
  const create = await request('/api/products', { method: 'POST', authenticated: true, body: {
    sku: 'RESTORE-FIXTURE-001', name: 'Disposable fixture product', listPrice: 125,
    costPrice: 80, stock: 5, active: true, description: 'Test data only',
  }});
  expect(create.status).toBe(201);
  productId = create.data.data.id;
  const get = await request(`/api/products/${productId}`, { authenticated: true });
  expect(get.status).toBe(200);
  expect(get.data.data.sku).toBe('RESTORE-FIXTURE-001');
  const list = await request('/api/products?search=RESTORE-FIXTURE-001', { authenticated: true });
  expect(list.status).toBe(200);
  expect(list.data.data.some(product => product.id === productId)).toBe(true);
});

test('persists and retrieves an original quote with its version and line items', async () => {
  const create = await request('/api/quotes', { method: 'POST', authenticated: true, body: {
    quoteNumber, customerId: randomUUID(), customerName: 'Disposable fixture buyer',
    customerEmail: 'fixture-buyer@example.invalid', subtotal: 250, discountTotal: 0,
    taxTotal: 20, feesTotal: 0, total: 270, currency: 'USD', status: 'draft',
    lineItems: [{ productId, name: 'Disposable fixture product', sku: 'RESTORE-FIXTURE-001',
      quantity: 2, unitPrice: 125, costBasis: 80, lineDiscountTotal: 0, lineTaxTotal: 20, lineTotal: 270 }],
  }});
  expect(create.status).toBe(201);
  quoteId = create.data.quote.id;
  const get = await request(`/api/quotes/${quoteId}`, { authenticated: true });
  expect(get.status).toBe(200);
  expect(get.data.quote.quoteNumber).toBe(quoteNumber);
  expect(Number(get.data.quote.total)).toBe(270);
  expect(get.data.quote.lineItems).toHaveLength(1);
  const { getPool } = require('../dist/config/database');
  const stored = await getPool().query('SELECT count(*) FROM quote_versions WHERE quote_id=$1', [quoteId]);
  expect(stored.rows[0].count).toBe('1');
});

test('uses the recovered partial SKU index for normalized upserts without duplicate products', async () => {
  const update = await request('/api/products', { method: 'POST', authenticated: true, body: {
    sku: ' restore-fixture-001 ', name: 'Updated disposable product', listPrice: 125,
    costPrice: 80, stock: 6, active: true,
  }});
  expect(update.status).toBe(201);
  expect(update.data.data.id).toBe(productId);
  const { getPool } = require('../dist/config/database');
  expect((await getPool().query('SELECT count(*) FROM products')).rows[0].count).toBe('1');
});

test('refuses startup when restoration write protection or required secrets are missing', async () => {
  process.env.SKIP_MIGRATIONS = 'false';
  try {
    await expect(require('../dist/standalone').createStandaloneApp()).rejects.toThrow('SKIP_MIGRATIONS=true');
  } finally { process.env.SKIP_MIGRATIONS = 'true'; }
  const secret = process.env.JWT_SECRET;
  delete process.env.JWT_SECRET;
  try {
    await expect(require('../dist/config/secrets').initializeSecrets()).rejects.toThrow('JWT_SECRET');
  } finally { process.env.JWT_SECRET = secret; }
});

test('keeps organizations isolated when reading the saved quote', async () => {
  const other = await request('/api/auth/signup', { method: 'POST', body: {
    email: `other-${randomUUID()}@example.invalid`, password: fixturePassword,
    firstName: 'Other', lastName: 'Fixture', organizationName: 'Different fixture company',
  }});
  expect(other.status).toBe(201);
  const response = await request(`/api/quotes/${quoteId}`, { headers: { authorization: `Bearer ${other.data.accessToken}` } });
  expect(response.status).toBe(404);
});

test('reports unavailable when the real database connection is closed', async () => {
  await runtime.closeDatabase();
  databaseClosed = true;
  expect((await request('/ready')).status).toBe(503);
});
