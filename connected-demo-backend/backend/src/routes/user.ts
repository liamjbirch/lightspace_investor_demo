import express, { Request, Response } from 'express';
import { logger } from '../utils/logger';
import { getOrCreateUser } from '../utils/initializeDatabase';
import { getRequiredUserIdentifier, MissingUserIdentifierError } from '../utils/requestUser';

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
        orgName: user.orgName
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