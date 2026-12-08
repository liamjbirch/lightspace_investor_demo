const assert = require('node:assert/strict');

async function run() {
  const base = process.env.DOCUSCOUT_SMOKE_ORIGIN || 'http://127.0.0.1:3000';
  let ready = false;
  for (let attempt = 0; attempt < 30; attempt++) {
    try {
      const response = await fetch(base + '/ready', {
        headers: { 'x-forwarded-proto': 'https' }, signal: AbortSignal.timeout(2000),
      });
      ready = response.status === 200 && (await response.json()).status === 'ready';
      if (ready) break;
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  assert(ready, 'Original runtime must connect to its database before becoming ready');
  for (const [route, status, contentType] of [
    ['/', 200, 'text/html'], ['/login', 200, 'text/html'], ['/dashboard', 200, 'text/html'],
    ['/api/health', 200, 'application/json'], ['/api/products', 401, 'application/json'],
    ['/api/quotes', 401, 'application/json'], ['/api/billing/subscription', 401, 'application/json'],
  ]) {
    const response = await fetch(base + route, { headers: { 'x-forwarded-proto': 'https' } });
    assert.equal(response.status, status, route);
    assert(response.headers.get('content-type').includes(contentType), route);
  }
  const billing = await fetch(base + '/api/billing/webhook', {
    method: 'POST', headers: { 'x-forwarded-proto': 'https' },
  });
  assert.equal(billing.status, 503, 'Unconfigured billing must fail closed without blocking the app');
  console.log('Production container readiness, frontend routes and API authentication passed. Fixture data only.');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
