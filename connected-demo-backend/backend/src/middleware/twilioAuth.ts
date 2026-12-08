import { Request, Response, NextFunction } from 'express';
import twilio from 'twilio';
import { logger } from '../utils/logger';
import { createError } from './errorHandler';

export function validateTwilioRequest(
  req: Request,
  res: Response,
  next: NextFunction
) {
  // Skip validation in development if configured
  if (process.env.NODE_ENV === 'development' && process.env.SKIP_TWILIO_VALIDATION === 'true') {
    logger.warn('Skipping Twilio validation (development mode)');
    return next();
  }

  const twilioSignature = req.headers['x-twilio-signature'] as string;

  if (!twilioSignature) {
    logger.error('Missing Twilio signature');
    return next(createError('Invalid request - missing signature', 403));
  }

  const authToken = process.env.TWILIO_AUTH_TOKEN;
  if (!authToken) {
    logger.error('Twilio auth token not configured');
    return next(createError('Server configuration error', 500));
  }

  // Construct the URL
  const protocol = req.headers['x-forwarded-proto'] || req.protocol;
  const host = req.headers['x-forwarded-host'] || req.get('host');
  const url = `${protocol}://${host}${req.originalUrl}`;

  // Validate the request
  const isValid = twilio.validateRequest(
    authToken,
    twilioSignature,
    url,
    req.body
  );

  if (!isValid) {
    logger.error('Invalid Twilio signature', {
      url,
      signature: twilioSignature,
    });
    return next(createError('Invalid request signature', 403));
  }

  next();
}
