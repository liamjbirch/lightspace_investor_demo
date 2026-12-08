/**
 * AWS Secrets Manager Integration
 *
 * Production-grade secret management using AWS Secrets Manager
 * SOC2 CC6.1: Secure credential storage and rotation
 */

import { SecretsManagerClient, GetSecretValueCommand } from '@aws-sdk/client-secrets-manager';
import { logger } from '../utils/logger';

const client = new SecretsManagerClient({ region: 'us-east-1' });
const DB_SECRET_ID = process.env.DB_SECRET_ID || 'docuscout/database/credentials/prod';
const JWT_SECRET_ID = process.env.JWT_SECRET_ID || 'docuscout/jwt/secrets/prod';

interface DatabaseCredentials {
  username: string;
  password: string;
  host: string;
  port: number | string;
  database?: string;
  dbInstanceIdentifier?: string;
  engine?: string;
  connection_string?: string;
}

interface JWTSecrets {
  jwt_secret: string;
  jwt_refresh_secret: string;
}

/** Explicit opt-in for hosts that inject the original secrets at runtime. */
function environmentSecrets(): { database: DatabaseCredentials; jwt: JWTSecrets } {
  const missing = ['POSTGRES_URL', 'JWT_SECRET', 'JWT_REFRESH_SECRET']
    .filter(name => !process.env[name]);
  if (missing.length) throw new Error(`Missing environment secrets: ${missing.join(', ')}`);
  let url: URL;
  try { url = new URL(process.env.POSTGRES_URL!); }
  catch { throw new Error('POSTGRES_URL must be a valid PostgreSQL URL'); }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || !url.hostname ||
      !url.username || !url.password || url.pathname.length < 2) {
    throw new Error('POSTGRES_URL requires a PostgreSQL host, user, password and database');
  }
  for (const name of ['JWT_SECRET', 'JWT_REFRESH_SECRET']) {
    if (process.env[name]!.length < 32) throw new Error(`${name} must be at least 32 characters`);
  }
  return {
    database: {
      username: decodeURIComponent(url.username), password: decodeURIComponent(url.password),
      host: url.hostname, port: url.port || '5432', database: decodeURIComponent(url.pathname.slice(1)),
      connection_string: process.env.POSTGRES_URL!,
    },
    jwt: { jwt_secret: process.env.JWT_SECRET!, jwt_refresh_secret: process.env.JWT_REFRESH_SECRET! },
  };
}

/**
 * Retrieve database credentials from AWS Secrets Manager
 */
export async function getDatabaseCredentials(): Promise<DatabaseCredentials> {
  try {
    const command = new GetSecretValueCommand({
      SecretId: DB_SECRET_ID,
    });

    const response = await client.send(command);

    if (!response.SecretString) {
      throw new Error('No secret string returned from Secrets Manager');
    }

    const credentials = JSON.parse(response.SecretString) as DatabaseCredentials;
    
    // Build connection_string if it doesn't exist
    if (!credentials.connection_string) {
      const dbName = credentials.database || process.env.POSTGRES_DB || 'postgres';
      const port = credentials.port || 5432;
      // URL encode password to handle special characters
      const encodedPassword = credentials.password ? encodeURIComponent(credentials.password) : '';
      const passwordPart = encodedPassword ? `:${encodedPassword}` : '';
      
      credentials.connection_string = `postgresql://${credentials.username}${passwordPart}@${credentials.host}:${port}/${dbName}`;
      logger.info('Built connection_string from individual credentials', { 
        host: credentials.host, 
        port, 
        database: dbName,
        username: credentials.username,
        hasPassword: !!credentials.password,
        passwordLength: credentials.password?.length || 0,
      });
    }
    
    logger.info('Database credentials retrieved from Secrets Manager');

    return credentials;
  } catch (error) {
    logger.error('Failed to retrieve database credentials from Secrets Manager', { error });

    // Fallback: try legacy secret name if configured ID fails in production
    if (process.env.NODE_ENV === 'production' && DB_SECRET_ID !== 'docuscout/database/credentials') {
      try {
        const legacy = await client.send(new GetSecretValueCommand({
          SecretId: 'docuscout/database/credentials',
        }));
        if (legacy.SecretString) {
          const credentials = JSON.parse(legacy.SecretString) as DatabaseCredentials;
          
          // Build connection_string if it doesn't exist
          if (!credentials.connection_string) {
            const dbName = credentials.database || process.env.POSTGRES_DB || 'docuscout';
            const port = credentials.port || 5432;
            // URL encode password to handle special characters
            const encodedPassword = credentials.password ? encodeURIComponent(credentials.password) : '';
            const passwordPart = encodedPassword ? `:${encodedPassword}` : '';
            
            credentials.connection_string = `postgresql://${credentials.username}${passwordPart}@${credentials.host}:${port}/${dbName}`;
          }
          
          logger.warn('Using legacy database secret docuscout/database/credentials');
          return credentials;
        }
      } catch (e) {
        // continue to dev fallback below
      }
    }

    // Fallback to environment variable in development
    if (process.env.NODE_ENV !== 'production') {
      logger.warn('Falling back to environment variable for database credentials');
      const connString = process.env.POSTGRES_URL || 
        `postgresql://postgres:${process.env.POSTGRES_PASSWORD || ''}@${process.env.POSTGRES_HOST || 'localhost'}:${process.env.POSTGRES_PORT || '5432'}/${process.env.POSTGRES_DB || 'docuscout'}`;
      
      return {
        username: 'postgres',
        password: process.env.POSTGRES_PASSWORD || '',
        host: process.env.POSTGRES_HOST || 'localhost',
        port: process.env.POSTGRES_PORT || '5432',
        database: process.env.POSTGRES_DB || 'docuscout',
        connection_string: connString,
      };
    }

    throw error;
  }
}

/**
 * Retrieve JWT secrets from AWS Secrets Manager
 */
export async function getJWTSecrets(): Promise<JWTSecrets> {
  try {
    const command = new GetSecretValueCommand({
      SecretId: JWT_SECRET_ID,
    });

    const response = await client.send(command);

    if (!response.SecretString) {
      throw new Error('No secret string returned from Secrets Manager');
    }

    const secrets = JSON.parse(response.SecretString) as JWTSecrets;
    logger.info('JWT secrets retrieved from Secrets Manager');

    return secrets;
  } catch (error) {
    logger.error('Failed to retrieve JWT secrets from Secrets Manager', { error });

    // Fallback: try legacy secret name if configured ID fails in production
    if (process.env.NODE_ENV === 'production' && JWT_SECRET_ID !== 'docuscout/jwt/secrets') {
      try {
        const legacy = await client.send(new GetSecretValueCommand({
          SecretId: 'docuscout/jwt/secrets',
        }));
        if (legacy.SecretString) {
          const secrets = JSON.parse(legacy.SecretString) as JWTSecrets;
          logger.warn('Using legacy JWT secret docuscout/jwt/secrets');
          return secrets;
        }
      } catch (e) {
        // fall through to dev fallback
      }
    }

    // Fallback to environment variable in development
    if (process.env.NODE_ENV !== 'production') {
      logger.warn('Falling back to environment variables for JWT secrets');
      return {
        jwt_secret: process.env.JWT_SECRET || '',
        jwt_refresh_secret: process.env.JWT_REFRESH_SECRET || '',
      };
    }

    throw error;
  }
}

/**
 * Load secrets into environment variables (.env)
 * Populates process.env with values from Secrets Manager
 */
export async function loadSecretsToEnv(): Promise<void> {
  try {
    if (process.env.DOCUSCOUT_SECRET_SOURCE === 'environment') {
      const { database } = environmentSecrets();
      process.env.DATABASE_URL = database.connection_string;
      process.env.POSTGRES_USER = database.username;
      process.env.POSTGRES_PASSWORD = database.password;
      process.env.POSTGRES_HOST = database.host;
      process.env.POSTGRES_PORT = String(database.port);
      process.env.POSTGRES_DB = database.database;
      return;
    }
    if (process.env.DOCUSCOUT_SECRET_SOURCE && process.env.DOCUSCOUT_SECRET_SOURCE !== 'aws') {
      throw new Error('DOCUSCOUT_SECRET_SOURCE must be aws or environment');
    }
    if (process.env.NODE_ENV === 'production') {
      logger.info('Loading secrets from AWS Secrets Manager into environment variables');

      const [database, jwt] = await Promise.all([
        getDatabaseCredentials(),
        getJWTSecrets(),
      ]);

      // Load database credentials
      process.env.POSTGRES_USER = database.username;
      process.env.POSTGRES_PASSWORD = database.password;
      process.env.POSTGRES_HOST = database.host;
      process.env.POSTGRES_PORT = String(database.port);
      process.env.POSTGRES_DB = database.database || 'docuscout';
      process.env.DATABASE_URL = database.connection_string;
      process.env.POSTGRES_URL = database.connection_string;

      // Load JWT secrets
      process.env.JWT_SECRET = jwt.jwt_secret;
      process.env.JWT_REFRESH_SECRET = jwt.jwt_refresh_secret;

      logger.info('✅ Secrets loaded into environment variables');
    } else {
      logger.info('Development mode: Using environment variables from .env');
    }
  } catch (error) {
    logger.error('Failed to load secrets into environment variables', { error });
    throw error;
  }
}

/**
 * Initialize secrets at application startup
 * This should be called before any routes or middleware that need secrets
 */
export async function initializeSecrets(): Promise<{
  database: DatabaseCredentials;
  jwt: JWTSecrets;
}> {
  // Load secrets into env variables (handles both prod and dev)
  await loadSecretsToEnv();

  if (process.env.DOCUSCOUT_SECRET_SOURCE === 'environment') return environmentSecrets();

  // In production, retrieve from Secrets Manager
  if (process.env.NODE_ENV === 'production') {
    logger.info('Initializing secrets from AWS Secrets Manager');

    const [database, jwt] = await Promise.all([
      getDatabaseCredentials(),
      getJWTSecrets(),
    ]);

    return { database, jwt };
  }

  // In development, use environment variables
  logger.info('Initializing secrets from environment variables (development mode)');

  const dbPassword = process.env.POSTGRES_PASSWORD || '';
  const dbHost = process.env.POSTGRES_HOST || 'localhost';
  const dbPort = process.env.POSTGRES_PORT || '5432';
  const dbName = process.env.POSTGRES_DB || 'docuscout';
  const devConnString = process.env.POSTGRES_URL || 
    `postgresql://postgres:${dbPassword}@${dbHost}:${dbPort}/${dbName}`;

  return {
    database: {
      username: 'postgres',
      password: dbPassword,
      host: dbHost,
      port: dbPort,
      database: dbName,
      connection_string: devConnString,
    },
    jwt: {
      jwt_secret: process.env.JWT_SECRET || '',
      jwt_refresh_secret: process.env.JWT_REFRESH_SECRET || '',
    },
  };
}
