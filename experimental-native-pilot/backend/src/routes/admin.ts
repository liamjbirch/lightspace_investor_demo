import { Router, Request, Response } from 'express';
import { migrationRunner } from '../utils/migrationRunner';
import { logger } from '../utils/logger';

const router = Router();

/**
 * MANAGED MIGRATIONS ENDPOINTS
 * Safe, auditable migration management with full tracking
 * 
 * Requires: Authorization header with admin token
 * All operations are logged and tracked in schema_migrations table
 */

// Middleware to check admin authorization
function requireAdminAuth(req: Request, res: Response, next: Function) {
  const expectedToken = process.env.ADMIN_MIGRATION_TOKEN;
  const providedToken = req.headers.authorization?.replace('Bearer ', '');

  if (!expectedToken) {
    logger.error('ADMIN_MIGRATION_TOKEN not configured in environment');
    return res.status(500).json({ error: 'Server configuration error' });
  }

  if (!providedToken || providedToken !== expectedToken) {
    logger.warn('Unauthorized migration request', {
      ip: req.ip,
      path: req.path,
      hasToken: !!providedToken,
      tokenMatch: providedToken === expectedToken
    });
    return res.status(401).json({ error: 'Unauthorized' });
  }

  next();
}

// Apply auth middleware to all migration routes
router.use(requireAdminAuth);

/**
 * GET /admin/migrations/status
 * Get current migration status (what's been run, what's pending)
 */
router.get('/migrations/status', async (req: Request, res: Response) => {
  try {
    const status = await migrationRunner.getStatus();

    return res.json({
      available: status.available.map(m => ({
        version: m.version,
        name: m.name,
        checksum: m.checksum.substring(0, 8)
      })),
      executed: status.executed.map(m => ({
        version: m.version,
        name: m.name,
        checksum: m.checksum.substring(0, 8),
        executed_at: m.executed_at
      })),
      pending: status.pending.map(m => ({
        version: m.version,
        name: m.name
      })),
      summary: {
        total: status.available.length,
        executed: status.executed.length,
        pending: status.pending.length
      }
    });
  } catch (error) {
    logger.error('Failed to get migration status', { error });
    return res.status(500).json({
      error: 'Failed to get migration status',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * POST /admin/migrations/run
 * Execute all pending migrations
 * 
 * Response includes:
 * - executed: migrations that ran successfully
 * - skipped: migrations already run
 * - errors: any migration errors
 */
router.post('/migrations/run', async (req: Request, res: Response) => {
  try {
    logger.info('Admin: Running pending migrations', {
      ip: req.ip,
      timestamp: new Date().toISOString()
    });

    const result = await migrationRunner.runPendingMigrations();

    const response = {
      success: result.success,
      executed: result.executed.map(m => ({
        version: m.version,
        name: m.name
      })),
      skipped: result.skipped.map(m => ({
        version: m.version,
        name: m.name
      })),
      errors: result.errors.map(e => ({
        migration: { version: e.migration.version, name: e.migration.name },
        errors: e.errors.slice(0, 5) // Limit error details
      })),
      timestamp: new Date().toISOString()
    };

    logger.info('Migration run completed', {
      executed: result.executed.length,
      skipped: result.skipped.length,
      errors: result.errors.length,
      success: result.success
    });

    return res.status(result.success ? 200 : 207).json(response);
  } catch (error) {
    logger.error('Failed to run migrations', { error });
    return res.status(500).json({
      error: 'Failed to run migrations',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

/**
 * GET /admin/migrations/verify
 * Verify checksums of executed migrations (detect file modifications)
 */
router.get('/migrations/verify', async (req: Request, res: Response) => {
  try {
    const checksums = await migrationRunner.verifyChecksums();

    const response = {
      valid: checksums.valid.map(m => ({
        version: m.version,
        name: m.name
      })),
      modified: checksums.modified.map(m => ({
        version: m.migration.version,
        name: m.migration.name,
        oldChecksum: m.oldChecksum.substring(0, 8),
        newChecksum: m.newChecksum.substring(0, 8),
        warning: 'Migration file has been modified after execution'
      })),
      summary: {
        valid: checksums.valid.length,
        modified: checksums.modified.length
      }
    };

    if (checksums.modified.length > 0) {
      logger.warn('Modified migrations detected', {
        count: checksums.modified.length,
        versions: checksums.modified.map(m => m.migration.version)
      });
    }

    return res.json(response);
  } catch (error) {
    logger.error('Failed to verify checksums', { error });
    return res.status(500).json({
      error: 'Failed to verify checksums',
      message: error instanceof Error ? error.message : 'Unknown error'
    });
  }
});

export default router;
