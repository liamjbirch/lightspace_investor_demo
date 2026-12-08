import { Router, Request, Response } from 'express';
import { logger } from '../utils/logger';

const router = Router();

/**
 * DEPRECATED - Legacy migration endpoints
 * All migration functionality has been moved to /api/admin/migrations/*
 * 
 * This file is kept for backwards compatibility only.
 * All requests return 410 Gone with redirect information.
 */

// Catch all routes and return 410 Gone
router.use((req: Request, res: Response) => {
  logger.warn('Deprecated migration endpoint accessed', {
    method: req.method,
    path: req.path,
    ip: req.ip
  });

  res.status(410).json({
    error: 'Endpoint deprecated',
    message: 'This endpoint is no longer available',
    newEndpoint: 'POST /api/admin/migrations/run',
    statusEndpoint: 'GET /api/admin/migrations/status',
    verifyEndpoint: 'GET /api/admin/migrations/verify',
    documentation: 'See /docs/MIGRATION_SYSTEM.md for details'
  });
});

export default router;
