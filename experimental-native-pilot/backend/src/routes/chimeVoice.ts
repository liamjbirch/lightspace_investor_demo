import { Router, Request, Response } from 'express';
import { logger } from '../utils/logger';
import {
  processVoiceTurn,
  VoiceTurn,
  createVoiceQuoteFromItems,
  getVoiceAvailableProducts,
} from '../services/voiceConversationService';

const router = Router();

function validateSharedSecret(req: Request): boolean {
  const secret = process.env.DOCUSCOUT_CONNECT_SECRET;
  if (!secret) return true; // Not configured → allow (dev/test mode)
  const provided = req.headers['x-docuscout-connect-secret'];
  return provided === secret;
}

/**
 * POST /api/chime/turn
 * Called by the Chime SMA Lambda for each voice conversation turn.
 * Protected by shared secret header — no user JWT required.
 *
 * Request body:
 *   { transcript: string, history: VoiceTurn[], customerPhone: string, callId: string }
 *
 * Response:
 *   { done: false, nextQuestion: string }
 *   OR
 *   { done: true, summary: string }
 */
router.post('/turn', async (req: Request, res: Response): Promise<void> => {
  if (!validateSharedSecret(req)) {
    logger.warn('Chime voice turn: unauthorized request', { ip: req.ip });
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { transcript, history, customerPhone, callId } = req.body;

  if (typeof transcript !== 'string' || transcript.trim() === '') {
    res.status(400).json({ done: false, nextQuestion: 'I did not receive any audio. Could you please repeat that?' });
    return;
  }

  const safeHistory: VoiceTurn[] = Array.isArray(history)
    ? history
        .filter(
          (t: unknown): t is { role: string; text: string } =>
            typeof (t as any)?.role === 'string' && typeof (t as any)?.text === 'string',
        )
        .slice(-10)
        .map((t) => ({ role: t.role as 'user' | 'assistant', text: t.text }))
    : [];

  try {
    const result = await processVoiceTurn({
      transcript: transcript.trim(),
      history: safeHistory,
      customerPhone: String(customerPhone || ''),
      callId: String(callId || ''),
    });

    res.json(result);
  } catch (error) {
    logger.error('Voice conversation turn failed', {
      error: error instanceof Error ? error.message : String(error),
      callId,
    });
    res.status(500).json({
      done: false,
      nextQuestion: 'I am having trouble right now. Could you please repeat what you said?',
    });
  }
});

/**
 * POST /api/chime/create-quote
 * Fire-and-forget endpoint called by the Lambda after Bedrock determines the quote is ready.
 * Body: { customerName, lineItems: [{name, qty}], fromNumber, callId }
 */
router.post('/create-quote', async (req: Request, res: Response): Promise<void> => {
  if (!validateSharedSecret(req)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const { customerName, lineItems, fromNumber, callId, userEmail } = req.body;

  if (!customerName || !Array.isArray(lineItems) || lineItems.length === 0) {
    res.status(400).json({ error: 'customerName and lineItems required' });
    return;
  }

  // Respond immediately — the Lambda doesn't wait for this
  res.json({ received: true });

  try {
    const result = await createVoiceQuoteFromItems(
      String(customerName),
      lineItems,
      String(fromNumber || ''),
      String(callId || ''),
      userEmail ? String(userEmail) : undefined,
    );
    logger.info('Voice quote created via create-quote endpoint', result);
  } catch (error) {
    logger.error('create-quote endpoint failed', {
      error: error instanceof Error ? error.message : String(error),
      callId,
    });
  }
});

/**
 * GET /api/chime/available-products
 * Returns a short list of product names for voice prompts.
 */
router.get('/available-products', async (req: Request, res: Response): Promise<void> => {
  if (!validateSharedSecret(req)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }

  const rawLimit = Number(req.query.limit || 8);
  const limit = Number.isFinite(rawLimit) ? Math.max(1, Math.min(rawLimit, 20)) : 8;
  const userEmail = req.query.userEmail ? String(req.query.userEmail) : undefined;

  try {
    const products = await getVoiceAvailableProducts(limit, userEmail);
    res.json({ products });
  } catch (error) {
    logger.error('available-products endpoint failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    res.status(500).json({ error: 'Could not load available products', products: [] });
  }
});

export default router;
