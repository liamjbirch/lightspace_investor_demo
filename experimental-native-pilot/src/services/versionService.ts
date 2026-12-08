import type { Quote, QuoteVersion, QuoteChange } from '../types';

class VersionService {
  private versions: Map<string, QuoteVersion[]> = new Map(); // quoteId -> versions[]
  private readonly STORAGE_KEY = 'docuscout_quote_versions';

  constructor() {
    this.loadFromStorage();
  }

  // ===== Storage Management =====
  private loadFromStorage(): void {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    if (stored) {
      const data = JSON.parse(stored) as Record<string, any[]>;
      Object.entries(data).forEach(([quoteId, versions]) => {
        this.versions.set(
          quoteId,
          versions.map((v: any) => ({
            ...v,
            createdAt: new Date(v.createdAt),
            snapshot: {
              ...v.snapshot,
              createdAt: new Date(v.snapshot.createdAt),
              updatedAt: new Date(v.snapshot.updatedAt)
            },
            changes: v.changes.map((c: any) => ({
              ...c,
              timestamp: new Date(c.timestamp)
            }))
          }))
        );
      });
    }
  }

  private saveToStorage(): void {
    const data: Record<string, QuoteVersion[]> = {};
    this.versions.forEach((versions, quoteId) => {
      data[quoteId] = versions;
    });
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
  }

  // ===== Version Management =====

  /**
   * Create a new version snapshot of a quote
   * Call this whenever a quote is updated
   */
  createVersion(quote: Quote, reason?: string): QuoteVersion {
    const existingVersions = this.versions.get(quote.id) || [];
    const currentVersion = quote.version || 1;
    const previousVersion = existingVersions[existingVersions.length - 1];

    // Detect changes from previous version
    const changes: QuoteChange[] = previousVersion
      ? this.detectChanges(previousVersion.snapshot, quote)
      : [];

    const newVersion: QuoteVersion = {
      id: this.generateId(),
      quoteId: quote.id,
      version: currentVersion,
      snapshot: JSON.parse(JSON.stringify(quote)), // Deep clone
      changes,
      createdAt: new Date(),
      createdBy: quote.createdBy || 'system',
      reason
    };

    existingVersions.push(newVersion);
    this.versions.set(quote.id, existingVersions);
    this.saveToStorage();

    return newVersion;
  }

  /**
   * Get all versions for a quote
   */
  getVersionHistory(quoteId: string): QuoteVersion[] {
    return this.versions.get(quoteId) || [];
  }

  /**
   * Get a specific version
   */
  getVersion(quoteId: string, version: number): QuoteVersion | undefined {
    const versions = this.versions.get(quoteId) || [];
    return versions.find(v => v.version === version);
  }

  /**
   * Get the latest version
   */
  getLatestVersion(quoteId: string): QuoteVersion | undefined {
    const versions = this.versions.get(quoteId) || [];
    return versions[versions.length - 1];
  }

  /**
   * Compare two versions and return differences
   */
  compareVersions(quoteId: string, version1: number, version2: number): QuoteChange[] {
    const v1 = this.getVersion(quoteId, version1);
    const v2 = this.getVersion(quoteId, version2);

    if (!v1 || !v2) return [];

    return this.detectChanges(v1.snapshot, v2.snapshot);
  }

  /**
   * Rollback to a previous version
   * Returns the snapshot of that version (caller must apply it)
   */
  rollbackToVersion(quoteId: string, version: number): Quote | null {
    const targetVersion = this.getVersion(quoteId, version);
    if (!targetVersion) return null;

    // Return a deep clone of the snapshot with updated timestamps
    const rollback: Quote = JSON.parse(JSON.stringify(targetVersion.snapshot));
    rollback.updatedAt = new Date();
    rollback.version = (this.getLatestVersion(quoteId)?.version || 0) + 1;
    rollback.previousVersion = quoteId;

    return rollback;
  }

  /**
   * Get version statistics for a quote
   */
  getVersionStats(quoteId: string) {
    const versions = this.versions.get(quoteId) || [];

    if (versions.length === 0) {
      return null;
    }

    const allChanges = versions.flatMap(v => v.changes);
    const fieldChangeCounts: Record<string, number> = {};

    allChanges.forEach(change => {
      fieldChangeCounts[change.field] = (fieldChangeCounts[change.field] || 0) + 1;
    });

    return {
      totalVersions: versions.length,
      totalChanges: allChanges.length,
      firstVersion: versions[0].createdAt,
      lastVersion: versions[versions.length - 1].createdAt,
      mostChangedFields: Object.entries(fieldChangeCounts)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .map(([field, count]) => ({ field, count })),
      changesByUser: this.groupChangesByUser(versions)
    };
  }

  // ===== Private Utilities =====

  /**
   * Detect changes between two quote snapshots
   */
  private detectChanges(oldQuote: Quote, newQuote: Quote): QuoteChange[] {
    const changes: QuoteChange[] = [];
    const timestamp = new Date();

    // Compare top-level fields
    const fieldsToCompare: (keyof Quote)[] = [
      'customerName',
      'customerEmail',
      'customerTier',
      'subtotal',
      'discount',
      'discountPercentage',
      'total',
      'margin',
      'marginPercentage',
      'status',
      'notes',
      'terms',
      'validUntil'
    ];

    fieldsToCompare.forEach(field => {
      if (oldQuote[field] !== newQuote[field]) {
        changes.push({
          field: String(field),
          oldValue: oldQuote[field],
          newValue: newQuote[field],
          timestamp
        });
      }
    });

    // Compare items (simplified - could be more sophisticated)
    if (JSON.stringify(oldQuote.items || []) !== JSON.stringify(newQuote.items || [])) {
      changes.push({
        field: 'items',
        oldValue: `${(oldQuote.items || []).length} items`,
        newValue: `${(newQuote.items || []).length} items`,
        timestamp
      });
    }

    return changes;
  }

  /**
   * Group changes by user who made them
   */
  private groupChangesByUser(versions: QuoteVersion[]): Record<string, number> {
    const byUser: Record<string, number> = {};

    versions.forEach(version => {
      const user = version.createdBy;
      byUser[user] = (byUser[user] || 0) + version.changes.length;
    });

    return byUser;
  }

  /**
   * Generate unique version ID
   */
  private generateId(): string {
    return `ver_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  // ===== Cleanup =====

  /**
   * Delete all versions for a quote (use when quote is permanently deleted)
   */
  deleteVersionHistory(quoteId: string): boolean {
    const deleted = this.versions.delete(quoteId);
    if (deleted) {
      this.saveToStorage();
    }
    return deleted;
  }

  /**
   * Archive old versions (keep only last N versions per quote)
   */
  archiveOldVersions(keepLastN: number = 10): number {
    let archived = 0;

    this.versions.forEach((versions, quoteId) => {
      if (versions.length > keepLastN) {
        const toKeep = versions.slice(-keepLastN);
        this.versions.set(quoteId, toKeep);
        archived += versions.length - toKeep.length;
      }
    });

    if (archived > 0) {
      this.saveToStorage();
    }

    return archived;
  }

  // ===== Export for Compliance =====

  /**
   * Export complete version history for audit/compliance
   */
  exportVersionHistory(quoteId?: string): string {
    if (quoteId) {
      const versions = this.versions.get(quoteId) || [];
      return JSON.stringify(versions, null, 2);
    }

    // Export all version histories
    const allVersions: Record<string, QuoteVersion[]> = {};
    this.versions.forEach((versions, qid) => {
      allVersions[qid] = versions;
    });

    return JSON.stringify(allVersions, null, 2);
  }
}

export const versionService = new VersionService();
