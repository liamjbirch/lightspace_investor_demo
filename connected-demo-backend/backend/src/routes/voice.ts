import express, { Request, Response } from 'express';
import twilio from 'twilio';
import { validateTwilioRequest } from '../middleware/twilioAuth';
import { processVoiceRequest } from '../services/voiceService';
import { logger } from '../utils/logger';

const router = express.Router();
const VoiceResponse = twilio.twiml.VoiceResponse;

// Incoming call webhook
router.post('/incoming', validateTwilioRequest, async (req: Request, res: Response) => {
  try {
    const { From, CallSid } = req.body;

    logger.info('Incoming voice call', { from: From, callSid: CallSid });

    // Create TwiML response with greeting
    const twiml = new VoiceResponse();

    twiml.say(
      {
        voice: 'Polly.Joanna',
      },
      'Welcome to DocuScout. I\'m your AI assistant. How can I help you today?'
    );

    // Gather speech input
    const gather = twiml.gather({
      input: ['speech'],
      action: '/api/voice/process',
      method: 'POST',
      timeout: 5,
      speechTimeout: 'auto',
      language: 'en-US',
    });

    gather.say(
      {
        voice: 'Polly.Joanna',
      },
      'You can say things like: Create a quote for John Smith, ' +
      'What\'s the status of my last quote, or Show me product pricing.'
    );

    // Fallback if no input
    twiml.say(
      {
        voice: 'Polly.Joanna',
      },
      'I didn\'t hear anything. Goodbye!'
    );

    res.type('text/xml');
    res.send(twiml.toString());
  } catch (error) {
    logger.error('Error handling incoming call', { error });
    const twiml = new VoiceResponse();
    twiml.say('Sorry, something went wrong. Please try again later.');
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

// Process speech input
router.post('/process', validateTwilioRequest, async (req: Request, res: Response) => {
  try {
    const { SpeechResult, From, CallSid } = req.body;

    logger.info('Processing speech input', {
      transcript: SpeechResult,
      from: From,
      callSid: CallSid,
    });

    // Process request with AI
    const response = await processVoiceRequest({
      transcript: SpeechResult,
      phoneNumber: From,
      callSid: CallSid,
    });

    // Create TwiML response
    const twiml = new VoiceResponse();

    // Say the AI response
    twiml.say(
      {
        voice: 'Polly.Joanna',
      },
      response.message
    );

    // Ask if user needs anything else
    const gather = twiml.gather({
      input: ['speech'],
      action: '/api/voice/process',
      method: 'POST',
      timeout: 5,
      speechTimeout: 'auto',
      language: 'en-US',
    });

    gather.say(
      {
        voice: 'Polly.Joanna',
      },
      'Would you like me to do anything else?'
    );

    // End call if no response
    twiml.say(
      {
        voice: 'Polly.Joanna',
      },
      'Thank you for using DocuScout. Goodbye!'
    );
    twiml.hangup();

    res.type('text/xml');
    res.send(twiml.toString());
  } catch (error) {
    logger.error('Error processing speech', { error });
    const twiml = new VoiceResponse();
    twiml.say('Sorry, I couldn\'t process that request. Please try again.');
    twiml.hangup();
    res.type('text/xml');
    res.send(twiml.toString());
  }
});

// Fallback handler
router.post('/fallback', (req: Request, res: Response) => {
  logger.error('Voice fallback triggered', { body: req.body });

  const twiml = new VoiceResponse();
  twiml.say('An error occurred. Please try your call again later.');
  twiml.hangup();

  res.type('text/xml');
  res.send(twiml.toString());
});

export default router;
