import { Router, Request, Response } from 'express';
import { Client } from 'pg';
import { logger } from '../utils/logger';

const router = Router();

// POST /api/integrations/postgres/test
router.post('/test', async (req: Request, res: Response) => {
  const { host, port, user, password, database, ssl } = req.body;
  const client = new Client({ host, port, user, password, database, ssl });
  try {
    await client.connect();
    // Query to list tables in the current database
    const result = await client.query(`SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name`);
    await client.end();
    const tables = result.rows.map(r => r.table_name);
    return res.json({ ok: true, tables });
  } catch (err: any) {
    logger.error('Postgres test connection error', { error: err });
    return res.status(502).json({ ok: false, error: err.message || 'connection_error' });
  }
});

// POST /api/integrations/postgres/save
router.post('/save', async (req: Request, res: Response) => {
  try {
    // Save integration config to DB (example, adjust as needed)
    // You may want to encrypt password or store securely
    const config = req.body;
    // TODO: Replace with your DB save logic
    logger.info('Saving Postgres integration', { config });
    // For demo, just return ok
    return res.status(201).json({ ok: true, data: config });
  } catch (err: any) {
    logger.error('Postgres save integration error', { error: err });
    return res.status(500).json({ ok: false, error: err.message || 'internal_error' });
  }
});

export default router;
