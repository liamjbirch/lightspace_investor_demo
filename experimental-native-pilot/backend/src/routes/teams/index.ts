import express from 'express';
import {
  CloudAdapter,
  ConfigurationServiceClientCredentialFactory,
  createBotFrameworkAuthenticationFromConfiguration,
  ActivityHandler,
  TurnContext,
  MessageFactory,
} from 'botbuilder';
import { logger } from '../../utils/logger';
import { processTeamsMessage } from '../../services/teamsService';
import { getPool } from '../../config/database';

const router = express.Router();

// ---------------------------------------------------------------------------
// Load Teams credentials from integration_connections (saved via UI)
// ---------------------------------------------------------------------------

interface TeamsCredentials {
  microsoftAppId: string;
  microsoftAppPassword: string;
  tenantId: string;
}

async function getTeamsCredentials(): Promise<TeamsCredentials | null> {
  try {
    const pool = getPool();
    const result = await pool.query<{ settings: Record<string, string> }>(
      `SELECT ic.settings
       FROM integration_connections ic
       JOIN integration_providers ip ON ic.provider_id = ip.id
       WHERE ic.status = 'connected'
         AND ip.name = 'MicrosoftTeams'
       ORDER BY ic.connected_at DESC NULLS LAST, ic.created_at DESC NULLS LAST
       LIMIT 1`
    );
    if (!result.rows.length) return null;
    const cfg = result.rows[0].settings || {};
    const microsoftAppId = cfg.microsoftAppId || cfg.teamsMicrosoftAppId;
    const microsoftAppPassword = cfg.microsoftAppPassword || cfg.teamsMicrosoftAppPassword;
    const tenantId = cfg.tenantId || cfg.teamsTenantId || '';

    if (!microsoftAppId || !microsoftAppPassword) return null;

    return {
      microsoftAppId,
      microsoftAppPassword,
      tenantId,
    };
  } catch (err) {
    logger.error('Failed to load Teams credentials from DB', { error: String(err) });
    return null;
  }
}

// ---------------------------------------------------------------------------
// Build a CloudAdapter on demand with credentials from DB
// ---------------------------------------------------------------------------

async function buildAdapter(): Promise<CloudAdapter | null> {
  const creds = await getTeamsCredentials();
  if (!creds) return null;

  const credentialsFactory = new ConfigurationServiceClientCredentialFactory({
    MicrosoftAppId: creds.microsoftAppId,
    MicrosoftAppPassword: creds.microsoftAppPassword,
    MicrosoftAppTenantId: creds.tenantId,
    MicrosoftAppType: 'SingleTenant',
  });

  const botAuth = createBotFrameworkAuthenticationFromConfiguration(null, credentialsFactory);
  const adapter = new CloudAdapter(botAuth);

  adapter.onTurnError = async (context: TurnContext, error: Error) => {
    logger.error('Teams adapter onTurnError', {
      error: error.message,
      stack: error.stack,
      activityType: context.activity.type,
    });
    await context.sendActivity('Sorry, something went wrong processing your message.');
  };

  return adapter;
}

// ---------------------------------------------------------------------------
// Bot handler
// ---------------------------------------------------------------------------

class DocuScoutTeamsBot extends ActivityHandler {
  constructor() {
    super();

    this.onMessage(async (context, next) => {
      const activity = context.activity;
      const tenantId = activity.conversation?.tenantId || activity.channelData?.tenant?.id;
      const conversationId = activity.conversation?.id;
      const userId = activity.from?.aadObjectId || activity.from?.id;
      const text = activity.text || '';

      logger.info('Teams message received', {
        tenantId,
        conversationId,
        userId: activity.from?.id,
        textPreview: text.slice(0, 120),
      });

      // Show typing indicator
      await context.sendActivity({ type: 'typing' });

      try {
        const replyText = await processTeamsMessage({
          tenantId,
          conversationId,
          userId,
          text,
        });

        await context.sendActivity(MessageFactory.text(replyText));
      } catch (error) {
        logger.error('Teams message processing error', {
          error: error instanceof Error ? error.message : String(error),
        });
        await context.sendActivity('I ran into an error processing your request. Please try again.');
      }

      await next();
    });

    this.onMembersAdded(async (context, next) => {
      for (const member of context.activity.membersAdded || []) {
        if (member.id !== context.activity.recipient.id) {
          await context.sendActivity(
            MessageFactory.text(
              '👋 **DocuScout Bot is ready!**\n\nAsk me to create quotes, look up products, or check pricing rules. Type `help` for more options.'
            )
          );
        }
      }
      await next();
    });
  }
}

const teamsBot = new DocuScoutTeamsBot();

// ---------------------------------------------------------------------------
// Routes
// ---------------------------------------------------------------------------

// POST /api/teams/messages — Teams Bot Framework endpoint
router.post('/messages', async (req, res) => {
  const adapter = await buildAdapter();

  if (!adapter) {
    logger.warn('Teams message received but no credentials configured');
    res.status(503).json({ error: 'Teams integration not configured. Please connect via the Channels settings.' });
    return;
  }

  await adapter.process(req, res, async (context) => {
    await teamsBot.run(context);
  });
});

export default router;
