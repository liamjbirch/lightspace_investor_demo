/**
 * AWS Lambda Handler for Express Application
 *
 * This file wraps the Express app for deployment to AWS Lambda.
 * It uses the serverless-http package to convert Express middleware
 * into a Lambda-compatible handler.
 */

import serverless from 'serverless-http';
import { logger } from './utils/logger';
import { initializeApp } from './index';
import type { Handler } from 'aws-lambda';

// Store the wrapped handler once app is initialized
let wrappedHandler: Handler | null = null;

// Initialize the app and create the handler
async function initializeHandler() {
  if (wrappedHandler) {
    return wrappedHandler;
  }

  try {
    // Initialize the Express app (this handles all middleware and routes setup)
    const app = await initializeApp();
    
    if (!app || typeof app.use !== 'function') {
      throw new Error('Express app not properly initialized');
    }

    logger.info('✅ Express app initialized successfully for Lambda');

    // Wrap Express app for Lambda
    wrappedHandler = serverless(app, {
      // Binary media types that should not be base64 encoded
      binary: ['image/*', 'application/pdf', 'application/octet-stream'],

      // Custom request handling
      request(request: any, event: any, context: any) {
        // Add AWS context to request for logging/tracing
        request.awsEvent = event;
        request.awsContext = context;

        // Log incoming request
        logger.info('Lambda request received', {
          requestId: context.requestId,
          path: event.path || event.rawPath,
          method: event.httpMethod || event.requestContext?.http?.method,
          sourceIp: event.requestContext?.http?.sourceIp,
        });
      },

      // Custom response handling
      response(response: any, event: any, context: any) {
        // Log response
        logger.info('Lambda response sent', {
          requestId: context.requestId,
          statusCode: response.statusCode,
        });
      },
    });

    return wrappedHandler;
  } catch (error) {
    logger.error('Failed to initialize Lambda handler', { error });
    throw error;
  }
}

// Export the handler
export const handler: Handler = async (event, context, callback) => {
  context.callbackWaitsForEmptyEventLoop = false;

  if ((event as any)?.source === 'docuscout.slack-event' && (event as any)?.payload) {
    try {
      const { initializeSecrets } = await import('./config/secrets');
      await initializeSecrets();
      const { processSlackEvent } = await import('./services/slackService');
      await processSlackEvent((event as any).payload);
      return {
        statusCode: 202,
        body: JSON.stringify({ ok: true }),
      };
    } catch (error) {
      logger.error('Failed to process async Slack event invocation', {
        errorMessage: (error as any)?.message || String(error),
        errorStack: (error as any)?.stack,
      });
      throw error;
    }
  }

  const h = await initializeHandler();
  return h(event, context, callback);
};
