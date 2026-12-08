import express, { Request, Response } from 'express';
import { verifySlackRequest } from '../../middleware/slackAuth';
import { processSlackCommand, SlackResponsePayload } from '../../services/slackService';
import { logger } from '../../utils/logger';

const router = express.Router();
const DEFERRED_REPLY_TOKEN = '__DEFERRED_SLACK_REPLY__';

async function sendDelayedSlackResponse(responseUrl: string | undefined, payload: SlackResponsePayload) {
  if (!responseUrl) return;

  try {
    await fetch(responseUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        response_type: 'ephemeral',
        replace_original: false,
        text: payload.text,
        ...(payload.blocks ? { blocks: payload.blocks } : {}),
      }),
    });
  } catch (error) {
    logger.error('Failed to send delayed Slack response', { error, hasResponseUrl: !!responseUrl });
  }
}

router.post('/', verifySlackRequest, async (req: Request, res: Response) => {
  try {
    const {
      command,
      text,
      user_id,
      user_name,
      channel_id,
      response_url,
      trigger_id,
      team_id,
      team_domain,
      ssl_check,
    } = req.body;

    if (ssl_check === '1') {
      return res.status(200).send('ok');
    }

    logger.info('Slack command received', {
      command,
      text,
      user: user_name,
      channel: channel_id,
    });

    const slackRequest = {
      command,
      text,
      userId: user_id,
      userName: user_name,
      channelId: channel_id,
      responseUrl: response_url,
      triggerId: trigger_id,
      teamId: team_id,
      teamDomain: team_domain,
    };

    const processingPromise = processSlackCommand(slackRequest);
    const racedReply = await Promise.race<SlackResponsePayload | string>([
      processingPromise,
      new Promise<string>((resolve) => {
        setTimeout(() => resolve(DEFERRED_REPLY_TOKEN), 1200);
      }),
    ]);

    if (racedReply === DEFERRED_REPLY_TOKEN) {
      logger.info('Deferring Slack command response to avoid timeout', {
        command,
        channel: channel_id,
        user: user_name,
      });

      void processingPromise
        .then((finalReply) => sendDelayedSlackResponse(response_url, finalReply || { text: 'Done.' }))
        .catch((error) => {
          logger.error('Deferred Slack command failed', { error, command, user: user_name });
          return sendDelayedSlackResponse(response_url, { text: '❌ Sorry, something went wrong while processing your request.' });
        });

      return res.status(200).json({
        response_type: 'ephemeral',
        text: '⏳ Working on it... I’ll reply here in a moment.',
      });
    }

    const payload = racedReply as SlackResponsePayload;
    return res.status(200).json({
      response_type: 'ephemeral',
      text: payload?.text || 'Processing your request...',
      ...(payload?.blocks ? { blocks: payload.blocks } : {}),
    });
  } catch (error) {
    logger.error('Error handling Slack command', { error });
    res.json({
      response_type: 'ephemeral',
      text: '❌ Sorry, something went wrong. Please try again.',
    });
  }
});

export default router;
