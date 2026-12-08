import path from 'node:path';
import fs from 'node:fs';
import http from 'node:http';
import express from 'express';
import dotenv from 'dotenv';

dotenv.config();

/** Host the original API and Vite build together without invoking Lambda. */
export async function createStandaloneApp() {
  if (process.env.NODE_ENV !== 'production') throw new Error('Standalone runtime requires NODE_ENV=production');
  if (process.env.SKIP_MIGRATIONS !== 'true' || process.env.SKIP_DB_INIT !== 'true') {
    throw new Error('Restoration requires SKIP_MIGRATIONS=true and SKIP_DB_INIT=true');
  }
  const webRoot = path.resolve(process.env.DOCUSCOUT_WEB_ROOT || path.join(__dirname, '../../dist'));
  const indexPath = path.join(webRoot, 'index.html');
  if (!fs.existsSync(indexPath)) throw new Error('Original frontend build is missing');

  const { initializeApp } = await import('./index');
  const originalApi = await initializeApp({ listen: false });
  const { getPool } = await import('./config/database');
  const { securityHeaders, enforceHTTPS } = await import('./middleware/security');
  // Fail startup before accepting traffic if the configured database is unavailable.
  await getPool().query('SELECT 1');

  const app = express();
  // Fly terminates TLS at the immediate reverse proxy. Do not trust arbitrary hops.
  app.set('trust proxy', 1);
  originalApi.set('trust proxy', 1);
  app.disable('x-powered-by');
  app.disable('etag');
  app.use(enforceHTTPS, securityHeaders);
  let draining = false;
  app.get('/ready', async (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    try {
      if (draining) throw new Error('draining');
      await getPool().query('SELECT 1');
      res.json({ status: 'ready' });
    } catch {
      res.status(503).json({ status: 'unavailable' });
    }
  });
  app.use((req, res, next) => {
    if (req.path === '/api' || req.path.startsWith('/api/')) {
      // Preserve the complete original /api URL and every original middleware.
      return originalApi(req, res, () => res.status(404).json({ error: 'API route not found' }));
    }
    next();
  });
  app.use(express.static(webRoot, { index: false, dotfiles: 'deny', etag: true }));
  app.get('*', (req, res, next) => {
    if (path.extname(req.path)) return next();
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(indexPath);
  });
  app.use((_req, res) => res.status(404).send('Not found'));
  return { app, drain: () => { draining = true; }, closeDatabase: () => getPool().end() };
}

export async function startStandalone() {
  const runtime = await createStandaloneApp();
  const server = http.createServer(runtime.app);
  const port = Number(process.env.PORT || 3000);
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '0.0.0.0', () => { server.off('error', reject); resolve(); });
  });
  console.info(`Original DocuScout listening on port ${port}`);
  let stopping = false;
  const stop = async () => {
    if (stopping) return;
    stopping = true;
    runtime.drain();
    const timeout = setTimeout(() => { server.closeAllConnections(); process.exit(1); }, 10000).unref();
    server.closeIdleConnections();
    await new Promise<void>(resolve => server.close(() => resolve()));
    await runtime.closeDatabase();
    clearTimeout(timeout);
  };
  process.once('SIGTERM', stop);
  process.once('SIGINT', stop);
  return { server, stop };
}

if (require.main === module) {
  startStandalone().catch(() => {
    // Startup errors can contain provider details. Keep public process logs generic.
    console.error('Original DocuScout startup failed; verify runtime configuration and database access.');
    process.exit(1);
  });
}
