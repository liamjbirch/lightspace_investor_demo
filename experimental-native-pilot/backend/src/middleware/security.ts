/**
 * Security Headers and Configuration Middleware
 *
 * AWS FTR & SOC2 Compliance:
 * - CC6.6: Secure communications
 * - CC6.7: Transmission security
 * - CC7.1: Security vulnerability protection
 */

import helmet from 'helmet';
import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';

/**
 * Helmet configuration for security headers
 * SOC2 CC6.6, CC7.1: Implements security best practices
 */
export const securityHeaders = helmet({
  // Content Security Policy
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: [
        "'self'",
        "'unsafe-inline'", // Required for some frontend frameworks
        'https://accounts.google.com', // Google OAuth
        'https://apis.google.com',
      ],
      styleSrc: [
        "'self'",
        "'unsafe-inline'", // Required for dynamic styles
        'https://fonts.googleapis.com',
      ],
      fontSrc: [
        "'self'",
        'https://fonts.gstatic.com',
      ],
      imgSrc: [
        "'self'",
        'data:',
        'https:', // Allow images from HTTPS sources
        'blob:', // Allow blob URLs for image uploads
      ],
      connectSrc: [
        "'self'",
        'https://accounts.google.com', // Google OAuth
        'https://www.googleapis.com', // Gmail API
        'https://api.anthropic.com', // Claude AI
        'https://api.twilio.com', // Twilio
        'https://slack.com', // Slack
        'https://*.slack.com',
      ],
      frameSrc: [
        "'self'",
        'https://accounts.google.com', // Google OAuth iframe
      ],
      objectSrc: ["'none'"],
      upgradeInsecureRequests: process.env.NODE_ENV === 'production' ? [] : null,
    },
  },

  // Strict Transport Security (HSTS)
  // Forces HTTPS for 2 years
  hsts: {
    maxAge: 63072000, // 2 years in seconds
    includeSubDomains: true,
    preload: true,
  },

  // Prevent browsers from MIME-sniffing
  noSniff: true,

  // Prevent clickjacking attacks
  frameguard: {
    action: 'deny',
  },

  // Remove X-Powered-By header
  hidePoweredBy: true,

  // Referrer Policy
  referrerPolicy: {
    policy: 'strict-origin-when-cross-origin',
  },

  // DNS Prefetch Control
  dnsPrefetchControl: {
    allow: false,
  },

  // Don't open downloaded files automatically
  ieNoOpen: true,

  // Prevent IE from executing downloads in site context
  xssFilter: true,
});

/**
 * CORS configuration
 * SOC2 CC6.6: Restricts cross-origin access
 */
export function configureCORS() {
  const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(',') || [
    'http://localhost:5173', // Vite dev server
    'http://localhost:3000', // Alternative dev port
  ];

  // Add production domain if configured
  if (process.env.FRONTEND_URL) {
    allowedOrigins.push(process.env.FRONTEND_URL);
  }

  return {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) => {
      // For requests with no origin (mobile apps, server-to-server, etc.),
      // require authentication via the authenticate middleware instead of blocking at CORS level
      // The authenticate middleware will verify JWT tokens
      if (!origin) {
        logger.info('Request with no origin header - authentication required', {
          timestamp: new Date().toISOString(),
        });
        return callback(null, true);
      }

      if (allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        logger.warn('CORS blocked origin', { origin });
        callback(Object.assign(new Error('Not allowed by CORS'), { statusCode: 403 }));
      }
    },
    credentials: true, // Allow cookies
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'Cache-Control',
      'Pragma',
      'X-Requested-With',
      'X-CSRF-Token'
    ],
    exposedHeaders: ['X-Total-Count', 'X-Page-Count'],
    maxAge: 86400, // 24 hours
  };
}

/**
 * Request size limiter
 * AWS FTR: Prevents memory exhaustion attacks
 */
export function requestSizeLimiter(req: Request, res: Response, next: NextFunction): void {
  const maxSize = parseInt(process.env.MAX_REQUEST_SIZE || '10485760', 10); // 10MB default

  let size = 0;
  req.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > maxSize) {
      logger.warn('Request size limit exceeded', {
        size,
        maxSize,
        ip: req.ip,
        path: req.path,
      });

      res.status(413).json({
        error: 'Request too large',
        message: 'Request body size exceeds the maximum allowed limit',
      });

      req.pause();
      req.unpipe();
    }
  });

  next();
}

/**
 * HTTPS enforcement middleware
 * SOC2 CC6.7: Ensures encrypted transmission
 */
export function enforceHTTPS(req: Request, res: Response, next: NextFunction): void {
  // Skip in development
  if (process.env.NODE_ENV !== 'production') {
    return next();
  }

  // Check if request is secure
  const isSecure =
    req.secure ||
    req.headers['x-forwarded-proto'] === 'https' ||
    req.headers['x-forwarded-ssl'] === 'on';

  if (!isSecure) {
    logger.warn('Insecure HTTP request redirected to HTTPS', {
      ip: req.ip,
      path: req.path,
      host: req.headers.host,
    });

    return res.redirect(301, `https://${req.headers.host}${req.url}`);
  }

  next();
}

/**
 * Secure cookie configuration
 * SOC2 CC6.1: Secure session management
 */
export const secureCookieConfig = {
  httpOnly: true, // Prevents JavaScript access
  secure: process.env.NODE_ENV === 'production', // HTTPS only in production
  sameSite: 'strict' as const, // CSRF protection
  domain: process.env.COOKIE_DOMAIN || undefined,
  path: '/',
};

/**
 * Sanitize request headers
 * Removes potentially dangerous headers
 */
export function sanitizeHeaders(req: Request, res: Response, next: NextFunction): void {
  // Remove headers that could contain sensitive information
  delete req.headers['x-forwarded-host'];
  delete req.headers['x-original-url'];
  delete req.headers['x-rewrite-url'];

  // Add security headers to response
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-XSS-Protection', '1; mode=block');

  next();
}

/**
 * Request logging for security monitoring
 * SOC2 CC7.2: System monitoring
 */
export function securityLogger(req: Request, res: Response, next: NextFunction): void {
  // Log security-relevant request information
  const logData = {
    method: req.method,
    path: req.path,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
    userId: req.user?.id,
    timestamp: new Date().toISOString(),
  };

  // Log sensitive operations
  const sensitivePaths = [
    '/auth',
    '/login',
    '/logout',
    '/password',
    '/admin',
    '/api/users',
  ];

  if (sensitivePaths.some(path => req.path.includes(path))) {
    logger.info('Security-sensitive request', logData);
  }

  // Continue to next middleware
  next();
}

/**
 * Prevent parameter pollution
 * Blocks attempts to exploit query parameter parsing
 */
export function preventParameterPollution(req: Request, res: Response, next: NextFunction): void {
  // Check for duplicate parameters
  const queryKeys = Object.keys(req.query);
  const hasDuplicates = queryKeys.some(key => Array.isArray(req.query[key]));

  if (hasDuplicates) {
    logger.warn('Parameter pollution detected', {
      ip: req.ip,
      path: req.path,
      query: req.query,
    });

    res.status(400).json({
      error: 'Invalid request',
      message: 'Duplicate query parameters are not allowed',
    });
    return;
  }

  next();
}

/**
 * Block suspicious user agents
 * Prevents automated scanning and attacks
 */
const suspiciousUserAgents = [
  'sqlmap',
  'nikto',
  'nmap',
  'masscan',
  'dirbuster',
  'acunetix',
  'nessus',
  'openvas',
];

export function blockSuspiciousUserAgents(req: Request, res: Response, next: NextFunction): void {
  const userAgent = (req.headers['user-agent'] || '').toLowerCase();

  if (suspiciousUserAgents.some(agent => userAgent.includes(agent))) {
    logger.warn('Suspicious user agent blocked', {
      userAgent,
      ip: req.ip,
      path: req.path,
    });

    res.status(403).json({
      error: 'Forbidden',
      message: 'Access denied',
    });
    return;
  }

  next();
}

/**
 * Add security metadata to requests
 * Useful for audit trails
 */
export function addSecurityMetadata(req: Request, res: Response, next: NextFunction): void {
  // Add request ID for tracking
  req.headers['x-request-id'] = req.headers['x-request-id'] || generateRequestId();

  // Add timestamp
  (req as any).requestTime = Date.now();

  next();
}

/**
 * Generate unique request ID
 */
function generateRequestId(): string {
  return `${Date.now()}-${Math.random().toString(36).substring(2, 15)}`;
}

/**
 * Sanitize headers for logging
 * SOC2 CC7.2: Restricts logical access and prevents sensitive data leakage
 * Removes Authorization, cookies, and x-user-id from logs
 */
export function sanitizeHeadersForLogging(headers: any): Record<string, string> {
  if (!headers) return {};
  
  const sanitized: Record<string, string> = {};
  const sensitiveHeaders = ['authorization', 'cookie', 'x-api-key', 'x-user-id', 'x-token'];

  for (const [key, value] of Object.entries(headers)) {
    if (sensitiveHeaders.includes(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else if (typeof value === 'string') {
      sanitized[key] = value;
    }
  }

  return sanitized;
}
