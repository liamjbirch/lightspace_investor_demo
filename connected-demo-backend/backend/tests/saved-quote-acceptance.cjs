/* Original browser + real PostgreSQL acceptance. Fictional records only.
 * Refuses nonlocal/nonfixture/nonempty databases. Keeps failed evidence/data.
 * No API stubs. The application subprocess can connect only to fixture PG.
 */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const net = require('node:net');
const { createHash, randomUUID } = require('node:crypto');
const { spawn, execFileSync } = require('node:child_process');
const { Pool } = require('pg');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const backend = path.join(root, 'backend');
const fixtureUrl = process.env.DOCUSCOUT_FIXTURE_DATABASE_URL;
assert.ok(fixtureUrl, 'Provide a new local disposable fixture database');
const database = new URL(fixtureUrl);
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/docuscout_saved_quote_fixture(?:_[a-z0-9_]+)?$/);
const output = path.resolve(process.env.DOCUSCOUT_ACCEPTANCE_OUTPUT || 'saved-quote-evidence');
assert.ok(!fs.existsSync(output), 'Evidence directory must be new; preserve prior attempts');
fs.mkdirSync(output, { recursive: true });
const image = process.env.DOCUSCOUT_ACCEPTANCE_IMAGE;
const verifyProfitability = process.env.DOCUSCOUT_ACCEPTANCE_PROFITABILITY === 'true';
const pool = new Pool({ connectionString: fixtureUrl });
const sha = data => createHash('sha256').update(data).digest('hex');
const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim();
const evidence = {
  startedAt: new Date().toISOString(), source: git('rev-parse', 'HEAD'),
  workingDiffSha256: sha(execFileSync('git', ['diff', 'HEAD'], { cwd: root })),
  originalFrontendRevision: 'f64c6bf1e0db57150655cf67853d8bdd97e7b795',
  frontendChanges: git('diff', '--name-only', 'f64c6bf1e0db57150655cf67853d8bdd97e7b795', '--', 'src'),
  mode: image ? 'linux-container' : 'local-node-process', image: image || null,
  verifyProfitability,
  node: process.version, platform: `${process.platform}/${process.arch}`,
  playwright: require('playwright/package.json').version,
  harnessSha256: sha(fs.readFileSync(__filename)),
  outboundGuardSha256: sha(fs.readFileSync(path.join(__dirname, 'outbound-guard.cjs'))),
  fixtureDatabase: database.pathname.slice(1), schema: [], stages: [],
  browserErrors: [], browserWarnings: [], blockedBrowserRequests: [], processRuns: [],
  qualification: 'Reconstructed original SQL in an empty fictional database. No recovered production rows, provider delivery, payment or release acceptance.',
};
let app, browser, context, page, origin, appEnv, containerName;
let phase = 'initialize';
function stage(name, result) { evidence.stages.push({ name, ...result }); console.log(`PASS ${name}`); }
const headers = { 'x-forwarded-proto': 'https', 'content-type': 'application/json' };

async function request(route, { method = 'GET', body, token } = {}) {
  const response = await fetch(origin + route, { method, headers: { ...headers, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: response.status, data: await response.json() };
}
async function start() {
  const run = { number: evidence.processRuns.length + 1, start: new Date().toISOString(), output: '' };
  evidence.processRuns.push(run);
  if (image) {
    containerName = `docuscout-quote-fixture-${randomUUID()}`;
    app = spawn('docker', ['run', '--name', containerName, '--network', 'host', '--memory', '512m', '--cpus', '1', '--read-only', '--tmpfs', '/tmp',
      '--mount', `type=bind,src=${path.join(__dirname, 'outbound-guard.cjs')},dst=/fixture/outbound-guard.cjs,readonly`,
      ...Object.entries(appEnv).flatMap(([key, value]) => ['-e', `${key}=${value}`]), image,
      'node', '--require', '/fixture/outbound-guard.cjs', 'dist/standalone.js'], { stdio: ['ignore', 'pipe', 'pipe'] });
  } else {
    app = spawn(process.execPath, ['--require', path.join(__dirname, 'outbound-guard.cjs'), 'dist/standalone.js'], {
      cwd: backend, env: { PATH: process.env.PATH, HOME: output, ...appEnv }, stdio: ['ignore', 'pipe', 'pipe'],
    });
  }
  app.stdout.on('data', data => { run.output += data; });
  app.stderr.on('data', data => { run.output += data; });
  app.on('exit', (code, signal) => { run.exitCode = code; run.signal = signal; });
  for (let attempt = 0; attempt < 100; attempt++) {
    if (app.exitCode !== null) throw new Error(`App exited before readiness (${app.exitCode}); see process log`);
    let ready = false;
    try { ready = (await request('/ready')).status === 200; } catch {}
    if (ready) {
      assert.match(run.output, /FIXTURE_OUTBOUND_GUARD_READY/);
      if (image) {
        run.imageId = execFileSync('docker', ['inspect', containerName, '--format', '{{.Image}}'], { encoding: 'utf8' }).trim();
        run.imagePlatform = execFileSync('docker', ['image', 'inspect', run.imageId, '--format', '{{.Os}}/{{.Architecture}}'], { encoding: 'utf8' }).trim();
        assert.equal(execFileSync('docker', ['exec', containerName, 'id', '-u'], { encoding: 'utf8' }).trim(), '1000');
        run.runtimeEntrySha256 = execFileSync('docker', ['exec', containerName, 'sha256sum', '/app/backend/dist/standalone.js'], { encoding: 'utf8' }).trim().split(' ')[0];
        run.node = execFileSync('docker', ['exec', containerName, 'node', '--version'], { encoding: 'utf8' }).trim();
        if (verifyProfitability) run.profitabilityModuleSha256 = execFileSync('docker', ['exec', containerName, 'sha256sum', '/app/backend/dist/utils/quoteProfitability.js'], { encoding: 'utf8' }).trim().split(' ')[0];
      } else {
        run.runtimeEntrySha256 = sha(fs.readFileSync(path.join(backend, 'dist/standalone.js')));
        run.node = process.version;
        if (verifyProfitability) run.profitabilityModuleSha256 = sha(fs.readFileSync(path.join(backend, 'dist/utils/quoteProfitability.js')));
      }
      return;
    }
    await new Promise(resolve => setTimeout(resolve, 200));
  }
  throw new Error('Readiness timeout');
}
async function stop() {
  if (!app) return;
  if (app.exitCode === null) {
    const exited = new Promise(resolve => app.once('exit', resolve));
    if (image) execFileSync('docker', ['stop', '--time', '15', containerName], { stdio: 'ignore' });
    else app.kill('SIGTERM');
    await exited;
  }
  const code = app.exitCode;
  if (image) execFileSync('docker', ['rm', containerName], { stdio: 'ignore' });
  app = null;
  assert.equal(code, 0, 'Application must drain cleanly');
}
async function signIn(email, password) {
  if (context) await context.close();
  context = await browser.newContext({ viewport: { width: 1440, height: 1050 }, extraHTTPHeaders: headers, serviceWorkers: 'block' });
  await context.route('**/*', route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    evidence.blockedBrowserRequests.push(new URL(route.request().url()).origin);
    return route.abort('blockedbyclient');
  });
  page = await context.newPage();
  page.on('pageerror', error => evidence.browserErrors.push(error.message));
  page.on('console', message => { if (message.type() === 'warning') evidence.browserWarnings.push(message.text()); });
  await page.goto(origin + '/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.getByRole('link', { name: 'Quotes', exact: true }).click();
  await page.getByRole('button', { name: 'Create Quote', exact: true }).waitFor();
}
async function openSavedQuote(number) {
  await page.getByRole('button', { name: 'Quote Activity', exact: true }).click();
  const response = page.waitForResponse(r => r.url() === `${origin}/api/quotes/${evidence.quoteId}` && r.request().method() === 'GET');
  await page.getByRole('button').filter({ has: page.getByText(number + ' • Fictional Orchard Buyer', { exact: true }) }).click();
  const result = await response;
  assert.equal(result.status(), 200);
  const quote = (await result.json()).quote;
  assert.equal(quote.quoteNumber, number);
  assert.equal(Number(quote.total), 398.5);
  assert.equal(quote.lineItems.length, 2);
  await page.getByRole('heading', { name: 'Fictional Orchard Buyer', exact: true }).waitFor();
  const modal = page.locator('div.fixed.inset-0').filter({ has: page.getByRole('heading', { name: 'Fictional Orchard Buyer', exact: true }) });
  const displayed = await modal.innerText();
  for (const value of ['$398.50', 'Fictional Irrigation Kit', 'Fictional Sensor', '$250.00', '$148.50', '2 x $125.00', '3 x $49.50']) {
    assert.ok(displayed.includes(value), `Saved quote must display ${value}`);
  }
  assert.match(displayed.toLowerCase(), new RegExp(`\\b${quote.status}\\b`));
  if (verifyProfitability) {
    assert.equal(quote.margin, 298.5);
    assert.equal(quote.marginPercent, 74.91);
    assert.ok(displayed.includes('74.9%'));
    assert.ok(displayed.includes('Gross profit: $298.50'));
  }
  return quote;
}
async function snapshot() {
  const id = evidence.quoteId;
  return {
    quote: (await pool.query('SELECT id, org_id, quote_number, status, customer_id, current_version_id, updated_at FROM quotes WHERE id=$1', [id])).rows,
    customer: (await pool.query('SELECT c.id, c.org_id, c.name, c.primary_email FROM customers c JOIN quotes q ON q.customer_id=c.id WHERE q.id=$1', [id])).rows,
    versions: (await pool.query(`SELECT id, version_number, subtotal, discount_total, tax_total, total${verifyProfitability ? ', margin_percent' : ''} FROM quote_versions WHERE quote_id=$1 ORDER BY version_number`, [id])).rows,
    items: (await pool.query(`SELECT sku_snapshot, quantity, unit_price, line_total${verifyProfitability ? ', cost_basis, line_discount_total' : ''} FROM quote_line_items WHERE quote_version_id IN (SELECT id FROM quote_versions WHERE quote_id=$1) ORDER BY sku_snapshot`, [id])).rows,
    history: (await pool.query('SELECT from_status, to_status, actor_type, actor_id FROM quote_status_history WHERE quote_id=$1 ORDER BY created_at', [id])).rows,
    events: (await pool.query("SELECT org_id, event_type, actor_id, payload FROM event_log WHERE entity_id=$1 AND event_type='quote_status_changed' ORDER BY created_at", [id])).rows,
  };
}

(async () => {
  assert.equal((await pool.query("SELECT count(*) FROM information_schema.tables WHERE table_schema='public'")).rows[0].count, '0', 'Fixture database must be empty');
  evidence.postgres = (await pool.query('SELECT version()')).rows[0].version;
  const files = ['database/schema.sql', ...fs.readdirSync(path.join(backend, 'migrations')).filter(f => f.endsWith('.sql')).sort().map(f => `backend/migrations/${f}`)];
  for (const file of files) {
    const sql = fs.readFileSync(path.join(root, file));
    const record = { file, sha256: sha(sql), applied: false };
    evidence.schema.push(record);
    if (file.endsWith('/012_add_product_description.sql')) {
      assert.deepEqual((await pool.query("SELECT data_type FROM information_schema.columns WHERE table_schema='public' AND table_name='products' AND column_name='description'")).rows, [{ data_type: 'text' }]);
      record.reason = 'Original base schema already supplies this non-idempotent addition';
    } else { await pool.query(sql.toString()); record.applied = true; }
  }
  stage('original-schema-fixture', { productionData: false });
  const socket = net.createServer();
  await new Promise(resolve => socket.listen(0, '127.0.0.1', resolve));
  const port = socket.address().port;
  await new Promise(resolve => socket.close(resolve));
  origin = `http://127.0.0.1:${port}`;
  appEnv = {
    NODE_ENV: 'production', PORT: String(port), DOCUSCOUT_SECRET_SOURCE: 'environment',
    POSTGRES_URL: fixtureUrl, DOCUSCOUT_FIXTURE_DATABASE_URL: fixtureUrl,
    JWT_SECRET: `fictional-access-${randomUUID()}`, JWT_REFRESH_SECRET: `fictional-refresh-${randomUUID()}`,
    SKIP_MIGRATIONS: 'true', SKIP_DB_INIT: 'true', LOG_STDOUT_ONLY: 'true', LOG_LEVEL: 'error',
    AWS_EC2_METADATA_DISABLED: 'true', FRONTEND_URL: origin, ALLOWED_ORIGINS: origin,
    DOCUSCOUT_WEB_ROOT: image ? '/app/web' : path.join(root, 'dist'),
  };
  phase = 'start-and-seed';
  await start();
  evidence.frontendIndexSha256 = sha(await (await fetch(origin + '/', { headers })).text());
  const password = `FictionalOnly-${randomUUID()}!`;
  const accounts = [];
  for (const name of ['Orchard', 'Other']) {
    const email = `${name.toLowerCase()}-${randomUUID()}@example.invalid`;
    const result = await request('/api/auth/signup', { method: 'POST', body: { email, password, firstName: name, lastName: 'Fixture', organizationName: `Fictional ${name} Company` } });
    assert.equal(result.status, 201);
    accounts.push({ email, token: result.data.accessToken });
  }
  const [owner, other] = accounts;
  for (const [sku, name, price] of [['FIXTURE-001', 'Fictional Irrigation Kit', 125], ['FIXTURE-002', 'Fictional Sensor', 49.5]]) {
    assert.equal((await request('/api/products', { method: 'POST', token: owner.token, body: { sku, name, listPrice: price, costPrice: 20, stock: 50, active: true } })).status, 201);
  }
  assert.equal((await request('/api/billing/subscription', { token: owner.token })).status, 503);
  stage('fictional-accounts-and-catalog', { organizations: 2, products: 2, billing: 'unconfigured-503' });
  browser = await chromium.launch({ headless: true });
  evidence.browser = browser.version();
  phase = 'manual-quote-browser';
  await signIn(owner.email, password);
  await page.getByRole('button', { name: 'Manual Quote', exact: true }).click();
  await page.locator('select').filter({ has: page.locator('option[value="manual"]') }).selectOption('manual');
  await page.getByPlaceholder('Enter customer name', { exact: true }).fill('Fictional Orchard Buyer');
  await page.getByPlaceholder('customer@email.com', { exact: true }).fill('fictional-buyer@example.invalid');
  await page.getByRole('button', { name: 'Select Products', exact: true }).click();
  for (const [name, quantity] of [['Fictional Irrigation Kit', '2'], ['Fictional Sensor', '3']]) {
    await page.getByRole('heading', { name, exact: true, level: 3 }).click();
    await page.locator('div.p-4.border.rounded-xl').filter({ has: page.getByRole('heading', { name, exact: true, level: 4 }) }).locator('input[type="number"]').fill(quantity);
  }
  await page.getByRole('button', { name: 'Add to Quote', exact: true }).click();
  const saving = page.waitForResponse(r => r.url() === origin + '/api/quotes' && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Save Quote', exact: true }).click();
  const saved = await saving;
  assert.equal(saved.status(), 201);
  const savedData = (await saved.json()).quote;
  evidence.quoteId = savedData.id;
  evidence.quoteNumber = savedData.quoteNumber;
  evidence.created = await snapshot();
  if (verifyProfitability) {
    await openSavedQuote(evidence.quoteNumber);
    await page.screenshot({ path: path.join(output, 'profitability-created.png'), fullPage: true });
    assert.deepEqual(evidence.created.items.map(item => item.cost_basis), ['20.00', '20.00'], 'Both selected catalog unit costs must be persisted, including quantity separately');
    assert.equal(evidence.created.versions[0].margin_percent, '74.91');
  }
  assert.equal(evidence.created.versions[0].total, '398.50');
  assert.equal(evidence.created.versions[0].subtotal, '398.50');
  assert.deepEqual(evidence.created.items, [
    { sku_snapshot: 'FIXTURE-001', quantity: '2.00', unit_price: '125.00', line_total: '250.00', ...(verifyProfitability ? { cost_basis: '20.00', line_discount_total: '0.00' } : {}) },
    { sku_snapshot: 'FIXTURE-002', quantity: '3.00', unit_price: '49.50', line_total: '148.50', ...(verifyProfitability ? { cost_basis: '20.00', line_discount_total: '0.00' } : {}) },
  ]);
  assert.equal(evidence.created.customer[0].primary_email, 'fictional-buyer@example.invalid');
  stage('browser-manual-quote-saved', { total: 398.5, items: 2, customer: 'manual-entry' });
  await context.close(); context = null;
  phase = 'restart-read';
  await stop(); await start();
  await signIn(owner.email, password);
  assert.equal((await openSavedQuote(evidence.quoteNumber)).status, 'draft');
  assert.deepEqual(await snapshot(), evidence.created);
  await page.screenshot({ path: path.join(output, 'saved-quote-after-restart.png'), fullPage: true });
  stage('restart-fresh-browser-retrieval', { total: 398.5 });
  phase = 'approve';
  const approving = page.waitForResponse(r => r.url() === `${origin}/api/quotes/${evidence.quoteId}/status` && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Approve Quote', exact: true }).click();
  assert.equal((await approving).status(), 200);
  evidence.approved = await snapshot();
  assert.equal(evidence.approved.quote[0].status, 'approved');
  assert.deepEqual(evidence.approved.history.map(row => [row.from_status, row.to_status]), [['draft', 'approved']]);
  assert.equal(evidence.approved.events.length, 1);
  assert.equal(evidence.approved.events[0].org_id, evidence.approved.quote[0].org_id);
  assert.equal(evidence.approved.history[0].actor_id, evidence.approved.events[0].actor_id);
  await context.close(); context = null;
  await stop(); await start();
  await signIn(owner.email, password);
  assert.equal((await openSavedQuote(evidence.quoteNumber)).status, 'approved');
  assert.deepEqual(await snapshot(), evidence.approved);
  await page.screenshot({ path: path.join(output, 'approved-quote-after-restart.png'), fullPage: true });
  stage('approval-persisted-after-restart', { status: 'approved', historyRecords: 1 });
  if (verifyProfitability) {
    phase = 'historical-cost-snapshot';
    const products = (await request('/api/products', { token: owner.token })).data.data;
    for (const product of products) {
      assert.equal((await request(`/api/products/${product.id}`, { method: 'PUT', token: owner.token, body: { costPrice: 95 } })).status, 200);
    }
    await context.close(); context = null;
    await stop(); await start();
    await signIn(owner.email, password);
    await openSavedQuote(evidence.quoteNumber);
    assert.deepEqual(await snapshot(), evidence.approved);
    await page.screenshot({ path: path.join(output, 'historical-margin-after-cost-edit.png'), fullPage: true });
    stage('catalog-cost-edit-does-not-rewrite-history', { newCatalogUnitCost: 95, savedUnitCost: 20, grossProfit: 298.5, marginPercent: 74.91 });

    phase = 'profitability-edge-cases';
    evidence.profitabilityCases = [];
    const checkCase = async (quote, expected, label) => {
      const detail = (await request(`/api/quotes/${quote.id}`, { token: owner.token })).data.quote;
      const stored = (await pool.query('SELECT qv.total, qv.discount_total, qv.margin_percent, li.quantity, li.cost_basis, li.line_discount_total, li.line_total FROM quote_versions qv JOIN quote_line_items li ON li.quote_version_id=qv.id WHERE qv.quote_id=$1', [quote.id])).rows;
      const roundingOracle = (await pool.query('SELECT $1::numeric(12,2) AS cost, $2::numeric(12,2) AS quantity', [expected.cost, expected.quantity])).rows[0];
      evidence.currentProfitabilityCase = { label, expected, created: quote, detail, stored, roundingOracle };
      for (const result of [quote, detail]) {
        assert.equal(result.margin, expected.profit, label + ' gross profit');
        assert.equal(result.marginPercent, expected.percent, label + ' margin');
      }
      assert.equal(stored[0].margin_percent, expected.storedPercent, label + ' stored margin');
      assert.equal(stored[0].cost_basis, roundingOracle.cost, label + ' PostgreSQL unit cost precision');
      assert.equal(stored[0].quantity, roundingOracle.quantity, label + ' PostgreSQL quantity precision');
      for (const result of [quote, detail]) {
        assert.equal(result.lineItems[0].costBasis, roundingOracle.cost === null ? null : Number(roundingOracle.cost));
        assert.equal(result.lineItems[0].quantity, Number(roundingOracle.quantity));
      }
      evidence.profitabilityCases.push({ label, quoteId: quote.id, quoteNumber: quote.quoteNumber, expected, stored, roundingOracle,
        created: { profit: quote.margin, percent: quote.marginPercent }, detail: { profit: detail.margin, percent: detail.marginPercent } });
    };
    for (const sample of [
      { label: 'discount-once', price: 100, quantity: 2, cost: 20, discount: 50, profit: 110, percent: 73.33, storedPercent: '73.33' },
      { label: 'zero-margin', price: 20, quantity: 2, cost: 20, discount: 0, profit: 0, percent: 0, storedPercent: '0.00' },
      { label: 'zero-cost', price: 100, quantity: 2, cost: 0, discount: 0, profit: 200, percent: 100, storedPercent: '100.00' },
      { label: 'loss', price: 100, quantity: 2, cost: 150, discount: 0, profit: -100, percent: -50, storedPercent: '-50.00' },
      { label: 'zero-revenue', price: 100, quantity: 2, cost: 20, discount: 200, profit: -40, percent: null, storedPercent: null },
      { label: 'missing-cost', price: 100, quantity: 2, cost: null, discount: 0, profit: null, percent: null, storedPercent: null },
      { label: 'large-loss', price: 1, quantity: 1, cost: 2000, discount: 0, profit: -1999, percent: -199900, storedPercent: null },
      { label: 'fractional-cost-rounding', price: 2, quantity: 0.5, cost: 0.29, discount: 0, profit: 0.85, percent: 85, storedPercent: '85.00' },
      { label: 'quantity-midpoint-10075', price: 10, quantity: 10.075, cost: 1, discount: 0.75, profit: 89.92, percent: 89.92, storedPercent: '89.92' },
      { label: 'unit-cost-midpoint-10075', price: 20, quantity: 2, cost: 10.075, discount: 0, profit: 19.84, percent: 49.6, storedPercent: '49.60' },
      { label: 'quantity-midpoint-1275', price: 8, quantity: 1.275, cost: 0.25, discount: 0, profit: 9.88, percent: 96.86, storedPercent: '96.86' },
      { label: 'half-cent-extended-cost', price: 1, quantity: 8.54, cost: 0.25, discount: 0, profit: 6.4, percent: 74.94, storedPercent: '74.94' },
      { label: 'negative-profit-midpoints', price: 20, quantity: 10.075, cost: 10.075, discount: 151.5, profit: -51.61, percent: -103.22, storedPercent: '-103.22' },
    ]) {
      const subtotal = sample.price * sample.quantity;
      const body = { quoteNumber: `MARGIN-${sample.label}-${Date.now()}`, customerId: randomUUID(), customerName: 'Fictional Margin Buyer', customerEmail: 'margin@example.invalid', subtotal, discountTotal: sample.discount, taxTotal: 0, feesTotal: 0, total: subtotal - sample.discount, lineItems: [{ productId: products[0].id, name: 'Fictional margin item', sku: sample.label, quantity: sample.quantity, unitPrice: sample.price, costBasis: sample.cost, lineDiscountTotal: sample.discount, lineTaxTotal: 0, lineTotal: subtotal - sample.discount }] };
      const created = await request('/api/quotes', { method: 'POST', token: owner.token, body });
      assert.equal(created.status, 201, sample.label);
      await checkCase(created.data.quote, sample, sample.label);
      if (sample.label === 'missing-cost') {
        body.quoteNumber += '-invalid'; body.lineItems[0].costBasis = -1;
        const invalid = await request('/api/quotes', { method: 'POST', token: owner.token, body });
        assert.equal(invalid.status, 400);
        assert.ok(invalid.data.details.some(error => error.field === 'lineItems.0.costBasis'));
      }
    }
    // The original manual UI applies its existing volume discount above 100 units.
    // Also verify nullable catalog costs through the actual product picker.
    for (const sample of [
      { label: 'manual-volume-discount', quantity: 101, cost: 20, profit: 9342.5, percent: 82.22, storedPercent: '82.22', discount: '1262.50' },
      { label: 'manual-unknown-cost', quantity: 2, cost: null, profit: null, percent: null, storedPercent: null, discount: '0.00' },
      { label: 'manual-zero-cost', quantity: 2, cost: 0, profit: 250, percent: 100, storedPercent: '100.00', discount: '0.00' },
      { label: 'manual-zero-margin', quantity: 2, cost: 125, profit: 0, percent: 0, storedPercent: '0.00', discount: '0.00' },
    ]) {
      const product = await request('/api/products', { method: 'POST', token: owner.token, body: { sku: sample.label, name: sample.label, listPrice: 125, costPrice: sample.cost ?? 20, stock: 500, active: true } });
      assert.equal(product.status, 201);
      if (sample.cost === null) await pool.query('UPDATE products SET cost_price=NULL WHERE id=$1', [product.data.data.id]);
      await signIn(owner.email, password);
      await page.getByRole('button', { name: 'Manual Quote', exact: true }).click();
      await page.getByPlaceholder('Enter customer name', { exact: true }).fill('Fictional Margin Buyer');
      await page.getByPlaceholder('customer@email.com', { exact: true }).fill('margin@example.invalid');
      await page.getByRole('button', { name: 'Select Products', exact: true }).click();
      await page.getByRole('heading', { name: sample.label, exact: true, level: 3 }).click();
      await page.locator('input[type="number"]').fill(String(sample.quantity));
      await page.getByRole('button', { name: 'Add to Quote', exact: true }).click();
      const savingCase = page.waitForResponse(r => r.url() === origin + '/api/quotes' && r.request().method() === 'POST');
      await page.getByRole('button', { name: 'Save Quote', exact: true }).click();
      const created = await savingCase;
      assert.equal(created.status(), 201);
      const quote = (await created.json()).quote;
      await checkCase(quote, sample, sample.label);
      const stored = evidence.profitabilityCases.at(-1).stored[0];
      assert.equal(stored.discount_total, sample.discount);
      assert.equal(stored.line_discount_total, sample.discount);
      assert.equal(stored.line_total, stored.total);
      if (sample.cost === null) {
        assert.equal((await request(`/api/products/${product.data.data.id}`, { method: 'PUT', token: owner.token, body: { costPrice: 25 } })).status, 200);
        evidence.profitabilityCases.at(-1).catalogCostSetAfterSave = 25;
      }
    }
    // Read the list once per batch. Repeated full-list reads for each fixture
    // needlessly consumed the original API rate limit; keep that limit intact.
    const listBeforeRestart = (await request('/api/quotes', { token: owner.token })).data.quotes;
    for (const sample of evidence.profitabilityCases) {
      const listed = listBeforeRestart.find(quote => quote.id === sample.quoteId);
      assert.equal(listed.margin, sample.expected.profit);
      assert.equal(listed.marginPercent, sample.expected.percent);
      sample.listed = { profit: listed.margin, percent: listed.marginPercent };
    }
    await context.close(); context = null;
    await stop(); await start();
    await signIn(owner.email, password);
    await page.getByRole('button', { name: 'Quote Activity', exact: true }).click();
    const listAfterRestart = (await request('/api/quotes', { token: owner.token })).data.quotes;
    for (const sample of evidence.profitabilityCases) {
      const quote = (await request(`/api/quotes/${sample.quoteId}`, { token: owner.token })).data.quote;
      assert.equal(quote.margin, sample.expected.profit);
      assert.equal(quote.marginPercent, sample.expected.percent);
      assert.equal(quote.lineItems[0].costBasis, sample.roundingOracle.cost === null ? null : Number(sample.roundingOracle.cost));
      assert.equal(quote.lineItems[0].quantity, Number(sample.roundingOracle.quantity));
      const listed = listAfterRestart.find(quote => quote.id === sample.quoteId);
      assert.equal(listed.margin, sample.expected.profit);
      assert.equal(listed.marginPercent, sample.expected.percent);
      sample.restarted = { profit: quote.margin, percent: quote.marginPercent, listedProfit: listed.margin, listedPercent: listed.marginPercent };
    }
    const unknown = evidence.profitabilityCases.find(sample => sample.label === 'manual-unknown-cost');
    await page.getByRole('button').filter({ has: page.getByText(unknown.quoteNumber + ' • Fictional Margin Buyer', { exact: true }) }).click();
    await page.getByRole('heading', { name: 'Fictional Margin Buyer', exact: true }).waitFor();
    assert.ok((await page.locator('body').innerText()).includes('Gross profit: Unknown'));
    await page.screenshot({ path: path.join(output, 'unknown-cost-after-restart.png'), fullPage: true });
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    const zero = evidence.profitabilityCases.find(sample => sample.label === 'manual-zero-cost');
    await page.getByRole('button').filter({ has: page.getByText(zero.quoteNumber + ' • Fictional Margin Buyer', { exact: true }) }).click();
    await page.getByRole('heading', { name: 'Fictional Margin Buyer', exact: true }).waitFor();
    assert.ok((await page.locator('body').innerText()).includes('Gross profit: $250.00'));
    await page.screenshot({ path: path.join(output, 'zero-cost-after-restart.png'), fullPage: true });
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    const zeroMargin = evidence.profitabilityCases.find(sample => sample.label === 'manual-zero-margin');
    await page.getByRole('button').filter({ has: page.getByText(zeroMargin.quoteNumber + ' • Fictional Margin Buyer', { exact: true }) }).click();
    await page.getByRole('heading', { name: 'Fictional Margin Buyer', exact: true }).waitFor();
    assert.ok((await page.locator('body').innerText()).includes('Gross profit: $0.00'));
    assert.ok((await page.locator('body').innerText()).includes('0.0%'));
    await page.screenshot({ path: path.join(output, 'zero-margin-after-restart.png'), fullPage: true });
    assert.deepEqual(await snapshot(), evidence.approved);
    stage('profitability-discount-zero-loss-and-unknown', { cases: evidence.profitabilityCases.length, negativeCostRejected: true, allRetainedAfterRestart: true });
  }
  phase = 'tenant-isolation';
  await signIn(other.email, password);
  await page.getByRole('button', { name: 'Quote Activity', exact: true }).click();
  assert.equal(await page.getByText(evidence.quoteNumber, { exact: false }).count(), 0);
  assert.equal((await request('/api/quotes', { token: other.token })).data.quotes.length, 0);
  const forbiddenRead = await request(`/api/quotes/${evidence.quoteId}`, { token: other.token });
  const forbiddenUpdate = await request(`/api/quotes/${evidence.quoteId}/status`, { method: 'PUT', token: other.token, body: { status: 'rejected' } });
  assert.equal(forbiddenRead.status, 404);
  assert.equal(forbiddenUpdate.status, 404);
  assert.deepEqual(await snapshot(), evidence.approved);
  stage('second-organization-cannot-read-or-change-quote', { read: 404, update: 404, quoteAndHistoryUnchanged: true });
  assert.deepEqual(evidence.browserErrors, []);
  evidence.result = 'passed';
})().catch(async error => {
  evidence.result = 'failed'; evidence.failure = { phase, message: error.message, stack: error.stack };
  if (page && !page.isClosed()) {
    await page.screenshot({ path: path.join(output, 'failure.png'), fullPage: true }).catch(() => {});
    fs.writeFileSync(path.join(output, 'failure-body.txt'), await page.locator('body').innerText().catch(() => ''));
  }
  console.error(`FAIL ${phase}: ${error.message}`); process.exitCode = 1;
}).finally(async () => {
  await browser?.close();
  try { await stop(); } catch (error) { evidence.shutdownError = error.message; evidence.result = 'failed'; process.exitCode = 1; }
  await pool.end();
  for (const run of evidence.processRuns) {
    fs.writeFileSync(path.join(output, `process-${run.number}.log`), run.output);
    run.guardReady = run.output.includes('FIXTURE_OUTBOUND_GUARD_READY');
    run.blockedConnections = run.output.split('\n').filter(line => line.startsWith('FIXTURE_OUTBOUND_BLOCKED ')).map(line => JSON.parse(line.slice('FIXTURE_OUTBOUND_BLOCKED '.length)));
    delete run.output;
  }
  evidence.finishedAt = new Date().toISOString();
  evidence.blockedBrowserRequests = [...new Set(evidence.blockedBrowserRequests)];
  fs.writeFileSync(path.join(output, 'acceptance.json'), JSON.stringify(evidence, null, 2) + '\n');
  console.log(`Evidence: ${output}/acceptance.json`);
});
