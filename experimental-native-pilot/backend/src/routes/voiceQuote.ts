// backend/src/routes/voiceQuote.ts
import { Router, Request, Response } from 'express';
import { VoiceQuoteService } from '../services/voiceQuoteService';
import { authenticate } from '../middleware/auth';
import { logger } from '../utils/logger';

const router = Router();

/**
 * POST /api/voice-quote/process
 * Process voice quote from web portal
 */
router.post('/process', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const { transcript, customerPhone, customerEmail } = req.body;

    if (!transcript || typeof transcript !== 'string') {
      res.status(400).json({
        success: false,
        error: 'Transcript is required',
      });
      return;
    }

    logger.info('Voice quote request received', {
      userId: user.id,
      transcriptLength: transcript.length,
    });

    const result = await VoiceQuoteService.processWebVoiceQuote({
      transcript,
      customerPhone,
      customerEmail: customerEmail || user.email,
      source: 'web',
      userId: user.id,
    });

    res.json(result);
  } catch (error) {
    logger.error('Voice quote processing failed', { error, userId: req.user?.id });
    res.status(500).json({
      success: false,
      error: 'Failed to process voice quote',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/voice-quote/stats
 * Get voice quote statistics
 */
router.get('/stats', authenticate, async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user!;
    const orgId = user.organizationId || 'default-org';

    const stats = await VoiceQuoteService.getVoiceQuoteStats(orgId);

    res.json({
      success: true,
      stats,
    });
  } catch (error) {
    logger.error('Failed to get voice quote stats', { error, userId: req.user?.id });
    res.status(500).json({
      success: false,
      error: 'Failed to get statistics',
    });
  }
});

export default router;
