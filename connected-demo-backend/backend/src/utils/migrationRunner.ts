import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import pool from '../config/database';
import { logger } from './logger';

interface MigrationRecord {
  version: number;
  name: string;
  checksum: string;
  executed_at: string;
}

interface MigrationFile {
  version: number;
  name: string;
  path: string;
  content: string;
  checksum: string;
}

/**
 * Migration Runner - manages SQL migrations with tracking
 * - Reads from backend/migrations/ directory
 * - Tracks executed migrations in schema_migrations table
 * - Only runs migrations that haven't been executed before
 * - Supports rollback via migration versioning
 */

export class MigrationRunner {
  private migrationsDir: string;

  constructor(migrationsDir: string = path.join(process.cwd(), 'migrations')) {
    const fallbackDir = path.join(__dirname, '../migrations');
    this.migrationsDir = fs.existsSync(migrationsDir) ? migrationsDir : fallbackDir;
  }

  /**
   * Calculate SHA256 checksum of file content
   */
  private calculateChecksum(content: string): string {
    return crypto.createHash('sha256').update(content).digest('hex');
  }

  /**
   * Parse migration filename: 001_initial_schema.sql
   */
  private parseMigrationFile(filename: string): MigrationFile | null {
    const match = filename.match(/^(\d+)_(.+)\.sql$/);
    if (!match) return null;

    const version = parseInt(match[1], 10);
    const name = match[2];
    const filePath = path.join(this.migrationsDir, filename);
    const content = fs.readFileSync(filePath, 'utf-8');
    const checksum = this.calculateChecksum(content);

    return { version, name, path: filePath, content, checksum };
  }

  /**
   * Get all migration files from directory, sorted by version
   */
  private getMigrationFiles(): MigrationFile[] {
    if (!fs.existsSync(this.migrationsDir)) {
      logger.warn(`Migrations directory not found: ${this.migrationsDir}`);
      return [];
    }

    const files = fs.readdirSync(this.migrationsDir)
      .filter(f => f.endsWith('.sql'))
      .map(f => this.parseMigrationFile(f))
      .filter((m): m is MigrationFile => m !== null)
      .sort((a, b) => a.version - b.version);

    return files;
  }

  /**
   * Get executed migrations from database
   */
  private async getExecutedMigrations(): Promise<MigrationRecord[]> {
    try {
      const result = await pool.query(`
        SELECT version, name, checksum, executed_at
        FROM schema_migrations
        ORDER BY version ASC
      `);
      return result.rows;
    } catch (error) {
      // Table might not exist yet
      logger.debug('schema_migrations table not found or error querying it', { error });
      return [];
    }
  }

  /**
   * Record migration as executed
   */
  private async recordMigration(migration: MigrationFile): Promise<void> {
    await pool.query(`
      INSERT INTO schema_migrations (version, name, checksum, executed_at)
      VALUES ($1, $2, $3, NOW())
      ON CONFLICT (version) DO UPDATE
      SET checksum = EXCLUDED.checksum, executed_at = NOW()
    `, [migration.version, migration.name, migration.checksum]);
  }

  /**
   * Run a single migration SQL file
   * Splits by semicolon and executes each statement
   */
  private async executeMigration(migration: MigrationFile): Promise<{ success: boolean; errors: string[] }> {
    try {
      logger.info(`Executing migration: ${migration.version}_${migration.name}`, {
        version: migration.version,
        checksum: migration.checksum.substring(0, 8)
      });

      await pool.query(migration.content);
      await this.recordMigration(migration);

      logger.info(`Migration completed successfully: ${migration.version}_${migration.name}`);
      return { success: true, errors: [] };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : 'Unknown error';
      logger.error(`Migration failed: ${migration.version}_${migration.name}`, { error: errorMsg });
      return { success: false, errors: [errorMsg] };
    }
  }

  /**
   * Run all pending migrations
   */
  async runPendingMigrations(): Promise<{
    success: boolean;
    executed: MigrationFile[];
    skipped: MigrationFile[];
    errors: Array<{ migration: MigrationFile; errors: string[] }>;
  }> {
    const available = this.getMigrationFiles();
    const executed = await this.getExecutedMigrations();

    const executedVersions = new Set(executed.map(m => m.version));
    const pending = available.filter(m => !executedVersions.has(m.version));

    const results = {
      success: true,
      executed: [] as MigrationFile[],
      skipped: available.filter(m => executedVersions.has(m.version)),
      errors: [] as Array<{ migration: MigrationFile; errors: string[] }>
    };

    if (pending.length === 0) {
      logger.info('No pending migrations to run');
      return results;
    }

    logger.info(`Running ${pending.length} pending migration(s)`, {
      versions: pending.map(m => m.version)
    });

    for (const migration of pending) {
      const { success, errors } = await this.executeMigration(migration);
      
      if (success) {
        results.executed.push(migration);
      } else {
        results.success = false;
        results.errors.push({ migration, errors });
      }
    }

    // Log summary
    logger.info('Migration run completed', {
      executed: results.executed.length,
      skipped: results.skipped.length,
      errors: results.errors.length,
      total: available.length,
      success: results.success
    });

    return results;
  }

  /**
   * Get migration status
   */
  async getStatus(): Promise<{
    available: MigrationFile[];
    executed: MigrationRecord[];
    pending: MigrationFile[];
  }> {
    const available = this.getMigrationFiles();
    const executed = await this.getExecutedMigrations();
    const executedVersions = new Set(executed.map(m => m.version));
    const pending = available.filter(m => !executedVersions.has(m.version));

    return { available, executed, pending };
  }

  /**
   * Verify migration checksums (detect if files were modified)
   */
  async verifyChecksums(): Promise<{
    valid: MigrationFile[];
    modified: Array<{ migration: MigrationFile; oldChecksum: string; newChecksum: string }>;
  }> {
    const available = this.getMigrationFiles();
    const executed = await this.getExecutedMigrations();

    const executedMap = new Map(executed.map(m => [m.version, m]));

    const valid: MigrationFile[] = [];
    const modified: Array<{ migration: MigrationFile; oldChecksum: string; newChecksum: string }> = [];

    for (const migration of available) {
      const record = executedMap.get(migration.version);
      if (!record) continue; // Not yet executed

      if (record.checksum === migration.checksum) {
        valid.push(migration);
      } else {
        modified.push({
          migration,
          oldChecksum: record.checksum,
          newChecksum: migration.checksum
        });
      }
    }

    return { valid, modified };
  }
}

// Export singleton instance
export const migrationRunner = new MigrationRunner();
