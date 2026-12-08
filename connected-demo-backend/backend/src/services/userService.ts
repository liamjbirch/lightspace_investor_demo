import { logger } from '../utils/logger';

export interface User {
  id: string;
  name: string;
  email: string;
  phoneNumber?: string;
  slackUserId?: string;
  role: 'sales_rep' | 'sales_manager' | 'product_manager' | 'admin';
  active: boolean;
}

const MOCK_USERS: User[] = [];

export async function getUserByPhone(phoneNumber: string): Promise<User | null> {
  try {
    // Normalize phone number to E.164 format
    const normalizedPhone = normalizePhoneNumber(phoneNumber);

    // Query database for user
    // const user = await db.users.findByPhone(normalizedPhone);

    // Mock implementation
    const user = MOCK_USERS.find(u => u.phoneNumber === normalizedPhone);

    if (!user) {
      logger.warn('User not found for phone number', { phoneNumber: normalizedPhone });
      return null;
    }

    return user;
  } catch (error) {
    logger.error('Error looking up user by phone', { error, phoneNumber });
    throw error;
  }
}

export async function getUserBySlackId(slackUserId: string): Promise<User | null> {
  try {
    // Query database for user
    // const user = await db.users.findBySlackId(slackUserId);

    // Mock implementation
    const user = MOCK_USERS.find(u => u.slackUserId === slackUserId);

    if (!user) {
      logger.warn('User not found for Slack ID', { slackUserId });
      return null;
    }

    return user;
  } catch (error) {
    logger.error('Error looking up user by Slack ID', { error, slackUserId });
    throw error;
  }
}

export async function getUserById(userId: string): Promise<User | null> {
  try {
    // const user = await db.users.findById(userId);
    const user = MOCK_USERS.find(u => u.id === userId);

    if (!user) {
      logger.warn('User not found', { userId });
      return null;
    }

    return user;
  } catch (error) {
    logger.error('Error looking up user by ID', { error, userId });
    throw error;
  }
}

function normalizePhoneNumber(phoneNumber: string): string {
  // Remove all non-digit characters
  let digits = phoneNumber.replace(/\D/g, '');

  // Add +1 if it's a 10-digit US number
  if (digits.length === 10) {
    digits = '1' + digits;
  }

  // Add + prefix for E.164 format
  return '+' + digits;
}

/**
 * Database User Management for Quotes
 * Handles getting/creating users with database persistence
 */

import pool from '../config/database';

export interface DatabaseUser {
  id: string;
  orgId: string;
  email: string;
  name: string;
  status: string;
}

export interface Organization {
  id: string;
  name: string;
  status: string;
}

export class DatabaseUserService {
  /**
   * Get or create user based on identifier (email or user ID)
   */
  async getOrCreateUser(userIdentifier: string): Promise<{ user: DatabaseUser; organization: Organization }> {
    try {
      // First try to find existing user by ID or email
      let user = await this.getUserByIdentifier(userIdentifier);
      
      if (user) {
        const organization = await this.getOrganization(user.orgId);
        return { user, organization };
      }

      // If not found, create new user with default organization
      const { user: newUser, organization } = await this.createUserWithOrganization(userIdentifier);
      
      logger.info('Created new user and organization', {
        userId: newUser.id,
        userEmail: newUser.email,
        orgId: organization.id,
        orgName: organization.name
      });

      return { user: newUser, organization };
    } catch (error) {
      logger.error('Failed to get or create user', { 
        userIdentifier, 
        error: error instanceof Error ? error.message : 'Unknown error' 
      });
      throw error;
    }
  }

  /**
   * Get user by ID or email
   */
  private async getUserByIdentifier(identifier: string): Promise<DatabaseUser | null> {
    const client = await pool.connect();
    try {
      // Try UUID first, then email, then username
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(identifier);
      const isEmail = identifier.includes('@');
      
      let query: string;
      if (isUuid) {
        query = 'SELECT id, org_id, email, name, status FROM users WHERE id = $1 AND status != $2';
      } else if (isEmail) {
        query = 'SELECT id, org_id, email, name, status FROM users WHERE email = $1 AND status != $2';
      } else {
        // For non-email custom identifiers, search by name or custom email.
        query = 'SELECT id, org_id, email, name, status FROM users WHERE (name = $1 OR email = $1) AND status != $2';
      }
      
      const result = await client.query(query, [identifier, 'deactivated']);
      
      if (result.rows.length === 0) {
        return null;
      }

      const row = result.rows[0];
      return {
        id: row.id,
        orgId: row.org_id,
        email: row.email,
        name: row.name,
        status: row.status
      };
    } finally {
      client.release();
    }
  }

  /**
   * Get organization by ID
   */
  private async getOrganization(orgId: string): Promise<Organization> {
    const client = await pool.connect();
    try {
      const result = await client.query(
        'SELECT id, name, status FROM organizations WHERE id = $1',
        [orgId]
      );

      if (result.rows.length === 0) {
        throw new Error(`Organization not found: ${orgId}`);
      }

      const row = result.rows[0];
      return {
        id: row.id,
        name: row.name,
        status: row.status
      };
    } finally {
      client.release();
    }
  }

  /**
   * Create new user with default organization
   */
  private async createUserWithOrganization(userIdentifier: string): Promise<{ user: DatabaseUser; organization: Organization }> {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');

      // Determine if identifier is email or username
      const isEmail = userIdentifier.includes('@');
      const email = isEmail ? userIdentifier : `${userIdentifier}@docuscout.com`;
      const name = isEmail ? userIdentifier.split('@')[0] : userIdentifier;

      // Create organization first
      const orgResult = await client.query(
        `INSERT INTO organizations (name, status) 
         VALUES ($1, 'active') 
         RETURNING id, name, status`,
        [`${name}'s Organization`]
      );

      const organization = {
        id: orgResult.rows[0].id,
        name: orgResult.rows[0].name,
        status: orgResult.rows[0].status
      };

      // Create user
      const userResult = await client.query(
        `INSERT INTO users (org_id, email, name, status) 
         VALUES ($1, $2, $3, 'active') 
         RETURNING id, org_id, email, name, status`,
        [organization.id, email, name]
      );

      const user = {
        id: userResult.rows[0].id,
        orgId: userResult.rows[0].org_id,
        email: userResult.rows[0].email,
        name: userResult.rows[0].name,
        status: userResult.rows[0].status
      };

      await client.query('COMMIT');

      return { user, organization };
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

export const databaseUserService = new DatabaseUserService();
