// API Service for interacting with backend
import type { Quote } from '../types';
import { getApiBaseUrl } from '../utils/env';
import { getStoredUserIdentifier } from '../utils/userIdentity';
import { knownNumber, knownUnitCost } from '../utils/quoteProfitability';

const API_BASE_URL = getApiBaseUrl();

export type PrivateQuotePilot = { viewerRole: 'provider'; customerId: string; customerName: string;
  currency: string; maxCatalogSkus: number; maxQuoteLines: number };
export const userProfileAPI = {
  get: () => apiRequest<{ privatePilot: PrivateQuotePilot | { viewerRole: 'buyer' } | null }>('/user/me'),
};

const normalizeQuote = (quote: any): Quote => ({
  ...quote,
  items: quote.items || (quote.lineItems?.map((lineItem: any) => ({
    id: lineItem.id || (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
    productId: lineItem.productId,
    productName: lineItem.name || lineItem.productName || 'Unnamed Item',
    productSku: lineItem.sku || '',
    quantity: Number(lineItem.quantity ?? 0),
    unitPrice: Number(lineItem.unitPrice ?? 0),
    costBasis: knownUnitCost(lineItem.costBasis),
    discount: Number(lineItem.lineDiscountTotal ?? lineItem.discount ?? 0),
    total: Number(lineItem.lineTotal ?? lineItem.total ?? 0),
  }))) || [],
  discount: Number(quote.discount ?? quote.discountTotal ?? 0),
  discountTotal: Number(quote.discountTotal ?? quote.discount ?? 0),
  tax: Number(quote.tax ?? quote.taxTotal ?? 0),
  taxTotal: Number(quote.taxTotal ?? quote.tax ?? 0),
  feesTotal: Number(quote.feesTotal ?? 0),
  subtotal: Number(quote.subtotal ?? 0),
  total: Number(quote.total ?? 0),
  margin: knownNumber(quote.margin),
  marginPercentage: knownNumber(quote.marginPercent ?? quote.marginPercentage),
  discountPercentage: Number(quote.discountPercentage ?? 0),
  itemCount: Number(
    quote.itemCount ??
    (Array.isArray(quote.items)
      ? quote.items.reduce((sum: number, item: any) => sum + Number(item.quantity ?? 0), 0)
      : Array.isArray(quote.lineItems)
        ? quote.lineItems.reduce((sum: number, item: any) => sum + Number(item.quantity ?? 0), 0)
        : 0)
  ),
  createdAt: new Date(quote.createdAt),
  updatedAt: new Date(quote.updatedAt),
  approvedAt: quote.approvedAt ? new Date(quote.approvedAt) : undefined,
  rejectedAt: quote.rejectedAt ? new Date(quote.rejectedAt) : undefined,
  sentAt: quote.sentAt ? new Date(quote.sentAt) : undefined,
  validUntil: quote.validUntil ? new Date(quote.validUntil) : undefined,
  metadata: quote.metadata || undefined,
});

// Helper function to make API requests
async function apiRequest<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<{ success: boolean; data?: T; error?: string; message?: string; count?: number } & Record<string, any>> {
  try {
    const accessToken = localStorage.getItem('accessToken');
    const headers = new Headers(options.headers || {});

    // Block legacy identity header to enforce JWT/cookie auth only.
    headers.delete('x-user-id');
    headers.delete('X-User-Id');

    if (options.body && !headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }

    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }

    const url = `${API_BASE_URL}${endpoint}`;

    const response = await fetch(url, {
      ...options,
      headers,
      credentials: 'include',
      // Increase timeout to 10 seconds to avoid premature timeouts
      signal: AbortSignal.timeout(10000), // 10 second timeout
    });

    if (!response.ok) {
      const errorText = await response.text();
      let message = 'The request could not be completed. Please try again.';
      try {
        const detail = JSON.parse(errorText);
        if (typeof detail.error === 'string') message = detail.error;
        else if (typeof detail.message === 'string') message = detail.message;
      } catch { /* Non-JSON server responses are not customer-facing copy. */ }
      return {
        success: false,
        error: message,
        status: response.status,
      };
    }

    const responseText = await response.text();

    try {
      const data = JSON.parse(responseText);
      return data;
    } catch (parseError) {
      return {
        success: false,
        error: `Invalid JSON response: ${responseText.substring(0, 100)}`,
      };
    }
  } catch (error) {
    // Don't throw - gracefully fallback to local storage
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Network error',
    };
  }
}

// ============= PRODUCTS API =============

export interface Product {
  id: string;
  userId: string;
  sku: string;
  name: string;
  category: string;
  description?: string;
  listPrice: number;
  costPrice: number;
  stock: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  
}

export const productsAPI = {
  // Get all products (with optional server-side search and pagination)
  async getAll(options?: { search?: string; limit?: number; offset?: number }): Promise<{ success: boolean; data?: Product[]; error?: string; total?: number; count?: number }> {
    const params = new URLSearchParams();
    if (options?.search) params.set('search', options.search);
    if (options?.limit !== undefined) params.set('limit', String(options.limit));
    if (options?.offset !== undefined) params.set('offset', String(options.offset));
    const qs = params.toString();
    return apiRequest<Product[]>(qs ? `/products?${qs}` : '/products');
  },

  // Get single product
  async getById(id: string): Promise<{ success: boolean; data?: Product; error?: string }> {
    return apiRequest<Product>(`/products/${id}`);
  },

  // Create product
  async create(product: Omit<Product, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<{ success: boolean; data?: Product; error?: string; message?: string }> {
    return apiRequest<Product>('/products', {
      method: 'POST',
      body: JSON.stringify(product),
    });
  },

  // Update product
  async update(id: string, updates: Partial<Omit<Product, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>): Promise<{ success: boolean; data?: Product; error?: string; message?: string }> {
    return apiRequest<Product>(`/products/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  // Delete product
  async delete(id: string): Promise<{ success: boolean; error?: string; message?: string }> {
    return apiRequest(`/products/${id}`, {
      method: 'DELETE',
    });
  },

  // Bulk delete products
  async bulkDelete(productIds: string[]): Promise<{ success: boolean; error?: string; message?: string; deletedIds?: string[]; failedIds?: string[]; deletedCount?: number }> {
    return apiRequest('/products/bulk-delete', {
      method: 'POST',
      body: JSON.stringify({ productIds }),
    });
  },

  // Bulk create products
  async bulkCreate(products: Omit<Product, 'id' | 'userId' | 'createdAt' | 'updatedAt'>[]): Promise<{ success: boolean; data?: Product[]; error?: string; message?: string; count?: number }> {
    return apiRequest<Product[]>('/products/bulk', {
      method: 'POST',
      body: JSON.stringify({ products }),
    });
  },
};

// ============= BUSINESS RULES API =============

export interface BusinessRule {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: string;
  inputs: string[];
  outputs: string[];
  logic: string;
  enabled: boolean;
  priority: number;
  createdAt: string;
  updatedAt: string;
}

export const rulesAPI = {
  // Get all rules
  async getAll(): Promise<{ success: boolean; data?: BusinessRule[]; error?: string }> {
    return apiRequest<BusinessRule[]>('/rules');
  },

  // Get single rule
  async getById(id: string): Promise<{ success: boolean; data?: BusinessRule; error?: string }> {
    return apiRequest<BusinessRule>(`/rules/${id}`);
  },

  // Create rule
  async create(rule: Omit<BusinessRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<{ success: boolean; data?: BusinessRule; error?: string; message?: string }> {
    return apiRequest<BusinessRule>('/rules', {
      method: 'POST',
      body: JSON.stringify(rule),
    });
  },

  // Update rule
  async update(id: string, updates: Partial<Omit<BusinessRule, 'id' | 'userId' | 'createdAt' | 'updatedAt'>>): Promise<{ success: boolean; data?: BusinessRule; error?: string; message?: string }> {
    return apiRequest<BusinessRule>(`/rules/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates),
    });
  },

  // Delete rule
  async delete(id: string): Promise<{ success: boolean; error?: string; message?: string }> {
    return apiRequest(`/rules/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============= QUOTES API =============

export const quotesAPI = {
  // Get all quotes
  async getAll(): Promise<{ success: boolean; data?: Quote[]; error?: string }> {
    const result = await apiRequest<any>('/quotes');
    
    // The backend returns the response directly as {success: true, quotes: [...]}
    // Not wrapped in a data property
    if (result.success) {
      // Check if quotes property exists directly in result
      if (result.quotes && Array.isArray(result.quotes)) {
        const mappedQuotes = result.quotes.map((quote: any) => normalizeQuote({
          version: 1,
          isEditable: true,
          syncStatus: 'pending',
          ...quote,
        }));
        
        return { success: true, data: mappedQuotes };
      } 
      // If result itself is an array (fallback)
      else if (Array.isArray(result)) {
        return { success: true, data: result };
      } 
      // If quotes are nested in result.data (another fallback)
      else if (result.data && Array.isArray(result.data.quotes)) {
        return { success: true, data: result.data.quotes };
      } 
      else {
        return { success: false, error: 'Unexpected response structure' };
      }
    }
    
    return { success: false, error: result.error || 'Unknown error' };
  },

  // Get single quote
  async getById(id: string): Promise<{ success: boolean; data?: Quote; error?: string }> {
    const result = await apiRequest<{ quote: Quote }>(`/quotes/${id}`, { cache: 'no-store' });
    if (result.success && result.quote) {
      return { success: true, data: normalizeQuote(result.quote) };
    }
    if (result.success && result.data && 'quote' in result.data) {
      return { success: true, data: normalizeQuote(result.data.quote) };
    }
    return { success: false, error: result.error };
  },

  // Create quote
  async create(quote: Omit<Quote, 'id' | 'createdAt' | 'updatedAt'>): Promise<{ success: boolean; data?: Quote; error?: string; message?: string }> {
    // Transform frontend format to backend format
    const backendQuote = {
      ...quote,
      // Map items to lineItems for backend compatibility
      lineItems: (quote.items || []).map(item => ({
        productId: item.productId,
        name: item.productName || 'Unknown Product',
        sku: item.productSku || '',
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        costBasis: knownUnitCost(item.costBasis),
        lineDiscountTotal: item.discount || 0,
        lineTaxTotal: 0,
        lineTotal: item.total,
        configuration: null,
      })),
      items: undefined,
      // Usar el discountTotal combinado si existe, si no, fallback a quote.discount
      discountTotal: typeof quote.discountTotal === 'number' ? quote.discountTotal : quote.discount,
      // The server calculates profitability from the persisted unit-cost snapshots.
      marginPercent: undefined,
      taxTotal: quote.tax,
      feesTotal: 0,
    };

    const result = await apiRequest<{ quote: Quote }>('/quotes', {
      method: 'POST',
      body: JSON.stringify(backendQuote),
    });
    
    if (result.success && result.quote) {
      // Backend returns { success: true, quote: {...} } directly
      return { success: true, data: normalizeQuote(result.quote), message: result.message };
    }
    return { success: false, error: result.error || 'Invalid response structure' };
  },

  // Update quote status
  async updateStatus(id: string, status: string, reason?: string): Promise<{ success: boolean; data?: Quote; error?: string; message?: string }> {
    const result = await apiRequest<{ quote: Quote }>(`/quotes/${id}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status, reason }),
    });
    if (result.success && result.data && 'quote' in result.data) {
      // Backend returns { quote: {...} } directly in result.data
      return { success: true, data: result.data.quote, message: result.message };
    }
    return { success: false, error: result.error };
  },

  // Delete quote
  async delete(id: string): Promise<{ success: boolean; error?: string; message?: string }> {
    return apiRequest(`/quotes/${id}`, {
      method: 'DELETE',
    });
  },
};

// ============= EMAIL LABELS API (Future implementation) =============
// These would be implemented similarly once backend routes are created

export interface EmailLabel {
  id: string;
  userId: string;
  name: string;
  color: string;
  rules: string;
  voiceInstructions?: string;
  createdAt: string;
  updatedAt: string;
}

export interface EmailAccount {
  id: string;
  userId: string;
  email: string;
  provider: 'gmail' | 'outlook';
  status: 'connected' | 'disconnected' | 'error';
  connectedAt?: string;
}

// For now, these use local storage until backend routes are implemented
export const emailAPI = {
  async getLabels(): Promise<{ success: boolean; data?: EmailLabel[] }> {
    const labels = JSON.parse(localStorage.getItem('emailLabels') || '[]');
    return { success: true, data: labels };
  },

  async createLabel(label: Omit<EmailLabel, 'id' | 'userId' | 'createdAt' | 'updatedAt'>): Promise<{ success: boolean; data?: EmailLabel }> {
    const labels = JSON.parse(localStorage.getItem('emailLabels') || '[]');
    const userId = getStoredUserIdentifier() || '';
    const newLabel: EmailLabel = {
      ...label,
      id: `label_${Date.now()}`,
      userId,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    labels.push(newLabel);
    localStorage.setItem('emailLabels', JSON.stringify(labels));
    return { success: true, data: newLabel };
  },

  async updateLabel(id: string, updates: Partial<EmailLabel>): Promise<{ success: boolean; data?: EmailLabel }> {
    const labels = JSON.parse(localStorage.getItem('emailLabels') || '[]');
    const index = labels.findIndex((l: EmailLabel) => l.id === id);
    if (index === -1) return { success: false };
    labels[index] = { ...labels[index], ...updates, updatedAt: new Date().toISOString() };
    localStorage.setItem('emailLabels', JSON.stringify(labels));
    return { success: true, data: labels[index] };
  },

  async deleteLabel(id: string): Promise<{ success: boolean }> {
    const labels = JSON.parse(localStorage.getItem('emailLabels') || '[]');
    const filtered = labels.filter((l: EmailLabel) => l.id !== id);
    localStorage.setItem('emailLabels', JSON.stringify(filtered));
    return { success: true };
  },

  async getAccounts(): Promise<{ success: boolean; data?: EmailAccount[] }> {
    const accounts = JSON.parse(localStorage.getItem('emailAccounts') || '[]');
    return { success: true, data: accounts };
  },

  async createAccount(account: Omit<EmailAccount, 'id' | 'userId'>): Promise<{ success: boolean; data?: EmailAccount }> {
    const accounts = JSON.parse(localStorage.getItem('emailAccounts') || '[]');
    const userId = getStoredUserIdentifier() || '';
    const newAccount: EmailAccount = {
      ...account,
      id: `account_${Date.now()}`,
      userId,
    };
    accounts.push(newAccount);
    localStorage.setItem('emailAccounts', JSON.stringify(accounts));
    return { success: true, data: newAccount };
  },

  async deleteAccount(id: string): Promise<{ success: boolean }> {
    const accounts = JSON.parse(localStorage.getItem('emailAccounts') || '[]');
    const filtered = accounts.filter((a: EmailAccount) => a.id !== id);
    localStorage.setItem('emailAccounts', JSON.stringify(filtered));
    return { success: true };
  },
};
