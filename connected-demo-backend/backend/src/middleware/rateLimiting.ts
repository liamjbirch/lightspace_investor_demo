/**
 * Rate Limiting Middleware
 *
 * AWS FTR & SOC2 Compliance:
 * - CC7.2: System monitoring and DDoS protection
 * - A1.2: Availability controls
 * - Prevents brute force attacks and API abuse
 */

import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';
import { logger } from '../utils/logger';

/**
 * Custom rate limit handler with logging
 * SOC2 CC7.2: Log rate limit violations for security monitoring
 */
const rateLimitHandler = (req: Request, res: Response) => {
  logger.warn('Rate limit exceeded', {
    ip: req.ip,
    path: req.path,
    method: req.method,
    userId: req.user?.id,
    userAgent: req.headers['user-agent'],
  });

  res.status(429).json({
    error: 'Too many requests',
    message: 'Rate limit exceeded. Please try again later.',
    retryAfter: res.getHeader('Retry-After'),
  });
};

/**
 * Skip rate limiting for certain conditions
 */
const skipRateLimit = (req: Request): boolean => {
  // Skip for health checks and internal requests
  if (req.path === '/health' || req.path === '/api/health') {
    return true;
  }

  // In development, can optionally skip rate limiting
  if (process.env.NODE_ENV === 'development' && process.env.SKIP_RATE_LIMITING === 'true') {
    return true;
  }

  return false;
};

/**
 * General API rate limiter
 * AWS FTR: Protects against DDoS and abuse
 * Limit: 100 requests per 15 minutes per IP
 */
export const apiRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  standardHeaders: true, // Return rate limit info in `RateLimit-*` headers
  legacyHeaders: false, // Disable `X-RateLimit-*` headers
  handler: rateLimitHandler,
  skip: skipRateLimit,
  keyGenerator: (req: Request): string => {
    // Use user ID if authenticated, otherwise IP
    return req.user?.id || req.ip || 'unknown';
  },
});

/**
 * Strict rate limiter for authentication endpoints
 * SOC2 CC6.1: Prevents brute force attacks
 * Limit: 5 attempts per 15 minutes per IP
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5, // Limit each IP to 5 requests per windowMs
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  skipSuccessfulRequests: true, // Don't count successful logins
  keyGenerator: (req: Request): string => {
    // Use email + IP for login attempts
    const email = req.body?.email || '';
    return `${req.ip}-${email}`;
  },
});

/**
 * Password reset rate limiter
 * SOC2 CC6.1: Prevents password reset abuse
 * Limit: 3 attempts per hour per email
 */
export const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 3,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => {
    const email = req.body?.email || '';
    return `password-reset-${email}`;
  },
});

/**
 * Quote creation rate limiter
 * Prevents abuse of AI-powered quote generation
 * Limit: 50 quotes per hour per user
 */
export const quoteCreationRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 50,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  skip: skipRateLimit,
  keyGenerator: (req: Request): string => {
    return req.user?.id || req.ip || 'unknown';
  },
});

/**
 * Slack webhook rate limiter
 * Protects Slack integration endpoints
 * Limit: 30 requests per minute
 */
export const slackWebhookRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => {
    // Use Slack team ID if available
    return req.body?.team_id || req.ip || 'unknown';
  },
});

/**
 * Twilio webhook rate limiter
 * Protects Twilio integration endpoints
 * Limit: 100 requests per minute (Twilio can be high volume)
 */
export const twilioWebhookRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => {
    // Use From number if available
    return req.body?.From || req.ip || 'unknown';
  },
});

/**
 * Gmail webhook rate limiter
 * Protects Gmail integration endpoints
 * Limit: 60 requests per minute
 */
export const gmailWebhookRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => {
    return req.headers['x-goog-channel-id'] as string || req.ip || 'unknown';
  },
});

/**
 * Admin endpoints rate limiter
 * More relaxed for admin operations
 * Limit: 200 requests per 15 minutes
 */
export const adminRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  skip: skipRateLimit,
  keyGenerator: (req: Request): string => {
    return req.user?.id || req.ip || 'unknown';
  },
});

/**
 * File upload rate limiter
 * Prevents abuse of file upload endpoints
 * Limit: 10 uploads per hour per user
 */
export const fileUploadRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => {
    return req.user?.id || req.ip || 'unknown';
  },
});

/**
 * Search endpoint rate limiter
 * Prevents expensive search query abuse
 * Limit: 30 searches per minute per user
 */
export const searchRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: rateLimitHandler,
  skip: skipRateLimit,
  keyGenerator: (req: Request): string => {
    return req.user?.id || req.ip || 'unknown';
  },
});
