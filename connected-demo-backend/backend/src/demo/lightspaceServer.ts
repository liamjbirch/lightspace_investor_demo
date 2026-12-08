import express from 'express';
import path from 'node:path';
import { ZodError } from 'zod';
import pool from '../config/database';
import { DemoError, prepareRequest, issueQuote, acceptQuote, deliverWork, reviewWork, getRequest, listRequests, forBuyer } from './lightspace';

async function main() {
  const database = new URL(process.env.POSTGRES_URL || 'invalid:');
  if (process.env.DOCUSCOUT_LIGHTSPACE_DEMO !== 'fictional-local-only' || process.env.FLY_APP_NAME
    || database.hostname !== '127.0.0.1' || !/^\/docuscout_saved_quote_fixture_lightspace_[a-z0-9_]+$/.test(database.pathname)) {
    throw new Error('This entry point requires an isolated local LightSpace fixture database');
  }
  const marker = await pool.query('SELECT label FROM lightspace_demo.fixture_marker');
  if (marker.rows[0]?.label !== 'fictional-lightspace-v1') throw new Error('Fixture database marker missing');
  const port = Number(process.env.PORT || 4318);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error('Invalid local port');
  const origin = `http://127.0.0.1:${port}`;
  const allowed = new Set([origin, 'http://127.0.0.1:4185']);
  const app = express();
  app.disable('x-powered-by'); app.disable('etag');
  app.use((req, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; object-src 'none'; frame-ancestors 'none'; base-uri 'none'");
    if (req.headers.host !== `127.0.0.1:${port}`) return res.status(403).json({ error: 'Loopback Host required' });
    const requestOrigin = req.headers.origin;
    if (requestOrigin && !allowed.has(requestOrigin)) return res.status(403).json({ error: 'Demo origin not allowed' });
    if (requestOrigin) {
      res.setHeader('Access-Control-Allow-Origin', requestOrigin); res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-DocuScout-Demo, X-Demo-Role');
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.get('/health', async (_req, res) => {
    try {
      await pool.query('SELECT 1');
      res.json({ mode: 'demo', engine: 'docuscout-demo', persistence: 'postgresql', paymentStatus: 'not_connected' });
    } catch { res.status(503).json({ error: 'Demo database is unavailable' }); }
  });
  app.use('/api/lightspace', (req, res, next) => {
    // Explicit role simulation, not production authentication. Loopback + origin + custom header prevent ambient browser writes.
    if (req.headers['x-docuscout-demo'] !== 'lightspace-v1' || !['buyer','provider'].includes(String(req.headers['x-demo-role']))) return res.status(403).json({ error: 'Explicit fictional demo role required' });
    if (req.method === 'POST' && !req.is('application/json')) return res.status(415).json({ error: 'JSON required' });
    next();
  }, express.json({ limit: '12kb' }));
  const send = (req: express.Request, res: express.Response, value: any) => res.json(req.headers['x-demo-role'] === 'provider' ? value : forBuyer(value));
  const action = (role: string, operation: (id: string, value: unknown) => Promise<any>) => async (req: express.Request, res: express.Response, next: express.NextFunction) => {
    try {
      if (req.headers['x-demo-role'] !== role) throw new DemoError(403, `Switch to the fictional ${role} role for this action`);
      send(req, res, await operation(req.params.id, req.body));
    } catch (error) { next(error); }
  };
  app.get('/api/lightspace/requests', async (req, res, next) => {
    try { const values = await listRequests(typeof req.query.propertyId === 'string' ? req.query.propertyId : undefined); res.json(values.map(v => req.headers['x-demo-role'] === 'provider' ? v : forBuyer(v))); } catch (error) { next(error); }
  });
  app.get('/api/lightspace/requests/:id', async (req, res, next) => { try { send(req,res,await getRequest(req.params.id)); } catch(error) { next(error); } });
  app.post('/api/lightspace/requests', action('buyer', (_id, input) => prepareRequest(input)));
  app.post('/api/lightspace/requests/:id/issue', action('provider', issueQuote));
  app.post('/api/lightspace/requests/:id/accept', action('buyer', acceptQuote));
  app.post('/api/lightspace/requests/:id/deliver', action('provider', deliverWork));
  app.post('/api/lightspace/requests/:id/review', action('buyer', reviewWork));
  app.use(express.static(path.resolve(__dirname, '../../../integrations/lightspace/web')));
  app.use((error: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    const status = error instanceof ZodError ? 400 : error instanceof DemoError ? error.status : error.status === 400 ? 400 : 500;
    res.status(status).json({ error: error instanceof ZodError ? 'Invalid demo request fields' : status < 500 ? error.message : 'Demo operation failed' });
    if (status === 500) console.error(error);
  });
  const server = app.listen(port, '127.0.0.1', () => console.log(`LightSpace + original DocuScout demo: ${origin}`));
  for (const signal of ['SIGINT','SIGTERM'] as const) process.once(signal, () => server.close(async () => { await pool.end(); process.exit(0); }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
