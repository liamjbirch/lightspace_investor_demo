import crypto from 'crypto';
import { Request, Response, NextFunction } from 'express';
import { logger } from '../utils/logger';
import { getPool } from '../config/database';

const signingSecretCache = new Map<string, string>();
let latestSigningSecret: string | undefined;

function buildSlackRawBody(req: Request): string {
  if (typeof (req as any).rawBody === 'string') {
    return (req as any).rawBody;
  }

  if (Buffer.isBuffer((req as any).rawBody)) {
    return (req as any).rawBody.toString('utf8');
  }

  if (!req.body || typeof req.body !== 'object') {
    return '';
  }

  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(req.body)) {
    if (Array.isArray(value)) {
      value.forEach((item) => params.append(key, String(item ?? '')));
    } else {
      params.append(key, String(value ?? ''));
    }
  }
  return params.toString();
}

async function querySlackSigningSecretFromDb(teamId?: string): Promise<string | undefined> {
  const pool = getPool();

  if (teamId) {
    const byTeam = await pool.query(
      `SELECT ic.settings
       FROM integration_connections ic
       LEFT JOIN integration_providers ip ON ic.provider_id = ip.id
       WHERE ic.status = 'connected'
         AND ip.name = 'Slack'
         AND ic.settings ->> 'slackTeamId' = $1
       ORDER BY ic.connected_at DESC
       LIMIT 1`,
      [teamId]
    );

    const teamSettings = byTeam.rows[0]?.settings;
    if (teamSettings) {
      if (typeof teamSettings === 'string') {
        const parsed = JSON.parse(teamSettings);
        if (parsed.slackSigningSecret) {
          return parsed.slackSigningSecret;
        }
      } else if (teamSettings.slackSigningSecret) {
        return teamSettings.slackSigningSecret;
      }
    }
  }

  const latestConnected = await pool.query(
    `SELECT ic.settings
     FROM integration_connections ic
     LEFT JOIN integration_providers ip ON ic.provider_id = ip.id
     WHERE ic.status = 'connected'
       AND ip.name = 'Slack'
     ORDER BY ic.connected_at DESC
     LIMIT 1`
  );

  const latestSettings = latestConnected.rows[0]?.settings;
  if (latestSettings) {
    if (typeof latestSettings === 'string') {
      const parsed = JSON.parse(latestSettings);
      if (parsed.slackSigningSecret) {
        return parsed.slackSigningSecret;
      }
    } else if (latestSettings.slackSigningSecret) {
      return latestSettings.slackSigningSecret;
    }
  }

  return undefined;
}

async function resolveSlackSigningSecret(teamId?: string): Promise<string | undefined> {
  if (teamId && signingSecretCache.has(teamId)) {
    return signingSecretCache.get(teamId);
  }

  if (process.env.SLACK_SIGNING_SECRET) {
    latestSigningSecret = process.env.SLACK_SIGNING_SECRET;
    if (teamId) signingSecretCache.set(teamId, process.env.SLACK_SIGNING_SECRET);
    return process.env.SLACK_SIGNING_SECRET;
  }

  if (latestSigningSecret) {
    if (teamId) signingSecretCache.set(teamId, latestSigningSecret);
    return latestSigningSecret;
  }

  try {
    const dbLookup = querySlackSigningSecretFromDb(teamId)
      .then((secret) => {
        if (secret) {
          latestSigningSecret = secret;
          if (teamId) signingSecretCache.set(teamId, secret);
        }
        return secret;
      })
      .catch((error) => {
        logger.warn('Unable to resolve Slack signing secret from DB', { teamId, error });
        return undefined;
      });

    const resolved = await Promise.race<string | undefined>([
      dbLookup,
      new Promise<string | undefined>((resolve) => {
        setTimeout(() => resolve(undefined), 400);
      }),
    ]);

    return resolved;
  } catch (error) {
    logger.warn('Unable to resolve Slack signing secret quickly', { teamId, error });
    return undefined;
  }
}

export async function verifySlackRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  const timestamp = String(req.headers['x-slack-request-timestamp'] || '');
  const signature = String(req.headers['x-slack-signature'] || '');
  const teamId = (req.body?.team_id || req.query?.team_id) as string | undefined;

  // Slack URL verification can arrive before signing secret setup is complete.
  if (req.body?.type === 'url_verification' && req.body?.challenge) {
    next();
    return;
  }

  const signingSecret = await resolveSlackSigningSecret(teamId);

  // Allow setup/testing if no signing secret is configured yet.
  if (!signingSecret) {
    logger.warn('Slack signing secret is not configured; allowing request without signature verification', {
      path: req.path,
      teamId,
    });
    next();
    return;
  }

  if (!timestamp || !signature) {
    logger.warn('Slack request missing signature headers', { path: req.path, teamId });
    res.status(401).json({ ok: false, error: 'missing_slack_signature' });
    return;
  }

  const requestAgeSeconds = Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp));
  if (!Number.isFinite(requestAgeSeconds) || requestAgeSeconds > 60 * 5) {
    logger.warn('Slack request rejected due to stale timestamp', { path: req.path, teamId, timestamp });
    res.status(401).json({ ok: false, error: 'stale_slack_request' });
    return;
  }

  const rawBody = buildSlackRawBody(req);
  const base = `v0:${timestamp}:${rawBody}`;
  const expected = `v0=${crypto.createHmac('sha256', signingSecret).update(base).digest('hex')}`;

  const valid = expected.length === signature.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signature));
  if (!valid) {
    logger.warn('Slack request signature verification failed', { path: req.path, teamId });
    res.status(401).json({ ok: false, error: 'invalid_slack_signature' });
    return;
  }

  next();
}
