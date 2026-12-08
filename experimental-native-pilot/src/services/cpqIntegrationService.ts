import type { Quote, CPQSyncDetails } from '../types';
import { auditLogService } from './auditLogService';

export type CPQSystem = 'salesforce' | 'sap' | 'netsuite' | 'dynamics';

interface CPQConfig {
  endpoint: string;
  apiKey: string;
  enabled: boolean;
  autoSync: boolean;
}

interface SyncResult {
  success: boolean;
  externalId?: string;
  externalUrl?: string;
  error?: string;
}

/**
 * CPQ Integration Service
 * Handles synchronization with external CPQ systems:
 * - Salesforce CPQ
 * - SAP CPQ
 * - NetSuite CPQ
 * - Microsoft Dynamics 365
 */
class CPQIntegrationService {
  private configs: Record<CPQSystem, CPQConfig | null> = {
    salesforce: null,
    sap: null,
    netsuite: null,
    dynamics: null,
  };

  /**
   * Initialize CPQ system configuration
   */
  configureCPQSystem(system: CPQSystem, config: CPQConfig): void {
    this.configs[system] = config;
    this.saveConfigs();
  }

  /**
   * Get configuration for a CPQ system
   */
  getConfig(system: CPQSystem): CPQConfig | null {
    return this.configs[system];
  }

  /**
   * Check if a CPQ system is configured and enabled
   */
  isEnabled(system: CPQSystem): boolean {
    const config = this.configs[system];
    return config !== null && config.enabled;
  }

  /**
   * Sync a quote to Salesforce CPQ
   */
  async syncToSalesforce(quote: Quote): Promise<SyncResult> {
    const config = this.configs.salesforce;
    if (!config || !config.enabled) {
      return { success: false, error: 'Salesforce CPQ not configured or disabled' };
    }

    try {
      // In a real implementation, this would call Salesforce API
      // For now, we simulate the sync
      console.log('Syncing to Salesforce CPQ:', quote.quoteNumber);

      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Simulate successful sync
      const externalId = `SF-${Date.now()}`;
      const externalUrl = `https://salesforce.com/quotes/${externalId}`;

      // Log the sync
      auditLogService.logQuoteSynced(quote, 'salesforce', externalId);

      return {
        success: true,
        externalId,
        externalUrl,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Sync a quote to SAP CPQ
   */
  async syncToSAP(quote: Quote): Promise<SyncResult> {
    const config = this.configs.sap;
    if (!config || !config.enabled) {
      return { success: false, error: 'SAP CPQ not configured or disabled' };
    }

    try {
      console.log('Syncing to SAP CPQ:', quote.quoteNumber);

      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 1200));

      // Simulate successful sync
      const externalId = `SAP-${Date.now()}`;
      const externalUrl = `https://sap.com/cpq/quotes/${externalId}`;

      // Log the sync
      auditLogService.logQuoteSynced(quote, 'sap', externalId);

      return {
        success: true,
        externalId,
        externalUrl,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Sync a quote to NetSuite CPQ
   */
  async syncToNetSuite(quote: Quote): Promise<SyncResult> {
    const config = this.configs.netsuite;
    if (!config || !config.enabled) {
      return { success: false, error: 'NetSuite CPQ not configured or disabled' };
    }

    try {
      console.log('Syncing to NetSuite CPQ:', quote.quoteNumber);

      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 1100));

      // Simulate successful sync
      const externalId = `NS-${Date.now()}`;
      const externalUrl = `https://netsuite.com/cpq/quotes/${externalId}`;

      // Log the sync
      auditLogService.logQuoteSynced(quote, 'netsuite', externalId);

      return {
        success: true,
        externalId,
        externalUrl,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Sync a quote to Microsoft Dynamics 365
   */
  async syncToDynamics(quote: Quote): Promise<SyncResult> {
    const config = this.configs.dynamics;
    if (!config || !config.enabled) {
      return { success: false, error: 'Dynamics 365 not configured or disabled' };
    }

    try {
      console.log('Syncing to Dynamics 365:', quote.quoteNumber);

      // Simulate API call delay
      await new Promise(resolve => setTimeout(resolve, 1000));

      // Simulate successful sync
      const externalId = `DYN-${Date.now()}`;
      const externalUrl = `https://dynamics.microsoft.com/quotes/${externalId}`;

      // Log the sync
      auditLogService.logQuoteSynced(quote, 'dynamics', externalId);

      return {
        success: true,
        externalId,
        externalUrl,
      };
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error';
      return {
        success: false,
        error: errorMessage,
      };
    }
  }

  /**
   * Sync a quote to specific CPQ system
   */
  async syncQuote(quote: Quote, system: CPQSystem): Promise<CPQSyncDetails> {
    let result: SyncResult;

    switch (system) {
      case 'salesforce':
        result = await this.syncToSalesforce(quote);
        break;
      case 'sap':
        result = await this.syncToSAP(quote);
        break;
      case 'netsuite':
        result = await this.syncToNetSuite(quote);
        break;
      case 'dynamics':
        result = await this.syncToDynamics(quote);
        break;
      default:
        result = { success: false, error: 'Unknown CPQ system' };
    }

    const syncDetails: CPQSyncDetails = {
      status: result.success ? 'synced' : 'failed',
      lastSyncAt: new Date(),
      lastSyncBy: localStorage.getItem('userEmail') || 'system@docuscout.com',
      externalId: result.externalId,
      externalUrl: result.externalUrl,
      error: result.error,
      retryCount: 0,
    };

    return syncDetails;
  }

  /**
   * Sync a quote to all enabled CPQ systems
   */
  async syncToAllSystems(quote: Quote): Promise<{
    salesforce?: CPQSyncDetails;
    sap?: CPQSyncDetails;
    netsuite?: CPQSyncDetails;
    dynamics?: CPQSyncDetails;
  }> {
    const results: any = {};

    // Sync to each enabled system in parallel
    const syncPromises: Promise<void>[] = [];

    for (const system of ['salesforce', 'sap', 'netsuite', 'dynamics'] as CPQSystem[]) {
      if (this.isEnabled(system)) {
        syncPromises.push(
          this.syncQuote(quote, system).then(details => {
            results[system] = details;
          })
        );
      }
    }

    await Promise.all(syncPromises);

    return results;
  }

  /**
   * Retry failed sync
   */
  async retrySync(quote: Quote, system: CPQSystem, previousDetails: CPQSyncDetails): Promise<CPQSyncDetails> {
    const newDetails = await this.syncQuote(quote, system);

    // Increment retry count
    newDetails.retryCount = (previousDetails.retryCount || 0) + 1;

    // If still failing after 3 retries, set next retry time to 1 hour from now
    if (!newDetails.error && newDetails.retryCount >= 3) {
      const nextRetry = new Date();
      nextRetry.setHours(nextRetry.getHours() + 1);
      newDetails.nextRetryAt = nextRetry;
    }

    return newDetails;
  }

  /**
   * Get sync status summary for a quote
   */
  getSyncStatusSummary(quote: Quote): {
    totalSystems: number;
    syncedCount: number;
    failedCount: number;
    pendingCount: number;
    systems: Record<CPQSystem, string>;
  } {
    const systems: Record<CPQSystem, string> = {
      salesforce: quote.salesforceSyncStatus?.status || 'not_synced',
      sap: quote.sapSyncStatus?.status || 'not_synced',
      netsuite: quote.netsuiteSyncStatus?.status || 'not_synced',
      dynamics: quote.dynamicsSyncStatus?.status || 'not_synced',
    };

    const statusCounts = Object.values(systems).reduce((acc, status) => {
      acc[status] = (acc[status] || 0) + 1;
      return acc;
    }, {} as Record<string, number>);

    return {
      totalSystems: Object.keys(this.configs).filter(key => this.configs[key as CPQSystem]?.enabled).length,
      syncedCount: statusCounts['synced'] || 0,
      failedCount: statusCounts['failed'] || 0,
      pendingCount: statusCounts['pending'] || 0,
      systems,
    };
  }

  /**
   * Load configurations from localStorage
   */
  loadConfigs(): void {
    try {
      const stored = localStorage.getItem('cpq_configs');
      if (stored) {
        this.configs = JSON.parse(stored);
      }
    } catch (error) {
      console.error('Failed to load CPQ configs:', error);
    }
  }

  /**
   * Save configurations to localStorage
   */
  private saveConfigs(): void {
    try {
      localStorage.setItem('cpq_configs', JSON.stringify(this.configs));
    } catch (error) {
      console.error('Failed to save CPQ configs:', error);
    }
  }

  /**
   * Test connection to a CPQ system
   */
  async testConnection(system: CPQSystem): Promise<{ success: boolean; error?: string }> {
    const config = this.configs[system];
    if (!config) {
      return { success: false, error: 'System not configured' };
    }

    try {
      // Simulate connection test
      await new Promise(resolve => setTimeout(resolve, 500));

      // In real implementation, this would test the actual API connection
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Connection test failed',
      };
    }
  }

  /**
   * Get available CPQ systems
   */
  getAvailableSystems(): { system: CPQSystem; name: string; enabled: boolean }[] {
    return [
      { system: 'salesforce', name: 'Salesforce CPQ', enabled: this.isEnabled('salesforce') },
      { system: 'sap', name: 'SAP CPQ', enabled: this.isEnabled('sap') },
      { system: 'netsuite', name: 'NetSuite CPQ', enabled: this.isEnabled('netsuite') },
      { system: 'dynamics', name: 'Microsoft Dynamics 365', enabled: this.isEnabled('dynamics') },
    ];
  }
}

// Export singleton instance
export const cpqIntegrationService = new CPQIntegrationService();

// Load configs on initialization
cpqIntegrationService.loadConfigs();
