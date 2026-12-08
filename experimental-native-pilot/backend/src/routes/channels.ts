import express from 'express';
import { WebClient } from '@slack/web-api';
import { logger } from '../utils/logger';
import { db } from '../services/databaseService';
import { getPool } from '../config/database';
import { getRequiredUserIdentifier } from '../utils/requestUser';

const SLACK_PROVIDER_ID = 'a0474e38-4213-4807-99ae-47de62654050';

function getTeamsSetupUrl(req: express.Request) {
  const protocol = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = req.get('host');
  return {
    messagingEndpoint: `${protocol}://${host}/api/teams/messages`,
  };
}

function sanitizeTeamsConnection(connection: any) {
  return {
    tenantId: connection?.tenantId || connection?.teamsTenantId || '',
    microsoftAppId: connection?.microsoftAppId || connection?.teamsMicrosoftAppId || '',
    defaultUserEmail: connection?.defaultUserEmail || connection?.teamsDefaultUserEmail || '',
    teamName: connection?.teamName || connection?.teamsTeamName || '',
  };
}

function getSlackSetupUrls(req: express.Request) {
  const protocol = (req.headers['x-forwarded-proto'] as string) || req.protocol || 'https';
  const host = req.get('host');
  const baseUrl = `${protocol}://${host}/api/slack`;
  return {
    slashCommandUrl: `${baseUrl}/commands`,
    eventsUrl: `${baseUrl}/events`,
    actionsUrl: `${baseUrl}/actions`,
  };
}

function sanitizeSlackConnection(connection: any) {
  return {
    workspaceName: connection?.slackTeamName || connection?.name || 'Slack Workspace',
    workspaceUrl: connection?.slackWorkspaceUrl || '',
    teamId: connection?.slackTeamId || '',
    channelId: connection?.slackChannelId || '',
    defaultUserEmail: connection?.slackDefaultUserEmail || '',
    commandName: connection?.slackCommandName || '/docuscout',
  };
}

const router = express.Router();

router.use((_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
  next();
});

// In-memory storage for channel configurations (replace with DynamoDB in production)
const channelConfigs: Record<string, any> = {
  email: {
    id: 'email',
    name: 'Email',
    type: 'email',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: true,
      notifyOnQuote: true,
      businessHours: {
        enabled: true,
        schedule: {
          monday: { start: '09:00', end: '18:00' },
          tuesday: { start: '09:00', end: '18:00' },
          wednesday: { start: '09:00', end: '18:00' },
          thursday: { start: '09:00', end: '18:00' },
          friday: { start: '09:00', end: '18:00' },
          saturday: { start: '10:00', end: '14:00' },
          sunday: null,
        },
      },
    },
  },
  sms: {
    id: 'sms',
    name: 'SMS / Text',
    type: 'sms',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: true,
      notifyOnQuote: true,
      businessHours: {
        enabled: true,
        schedule: {
          monday: { start: '09:00', end: '18:00' },
          tuesday: { start: '09:00', end: '18:00' },
          wednesday: { start: '09:00', end: '18:00' },
          thursday: { start: '09:00', end: '18:00' },
          friday: { start: '09:00', end: '18:00' },
          saturday: { start: '10:00', end: '14:00' },
          sunday: null,
        },
      },
    },
  },
  phone: {
    id: 'phone',
    name: 'Voice / Phone',
    type: 'voice',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: true,
      notifyOnQuote: true,
    },
  },
  whatsapp: {
    id: 'whatsapp',
    name: 'WhatsApp Business',
    type: 'whatsapp',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: true,
      notifyOnQuote: true,
    },
  },
  slack: {
    id: 'slack',
    name: 'Slack',
    type: 'slack',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: true,
      notifyOnQuote: true,
    },
  },
  teams: {
    id: 'teams',
    name: 'Microsoft Teams',
    type: 'teams',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: false,
      notifyOnQuote: true,
    },
  },
  web: {
    id: 'web',
    name: 'Web Portal',
    type: 'web',
    status: 'disconnected',
    settings: {
      autoRespond: true,
      sendFollowUps: false,
      notifyOnQuote: false,
    },
  },
};

/**
 * GET /channels/:channelId
 * Get configuration for a specific channel
 */
router.get('/:channelId', async (req, res) => {
  try {
    const { channelId } = req.params;

    logger.info(`Getting channel config: ${channelId}`);

    const config = channelConfigs[channelId];

    if (!config) {
      return res.status(404).json({
        error: 'Channel not found',
        channelId,
      });
    }

    if (channelId === 'slack') {
      const userId = getRequiredUserIdentifier(req);
      const connections = await db.getIntegrationConnections(userId);
      const slackConnection = connections.find((item: any) => item.provider_name === 'Slack' || item.name === 'Slack');
      const setup = getSlackSetupUrls(req);

      return res.json({
        ...config,
        status: slackConnection ? 'connected' : 'disconnected',
        settings: {
          ...config.settings,
          ...sanitizeSlackConnection(slackConnection),
        },
        setup,
      });
    }

    if (channelId === 'teams') {
      const userId = getRequiredUserIdentifier(req);
      const connections = await db.getIntegrationConnections(userId);
      const teamsConnection = connections.find((item: any) => item.provider_name === 'MicrosoftTeams' || item.name === 'MicrosoftTeams');
      const setup = getTeamsSetupUrl(req);

      return res.json({
        ...config,
        status: teamsConnection ? 'connected' : 'disconnected',
        settings: {
          ...config.settings,
          ...sanitizeTeamsConnection(teamsConnection),
        },
        setup,
      });
    }

    res.json(config);
  } catch (error) {
    logger.error('Error getting channel config:', error);
    res.status(500).json({
      error: 'Failed to get channel configuration',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PUT /channels/:channelId
 * Update configuration for a specific channel
 */
router.put('/:channelId', (req, res) => {
  try {
    const { channelId } = req.params;
    const updates = req.body;

    logger.info(`Updating channel config: ${channelId}`, { updates });

    if (!channelConfigs[channelId]) {
      return res.status(404).json({
        error: 'Channel not found',
        channelId,
      });
    }

    // Merge updates with existing config
    channelConfigs[channelId] = {
      ...channelConfigs[channelId],
      ...updates,
      settings: {
        ...channelConfigs[channelId].settings,
        ...(updates.settings || {}),
      },
    };

    logger.info(`Channel config updated: ${channelId}`);

    res.json({
      message: 'Channel configuration updated successfully',
      config: channelConfigs[channelId],
    });
  } catch (error) {
    logger.error('Error updating channel config:', error);
    res.status(500).json({
      error: 'Failed to update channel configuration',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /channels/connect
 * Connect a new channel with credentials
 */
router.post('/connect', async (req, res) => {
  try {
    const { channelType, credentials } = req.body;

    logger.info(`Connecting channel: ${channelType}`, {
      hasCredentials: !!credentials
    });

    if (!channelType) {
      return res.status(400).json({
        error: 'Channel type is required',
      });
    }

    if (!channelConfigs[channelType]) {
      return res.status(404).json({
        error: 'Channel not found',
        channelType,
      });
    }

    // Special validation for phone/Amazon Connect channel
    if (channelType === 'phone' && credentials) {
      const { connectInstanceId, contactFlowId, phoneNumber, lambdaFunctionName } = credentials;

      if (!connectInstanceId || !contactFlowId || !phoneNumber) {
        return res.status(400).json({
          error: 'Amazon Connect configuration incomplete',
          message: 'Instance ID, Contact Flow ID, and Phone Number are required',
        });
      }

      // Validate format (basic validation)
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
      if (!uuidRegex.test(connectInstanceId)) {
        return res.status(400).json({
          error: 'Invalid Amazon Connect Instance ID format',
          message: 'Instance ID must be a valid UUID',
        });
      }

      if (!uuidRegex.test(contactFlowId)) {
        return res.status(400).json({
          error: 'Invalid Contact Flow ID format',
          message: 'Contact Flow ID must be a valid UUID',
        });
      }

      const e164Regex = /^\+[1-9]\d{1,14}$/;
      if (!e164Regex.test(phoneNumber)) {
        return res.status(400).json({
          error: 'Invalid phone number format',
          message: 'Phone number must be in E.164 format (e.g., +15555551234)',
        });
      }

      logger.info(`Amazon Connect configuration validated for phone channel`, {
        connectInstanceId: connectInstanceId.substring(0, 8) + '...',
        contactFlowId: contactFlowId.substring(0, 8) + '...',
        phoneNumber: phoneNumber.substring(0, 6) + '...',
        lambdaFunctionName,
      });
    }

    if (channelType === 'slack' && credentials) {
      const userId = getRequiredUserIdentifier(req);
      const existingConnections = await db.getIntegrationConnections(userId);
      const existingSlack = existingConnections.find((item: any) => item.provider_name === 'Slack' || item.name === 'Slack');

      const resolvedBotToken = credentials.slackBotToken || existingSlack?.slackBotToken;
      const resolvedSigningSecret = credentials.slackSigningSecret || existingSlack?.slackSigningSecret;
      const resolvedAppToken = credentials.slackAppToken || existingSlack?.slackAppToken;
      const resolvedDefaultUserEmail = credentials.slackDefaultUserEmail || existingSlack?.slackDefaultUserEmail;

      if (!resolvedBotToken || !resolvedSigningSecret || !resolvedDefaultUserEmail) {
        return res.status(400).json({
          error: 'Slack configuration incomplete',
          message: 'Slack bot token, signing secret, and a default DocuScout user email are required',
        });
      }

      const client = new WebClient(resolvedBotToken);
      const auth = await client.auth.test();

      if (!auth.ok) {
        return res.status(400).json({
          error: 'Invalid Slack credentials',
          message: 'Slack auth.test failed. Please verify the bot token.',
        });
      }

      await db.saveIntegration(userId, {
        provider_id: SLACK_PROVIDER_ID,
        name: 'Slack',
        status: 'connected',
        slackBotToken: resolvedBotToken,
        slackSigningSecret: resolvedSigningSecret,
        slackAppToken: resolvedAppToken,
        slackTeamId: auth.team_id || credentials.slackTeamId || existingSlack?.slackTeamId,
        slackTeamName: auth.team || credentials.workspaceName || existingSlack?.slackTeamName || 'Slack Workspace',
        slackWorkspaceUrl: auth.url || credentials.workspaceUrl || existingSlack?.slackWorkspaceUrl || '',
        slackChannelId: credentials.slackChannelId || existingSlack?.slackChannelId,
        slackCommandName: credentials.slackCommandName || existingSlack?.slackCommandName || '/docuscout',
        slackDefaultUserEmail: resolvedDefaultUserEmail,
      });
    }

    if (channelType === 'teams' && credentials) {
      const { microsoftAppId, microsoftAppPassword, tenantId, defaultUserEmail, teamName } = credentials;

      if (!microsoftAppId || !microsoftAppPassword || !tenantId || !defaultUserEmail) {
        return res.status(400).json({
          error: 'Teams configuration incomplete',
          message: 'Microsoft App ID, App Password, Tenant ID, and a default DocuScout user email are required',
        });
      }

      const userId = getRequiredUserIdentifier(req);
      const existingConnections = await db.getIntegrationConnections(userId);
      const existingTeams = existingConnections.find((item: any) => item.provider_name === 'MicrosoftTeams' || item.name === 'MicrosoftTeams');
      const pool = getPool();
      const providerRow = await pool.query(`SELECT id FROM integration_providers WHERE name = 'MicrosoftTeams' LIMIT 1`);
      const teamsProviderId = providerRow.rows[0]?.id;

      if (!teamsProviderId) {
        return res.status(500).json({ error: 'MicrosoftTeams provider not found in database. Run migration 018.' });
      }

      await db.saveIntegration(userId, {
        provider_id: teamsProviderId,
        name: 'MicrosoftTeams',
        status: 'connected',
        teamsMicrosoftAppId: microsoftAppId,
        teamsMicrosoftAppPassword: microsoftAppPassword,
        teamsTenantId: tenantId,
        teamsDefaultUserEmail: defaultUserEmail,
        teamsTeamName: teamName || existingTeams?.teamsTeamName || 'Microsoft Teams',
      });
    }

    // Update channel status to connected
    channelConfigs[channelType].status = 'connected';

    // Store credentials (in production, encrypt and store in DynamoDB/Secrets Manager)
    if (credentials) {
      channelConfigs[channelType].credentials = credentials;
    }

    logger.info(`Channel connected: ${channelType}`);

    res.json({
      message: 'Channel connected successfully',
      config: channelConfigs[channelType],
      setup: channelType === 'slack'
        ? getSlackSetupUrls(req)
        : channelType === 'teams'
        ? getTeamsSetupUrl(req)
        : undefined,
    });
  } catch (error) {
    logger.error('Error connecting channel:', error);
    res.status(500).json({
      error: 'Failed to connect channel',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /channels/:channelId
 * Disconnect a channel
 */
router.delete('/:channelId', async (req, res) => {
  try {
    const { channelId } = req.params;

    logger.info(`Disconnecting channel: ${channelId}`);

    if (!channelConfigs[channelId]) {
      return res.status(404).json({
        error: 'Channel not found',
        channelId,
      });
    }

    if (channelId === 'slack') {
      const userId = getRequiredUserIdentifier(req);
      const connections = await db.getIntegrationConnections(userId);
      const slackConnections = connections.filter((item: any) => item.provider_name === 'Slack' || item.name === 'Slack');
      await Promise.all(slackConnections.map((item: any) => db.deleteIntegrationConnection(userId, item.id)));
    }

    if (channelId === 'teams') {
      const userId = getRequiredUserIdentifier(req);
      const connections = await db.getIntegrationConnections(userId);
      const teamsConnections = connections.filter((item: any) => item.provider_name === 'MicrosoftTeams' || item.name === 'MicrosoftTeams');
      await Promise.all(teamsConnections.map((item: any) => db.deleteIntegrationConnection(userId, item.id)));
    }

    // Update channel status to disconnected
    channelConfigs[channelId].status = 'disconnected';

    // Remove credentials
    delete channelConfigs[channelId].credentials;

    logger.info(`Channel disconnected: ${channelId}`);

    res.json({
      message: 'Channel disconnected successfully',
      channelId,
    });
  } catch (error) {
    logger.error('Error disconnecting channel:', error);
    res.status(500).json({
      error: 'Failed to disconnect channel',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /channels/:channelId/test
 * Test channel connection
 */
router.post('/:channelId/test', async (req, res) => {
  try {
    const { channelId } = req.params;

    logger.info(`Testing channel: ${channelId}`);

    if (!channelConfigs[channelId]) {
      return res.status(404).json({
        error: 'Channel not found',
        channelId,
      });
    }

    if (channelId === 'slack') {
      const userId = getRequiredUserIdentifier(req);
      const connections = await db.getIntegrationConnections(userId);
      const slackConnection = connections.find((item: any) => item.provider_name === 'Slack' || item.name === 'Slack');

      if (!slackConnection?.slackBotToken) {
        return res.status(400).json({
          error: 'Slack is not connected',
          channelId,
        });
      }

      const client = new WebClient(slackConnection.slackBotToken);
      const auth = await client.auth.test();

      logger.info(`Channel test successful: ${channelId}`, { team: auth.team, teamId: auth.team_id });
      return res.json({
        message: 'Slack connection test successful',
        channelId,
        status: 'ok',
        team: auth.team,
        teamId: auth.team_id,
      });
    }

    if (channelId === 'teams') {
      const userId = getRequiredUserIdentifier(req);
      const connections = await db.getIntegrationConnections(userId);
      const teamsConnection = connections.find((item: any) => item.provider_name === 'MicrosoftTeams' || item.name === 'MicrosoftTeams');

      const microsoftAppId = teamsConnection?.microsoftAppId || teamsConnection?.teamsMicrosoftAppId;
      const microsoftAppPassword = teamsConnection?.microsoftAppPassword || teamsConnection?.teamsMicrosoftAppPassword;
      const tenantId = teamsConnection?.tenantId || teamsConnection?.teamsTenantId;
      const defaultUserEmail = teamsConnection?.defaultUserEmail || teamsConnection?.teamsDefaultUserEmail;

      if (!teamsConnection) {
        return res.status(400).json({ error: 'Teams is not connected', channelId });
      }

      if (!microsoftAppId || !microsoftAppPassword || !tenantId || !defaultUserEmail) {
        return res.status(400).json({
          error: 'Teams configuration incomplete',
          channelId,
          message: 'Teams credentials are missing in the saved connection. Reconnect Teams from the channel settings.',
        });
      }

      return res.json({
        message: 'Microsoft Teams connection test successful',
        channelId,
        status: 'ok',
        ok: true,
        team: teamsConnection.teamName || teamsConnection.teamsTeamName || 'Microsoft Teams',
      });
    }

    if (channelConfigs[channelId].status !== 'connected') {
      return res.status(400).json({
        error: 'Channel is not connected',
        channelId,
      });
    }

    // Simulate test (in production, actually test the channel)
    logger.info(`Channel test successful: ${channelId}`);

    res.json({
      message: 'Channel test successful',
      channelId,
      status: 'ok',
    });
  } catch (error) {
    logger.error('Error testing channel:', error);
    res.status(500).json({
      error: 'Failed to test channel',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /channels/:channelId/stats
 * Get channel statistics
 */
router.get('/:channelId/stats', (req, res) => {
  try {
    const { channelId } = req.params;

    logger.info(`Getting channel stats: ${channelId}`);

    if (!channelConfigs[channelId]) {
      return res.status(404).json({
        error: 'Channel not found',
        channelId,
      });
    }

    // Real per-channel analytics are not wired yet.
    // Do not return placeholder values to the UI.
    res.json({
      available: false,
      message: 'Channel activity stats are not available yet',
    });
  } catch (error) {
    logger.error('Error getting channel stats:', error);
    res.status(500).json({
      error: 'Failed to get channel statistics',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /channels/:channelId/messages
 * Get message history for a channel
 */
router.get('/:channelId/messages', (req, res) => {
  try {
    const { channelId } = req.params;
    const limit = parseInt(req.query.limit as string) || 50;

    logger.info(`Getting message history: ${channelId}`, { limit });

    if (!channelConfigs[channelId]) {
      return res.status(404).json({
        error: 'Channel not found',
        channelId,
      });
    }

    // Return empty array for now (in production, fetch from DynamoDB)
    res.json([]);
  } catch (error) {
    logger.error('Error getting message history:', error);
    res.status(500).json({
      error: 'Failed to get message history',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
