// Load environment variables FIRST (before any other imports)
import dotenv from 'dotenv';
dotenv.config();

import { logger } from './utils/logger';

// ============================================================================
// Initialize Secrets BEFORE any other imports that use database
// ============================================================================
async function initializeApp(options: { listen?: boolean } = {}) {
  try {
    // 1. Load AWS Secrets Manager credentials FIRST
    const { initializeSecrets } = await import('./config/secrets');
    await initializeSecrets();
    logger.info('✅ Secrets initialized');

    // 2. NOW we can safely import everything that uses database
    const express = (await import('express')).default;
    const corsMiddleware = (await import('cors')).default;
    const bodyParser = (await import('body-parser')).default;
    const cookieParser = (await import('cookie-parser')).default;

    const {
      securityHeaders,
      configureCORS,
      enforceHTTPS,
      sanitizeHeaders,
      securityLogger,
      preventParameterPollution,
      blockSuspiciousUserAgents,
      addSecurityMetadata
    } = await import('./middleware/security');
    const { apiRateLimiter } = await import('./middleware/rateLimiting');
    const { errorHandler } = await import('./middleware/errorHandler');
    const { authenticate } = await import('./middleware/auth');
    const { paidQuoteAccess } = await import('./middleware/paidAccess');
    const { privatePilotConfiguration, privatePilotSurface, privatePilotParticipant } = await import('./services/privatePilot');
    privatePilotConfiguration(); // Invalid private enrollment configuration fails startup.

    // Route imports
    const authRoutes = (await import('./routes/auth')).default;
    const aiRoutes = (await import('./routes/ai')).default;
    const { default: billingRoutes, billingWebhookRouter } = await import('./routes/billing');
    const voiceRoutes = (await import('./routes/voice')).default;
    const smsRoutes = (await import('./routes/sms')).default;
    const slackRoutes = (await import('./routes/slack')).default;
    const teamsRoutes = (await import('./routes/teams')).default;
    const connectRoutes = (await import('./routes/connect')).default;
    const quotesRoutes = (await import('./routes/quotes')).default;
    const healthRoutes = (await import('./routes/health')).default;
    const productsRoutes = (await import('./routes/products')).default;
    const integrationsRoutes = (await import('./routes/integrations')).default;
    const postgresIntegrationRoutes = (await import('./routes/postgresIntegration')).default;
    const rulesRoutes = (await import('./routes/rules')).default;
    const customerTiersRoutes = (await import('./routes/customerTiers')).default;
    const channelsRoutes = (await import('./routes/channels')).default;
    const voiceQuoteRoutes = (await import('./routes/voiceQuote')).default;
    const userRoutes = (await import('./routes/user')).default;
    const adminRoutes = (await import('./routes/admin')).default;
    const aiBusinessRulesRoutes = (await import('./routes/aiBusinessRules')).default;
    
    

    // 3. Validate critical environment variables (now available from Secrets Manager)
    const requiredEnvVars = ['JWT_SECRET', 'JWT_REFRESH_SECRET'];
    const missingEnvVars = requiredEnvVars.filter(envVar => !process.env[envVar]);
    if (missingEnvVars.length > 0) {
      logger.error('Missing required environment variables', { missingEnvVars });
      throw new Error(`Missing required environment variables: ${missingEnvVars.join(', ')}`);
    }

    const app = express();
    const PORT = process.env.PORT || 3000;
    const rawBodySaver = (req: any, _res: any, buf: Buffer, encoding: BufferEncoding) => {
      if (buf && buf.length > 0) {
        req.rawBody = buf.toString(encoding || 'utf8');
      }
    };

    // Dynamic authenticated API responses should never be cached or revalidated as 304.
    app.disable('etag');
    app.use('/api', (_req, res, next) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      next();
    });

    // ============================================================================
    // Security Middleware (Applied First)
    // AWS FTR & SOC2 Compliance
    // ============================================================================

    // 1. HTTPS enforcement (production only)
    app.use(enforceHTTPS);

    // 2. Security headers (helmet.js)
    app.use(securityHeaders);

    // 3. CORS configuration
    app.use(corsMiddleware(configureCORS()));

    // 4. Cookie parser (required for session management)
    app.use(cookieParser());

    // 5. Body parser with size limits and raw-body capture for Slack signature verification
    app.use(bodyParser.json({ limit: '10mb', verify: rawBodySaver }));
    app.use(bodyParser.urlencoded({ extended: true, limit: '10mb', verify: rawBodySaver }));

    // 6. Security metadata and request ID
    app.use(addSecurityMetadata);

    // 7. Sanitize headers
    app.use(sanitizeHeaders);

    // 8. Block suspicious user agents
    app.use(blockSuspiciousUserAgents);

    // 9. Prevent parameter pollution
    app.use(preventParameterPollution);

    // 10. Rate limiting (applied to all routes except health)
    app.use(apiRateLimiter);

    // 11. Security-focused request logging
    app.use(securityLogger);

    // 12. General request logging
    app.use((req, res, next) => {
      logger.info(`${req.method} ${req.path}`, {
        query: req.query,
        ip: req.ip,
        userId: req.user?.id,
        requestId: req.headers['x-request-id'],
      });
      next();
    });

    // ============================================================================
    // Public Routes (No Authentication Required)
    // ============================================================================

    app.use('/api', privatePilotSurface);

    // Health check
    app.use('/api/health', healthRoutes);

    // Authentication endpoints
    app.use('/api/auth', authRoutes);

    // Only the Stripe callback is public; its handler verifies the signed raw body.
    app.use('/api/billing', billingWebhookRouter);

    // Public Slack webhooks/slash commands (Slack signs requests instead of JWT auth)
    app.use('/api/slack', slackRoutes);

    // Public Teams bot endpoint (Bot Framework CloudAdapter validates JWT internally)
    app.use('/api/teams', teamsRoutes);

    // Admin endpoints (use ADMIN_MIGRATION_TOKEN, not user JWT)
    app.use('/api/admin', adminRoutes);

    // ============================================================================
    // Protected API Routes (Authentication Required)
    // ============================================================================
    app.use('/api', authenticate);
    app.use('/api', privatePilotParticipant);

    const { nativePaymentRouter } = await import('./nativePayments/router');
    app.use('/api/lightspace-native', nativePaymentRouter());

    app.use('/api/ai', paidQuoteAccess, aiRoutes);
    app.use('/api/billing', billingRoutes);
    app.use('/api/voice', voiceRoutes);
    app.use('/api/sms', smsRoutes);
    app.use('/api/connect', connectRoutes);
    app.use('/api/voice-quote', paidQuoteAccess, voiceQuoteRoutes);
    app.use('/api/quotes', paidQuoteAccess, quotesRoutes);
    app.use('/api/products', productsRoutes);
    app.use('/api/integrations', integrationsRoutes);
      app.use('/api/integrations/postgres', postgresIntegrationRoutes);
    app.use('/api/rules', rulesRoutes);
    app.use('/api/customer-tiers', customerTiersRoutes);
    app.use('/api/channels', channelsRoutes);
    app.use('/api/user', userRoutes);
    app.use('/api/ai-business-rules', paidQuoteAccess, aiBusinessRulesRoutes);

    // Root endpoint
    app.get('/', (req, res) => {
      res.json({
        name: 'DocuScout Backend API',
        version: '1.0.0',
        status: 'running',
        channels: {
          voice: process.env.ENABLE_VOICE === 'true',
          sms: process.env.ENABLE_SMS === 'true',
          slack: process.env.ENABLE_SLACK === 'true',
        },
        endpoints: {
          voice: '/api/voice',
          sms: '/api/sms',
          slack: '/api/slack',
          quotes: '/api/quotes',
          products: '/api/products',
          rules: '/api/rules',
          customerTiers: '/api/customer-tiers',
          health: '/api/health',
        },
      });
    });

    // Error handling (must be last)
    app.use(errorHandler);

    // 4. Run pending migrations (idempotent, only runs new ones)
    const skipMigrations = process.env.SKIP_MIGRATIONS === 'true';
    try {
      if (!skipMigrations) {
        const { migrationRunner } = await import('./utils/migrationRunner');
        logger.info('Running pending database migrations...');
        const result = await migrationRunner.runPendingMigrations();
        logger.info('Migration run completed', {
          executed: result.executed.length,
          skipped: result.skipped.length,
          errors: result.errors.length,
          success: result.success
        });
      } else {
        logger.warn('Skipping migrations due to SKIP_MIGRATIONS=true');
      }
    } catch (error) {
      logger.error('Failed to run migrations', { error });
      // Don't fail startup if migrations fail - they might already be applied
    }

    // 5. Optionally initialize database (can be skipped in serverless cold starts)
    const skipDbInit = process.env.SKIP_DB_INIT === 'true';
    try {
      if (!skipDbInit) {
        const { initializeDatabase } = await import('./utils/initializeDatabase');
        await initializeDatabase();
      } else {
        logger.warn('Skipping database initialization due to SKIP_DB_INIT=true');
      }
    } catch (dbError) {
      // Do not crash the process for initialization failures in Lambda
      logger.error('Database initialization error (continuing without init)', { error: dbError });
    }

    // 5. Start server
    if (options.listen !== false) app.listen(PORT, () => {
      logger.info(`🚀 DocuScout Backend API started on port ${PORT}`);
      logger.info(`📞 Voice: ${process.env.ENABLE_VOICE === 'true' ? 'Enabled' : 'Disabled'}`);
      logger.info(`💬 SMS: ${process.env.ENABLE_SMS === 'true' ? 'Enabled' : 'Disabled'}`);
      logger.info(`💼 Slack: ${process.env.ENABLE_SLACK === 'true' ? 'Enabled' : 'Disabled'}`);
      logger.info(`🤖 AWS Bedrock: ${process.env.AWS_REGION || 'us-east-1'} - Model: ${process.env.BEDROCK_MODEL_ID || 'Claude 3.5 Sonnet v2'}`);
    });

    return app;
  } catch (error) {
    logger.error('Failed to initialize app', { error });
    throw error;
  }
}

// Export the initialization promise
export { initializeApp };

// Auto-initialize in development when run directly
if (process.env.NODE_ENV !== 'production') {
  initializeApp().catch((error) => {
    console.error('❌ Failed to initialize app:', error);
    console.error(error?.stack || 'No stack trace');
    process.exit(1);
  });
}

// For direct imports (development server)
export default null;
