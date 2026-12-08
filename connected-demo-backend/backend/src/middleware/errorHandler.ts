import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { MissingUserIdentifierError } from '../utils/requestUser';

export interface ApiError extends Error {
  statusCode?: number;
  context?: Record<string, any>;
}

/**
 * Error Handler Middleware
 * SOC2 CC7.1, CC7.4: Secure error handling without information disclosure
 */
export const errorHandler = (
  err: ApiError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  const statusCode = err instanceof MissingUserIdentifierError ? 401 : err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  // Log full error details (including stack trace) for internal monitoring
  // SOC2 CC7.2: Comprehensive logging for security monitoring
  logger.error('API Error', {
    statusCode,
    message,
    path: req.path,
    method: req.method,
    stack: err.stack, // Stack trace kept in logs only
    context: err.context,
    userId: req.user?.id,
    ip: req.ip,
    userAgent: req.headers['user-agent'],
    timestamp: new Date().toISOString(),
  });

  // Prepare error response
  // SOC2 CC7.1: Never expose stack traces or internal details to clients
  const errorResponse: any = {
    error: {
      statusCode,
      timestamp: new Date().toISOString(),
      path: req.path,
      requestId: req.headers['x-request-id'],
    },
  };

  // In production, use generic messages for 500 errors to prevent information disclosure
  if (process.env.NODE_ENV === 'production' && statusCode === 500) {
    errorResponse.error.message = 'An internal error occurred. Please try again later.';
  } else {
    errorResponse.error.message = message;
  }

  // In development, include additional debug information
  if (process.env.NODE_ENV === 'development') {
    errorResponse.error.stack = err.stack;
    errorResponse.error.context = err.context;
  }

  // Send error response
  res.status(statusCode).json(errorResponse);
};

export const createError = (
  message: string,
  statusCode: number = 500,
  context?: Record<string, any>
): ApiError => {
  const error: ApiError = new Error(message);
  error.statusCode = statusCode;
  error.context = context;
  return error;
};
