import express, { Request, Response } from 'express';
import twilio from 'twilio';
import { validateTwilioRequest } from '../middleware/twilioAuth';
import { processSMSRequest } from '../services/smsService';
import { logger } from '../utils/logger';

const router = express.Router();
const MessagingResponse = twilio.twiml.MessagingResponse;

// Incoming SMS webhook
router.post('/incoming', validateTwilioRequest, async (req: Request, res: Response) => {
  try {
    const { Body, From, MessageSid } = req.body;

    logger.info('Incoming SMS', {
      body: Body,
      from: From,
      messageSid: MessageSid,
    });

    // Check for opt-out keywords
    const bodyLower = Body.trim().toLowerCase();
    if (['stop', 'stopall', 'unsubscribe', 'cancel', 'end', 'quit'].includes(bodyLower)) {
      const twiml = new MessagingResponse();
      twiml.message(
        '✅ You have been unsubscribed from DocuScout notifications. ' +
        'Reply START to resubscribe or contact support for help.'
      );
      res.type('text/xml');
      res.send(twiml.toString());
      return;
    }

    if (['start', 'unstop'].includes(bodyLower)) {
      const twiml = new MessagingResponse();
      twiml.message(
        '✅ Welcome back! You are now subscribed to DocuScout notifications. ' +
        'Reply HELP for command list.'
      );
      res.type('text/xml');
      res.send(twiml.toString());
      return;
    }

    if (['help', 'info'].includes(bodyLower)) {
      const twiml = new MessagingResponse();
      twiml.message(
        '📋 DocuScout Commands:\n\n' +
        'CREATE QUOTE: [customer], [items]\n' +
        'STATUS: [quote ID]\n' +
        'PRICE: [SKU]\n' +
        'SEND: [quote ID]\n' +
        'HELP - Show this message\n\n' +
        'Or ask in natural language! 💬'
      );
      res.type('text/xml');
      res.send(twiml.toString());
      return;
    }

    // Process request with AI
    const response = await processSMSRequest({
      message: Body,
      phoneNumber: From,
      messageSid: MessageSid,
    });

    // Create TwiML response
    const twiml = new MessagingResponse();
    twiml.message(response.message);

    res.type('text/xml');
    res.send(twiml.toString());
  } catch (error) {
    logger.error('Error handling incoming SMS', { error });
    const twiml = new MessagingResponse();
    twiml.message(
      '❌ Sorry, something went wrong processing your request. ' +
      'Please try again or reply HELP for assistance.'
    );
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

// SMS status callback (optional - for tracking delivery)
router.post('/status', validateTwilioRequest, (req: Request, res: Response) => {
  const { MessageStatus, MessageSid, To } = req.body;

  logger.info('SMS status update', {
    status: MessageStatus,
    messageSid: MessageSid,
    to: To,
  });

  res.sendStatus(200);
});

// Fallback handler
router.post('/fallback', (req: Request, res: Response) => {
  logger.error('SMS fallback triggered', { body: req.body });

  const twiml = new MessagingResponse();
  twiml.message('An error occurred. Please try your message again later.');

  res.type('text/xml');
  res.send(twiml.toString());
});

export default router;
