// Test-only preload. Never bundled into the production image.
// Permit the disposable PostgreSQL socket only; reject all other TCP destinations
// before DNS resolution, including SDK, fetch, SMTP and payment-provider traffic.
const net = require('node:net');
const assert = require('node:assert/strict');
const database = new URL(process.env.DOCUSCOUT_FIXTURE_DATABASE_URL);
assert.equal(database.hostname, '127.0.0.1');
assert.match(database.pathname, /^\/docuscout_saved_quote_fixture(?:_[a-z0-9_]+)?$/);
const connect = net.Socket.prototype.connect;
net.Socket.prototype.connect = function (...args) {
  // net.connect passes a normalized argument array; new Socket().connect may
  // receive the raw object/port arguments. Cover both entrypoints.
  const options = Array.isArray(args[0]) ? args[0][0] : net._normalizeArgs(args)[0];
  if (options.host !== database.hostname || Number(options.port) !== Number(database.port || 5432)) {
    const destination = { host: options.host || null, port: options.port || null, unix: !!options.path };
    process.stderr.write(`FIXTURE_OUTBOUND_BLOCKED ${JSON.stringify(destination)}\n`);
    const error = new Error('Fixture blocked outbound connection');
    error.code = 'FIXTURE_OUTBOUND_BLOCKED';
    throw error;
  }
  return connect.apply(this, args);
};
// Prove the guard is active in every restarted application process.
assert.throws(() => net.connect({ host: 'fixture-canary.invalid', port: 443 }), { code: 'FIXTURE_OUTBOUND_BLOCKED' });
assert.throws(() => new net.Socket().connect({ host: 'fixture-canary.invalid', port: 443 }), { code: 'FIXTURE_OUTBOUND_BLOCKED' });
process.stderr.write('FIXTURE_OUTBOUND_GUARD_READY\n');
