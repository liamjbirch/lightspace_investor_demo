import express from 'express';
import { verifySlackRequest } from '../../middleware/slackAuth';
import { processSlackAction } from '../../services/slackService';
import { logger } from '../../utils/logger';

const router = express.Router();

router.post('/', verifySlackRequest, async (req, res) => {
  try {
    const rawPayload = typeof req.body?.payload === 'string' ? req.body.payload : null;
    const payload = rawPayload ? JSON.parse(rawPayload) : req.body;
    const action = Array.isArray(payload?.actions) ? payload.actions[0] : undefined;

    logger.info('Slack interactive action received', {
      actionId: action?.action_id,
      teamId: payload?.team?.id,
      channelId: payload?.channel?.id,
      userId: payload?.user?.id,
    });

    const reply = await processSlackAction({
      teamId: payload?.team?.id,
      channelId: payload?.channel?.id,
      userId: payload?.user?.id,
      actionId: action?.action_id,
      value: action?.value,
    });

    return res.status(200).json({
      response_type: 'ephemeral',
      replace_original: false,
      text: reply.text,
      ...(reply.blocks ? { blocks: reply.blocks } : {}),
    });
  } catch (error) {
    logger.error('Failed to handle Slack interactive action', { error });
    return res.status(200).json({
      response_type: 'ephemeral',
      text: 'Sorry, I could not complete that action right now.',
    });
  }
});

export default router;
