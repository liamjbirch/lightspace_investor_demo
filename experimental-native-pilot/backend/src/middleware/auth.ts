/**
 * Authentication Middleware
 *
 * AWS FTR & SOC2 Compliance:
 * - CC6.1: Implements proper authentication
 * - CC6.2: Token-based authorization
 * - CC6.6: Secure API access control
 */

import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { logger } from '../utils/logger';

// Extend Express Request type to include user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: string;
        organizationId?: string;
      };
    }
  }
}

interface JWTPayload {
  id: string;
  email: string;
  role: string;
  organizationId?: string;
  iat?: number;
  exp?: number;
}

const JWT_SECRET = process.env.JWT_SECRET || '';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '2h';
const JWT_REFRESH_SECRET = process.env.JWT_REFRESH_SECRET || '';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

// Validate JWT secrets are configured
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  logger.error('JWT_SECRET must be set and at least 32 characters long');
  throw new Error('Invalid JWT configuration');
}

if (!JWT_REFRESH_SECRET || JWT_REFRESH_SECRET.length < 32) {
  logger.error('JWT_REFRESH_SECRET must be set and at least 32 characters long');
  throw new Error('Invalid JWT configuration');
}

/**
 * Hash password using bcrypt
 * SOC2 CC6.1: Strong password hashing
 */
export async function hashPassword(password: string): Promise<string> {
  const saltRounds = 12; // Industry standard for bcrypt
  return await bcrypt.hash(password, saltRounds);
}

/**
 * Verify password against hash
 */
export async function verifyPassword(password: string, hash: string): Promise<boolean> {
  return await bcrypt.compare(password, hash);
}

/**
 * Generate JWT access token
 * SOC2 CC6.2: Secure token generation
 */
export function generateAccessToken(user: { id: string; email: string; role: string; organizationId?: string }): string {
  return jwt.sign(
    {
      id: user.id,
      email: user.email,
      role: user.role,
      organizationId: user.organizationId,
    },
    JWT_SECRET,
    {
      expiresIn: JWT_EXPIRES_IN,
      issuer: 'docuscout-api',
      audience: 'docuscout-client',
    } as any
  );
}

/**
 * Generate JWT refresh token
 */
export function generateRefreshToken(userId: string): string {
  return jwt.sign(
    { id: userId },
    JWT_REFRESH_SECRET,
    {
      expiresIn: JWT_REFRESH_EXPIRES_IN,
      issuer: 'docuscout-api',
      audience: 'docuscout-client',
    } as any
  );
}

/**
 * Verify JWT access token
 */
export function verifyAccessToken(token: string): JWTPayload {
  try {
    return jwt.verify(token, JWT_SECRET, {
      issuer: 'docuscout-api',
      audience: 'docuscout-client',
    }) as JWTPayload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error('Token expired');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new Error('Invalid token');
    }
    throw error;
  }
}

/**
 * Verify JWT refresh token
 */
export function verifyRefreshToken(token: string): { id: string } {
  try {
    return jwt.verify(token, JWT_REFRESH_SECRET, {
      issuer: 'docuscout-api',
      audience: 'docuscout-client',
    }) as { id: string };
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new Error('Refresh token expired');
    }
    if (error instanceof jwt.JsonWebTokenError) {
      throw new Error('Invalid refresh token');
    }
    throw error;
  }
}

/**
 * Authentication middleware - validates JWT token
 * SOC2 CC6.1, CC6.2: Enforces authentication on all protected routes
 */
export function authenticate(req: Request, res: Response, next: NextFunction): void {
  try {
    // Extract token from Authorization header or cookies
    let token: string | undefined;

    // Check Authorization header first (Bearer token)
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }

    // Fallback to cookie if no Authorization header
    if (!token && req.cookies?.access_token) {
      token = req.cookies.access_token;
    }

    if (!token) {
      logger.warn('Authentication failed: No token provided', {
        ip: req.ip,
        path: req.path,
        method: req.method,
      });
      res.status(401).json({
        error: 'Authentication required',
        message: 'No authentication token provided',
      });
      return;
    }

    // Verify and decode token
    const payload = verifyAccessToken(token);

    // Attach user to request
    req.user = {
      id: payload.id,
      email: payload.email,
      role: payload.role,
      organizationId: payload.organizationId,
    };

    // Log successful authentication (for audit trail)
    logger.info('User authenticated', {
      userId: payload.id,
      email: payload.email,
      path: req.path,
      method: req.method,
    });

    next();
  } catch (error) {
    logger.warn('Authentication failed: Invalid token', {
      error: error instanceof Error ? error.message : 'Unknown error',
      ip: req.ip,
      path: req.path,
      method: req.method,
    });

    res.status(401).json({
      error: 'Authentication failed',
      message: error instanceof Error ? error.message : 'Invalid or expired token',
    });
  }
}

/**
 * Optional authentication middleware - doesn't fail if no token
 * Useful for endpoints that have different behavior for authenticated users
 */
export function optionalAuthenticate(req: Request, res: Response, next: NextFunction): void {
  try {
    // Extract token
    let token: string | undefined;

    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }

    if (!token && req.cookies?.access_token) {
      token = req.cookies.access_token;
    }

    if (token) {
      const payload = verifyAccessToken(token);
      req.user = {
        id: payload.id,
        email: payload.email,
        role: payload.role,
        organizationId: payload.organizationId,
      };
    }

    next();
  } catch (error) {
    // Don't fail on optional authentication
    next();
  }
}

/**
 * Role-based authorization middleware
 * SOC2 CC6.3: Implements RBAC
 */
export function authorize(...allowedRoles: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      logger.warn('Authorization failed: No user in request', {
        path: req.path,
        method: req.method,
      });
      res.status(401).json({
        error: 'Authentication required',
        message: 'User not authenticated',
      });
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      logger.warn('Authorization failed: Insufficient permissions', {
        userId: req.user.id,
        userRole: req.user.role,
        requiredRoles: allowedRoles,
        path: req.path,
        method: req.method,
      });

      res.status(403).json({
        error: 'Authorization failed',
        message: 'Insufficient permissions',
      });
      return;
    }

    // Log successful authorization (for audit trail)
    logger.info('User authorized', {
      userId: req.user.id,
      role: req.user.role,
      path: req.path,
      method: req.method,
    });

    next();
  };
}

/**
 * Organization ownership middleware
 * Ensures user can only access resources in their organization
 */
export function requireOrganization(req: Request, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({
      error: 'Authentication required',
      message: 'User not authenticated',
    });
    return;
  }

  if (!req.user.organizationId) {
    logger.warn('Authorization failed: No organization', {
      userId: req.user.id,
      path: req.path,
    });

    res.status(403).json({
      error: 'Authorization failed',
      message: 'User not associated with an organization',
    });
    return;
  }

  next();
}

/**
 * Session timeout check
 * SOC2 CC6.1: Enforces session timeout policy
 */
export function checkSessionTimeout(maxIdleMinutes: number = 30) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const lastActivity = req.cookies?.last_activity;

    if (lastActivity) {
      const idleTime = Date.now() - parseInt(lastActivity, 10);
      const idleMinutes = idleTime / (1000 * 60);

      if (idleMinutes > maxIdleMinutes) {
        logger.info('Session timeout', {
          userId: req.user?.id,
          idleMinutes,
        });

        // Clear cookies
        res.clearCookie('access_token');
        res.clearCookie('refresh_token');
        res.clearCookie('last_activity');

        res.status(401).json({
          error: 'Session timeout',
          message: 'Your session has expired due to inactivity',
        });
        return;
      }
    }

    // Update last activity timestamp
    res.cookie('last_activity', Date.now().toString(), {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict',
      maxAge: maxIdleMinutes * 60 * 1000,
    });

    next();
  };
}
