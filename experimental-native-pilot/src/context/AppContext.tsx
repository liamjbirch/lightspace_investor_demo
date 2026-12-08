import { useState, useEffect, type ReactNode } from 'react';
import type {
  Quote,
  Product,
  SystemConfiguration,
  User,
  AuditLog,
} from '../types';
import { emailService, type EmailThread } from '../services/emailService';
import { calendarService, type CalendarEvent } from '../services/calendarService';
import { auditLogService } from '../services/auditLogService';
import { cpqIntegrationService } from '../services/cpqIntegrationService';
import { productsAPI, quotesAPI } from '../services/apiService';
import { AppContext } from './useApp';
import { useAuth } from './AuthContext';



const defaultConfiguration: SystemConfiguration = {
  businessRules: {
    discountRules: [
      {
        id: '1',
        name: 'Distributor Discount',
        description: 'Standard discount for distributor tier customers',
        type: 'percentage',
        value: 15,
        conditions: [
          { field: 'customerTier', operator: 'equals', value: 'distributor' }
        ],
        priority: 1,
        active: true,
        stackable: false,
      },
      {
        id: '2',
        name: 'Volume Discount',
        description: 'Discount for orders over 100 units',
        type: 'percentage',
        value: 10,
        conditions: [
          { field: 'quantity', operator: 'greaterThan', value: 100 }
        ],
        priority: 2,
        active: true,
        stackable: true,
      },
    ],
    pricingRules: [
      {
        id: '1',
        name: 'Standard Markup',
        type: 'margin',
        value: 30,
        applicableTo: ['all'],
        minimumMargin: 20,
        active: true,
      }
    ],
    approvalRules: [
      {
        id: '1',
        name: 'Large Discount Approval',
        condition: 'discountPercentage',
        threshold: 20,
        approvers: ['manager@company.com'],
        required: true,
        active: true,
      },
      {
        id: '2',
        name: 'Large Quote Approval',
        condition: 'total',
        threshold: 50000,
        approvers: ['finance@company.com'],
        required: true,
        active: true,
      }
    ],
  },
  productCatalog: [],
  productCategories: [
    { id: '1', name: 'Widgets', description: 'Physical products' },
    { id: '2', name: 'Services', description: 'Service packages' },
    { id: '3', name: 'Software', description: 'Software licenses' },
  ],
  aiInstructions: {
    systemPrompt: 'You are DocuScout AI, an intelligent quoting assistant. Help sales teams create accurate, compliant quotes efficiently.',
    quoteGenerationInstructions: 'Generate quotes based on customer tier, apply appropriate discounts, ensure margin requirements are met, and flag quotes that need approval.',
    discountGuidelines: 'Never exceed maximum discount thresholds. Always apply distributor discounts to distributor-tier customers. Volume discounts can stack with tier discounts if both rules are stackable.',
    complianceRules: 'All quotes must maintain minimum margin requirements. Quotes over $50,000 require finance approval. Discounts over 20% require manager approval.',
    customInstructions: 'Be professional and accurate. Always show your reasoning. Provide multiple quote options when appropriate.',
  },
  integrations: {},
};

// Get user info from localStorage or use defaults
const getUserFromStorage = () => {
  const storedName = localStorage.getItem('userName') || 'Sales Rep';
  const storedEmail = localStorage.getItem('userEmail') || 'sales@company.com';
  const storedUserId = localStorage.getItem('userId');
  
  return {
    id: storedUserId || '550e8400-e29b-41d4-a716-446655440000', // Keep UUID fallback for compatibility
    name: storedName,
    email: storedEmail,
    role: 'sales' as const,
    permissions: ['create_quote', 'view_quotes', 'edit_draft'] as string[],
  };
};

const defaultUser: User = getUserFromStorage();

// Re-export useApp for convenience
export { useApp } from './useApp';

export function AppProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  
  
  // Test console log
  

  // Initialize quotes as empty array - will load from database
  const [quotes, setQuotes] = useState<Quote[]>([]);

  const [configuration, setConfiguration] = useState<SystemConfiguration>(defaultConfiguration);

  // Products come ONLY from database API - no local fallback
  const [products, setProducts] = useState<Product[]>([]);

  // Load products from database on mount
  useEffect(() => {
    if (!isAuthenticated) {
      setProducts([]);
      return;
    }

    const loadProducts = async () => {
      console.log('🔍 Loading products from API...');
      const result = await productsAPI.getAll();
      console.log('📦 API result:', result);
      if (result.success && result.data && result.data.length > 0) {
        console.log('✅ Products received:', result.data.length);
        // Convert database products to AppContext product format
        const dbProducts = result.data.map(p => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          description: (p as any).metadata?.description || '',
          category: p.category || 'general',
          listPrice: typeof p.listPrice === 'string' ? parseFloat(p.listPrice) : p.listPrice,
          costPrice: typeof p.costPrice === 'string' ? parseFloat(p.costPrice) : p.costPrice,
          minimumPrice: (typeof p.costPrice === 'string' ? parseFloat(p.costPrice) : p.costPrice) * 1.1, // 10% minimum margin
          stock: p.stock || 0,
          unit: 'ea',
          active: p.active ?? true,
          metadata: {
            ...((p as any).metadata || {}),
            source: (p as any).source || (p as any).metadata?.source || 'local',
            externalId: (p as any).externalId,
          },
        }));
        console.log('🎯 Converted products:', dbProducts);
        setProducts(dbProducts);
        updateConfiguration({
          productCatalog: dbProducts,
        });
      } else {
        // No fallback - products come only from database
        console.log('⚠️ API failed or returned no data');
        setProducts([]);
      }
    };
    loadProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated]);

  // Function to load quotes - called manually when needed
  const loadQuotes = async () => {
    
    
    // Only load if user is authenticated
    const userId = localStorage.getItem('userId');
    
    
    if (!userId) {
      
      return;
    }

    
    
    
    const result = await quotesAPI.getAll();
    
    
    if (result.success && result.data) {
      
      // Convert date strings to Date objects
      const dbQuotes = result.data.map(q => ({
        ...q,
        // Ensure items array exists and convert lineItems to items format if needed
        items: q.items || (q.lineItems?.map(lineItem => ({
          id: lineItem.id || (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
          productId: lineItem.productId,
          productName: lineItem.name || lineItem.productName || 'Unnamed Item',
          productSku: lineItem.sku || '',
          quantity: Number(lineItem.quantity ?? 0),
          unitPrice: Number(lineItem.unitPrice ?? 0),
          discount: Number(lineItem.lineDiscountTotal ?? 0),
          total: Number(lineItem.lineTotal ?? 0),
        }))) || [],
        createdAt: new Date(q.createdAt),
        updatedAt: new Date(q.updatedAt),
        approvedAt: q.approvedAt ? new Date(q.approvedAt) : undefined,
        rejectedAt: q.rejectedAt ? new Date(q.rejectedAt) : undefined,
        sentAt: q.sentAt ? new Date(q.sentAt) : undefined,
        validUntil: q.validUntil ? new Date(q.validUntil) : undefined,
      }));
      
      setQuotes(dbQuotes);
      
    } else if (result.error) {
      
      setQuotes([]); // Only empty array when database is unavailable
    }
  };

  const [currentUser] = useState<User>(defaultUser);

  // Email & Calendar state
  const [emailThreads, setEmailThreads] = useState<EmailThread[]>(() => {
    return emailService.getAllThreads();
  });

  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>(() => {
    return calendarService.getAllEvents();
  });

  const refreshEmailThreads = () => {
    setEmailThreads(emailService.getAllThreads());
  };

  const refreshCalendarEvents = () => {
    setCalendarEvents(calendarService.getAllEvents());
  };

  // Configuration auto-save removed

  const addQuote = async (quote: Quote) => {
    // Set default audit fields
    const now = new Date();

    const quoteWithAudit: Quote = {
      ...quote,
      createdAt: now,
      updatedAt: now,
      createdBy: currentUser.id, // Use UUID instead of email
      version: 1,
      isEditable: quote.status === 'draft',
      syncStatus: 'not_synced',
    };

    // Save to database
    const result = await quotesAPI.create(quoteWithAudit);

    if (result.success && result.data) {
      // Defensive checks for required properties
      if (!result.data.createdAt || !result.data.updatedAt) {
        console.error('❌ Missing required date fields in result.data:', result.data);
        throw new Error('Invalid quote data received from server');
      }

      // Use the quote returned from database (with proper ID)
      const dbQuote: Quote = {
        ...result.data,
        // Ensure items array exists and convert lineItems to items format if needed
        items: result.data.items || (result.data.lineItems?.map(lineItem => ({
          id: lineItem.id || (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
          productId: lineItem.productId,
          productName: lineItem.name || lineItem.productName || 'Unnamed Item',
          productSku: lineItem.sku || '',
          quantity: Number(lineItem.quantity ?? 0),
          unitPrice: Number(lineItem.unitPrice ?? 0),
          discount: Number(lineItem.lineDiscountTotal ?? 0),
          total: Number(lineItem.lineTotal ?? 0),
        }))) || [],
        // Ensure numeric properties have defaults
        total: result.data.total || 0,
        subtotal: result.data.subtotal || 0,
        discount: result.data.discount || result.data.discountTotal || 0,
        discountTotal: result.data.discountTotal || result.data.discount || 0,
        tax: result.data.tax || result.data.taxTotal || 0,
        taxTotal: result.data.taxTotal || result.data.tax || 0,
        feesTotal: result.data.feesTotal || 0,
        margin: result.data.margin ?? null,
        marginPercentage: result.data.marginPercentage ?? null,
        discountPercentage: result.data.discountPercentage || 0,
        // Ensure date conversion
        createdAt: new Date(result.data.createdAt),
        updatedAt: new Date(result.data.updatedAt),
      };
      
      setQuotes(prev => [dbQuote, ...prev]);
      

      // Log creation
      auditLogService.logQuoteCreated(dbQuote);
    } else {
      // Database save failed - do not save anywhere
      console.error('❌ Database save failed, quote not saved:', result);
      console.error('❌ Result structure:', JSON.stringify(result, null, 2));
      throw new Error('Failed to save quote to database: ' + (result.error || 'Unknown error'));
    }
  };

  const updateQuote = async (id: string, updates: Partial<Quote>, reason?: string) => {
    const oldQuote = quotes.find(q => q.id === id);
    if (!oldQuote) return;

    const userEmail = localStorage.getItem('userEmail') || 'system@docuscout.com';
    const now = new Date();

    const updatedQuote: Quote = {
      ...oldQuote,
      ...updates,
      updatedAt: now,
      updatedBy: userEmail,
      version: oldQuote.version + 1,
    };

    // Update in database (status changes use the updateStatus endpoint)
    if (updates.status && updates.status !== oldQuote.status) {
      const result = await quotesAPI.updateStatus(id, updates.status, reason);
      if (result.success && result.data) {
        const dbQuote: Quote = {
          ...result.data,
          // Ensure items array exists and convert lineItems to items format if needed
          items: result.data.items || (result.data.lineItems?.map(lineItem => ({
            id: lineItem.id || (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
            productId: lineItem.productId,
            productName: lineItem.name || lineItem.productName || 'Unnamed Item',
            productSku: lineItem.sku || '',
            quantity: Number(lineItem.quantity ?? 0),
            unitPrice: Number(lineItem.unitPrice ?? 0),
            discount: Number(lineItem.lineDiscountTotal ?? 0),
            total: Number(lineItem.lineTotal ?? 0),
          }))) || [],
          createdAt: new Date(result.data.createdAt),
          updatedAt: new Date(result.data.updatedAt),
        };
        setQuotes(prev => prev.map(q => q.id === id ? dbQuote : q));
        
      } else {
        console.warn('⚠️ Database update failed, updating locally:', result.error);
        setQuotes(prev => prev.map(q => q.id === id ? updatedQuote : q));
      }
    } else {
      // For non-status updates, just update locally for now
      // TODO: Add a general update endpoint in the backend
      setQuotes(prev => prev.map(q => q.id === id ? updatedQuote : q));
      
    }

    // Log update with changes
    auditLogService.logQuoteUpdated(id, oldQuote, updatedQuote, reason);
  };

  const deleteQuote = async (id: string) => {
    // Delete from database
    const result = await quotesAPI.delete(id);

    if (result.success) {
      setQuotes(prev => prev.filter(q => q.id !== id));
      
    } else {
      console.warn('⚠️ Database delete failed, removing locally:', result.error);
      setQuotes(prev => prev.filter(q => q.id !== id));
    }
  };

  const getQuote = (id: string) => {
    return quotes.find(q => q.id === id);
  };

  const approveQuote = (id: string) => {
    const quote = quotes.find(q => q.id === id);
    if (!quote) return;

    const userEmail = localStorage.getItem('userEmail') || 'system@docuscout.com';
    const now = new Date();

    updateQuote(id, {
      status: 'approved',
      approvedBy: userEmail,
      approvedAt: now,
      isEditable: false,
    });

    // Log approval
    const updatedQuote = quotes.find(q => q.id === id);
    if (updatedQuote) {
      auditLogService.logQuoteApproved(updatedQuote);
    }
  };

  const rejectQuote = (id: string, reason?: string) => {
    const quote = quotes.find(q => q.id === id);
    if (!quote) return;

    const userEmail = localStorage.getItem('userEmail') || 'system@docuscout.com';
    const now = new Date();

    updateQuote(id, {
      status: 'rejected',
      rejectedBy: userEmail,
      rejectedAt: now,
      isEditable: false,
      notes: reason ? `${quote.notes || ''}\n\nRejection reason: ${reason}`.trim() : quote.notes,
    });

    // Log rejection
    const updatedQuote = quotes.find(q => q.id === id);
    if (updatedQuote) {
      auditLogService.logQuoteRejected(updatedQuote, reason);
    }
  };

  const sendQuote = async (id: string, system: string = 'SAP') => {
    const quote = quotes.find(q => q.id === id);
    if (!quote) return;

    const userEmail = localStorage.getItem('userEmail') || 'system@docuscout.com';
    const now = new Date();

    // Update status to sent
    updateQuote(id, {
      status: 'sent',
      sentBy: userEmail,
      sentAt: now,
      isEditable: false,
      syncStatus: 'pending',
    });

    // Log sent action
    const updatedQuote = quotes.find(q => q.id === id);
    if (updatedQuote) {
      auditLogService.logQuoteSent(updatedQuote, system);

      // Sync to all enabled CPQ systems in the background
      cpqIntegrationService.syncToAllSystems(updatedQuote).then((syncResults) => {
        // Update quote with sync results
        updateQuote(id, {
          salesforceSyncStatus: syncResults.salesforce,
          sapSyncStatus: syncResults.sap,
          netsuiteSyncStatus: syncResults.netsuite,
          dynamicsSyncStatus: syncResults.dynamics,
          syncStatus: Object.values(syncResults).every(r => r?.status === 'synced')
            ? 'synced'
            : Object.values(syncResults).some(r => r?.status === 'failed')
            ? 'failed'
            : 'synced',
        });
      });
    }
  };

  const reopenQuote = (id: string, reason: string) => {
    const quote = quotes.find(q => q.id === id);
    if (!quote) return;

    // Allow reopening approved/rejected/sent quotes
    if (!['approved', 'rejected', 'sent'].includes(quote.status)) {
      return;
    }

    updateQuote(id, {
      isEditable: true,
      editReason: reason,
    });

    // Log reopening
    const updatedQuote = quotes.find(q => q.id === id);
    if (updatedQuote) {
      auditLogService.logQuoteReopened(updatedQuote, reason);
    }
  };

  const getQuoteAuditLogs = (quoteId: string): AuditLog[] => {
    return auditLogService.getQuoteLogs(quoteId);
  };

  const getRecentAuditLogs = (limit: number = 50): AuditLog[] => {
    return auditLogService.getRecentLogs(limit);
  };

  const updateConfiguration = (updates: Partial<SystemConfiguration>) => {
    setConfiguration(prev => ({
      ...prev,
      ...updates,
      businessRules: {
        ...prev.businessRules,
        ...(updates.businessRules || {}),
      },
      aiInstructions: {
        ...prev.aiInstructions,
        ...(updates.aiInstructions || {}),
      },
    }));
  };

  const addProduct = async (product: Product) => {
  const result = await productsAPI.create({
    sku: product.sku,
    name: product.name,
    category: product.category || '',
    description: product.description || '', // 👈 FIX
    listPrice: product.listPrice,
    costPrice: product.costPrice,
    stock: product.stock || 0,
    active: product.active !== false,
  });

  if (result.success && result.data) {
    const newProduct: Product = {
      id: result.data.id,
      sku: result.data.sku,
      name: result.data.name,
      description: result.data.description || product.description || '', // 👈 FIX
      category: result.data.category,
      listPrice: result.data.listPrice,
      costPrice: result.data.costPrice,
      minimumPrice: product.minimumPrice || result.data.costPrice * 1.1,
      stock: result.data.stock,
      unit: product.unit || 'ea',
      active: result.data.active,
    };

    const updatedProducts = [...products, newProduct];
    setProducts(updatedProducts);

    updateConfiguration({
      productCatalog: updatedProducts,
    });
  } else {
    throw new Error('Failed to save product to database: ' + result.error);
  }
};

  const updateProduct = async (id: string, updates: Partial<Product>) => {
    // Save to database
    const result = await productsAPI.update(id, {
  ...(updates.sku && { sku: updates.sku }),
  ...(updates.name && { name: updates.name }),
  ...(updates.category && { category: updates.category }),
  ...(updates.description !== undefined && { description: updates.description }), // 👈 FIX
  ...(updates.listPrice !== undefined && { listPrice: updates.listPrice }),
  ...(updates.costPrice !== undefined && { costPrice: updates.costPrice }),
  ...(updates.stock !== undefined && { stock: updates.stock }),
  ...(updates.active !== undefined && { active: updates.active }),
});

    if (result.success) {
      const updatedProducts = products.map(p => p.id === id ? { ...p, ...updates } : p);
      setProducts(updatedProducts);
      updateConfiguration({
        productCatalog: updatedProducts,
      });
    }
  };

  const deleteProduct = async (id: string) => {
    // Delete from database
    const result = await productsAPI.delete(id);

    if (!result.success) {
      throw new Error(result.error || result.message || 'Failed to delete product');
    }

    const updatedProducts = products.filter(p => p.id !== id);
    setProducts(updatedProducts);
    updateConfiguration({
      productCatalog: updatedProducts,
    });
  };

  const bulkDeleteProducts = async (ids: string[]) => {
    const uniqueIds = Array.from(new Set(ids.filter(Boolean)));
    if (uniqueIds.length === 0) {
      return { deletedIds: [], failedIds: [], deletedCount: 0 };
    }

    const result = await productsAPI.bulkDelete(uniqueIds);

    if (!result.success) {
      throw new Error(result.error || result.message || 'Failed to bulk delete products');
    }

    const deletedIds = Array.isArray(result.deletedIds) ? result.deletedIds : [];
    const failedIds = Array.isArray(result.failedIds) ? result.failedIds : [];
    const deletedSet = new Set(deletedIds);

    const updatedProducts = products.filter((p) => !deletedSet.has(p.id));
    setProducts(updatedProducts);
    updateConfiguration({
      productCatalog: updatedProducts,
    });

    return {
      deletedIds,
      failedIds,
      deletedCount: deletedIds.length,
    };
  };

  const importProducts = async (newProducts: Product[]) => {
    // Bulk create in database
    const dbProducts = newProducts.map(p => ({
      sku: p.sku,
      name: p.name,
      category: p.category || '',
      listPrice: p.listPrice,
      costPrice: p.costPrice,
      stock: p.stock || 0,
      active: p.active !== false,
    }));

    const result = await productsAPI.bulkCreate(dbProducts);
    if (!result.success || !result.data) {
      throw new Error(result.error || 'Catalog import failed. Your file has not been accepted.');
    }

    if (result.success && result.data) {
      // Convert back to Product format
      const convertedProducts: Product[] = result.data.map(p => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        description: '',
        category: p.category,
        listPrice: p.listPrice,
        costPrice: p.costPrice,
        minimumPrice: p.costPrice * 1.1,
        stock: p.stock,
        unit: 'ea',
        active: p.active,
      }));

      setProducts(convertedProducts);
      updateConfiguration({
        productCatalog: convertedProducts,
      });
    }
  };

  const clearAllQuotes = async () => {
    try {
      // Get all quotes first
      const allQuotes = [...quotes];
      
      // Delete each quote from database
      const deletePromises = allQuotes.map(quote => quotesAPI.delete(quote.id));
      await Promise.all(deletePromises);
      
      // Clear local state
      setQuotes([]);
      
      // Clear any localStorage
      localStorage.removeItem('quotes');
      localStorage.removeItem('recentQuotes');
      
      return { success: true, deletedCount: allQuotes.length };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('❌ Error clearing all quotes:', message);
      return { success: false, error: message };
    }
  };

  const clearAllProducts = async () => {
    try {
      // Get all products first
      const result = await productsAPI.getAll();
      const idsToDelete = result.success && result.data ? result.data.map((prod) => prod.id) : [];

      if (idsToDelete.length > 0) {
        const bulkResult = await bulkDeleteProducts(idsToDelete);
        return { success: true, deletedCount: bulkResult.deletedCount };
      }

      // Clear local state and configuration catalog
      setProducts([]);
      updateConfiguration({ productCatalog: [] });

      return { success: true, deletedCount: 0 };
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('❌ Error clearing all products:', message);
      return { success: false, error: message };
    }
  };

  return (
    <AppContext.Provider
      value={{
        quotes,
        addQuote,
        updateQuote,
        deleteQuote,
        getQuote,
        approveQuote,
        rejectQuote,
        sendQuote,
        reopenQuote,
        loadQuotes,
        configuration,
        updateConfiguration,
        products,
        addProduct,
        updateProduct,
        deleteProduct,
        bulkDeleteProducts,
        importProducts,
        currentUser,
        emailThreads,
        calendarEvents,
        refreshEmailThreads,
        refreshCalendarEvents,
        getQuoteAuditLogs,
        getRecentAuditLogs,
        clearAllQuotes,
        clearAllProducts,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}
