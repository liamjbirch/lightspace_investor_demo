import express from 'express';
import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import { verifySlackRequest } from '../../middleware/slackAuth';
import { processSlackEvent } from '../../services/slackService';
import { logger } from '../../utils/logger';

const router = express.Router();
const processedSlackEventIds = new Map<string, number>();
const lambdaClient = new LambdaClient({ region: process.env.AWS_REGION || 'us-east-1' });

function hasProcessedSlackEvent(eventId?: string): boolean {
  if (!eventId) return false;
  const seenAt = processedSlackEventIds.get(eventId);
  if (!seenAt) return false;
  if (Date.now() - seenAt > 15 * 60 * 1000) {
    processedSlackEventIds.delete(eventId);
    return false;
  }
  return true;
}

function markSlackEventProcessed(eventId?: string) {
  if (!eventId) return;
  processedSlackEventIds.set(eventId, Date.now());
}

async function enqueueSlackEventProcessing(payload: {
  teamId?: string;
  channelId: string;
  userId?: string;
  text: string;
  threadTs?: string;
}) {
  const functionName = process.env.AWS_LAMBDA_FUNCTION_NAME;

  if (!functionName) {
    await processSlackEvent(payload);
    return;
  }

  await lambdaClient.send(new InvokeCommand({
    FunctionName: functionName,
    InvocationType: 'Event',
    Payload: Buffer.from(JSON.stringify({
      source: 'docuscout.slack-event',
      payload,
    })),
  }));
}

// Slack Events API endpoint
router.post('/', verifySlackRequest, async (req, res) => {
  // URL verification challenge from Slack
  if (req.body?.type === 'url_verification' && req.body?.challenge) {
    return res.status(200).json({ challenge: req.body.challenge });
  }

  if (req.body?.type === 'event_callback') {
    const event = req.body?.event;
    const teamId = req.body?.team_id as string | undefined;
    const eventId = req.body?.event_id as string | undefined;
    const retryNum = req.headers['x-slack-retry-num'];

    if (hasProcessedSlackEvent(eventId)) {
      logger.info('Skipping duplicate Slack event retry', {
        eventId,
        teamId,
        retryNum,
      });
      return res.status(200).json({ ok: true });
    }

    markSlackEventProcessed(eventId);

    const eventSubtype = event?.subtype || event?.message?.subtype;
    const nestedBotId = event?.message?.bot_id;
    const isBotMessage = Boolean(event?.bot_id) || Boolean(nestedBotId) || eventSubtype === 'bot_message';
    const isMessageChanged = eventSubtype === 'message_changed' || eventSubtype === 'message_deleted';
    const isAppMention = event?.type === 'app_mention' && !eventSubtype;
    const isDirectMessage = event?.type === 'message' && event?.channel_type === 'im' && !eventSubtype;

    logger.info('Slack event received', {
      teamId,
      eventType: event?.type,
      subtype: eventSubtype,
      channelType: event?.channel_type,
      isBotMessage,
      isMessageChanged,
      isAppMention,
      isDirectMessage,
    });

    if (isMessageChanged) {
      logger.info('Ignoring Slack message_changed event to prevent reply loops', {
        teamId,
        channelId: event?.channel,
        eventId,
      });
      return res.status(200).json({ ok: true });
    }

    if (isBotMessage) {
      logger.info('Ignoring Slack bot-originated event', {
        teamId,
        channelId: event?.channel,
        eventId,
        subtype: eventSubtype,
      });
      return res.status(200).json({ ok: true });
    }

    if (isAppMention || isDirectMessage) {
      try {
        await enqueueSlackEventProcessing({
          teamId,
          channelId: event.channel,
          userId: event.user,
          text: String(event.text || 'help'),
          threadTs: event.thread_ts || undefined,
        });
      } catch (error) {
        const err = error as any;
        logger.error('Failed to enqueue Slack event callback', {
          teamId,
          eventType: event?.type,
          errorMessage: err?.message || err?.name || String(error),
          errorCode: err?.code || err?.Code,
          errorStack: err?.stack,
        });
      }
    }

    return res.status(200).json({ ok: true });
  }

  return res.status(200).json({ ok: true });
});

export default router;
