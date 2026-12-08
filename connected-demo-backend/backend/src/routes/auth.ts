/**
 * Authentication Routes
 *
 * AWS FTR & SOC2 Compliance:
 * - CC6.1: User authentication
 * - CC6.2: Authorization
 * - CC7.2: Audit logging
 */

import { Router, Request, Response } from 'express';
import {
  hashPassword,
  verifyPassword,
  generateAccessToken,
  generateRefreshToken,
  verifyRefreshToken,
  authenticate,
} from '../middleware/auth';
import {
  authRateLimiter,
  passwordResetRateLimiter
} from '../middleware/rateLimiting';
import {
  validate,
  loginSchema,
  signupSchema,
  passwordResetRequestSchema,
  changePasswordSchema,
  refreshTokenSchema,
} from '../middleware/validation';
import { secureCookieConfig } from '../middleware/security';
import { logger } from '../utils/logger';
import { createError } from '../middleware/errorHandler';
import { getPool } from '../config/database';
import { enrollNewOrganization } from '../services/billingAccess';

const router = Router();

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface DBUser {
  id: string;
  orgId: string;
  email: string;
  name: string;
  passwordHash: string | null;
  status: string;
  lastLoginAt: Date | null;
  createdAt: Date;
}

// ---------------------------------------------------------------------------
// DB Helpers
// ---------------------------------------------------------------------------
function splitName(name: string): { firstName: string; lastName: string } {
  const parts = name.trim().split(/\s+/);
  return { firstName: parts[0] || '', lastName: parts.slice(1).join(' ') || '' };
}

async function findUserByEmail(email: string): Promise<DBUser | null> {
  const result = await getPool().query<DBUser>(
    `SELECT id, org_id AS "orgId", email, name, password_hash AS "passwordHash",
            status, last_login_at AS "lastLoginAt", created_at AS "createdAt"
     FROM users
     WHERE LOWER(email) = LOWER($1) AND status != 'deactivated'
     LIMIT 1`,
    [email],
  );
  return result.rows[0] ?? null;
}

async function findUserById(id: string): Promise<DBUser | null> {
  const result = await getPool().query<DBUser>(
    `SELECT id, org_id AS "orgId", email, name, password_hash AS "passwordHash",
            status, last_login_at AS "lastLoginAt", created_at AS "createdAt"
     FROM users
     WHERE id = $1 AND status != 'deactivated'
     LIMIT 1`,
    [id],
  );
  return result.rows[0] ?? null;
}

async function createUserWithOrg(
  email: string,
  name: string,
  passwordHash: string | null,
  orgName?: string,
): Promise<DBUser> {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const resolvedOrgName = orgName?.trim() || `${name.trim()}'s Organization`;
    const orgResult = await client.query<{ id: string }>(
      `INSERT INTO organizations (name) VALUES ($1) RETURNING id`,
      [resolvedOrgName],
    );
    const orgId = orgResult.rows[0].id;
    const userResult = await client.query<{ id: string; created_at: Date }>(
      `INSERT INTO users (org_id, email, name, password_hash, status)
       VALUES ($1, LOWER($2), $3, $4, 'active')
       RETURNING id, created_at`,
      [orgId, email, name, passwordHash],
    );
    const row = userResult.rows[0];
    await enrollNewOrganization(client, orgId, row.id);
    await client.query('COMMIT');
    return {
      id: row.id,
      orgId,
      email: email.toLowerCase(),
      name,
      passwordHash,
      status: 'active',
      lastLoginAt: null,
      createdAt: row.created_at,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

async function updateLastLogin(id: string): Promise<void> {
  await getPool().query(
    `UPDATE users SET last_login_at = NOW(), updated_at = NOW() WHERE id = $1`,
    [id],
  );
}

async function updatePasswordHash(id: string, hash: string): Promise<void> {
  await getPool().query(
    `UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2`,
    [hash, id],
  );
}

function setAuthCookies(
  res: Response,
  accessToken: string,
  refreshToken: string,
  rememberMe = false,
): void {
  res.cookie('access_token', accessToken, {
    ...secureCookieConfig,
    maxAge: 2 * 60 * 60 * 1000,
  });
  res.cookie('refresh_token', refreshToken, {
    ...secureCookieConfig,
    maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000,
  });
  res.cookie('last_activity', Date.now().toString(), {
    ...secureCookieConfig,
    maxAge: rememberMe ? 30 * 24 * 60 * 60 * 1000 : 2 * 60 * 60 * 1000,
  });
}

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

/**
 * POST /api/auth/signup
 * SOC2 CC6.1: User registration with secure password hashing
 */
router.post(
  '/signup',
  authRateLimiter,
  validate(signupSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password, firstName, lastName, organizationName } = req.body;

      const existing = await findUserByEmail(email);
      if (existing) {
        logger.warn('Signup attempt with existing email', { email, ip: req.ip });
        res.status(409).json({
          error: 'User already exists',
          message: 'An account with this email already exists',
        });
        return;
      }

      const passwordHash = await hashPassword(password);
      const fullName = `${firstName.trim()} ${lastName.trim()}`.trim();
      const user = await createUserWithOrg(email, fullName, passwordHash, organizationName);

      const accessToken = generateAccessToken({
        id: user.id,
        email: user.email,
        role: 'sales',
        organizationId: user.orgId,
      });
      const refreshToken = generateRefreshToken(user.id);
      setAuthCookies(res, accessToken, refreshToken);

      logger.info('User registered', { userId: user.id, email: user.email, ip: req.ip });

      res.status(201).json({
        message: 'User registered successfully',
        user: {
          id: user.id,
          email: user.email,
          firstName,
          lastName,
          role: 'sales',
        },
        accessToken,
      });
    } catch (error) {
      logger.error('Signup error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        ip: req.ip,
      });
      throw createError('Registration failed', 500);
    }
  },
);

/**
 * POST /api/auth/login
 * SOC2 CC6.1: Secure login with rate limiting
 */
router.post(
  '/login',
  authRateLimiter,
  validate(loginSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password, rememberMe } = req.body;

      const user = await findUserByEmail(email);
      if (!user) {
        logger.warn('Login attempt with non-existent email', { email, ip: req.ip });
        res.status(401).json({
          error: 'Authentication failed',
          message: 'Invalid email or password',
        });
        return;
      }

      if (!user.passwordHash) {
        res.status(401).json({
          error: 'Authentication failed',
          message: 'This account uses social login. Please sign in with Google.',
        });
        return;
      }

      const isValid = await verifyPassword(password, user.passwordHash);
      if (!isValid) {
        logger.warn('Login attempt with incorrect password', { email, ip: req.ip });
        res.status(401).json({
          error: 'Authentication failed',
          message: 'Invalid email or password',
        });
        return;
      }

      await updateLastLogin(user.id);

      const accessToken = generateAccessToken({
        id: user.id,
        email: user.email,
        role: 'sales',
        organizationId: user.orgId,
      });
      const refreshToken = generateRefreshToken(user.id);
      setAuthCookies(res, accessToken, refreshToken, rememberMe);

      const { firstName, lastName } = splitName(user.name);
      logger.info('User logged in', {
        userId: user.id,
        email: user.email,
        ip: req.ip,
        rememberMe,
      });

      res.json({
        message: 'Login successful',
        user: {
          id: user.id,
          email: user.email,
          firstName,
          lastName,
          role: 'sales',
        },
        accessToken,
      });
    } catch (error) {
      logger.error('Login error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        ip: req.ip,
      });
      throw createError('Login failed', 500);
    }
  },
);

/**
 * POST /api/auth/logout
 * SOC2 CC6.1: Secure session termination
 */
router.post('/logout', authenticate, (req: Request, res: Response): void => {
  res.clearCookie('access_token');
  res.clearCookie('refresh_token');
  res.clearCookie('last_activity');

  logger.info('User logged out', {
    userId: req.user?.id,
    email: req.user?.email,
    ip: req.ip,
  });

  res.json({ message: 'Logout successful' });
});

/**
 * POST /api/auth/refresh
 * SOC2 CC6.1: Token refresh mechanism
 */
router.post(
  '/refresh',
  validate(refreshTokenSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { refreshToken } = req.body;

      const payload = verifyRefreshToken(refreshToken);

      const user = await findUserById(payload.id);
      if (!user) {
        logger.warn('Refresh token for non-existent user', { userId: payload.id, ip: req.ip });
        res.status(401).json({
          error: 'Invalid token',
          message: 'User not found',
        });
        return;
      }

      const accessToken = generateAccessToken({
        id: user.id,
        email: user.email,
        role: 'sales',
        organizationId: user.orgId,
      });

      res.cookie('access_token', accessToken, {
        ...secureCookieConfig,
        maxAge: 2 * 60 * 60 * 1000,
      });

      logger.info('Access token refreshed', { userId: user.id, ip: req.ip });

      res.json({ message: 'Token refreshed successfully', accessToken });
    } catch (error) {
      logger.warn('Token refresh failed', {
        error: error instanceof Error ? error.message : 'Unknown error',
        ip: req.ip,
      });
      res.status(401).json({
        error: 'Token refresh failed',
        message: error instanceof Error ? error.message : 'Invalid refresh token',
      });
    }
  },
);

/**
 * GET /api/auth/me
 * SOC2 CC6.2: User identity verification
 */
router.get('/me', authenticate, async (req: Request, res: Response): Promise<void> => {
  const user = await findUserByEmail(req.user!.email);

  if (!user) {
    throw createError('User not found', 404);
  }

  const { firstName, lastName } = splitName(user.name);

  res.json({
    user: {
      id: user.id,
      email: user.email,
      firstName,
      lastName,
      role: 'sales',
      organizationId: user.orgId,
      createdAt: user.createdAt,
      lastLoginAt: user.lastLoginAt,
    },
  });
});

/**
 * POST /api/auth/change-password
 * SOC2 CC6.1: Secure password change
 */
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { currentPassword, newPassword } = req.body;

      const user = await findUserByEmail(req.user!.email);
      if (!user) {
        throw createError('User not found', 404);
      }

      if (!user.passwordHash) {
        res.status(400).json({
          error: 'Cannot change password',
          message: 'This account uses social login and has no password.',
        });
        return;
      }

      const isValid = await verifyPassword(currentPassword, user.passwordHash);
      if (!isValid) {
        logger.warn('Password change attempt with incorrect current password', {
          userId: user.id,
          ip: req.ip,
        });
        res.status(401).json({
          error: 'Invalid password',
          message: 'Current password is incorrect',
        });
        return;
      }

      const newHash = await hashPassword(newPassword);
      await updatePasswordHash(user.id, newHash);

      logger.info('Password changed', { userId: user.id, ip: req.ip });

      res.json({ message: 'Password changed successfully' });
    } catch (error) {
      logger.error('Password change error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        userId: req.user?.id,
        ip: req.ip,
      });
      throw createError('Password change failed', 500);
    }
  },
);

/**
 * POST /api/auth/google
 * SOC2 CC6.1: OAuth-based authentication
 */
router.post(
  '/google',
  authRateLimiter,
  async (req: Request, res: Response): Promise<void> => {
    const { credential } = req.body;

    if (!credential || typeof credential !== 'string') {
      res.status(400).json({
        error: 'Missing credential',
        message: 'Google credential is required',
      });
      return;
    }

    try {
      const googleRes = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      );

      if (!googleRes.ok) {
        logger.warn('Google token verification failed', { ip: req.ip });
        res.status(401).json({
          error: 'Invalid credential',
          message: 'Google token verification failed',
        });
        return;
      }

      const gPayload = (await googleRes.json()) as {
        sub: string;
        email: string;
        email_verified: string;
        name?: string;
        picture?: string;
        given_name?: string;
        family_name?: string;
      };

      if (gPayload.email_verified !== 'true') {
        res.status(401).json({
          error: 'Email not verified',
          message: 'Google account email is not verified',
        });
        return;
      }

      const { email, name, given_name, family_name, picture } = gPayload;
      const firstName = given_name || (name ? name.split(' ')[0] : email.split('@')[0]);
      const lastName = family_name || (name ? name.split(' ').slice(1).join(' ') : '');
      const fullName = `${firstName} ${lastName}`.trim();

      let user = await findUserByEmail(email);

      if (!user) {
        user = await createUserWithOrg(email, fullName, null);
        logger.info('New user created via Google OAuth', { userId: user.id, email, ip: req.ip });
      } else {
        await updateLastLogin(user.id);
      }

      const accessToken = generateAccessToken({
        id: user.id,
        email: user.email,
        role: 'sales',
        organizationId: user.orgId,
      });
      const refreshToken = generateRefreshToken(user.id);
      setAuthCookies(res, accessToken, refreshToken);

      logger.info('User authenticated via Google OAuth', {
        userId: user.id,
        email: user.email,
        ip: req.ip,
      });

      res.json({
        message: 'Google authentication successful',
        user: {
          id: user.id,
          email: user.email,
          firstName,
          lastName,
          role: 'sales',
          picture,
        },
        accessToken,
      });
    } catch (error) {
      logger.error('Google auth error', {
        error: error instanceof Error ? error.message : 'Unknown error',
        ip: req.ip,
      });
      res.status(500).json({
        error: 'Authentication failed',
        message: 'Google authentication failed',
      });
    }
  },
);

/**
 * POST /api/auth/password-reset-request
 * SOC2 CC6.1: Password reset with rate limiting
 */
router.post(
  '/password-reset-request',
  passwordResetRateLimiter,
  validate(passwordResetRequestSchema),
  async (req: Request, res: Response): Promise<void> => {
    const { email } = req.body;

    // Always return success to prevent email enumeration
    logger.info('Password reset requested', { email, ip: req.ip });

    res.json({
      message: 'If an account exists with this email, a password reset link has been sent',
    });
  },
);

export default router;
