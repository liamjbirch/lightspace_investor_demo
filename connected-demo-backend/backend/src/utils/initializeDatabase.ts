/**
 * Database Initialization Utility
 */

import pool from '../config/database';
import { logger } from '../utils/logger';

export async function initializeDatabase(): Promise<void> {
  try {
    logger.info('Database initialization skipped: no default users configured');
  } catch (error) {
    logger.error('Database initialization failed', { error });
    throw error;
  }
}

/**
 * Get or create user based on identifier
 */
export async function getOrCreateUser(userIdentifier: string): Promise<{
  id: string;
  email: string;
  name: string;
  orgId: string;
  orgName: string;
}> {
  const client = await pool.connect();
  
  try {
    // Determine identifier type at the beginning
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(userIdentifier);
    const isEmail = userIdentifier.includes('@');
    
    // Check if user already exists - handle different identifier types
    let query: string;
    let params: any[];
    
    if (isUuid) {
      query = `
        SELECT u.id, u.email, u.name, u.org_id as org_id, o.name as org_name
        FROM users u
        JOIN organizations o ON u.org_id = o.id
        WHERE u.id = $1 AND u.status = 'active'
      `;
      params = [userIdentifier];
    } else if (isEmail) {
      query = `
        SELECT u.id, u.email, u.name, u.org_id as org_id, o.name as org_name
        FROM users u
        JOIN organizations o ON u.org_id = o.id
        WHERE u.email = $1 AND u.status = 'active'
      `;
      params = [userIdentifier];
    } else {
      // For non-email custom identifiers, search by name or constructed email.
      const customEmail = `${userIdentifier}@docuscout.com`;
      query = `
        SELECT u.id, u.email, u.name, u.org_id as org_id, o.name as org_name
        FROM users u
        JOIN organizations o ON u.org_id = o.id
        WHERE (u.name = $1 OR u.email = $2) AND u.status = 'active'
      `;
      params = [userIdentifier, customEmail];
    }
    
    const existingUser = await client.query(query, params);
    
      if (existingUser.rows.length > 0) {
        const user = existingUser.rows[0];
        logger.info('getOrCreateUser: Usuario ya existe', { userIdentifier, user });
        return {
          id: user.id,
          email: user.email,
          name: user.name,
          orgId: user.org_id,
          orgName: user.org_name
        };
      } else {
        logger.info('getOrCreateUser: Usuario no existe, creando nuevo usuario', { userIdentifier });
      }
    
    // If not found, create new user with organization
    await client.query('BEGIN');
    
    const email = isEmail ? userIdentifier : `${userIdentifier}@docuscout.com`;
    const name = isEmail ? userIdentifier.split('@')[0] : userIdentifier;
    const orgName = `${name}'s Organization`;
    
    // Create organization
    const orgResult = await client.query(`
      INSERT INTO organizations (name, status) 
      VALUES ($1, 'active') 
      RETURNING id, name
    `, [orgName]);
    
    const { id: orgId, name: createdOrgName } = orgResult.rows[0];
    
    // Create user
    const userResult = await client.query(`
      INSERT INTO users (org_id, email, name, status) 
      VALUES ($1, $2, $3, 'active') 
      RETURNING id, email, name, org_id
    `, [orgId, email, name]);
    
    await client.query('COMMIT');
    
    const newUser = userResult.rows[0];
    
    logger.info('Created new user and organization', {
      userId: newUser.id,
      userEmail: newUser.email,
      orgId: orgId,
      orgName: createdOrgName
    });
    
    return {
      id: newUser.id,
      email: newUser.email,
      name: newUser.name,
      orgId: orgId,
      orgName: createdOrgName
    };
    
  } catch (error) {
    await client.query('ROLLBACK');
    logger.error('Failed to get or create user', {
      userIdentifier,
      error: error instanceof Error ? error.message : 'Unknown error',
      stack: error instanceof Error ? error.stack : undefined
    });
    throw error;
  } finally {
    client.release();
  }
}