/**
 * Fetch available Salesforce objects (real implementation placeholder)
 */

import type { Quote, ERPIntegration, CRMIntegration, IntegrationSync } from '../types';
import { getApiBaseUrl } from '../utils/env';

const API_BASE_URL = getApiBaseUrl();

interface IntegrationConfig {
  erp?: ERPIntegration;
  crm?: CRMIntegration;
}

interface SyncResult {
  success: boolean;
  recordsProcessed: number;
  errors: string[];
  syncId: string;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  price: number;
  cost?: number;
  description?: string;
  category?: string;
}

interface Customer {
  id: string;
  name: string;
  email?: string;
  tier?: 'standard' | 'distributor' | 'enterprise' | 'vip';
  contactInfo?: {
    phone?: string;
    address?: string;
    city?: string;
    state?: string;
    zip?: string;
  };
}

type MySQLPayload = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
};

type PostgreSQLPayload = {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl?: boolean;
};

type MongoDBPayload = {
  host: string;
  port: number;
  user?: string;
  password?: string;
  database: string;
};

type MySQLSchemaPayload = MySQLPayload & {
  table: string;
};

type PostgreSQLSchemaPayload = PostgreSQLPayload & {
  table: string;
};

type MongoDBSchemaPayload = MongoDBPayload & {
  collection: string;
};

type MySQLPreviewPayload = MySQLPayload & {
  table: string;
  limit?: number;
};

type PostgreSQLPreviewPayload = PostgreSQLPayload & {
  table: string;
  limit?: number;
};

type MongoDBPreviewPayload = MongoDBPayload & {
  collection: string;
  limit?: number;
};

type BasicApiResponse = {
  ok: boolean;
  error?: string;
  [key: string]: any;
};

class IntegrationService {
  private config: IntegrationConfig = {};
  private syncHistory: Map<string, IntegrationSync> = new Map();
  private readonly CONFIG_KEY = 'docuscout_integration_config';
  private readonly SYNC_HISTORY_KEY = 'docuscout_sync_history';

  constructor() {
    this.loadConfig();
    this.loadSyncHistory();
  }

  // ===== Storage Management =====

  private loadConfig(): void {
    const stored = localStorage.getItem(this.CONFIG_KEY);
    if (stored) {
      this.config = JSON.parse(stored);
    }
  }

  private saveConfig(): void {
    localStorage.setItem(this.CONFIG_KEY, JSON.stringify(this.config));
  }

  private loadSyncHistory(): void {
    const stored = localStorage.getItem(this.SYNC_HISTORY_KEY);
    if (stored) {
      const data = JSON.parse(stored);
      this.syncHistory = new Map(
        data.map((sync: IntegrationSync) => [
          sync.id,
          {
            ...sync,
            startedAt: new Date(sync.startedAt),
            completedAt: sync.completedAt ? new Date(sync.completedAt) : undefined,
          },
        ])
      );
    }
  }

  private saveSyncHistory(): void {
    const data = Array.from(this.syncHistory.values());
    localStorage.setItem(this.SYNC_HISTORY_KEY, JSON.stringify(data));
  }

  // ===== Shared HTTP helper =====

 // ===== Shared HTTP helper =====

private async postJson<TResponse = BasicApiResponse>(
  endpoint: string,
  payload: any
): Promise<TResponse> {
  const accessToken = localStorage.getItem('accessToken');
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  const res = await fetch(`${API_BASE_URL}${endpoint}`, {
    method: 'POST',
    credentials: 'include',
    headers,
    body: JSON.stringify(payload),
  });

  let data: any = null;
  try {
    data = await res.json();
  } catch {
    return {
      ok: false,
      error: `Invalid JSON response from ${endpoint}`,
    } as TResponse;
  }

  if (!res.ok && data?.ok === undefined) {
    return {
      ok: false,
      error: data?.error || `Request failed with status ${res.status}`,
      ...data,
    } as TResponse;
  }

  return data as TResponse;
}

  // ===== Configuration Management =====

  configureERP(config: ERPIntegration): void {
    this.config.erp = config;
    this.saveConfig();
  }

  configureCRM(config: CRMIntegration): void {
    this.config.crm = config;
    this.saveConfig();
  }

  getConfig(): IntegrationConfig {
    return { ...this.config };
  }

  // ===== ERP / CRM Connectivity =====

  async testERPConnection(): Promise<{ success: boolean; message: string }> {
    if (!this.config.erp || !this.config.erp.enabled) {
      return { success: false, message: 'ERP integration not configured' };
    }

    try {
      await this.simulateAPICall(500);
      return {
        success: true,
        message: `Connected to ${this.config.erp.type} successfully`,
      };
    } catch (error: any) {
      return { success: false, message: error.message || 'Connection failed' };
    }
  }

  async testCRMConnection(): Promise<{ success: boolean; message: string }> {
    if (!this.config.crm || !this.config.crm.enabled) {
      return { success: false, message: 'CRM integration not configured' };
    }

    try {
      await this.simulateAPICall(500);
      return {
        success: true,
        message: `Connected to ${this.config.crm.type} successfully`,
      };
    } catch (error: any) {
      return { success: false, message: error.message || 'Connection failed' };
    }
  }

  // ===== Database Integration APIs =====

  async testMySQLConnection(
    payload: MySQLPayload
  ): Promise<{ ok: boolean; tables?: string[]; error?: string }> {
    return this.postJson('/integrations/mysql/test', payload);
  }

  async testPostgreSQLConnection(
    payload: PostgreSQLPayload
  ): Promise<{ ok: boolean; tables?: string[]; error?: string }> {
    return this.postJson('/integrations/postgres/test', payload);
  }

  async testMongoDBConnection(
    payload: MongoDBPayload
  ): Promise<{ ok: boolean; collections?: string[]; error?: string }> {
    return this.postJson('/integrations/mongodb/test', payload);
  }

  async getMySQLSchema(
    payload: MySQLSchemaPayload
  ): Promise<{ ok: boolean; table?: string; columns?: Array<{ name: string; type?: string }> | string[]; error?: string }> {
    return this.postJson('/integrations/mysql/schema', payload);
  }

  async getPostgreSQLSchema(
    payload: PostgreSQLSchemaPayload
  ): Promise<{ ok: boolean; table?: string; columns?: Array<{ name: string; type?: string }> | string[]; error?: string }> {
    return this.postJson('/integrations/postgres/schema', payload);
  }

  async getMongoDBSchema(
    payload: MongoDBSchemaPayload
  ): Promise<{ ok: boolean; collection?: string; columns?: Array<{ name: string; type?: string }> | string[]; error?: string }> {
    return this.postJson('/integrations/mongodb/schema', payload);
  }

  async previewMySQLTable(
    payload: MySQLPreviewPayload
  ): Promise<{ ok: boolean; rows?: any[]; error?: string }> {
    return this.postJson('/integrations/mysql/preview', payload);
  }

  async previewPostgreSQLTable(
    payload: PostgreSQLPreviewPayload
  ): Promise<{ ok: boolean; rows?: any[]; error?: string }> {
    return this.postJson('/integrations/postgres/preview', payload);
  }

  async previewMongoCollection(
    payload: MongoDBPreviewPayload
  ): Promise<{ ok: boolean; rows?: any[]; error?: string }> {
    return this.postJson('/integrations/mongodb/preview', payload);
  }

  // ===== Product Sync (ERP) =====

  async syncProductsFromERP(): Promise<SyncResult> {
    if (!this.config.erp || !this.config.erp.enabled || !this.config.erp.syncEnabled) {
      return {
        success: false,
        recordsProcessed: 0,
        errors: ['ERP sync not enabled'],
        syncId: '',
      };
    }

    const syncRecord = this.createSyncRecord('erp', 'pull', 'products');

    try {
      await this.simulateAPICall(1000);
      const products = this.getMockProducts();

      localStorage.setItem('docuscout_products', JSON.stringify(products));

      syncRecord.status = 'completed';
      syncRecord.recordsProcessed = products.length;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: true,
        recordsProcessed: products.length,
        errors: [],
        syncId: syncRecord.id,
      };
    } catch (error: any) {
      syncRecord.status = 'failed';
      syncRecord.error = error.message;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: false,
        recordsProcessed: 0,
        errors: [error.message],
        syncId: syncRecord.id,
      };
    }
  }

  getProducts(): Product[] {
    const stored = localStorage.getItem('docuscout_products');
    if (stored) {
      return JSON.parse(stored);
    }
    return this.getMockProducts();
  }

  searchProducts(query: string): Product[] {
    const products = this.getProducts();
    const lowerQuery = query.toLowerCase();

    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(lowerQuery) ||
        p.sku.toLowerCase().includes(lowerQuery) ||
        p.description?.toLowerCase().includes(lowerQuery)
    );
  }

  // ===== Customer Sync (CRM) =====

  async syncCustomersFromCRM(): Promise<SyncResult> {
    if (!this.config.crm || !this.config.crm.enabled || !this.config.crm.syncEnabled) {
      return {
        success: false,
        recordsProcessed: 0,
        errors: ['CRM sync not enabled'],
        syncId: '',
      };
    }

    const syncRecord = this.createSyncRecord('crm', 'pull', 'customers');

    try {
      await this.simulateAPICall(1000);

      const customers = this.getMockCustomers();
      localStorage.setItem('docuscout_customers', JSON.stringify(customers));

      syncRecord.status = 'completed';
      syncRecord.recordsProcessed = customers.length;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: true,
        recordsProcessed: customers.length,
        errors: [],
        syncId: syncRecord.id,
      };
    } catch (error: any) {
      syncRecord.status = 'failed';
      syncRecord.error = error.message;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: false,
        recordsProcessed: 0,
        errors: [error.message],
        syncId: syncRecord.id,
      };
    }
  }

  getCustomers(): Customer[] {
    const stored = localStorage.getItem('docuscout_customers');
    if (stored) {
      return JSON.parse(stored);
    }
    return this.getMockCustomers();
  }

  searchCustomers(query: string): Customer[] {
    const customers = this.getCustomers();
    const lowerQuery = query.toLowerCase();

    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(lowerQuery) ||
        c.email?.toLowerCase().includes(lowerQuery)
    );
  }

  // ===== Quote Sync =====

  async pushQuoteToCRM(_quote: Quote): Promise<SyncResult> {
    if (!this.config.crm || !this.config.crm.enabled || !this.config.crm.syncEnabled) {
      return {
        success: false,
        recordsProcessed: 0,
        errors: ['CRM sync not enabled'],
        syncId: '',
      };
    }

    const syncRecord = this.createSyncRecord('crm', 'push', 'quotes');

    try {
      await this.simulateAPICall(800);

      syncRecord.status = 'completed';
      syncRecord.recordsProcessed = 1;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: true,
        recordsProcessed: 1,
        errors: [],
        syncId: syncRecord.id,
      };
    } catch (error: any) {
      syncRecord.status = 'failed';
      syncRecord.error = error.message;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: false,
        recordsProcessed: 0,
        errors: [error.message],
        syncId: syncRecord.id,
      };
    }
  }

  async pushQuoteToERP(_quote: Quote): Promise<SyncResult> {
    if (!this.config.erp || !this.config.erp.enabled || !this.config.erp.syncEnabled) {
      return {
        success: false,
        recordsProcessed: 0,
        errors: ['ERP sync not enabled'],
        syncId: '',
      };
    }

    const syncRecord = this.createSyncRecord('erp', 'push', 'orders');

    try {
      await this.simulateAPICall(1200);

      syncRecord.status = 'completed';
      syncRecord.recordsProcessed = 1;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: true,
        recordsProcessed: 1,
        errors: [],
        syncId: syncRecord.id,
      };
    } catch (error: any) {
      syncRecord.status = 'failed';
      syncRecord.error = error.message;
      syncRecord.completedAt = new Date();

      this.syncHistory.set(syncRecord.id, syncRecord);
      this.saveSyncHistory();

      return {
        success: false,
        recordsProcessed: 0,
        errors: [error.message],
        syncId: syncRecord.id,
      };
    }
  }

  // ===== Sync History =====

  getSyncHistory(limit?: number): IntegrationSync[] {
    const history = Array.from(this.syncHistory.values()).sort(
      (a, b) => b.startedAt.getTime() - a.startedAt.getTime()
    );

    return limit ? history.slice(0, limit) : history;
  }

  getSync(syncId: string): IntegrationSync | undefined {
    return this.syncHistory.get(syncId);
  }

  clearSyncHistory(): void {
    this.syncHistory.clear();
    this.saveSyncHistory();
  }

  // ===== Utilities =====

  private createSyncRecord(
    type: 'erp' | 'crm',
    direction: 'pull' | 'push' | 'bidirectional',
    entity: 'products' | 'customers' | 'quotes' | 'orders'
  ): IntegrationSync {
    return {
      id: `sync_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
      type,
      direction,
      entity,
      status: 'in_progress',
      recordsProcessed: 0,
      startedAt: new Date(),
    };
  }

  private async simulateAPICall(delay: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, delay));
  }

  // ===== Mock Data =====

  private getMockProducts(): Product[] {
    return [];
  }

  private getMockCustomers(): Customer[] {
    return [];
  }

  // ===== Salesforce Integration =====

  async connectSalesforce(credentials: {
    clientId: string;
    clientSecret: string;
    instanceUrl: string;
    username: string;
    password: string;
    securityToken?: string;
  }): Promise<{ success: boolean; accessToken?: string }> {
    try {
      const response = await fetch(`${API_BASE_URL}/integrations/salesforce/oauth`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clientId: credentials.clientId,
          clientSecret: credentials.clientSecret,
          instanceUrl: credentials.instanceUrl,
          username: credentials.username,
          password: credentials.password,
          securityToken: credentials.securityToken || '',
        }),
      });

      if (!response.ok) {
        return { success: false };
      }

      const data = await response.json();

      if (data && data.accessToken) {
        this.configureCRM({
          type: 'salesforce',
          enabled: true,
          endpoint: credentials.instanceUrl,
          apiKey: data.accessToken,
          syncEnabled: true,
        });

        return { success: true, accessToken: data.accessToken };
      }

      return { success: false };
    } catch {
      return { success: false };
    }
  }

  // ===== HubSpot Integration =====

  async connectHubSpot(apiKey: string): Promise<boolean> {
    try {
      await this.simulateAPICall(800);

      this.configureCRM({
        type: 'hubspot',
        enabled: true,
        endpoint: 'https://api.hubapi.com',
        apiKey,
        syncEnabled: true,
      });

      return true;
    } catch {
      return false;
    }
  }

  async listSalesforceObjects(
    accessToken: string,
    instanceUrl: string
  ): Promise<string[]> {
    try {
      const response = await fetch(`${API_BASE_URL}/integrations/salesforce/objects`, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'x-salesforce-access-token': accessToken,
          'x-salesforce-instance-url': instanceUrl,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch Salesforce objects');
      }

      const data = await response.json();
      return Array.isArray(data.objects) ? data.objects : [];
    } catch (err) {
      let msg = 'Unknown error';
      if (err instanceof Error) {
        msg = err.message;
      } else if (typeof err === 'string') {
        msg = err;
      }
      throw new Error('Error fetching Salesforce objects: ' + msg);
    }
  }

  // ===== NetSuite Integration =====

  async connectNetSuite(credentials: {
    accountId: string;
    consumerKey: string;
    consumerSecret: string;
  }): Promise<boolean> {
    try {
      await this.simulateAPICall(1200);

      this.configureERP({
        type: 'netsuite',
        enabled: true,
        endpoint: `https://${credentials.accountId}.suitetalk.api.netsuite.com`,
        apiKey: credentials.consumerKey,
        syncEnabled: true,
      });

      return true;
    } catch {
      return false;
    }
  }

  // ===== SAP Integration =====

  async connectSAP(credentials: {
    serverUrl: string;
    username: string;
    password: string;
  }): Promise<boolean> {
    try {
      await this.simulateAPICall(1500);

      this.configureERP({
        type: 'sap',
        enabled: true,
        endpoint: credentials.serverUrl,
        apiKey: btoa(`${credentials.username}:${credentials.password}`),
        syncEnabled: true,
      });

      return true;
    } catch {
      return false;
    }
  }
}

export const integrationService = new IntegrationService();