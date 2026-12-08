import type { AuditLog, Quote, QuoteChange } from '../types';

class AuditLogService {
  private logs: AuditLog[] = [];

  /**
   * Get current user info from localStorage
   */
  private getCurrentUser() {
    return {
      userId: localStorage.getItem('userId') || 'system',
      userName: localStorage.getItem('userName') || 'System User',
      userEmail: localStorage.getItem('userEmail') || 'system@docuscout.com',
    };
  }

  /**
   * Create a new audit log entry
   */
  logAction(
    entityType: AuditLog['entityType'],
    entityId: string,
    action: AuditLog['action'],
    changes?: QuoteChange[],
    metadata?: Record<string, any>,
    reason?: string
  ): AuditLog {
    const user = this.getCurrentUser();

    const log: AuditLog = {
      id: `audit_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      entityType,
      entityId,
      action,
      userId: user.userId,
      userName: user.userName,
      userEmail: user.userEmail,
      timestamp: new Date(),
      changes,
      metadata,
      reason,
    };

    this.logs.push(log);

    // Store in localStorage for persistence
    this.saveLogs();

    return log;
  }

  /**
   * Log quote creation
   */
  logQuoteCreated(quote: Quote): AuditLog {
    return this.logAction('quote', quote.id, 'created', undefined, {
      quoteNumber: quote.quoteNumber,
      customerName: quote.customerName,
      total: quote.total,
    });
  }

  /**
   * Log quote update with changes
   */
  logQuoteUpdated(
    quoteId: string,
    oldQuote: Quote,
    newQuote: Quote,
    reason?: string
  ): AuditLog {
    const changes = this.detectChanges(oldQuote, newQuote);

    return this.logAction('quote', quoteId, 'updated', changes, {
      quoteNumber: newQuote.quoteNumber,
      version: newQuote.version,
    }, reason);
  }

  /**
   * Log quote approval
   */
  logQuoteApproved(quote: Quote): AuditLog {
    return this.logAction('quote', quote.id, 'approved', undefined, {
      quoteNumber: quote.quoteNumber,
      customerName: quote.customerName,
      total: quote.total,
    });
  }

  /**
   * Log quote rejection
   */
  logQuoteRejected(quote: Quote, reason?: string): AuditLog {
    return this.logAction('quote', quote.id, 'rejected', undefined, {
      quoteNumber: quote.quoteNumber,
      customerName: quote.customerName,
      total: quote.total,
    }, reason);
  }

  /**
   * Log quote sent to external system
   */
  logQuoteSent(quote: Quote, system?: string): AuditLog {
    return this.logAction('quote', quote.id, 'sent', undefined, {
      quoteNumber: quote.quoteNumber,
      customerName: quote.customerName,
      total: quote.total,
      system: system || 'SAP',
    });
  }

  /**
   * Log quote synced with CPQ system
   */
  logQuoteSynced(
    quote: Quote,
    system: 'salesforce' | 'sap' | 'netsuite' | 'dynamics',
    externalId?: string
  ): AuditLog {
    return this.logAction('quote', quote.id, 'synced', undefined, {
      quoteNumber: quote.quoteNumber,
      system,
      externalId,
    });
  }

  /**
   * Log quote reopened for editing
   */
  logQuoteReopened(quote: Quote, reason: string): AuditLog {
    return this.logAction('quote', quote.id, 'reopened', undefined, {
      quoteNumber: quote.quoteNumber,
      previousStatus: quote.status,
      version: quote.version,
    }, reason);
  }

  /**
   * Get all logs for a specific entity
   */
  getLogsForEntity(entityType: string, entityId: string): AuditLog[] {
    return this.logs.filter(
      log => log.entityType === entityType && log.entityId === entityId
    ).sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get all logs for a specific quote
   */
  getQuoteLogs(quoteId: string): AuditLog[] {
    return this.getLogsForEntity('quote', quoteId);
  }

  /**
   * Get recent logs (last N entries)
   */
  getRecentLogs(limit: number = 50): AuditLog[] {
    return [...this.logs]
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime())
      .slice(0, limit);
  }

  /**
   * Get logs by user
   */
  getLogsByUser(userId: string): AuditLog[] {
    return this.logs
      .filter(log => log.userId === userId)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Get logs by action type
   */
  getLogsByAction(action: AuditLog['action']): AuditLog[] {
    return this.logs
      .filter(log => log.action === action)
      .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
  }

  /**
   * Detect changes between two quote objects
   */
  private detectChanges(oldQuote: Quote, newQuote: Quote): QuoteChange[] {
    const changes: QuoteChange[] = [];
    const timestamp = new Date();

    // Check primitive fields
    const fieldsToCheck: (keyof Quote)[] = [
      'customerName',
      'customerEmail',
      'customerTier',
      'subtotal',
      'discount',
      'discountPercentage',
      'tax',
      'total',
      'margin',
      'marginPercentage',
      'status',
      'notes',
      'terms',
    ];

    fieldsToCheck.forEach(field => {
      if (oldQuote[field] !== newQuote[field]) {
        changes.push({
          field: field as string,
          oldValue: oldQuote[field],
          newValue: newQuote[field],
          timestamp,
        });
      }
    });

    // Check items (if length or content changed)
    if ((oldQuote.items || []).length !== (newQuote.items || []).length ||
        JSON.stringify(oldQuote.items || []) !== JSON.stringify(newQuote.items || [])) {
      changes.push({
        field: 'items',
        oldValue: oldQuote.items || [],
        newValue: newQuote.items || [],
        timestamp,
      });
    }

    return changes;
  }

  /**
   * Save logs to localStorage
   */
  private saveLogs(): void {
    try {
      // Only save last 1000 logs to avoid localStorage limits
      const logsToSave = this.logs.slice(-1000);
      localStorage.setItem('auditLogs', JSON.stringify(logsToSave));
    } catch (error) {
      console.error('Failed to save audit logs:', error);
    }
  }

  /**
   * Load logs from localStorage
   */
  loadLogs(): void {
    try {
      const stored = localStorage.getItem('auditLogs');
      if (stored) {
        const parsed = JSON.parse(stored);
        // Convert timestamp strings back to Date objects
        this.logs = parsed.map((log: any) => ({
          ...log,
          timestamp: new Date(log.timestamp),
          changes: log.changes?.map((change: any) => ({
            ...change,
            timestamp: new Date(change.timestamp),
          })),
        }));
      }
    } catch (error) {
      console.error('Failed to load audit logs:', error);
      this.logs = [];
    }
  }

  /**
   * Clear all logs (use with caution)
   */
  clearLogs(): void {
    this.logs = [];
    localStorage.removeItem('auditLogs');
  }

  /**
   * Export logs as JSON
   */
  exportLogs(): string {
    return JSON.stringify(this.logs, null, 2);
  }

  /**
   * Get statistics about audit logs
   */
  getStats() {
    const actionCounts: Record<string, number> = {};
    const userCounts: Record<string, number> = {};

    this.logs.forEach(log => {
      actionCounts[log.action] = (actionCounts[log.action] || 0) + 1;
      userCounts[log.userName] = (userCounts[log.userName] || 0) + 1;
    });

    return {
      totalLogs: this.logs.length,
      actionCounts,
      userCounts,
      oldestLog: this.logs.length > 0 ? this.logs[0].timestamp : null,
      newestLog: this.logs.length > 0 ? this.logs[this.logs.length - 1].timestamp : null,
    };
  }
}

// Export singleton instance
export const auditLogService = new AuditLogService();

// Load logs on initialization
auditLogService.loadLogs();
