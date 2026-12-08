// Reuse the accepted durable fictional provider, in a DIFFERENT database.
const assert = require('node:assert/strict');
const path = require('node:path');
const { Pool } = require('pg');
const app = new URL(process.env.DOCUSCOUT_FIXTURE_DATABASE_URL);
const provider = new URL(process.env.DOCUSCOUT_RECOVERY_PROVIDER_DATABASE_URL);
assert.equal(provider.hostname, '127.0.0.1'); assert.equal(provider.host, app.host);
assert.match(provider.pathname, /^\/docuscout_recovery_provider_[a-z0-9_]+$/);
assert.notEqual(provider.pathname, app.pathname);
const db = require(path.resolve(__dirname, '../dist/config/database'));
const original = db.getPool;
const pool = new Pool({ connectionString: provider.href, allowExitOnIdle: true });
// The accepted provider captures this function. Application modules retain the
// same module object and use its restored getPool after preload completes.
db.getPool = () => pool;
try { require('./checkout-fixture-provider.cjs'); } finally { db.getPool = original; }
process.stderr.write('RECOVERY_PROVIDER_SEPARATE_DATABASE_READY\n');
