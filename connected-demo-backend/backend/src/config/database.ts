import { Pool, PoolConfig } from 'pg';
import fs from 'node:fs';
import path from 'node:path';
import { createHash, X509Certificate } from 'node:crypto';
import { checkServerIdentity } from 'node:tls';
import dotenv from 'dotenv';
dotenv.config();
import { logger } from '../utils/logger';

// Lazy pool creation - will be initialized when first needed
let pool: Pool | null = null;

function parsePoolSetting(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

function connectionOptions(connString: string): PoolConfig {
  const mode = process.env.DOCUSCOUT_DATABASE_MODE;
  if (mode === 'demo-loopback') {
    const url = new URL(connString);
    if (process.env.DOCUSCOUT_LIGHTSPACE_DEMO !== 'hosted-fictional-only'
        || (process.env.FLY_APP_NAME && process.env.FLY_APP_NAME !== 'lightspace-docuscout-demo')
        || url.hostname !== '127.0.0.1' || url.port !== '5432'
        || url.pathname !== '/docuscout_lightspace_hosted' || url.username !== 'lightspace_demo'
        || !url.password || url.search || url.hash || !['postgres:', 'postgresql:'].includes(url.protocol)) {
      throw new Error('ISOLATED_DEMO_DATABASE_REQUIRED');
    }
    return { host: '127.0.0.1', port: 5432, database: 'docuscout_lightspace_hosted', user: 'lightspace_demo', password: decodeURIComponent(url.password), ssl: false };
  }
  if (process.env.FLY_APP_NAME && mode !== 'fly-verified') throw new Error('FLY_DATABASE_VERIFICATION_REQUIRED');
  if (!mode) {
    // Preserve the original AWS/local behavior until separately qualified.
    return { connectionString: connString, ssl: /localhost|127\.0\.0\.1/.test(connString) ? false : { rejectUnauthorized: false } };
  }
  if (mode !== 'fly-verified') throw new Error('DATABASE_MODE_INVALID');
  if (process.env.NODE_TLS_REJECT_UNAUTHORIZED === '0') throw new Error('DATABASE_TLS_OVERRIDE_FORBIDDEN');
  const hostname = 'docuscout-original-pg.internal';
  let url: URL;
  try { url = new URL(connString); } catch { throw new Error('FLY_DATABASE_URL_INVALID'); }
  // Never hand a connection string to pg in this mode: its SSL URL options
  // replace an explicitly supplied ssl object. All query options are refused.
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.search || url.hash
      || url.hostname !== hostname || (url.port && url.port !== '5432')
      || !url.username || !url.password || !/^\/[a-zA-Z0-9_]+$/.test(url.pathname)) {
    throw new Error('FLY_DATABASE_URL_INVALID');
  }
  const file = process.env.DOCUSCOUT_DATABASE_CA_FILE;
  const pin = process.env.DOCUSCOUT_DATABASE_CA_SHA256;
  if (!file || !path.isAbsolute(file) || !/^[a-f0-9]{64}$/.test(pin || '')) throw new Error('DATABASE_TRUST_REQUIRED');
  let ca: Buffer;
  try {
    const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
    try {
      const info = fs.fstatSync(fd);
      if (!info.isFile() || info.size > 65536 || (info.mode & 0o022)) throw new Error('invalid trust file');
      ca = fs.readFileSync(fd);
    } finally { fs.closeSync(fd); }
  } catch { throw new Error('DATABASE_TRUST_UNREADABLE'); }
  if (createHash('sha256').update(ca).digest('hex') !== pin) throw new Error('DATABASE_TRUST_HASH_MISMATCH');
  try {
    // Public CA only, exactly one certificate. Never load a private key here.
    if (!/^\s*-----BEGIN CERTIFICATE-----[A-Za-z0-9+/=\r\n]+-----END CERTIFICATE-----\s*$/.test(ca.toString('ascii'))) throw new Error('invalid PEM');
    const cert = new X509Certificate(ca);
    if (!cert.ca || Date.now() < Date.parse(cert.validFrom) || Date.now() >= Date.parse(cert.validTo)) throw new Error('invalid CA lifetime');
  } catch { throw new Error('DATABASE_TRUST_INVALID'); }
  return {
    host: hostname, port: 5432, database: url.pathname.slice(1),
    user: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
    ssl: { ca, rejectUnauthorized: true, minVersion: 'TLSv1.2', servername: hostname,
      checkServerIdentity: (_host, cert) => checkServerIdentity(hostname, cert) },
  };
}

export function getPool(): Pool {
  if (!pool) {
    const connString = process.env.POSTGRES_URL;
    if (!connString) {
      throw new Error('POSTGRES_URL not set - secrets may not have been loaded');
    }

    const isLambdaRuntime = Boolean(process.env.AWS_LAMBDA_FUNCTION_NAME);
    const connection = connectionOptions(connString);
    const maxConnections = parsePoolSetting(process.env.DB_POOL_MAX || process.env.DATABASE_POOL_MAX, isLambdaRuntime ? 10 : 10);
    const idleTimeoutMillis = parsePoolSetting(process.env.DB_POOL_IDLE_MS || process.env.DATABASE_POOL_IDLE_MS, isLambdaRuntime ? 5000 : 30000);
    const connectionTimeoutMillis = parsePoolSetting(process.env.DB_POOL_CONNECT_MS || process.env.DATABASE_POOL_CONNECT_MS, 5000);
    const statementTimeoutMillis = parsePoolSetting(process.env.DB_STATEMENT_TIMEOUT_MS || process.env.DATABASE_STATEMENT_TIMEOUT_MS, 10000);

    // Extract host and port for logging (without credentials)
    const connStringLog = connString.replace(/:[^@]*@/, ':***@');
    logger.info('Creating PostgreSQL connection pool', {
      connectionString: process.env.DOCUSCOUT_DATABASE_MODE ? 'DocuScout verified private database' : connStringLog,
      runtime: isLambdaRuntime ? 'lambda' : 'local',
      maxConnections,
      idleTimeoutMillis,
      connectionTimeoutMillis,
      statementTimeoutMillis,
    });

    pool = new Pool({
      ...connection,
      max: maxConnections,
      min: 0,
      idleTimeoutMillis,
      connectionTimeoutMillis,
      statement_timeout: statementTimeoutMillis,
      query_timeout: statementTimeoutMillis,
      keepAlive: true,
      allowExitOnIdle: true,
    });

    pool.on('connect', () => {
      logger.info('PostgreSQL client connected successfully');
    });

    pool.on('error', (err) => {
      logger.error('Unexpected error on idle PostgreSQL client', {
        error: err.message,
        code: (err as any).code,
        detail: (err as any).detail,
      });
    });
  }

  return pool;
}

// Test the connection
export const testConnection = async (): Promise<boolean> => {
  try {
    const result = await getPool().query('SELECT NOW()');
    logger.info('Database connection successful', { timestamp: result.rows[0].now });
    return true;
  } catch (error) {
    logger.error('Database connection failed', { error });
    return false;
  }
};

// Export as default a proxy that calls getPool() - this ensures lazy initialization
export default new Proxy({} as Pool, {
  get: (target, prop) => {
    const pool = getPool();
    const value = (pool as any)[prop];
    // pg mutates its own arrays/flags during idle cleanup. Running methods with
    // the proxy as `this` writes to the empty target instead of the real pool,
    // leaving closed clients counted and eventually exhausting all connections.
    return typeof value === 'function' ? value.bind(pool) : value;
  }
}) as any as Pool;
