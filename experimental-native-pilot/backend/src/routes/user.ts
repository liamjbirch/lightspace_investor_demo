import express, { Request, Response } from 'express';
import { logger } from '../utils/logger';
import { getOrCreateUser } from '../utils/initializeDatabase';
import { getRequiredUserIdentifier, MissingUserIdentifierError } from '../utils/requestUser';
import { getPool } from '../config/database';

const router = express.Router();

/**
 * GET /api/user/me
 * Get current user information
 */
router.get('/me', async (req: Request, res: Response): Promise<void> => {
  try {
    const userIdentifier = getRequiredUserIdentifier(req);
    logger.info('Received request to /api/user/me', { userIdentifier });

    const user = await getOrCreateUser(userIdentifier);
    const pilot = res.locals.privatePilot;
    let privatePilot = null;
    if (pilot) {
      const provider = user.id === pilot.enrollment.provider_user_id;
      const customer = provider ? (await getPool().query(
        'SELECT name FROM customers WHERE id=$1 AND org_id=$2',
        [pilot.enrollment.customer_id, user.orgId])).rows[0] : null;
      privatePilot = provider && customer ? { viewerRole: 'provider', customerId: pilot.enrollment.customer_id,
        customerName: customer.name, currency: pilot.currency, maxCatalogSkus: 50, maxQuoteLines: 10 } : { viewerRole: 'buyer' };
    }

    logger.info('User info retrieved', {
      userId: user.id,
      userIdentifier,
      email: user.email
    });
    res.json({
      success: true,
      data: {
        id: user.id,
        email: user.email,
        name: user.name,
        orgId: user.orgId,
        orgName: user.orgName,
        privatePilot
      }
    });
  } catch (error) {
    if (error instanceof MissingUserIdentifierError) {
      res.status(401).json({ success: false, error: error.message });
      return;
    }

    logger.error('Failed to get user info', {
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined,
      userIdentifier: req.headers['x-user-id']
    });
    res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : 'Failed to get user info',
    });
  }
});

export default router;
