// Team Management Types
export type UserRole = 'admin' | 'member';

export interface TeamMember {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  canCreateQuotes: boolean; // Admin can toggle this for members
  avatar?: string;
  status: 'active' | 'pending' | 'inactive';
  addedAt: Date;
  addedBy: string;
  lastActive?: Date;
}

// Core Quote Types
export interface Quote {
  id: string;
  quoteNumber: string;
  customerName: string;
  customerEmail?: string;
  customerId: string; // Required by backend
  customerTier?: 'standard' | 'distributor' | 'enterprise' | 'vip';
  currency?: string; // Saved backend currency, required for customer-facing output
  items?: QuoteItem[]; // May come from lineItems from backend
  lineItems?: QuoteLineItem[]; // Backend format
  itemCount?: number;
  subtotal: number;
  discount: number;
  discountTotal: number; // Required by backend
  discountPercentage: number;
  tax: number;
  taxTotal: number; // Required by backend
  feesTotal: number; // Required by backend
  total: number;
  margin: number | null;
  marginPercentage: number | null;
  status: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'sent' | 'expired';

  // Audit trail fields
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  updatedBy?: string;
  approvedBy?: string;
  approvedAt?: Date;
  rejectedBy?: string;
  rejectedAt?: Date;
  sentBy?: string;
  sentAt?: Date;

  // Additional fields
  notes?: string;
  voicePrompt?: string;
  terms?: string;
  validUntil?: Date;
  expiresIn?: number; // days until expiration

  // Version control
  version: number;
  previousVersion?: string; // ID of previous version
  isEditable: boolean; // Can this quote be edited?
  editReason?: string; // Why was this quote reopened for editing?

  // Template
  templateId?: string; // If created from template
  tags?: string[];

  // Document references
  emailId?: string; // Source email ID if created from email
  documentIds?: string[]; // IDs of documents used to generate this quote
  documentsContext?: string; // Extracted text from documents used as context
  metadata?: Record<string, any>;

  // CPQ Integration sync status
  syncStatus: SyncStatus;
  salesforceSyncStatus?: CPQSyncDetails;
  sapSyncStatus?: CPQSyncDetails;
  netsuiteSyncStatus?: CPQSyncDetails;
  dynamicsSyncStatus?: CPQSyncDetails;
}

export interface QuoteItem {
  costBasis?: number | null;
  id: string;
  productId?: string;
  productName: string;
  productSku: string;
  quantity: number;
  unitPrice: number;
  listPrice?: number;
  discount: number;
  total: number;
}

// Backend format for line items
export interface QuoteLineItem {
  id?: string;
  productId?: string;
  name: string;
  productName?: string;
  description?: string;
  sku: string;
  quantity: number;
  unitPrice: number;
  costBasis?: number | null;
  discount?: number;
  lineDiscountTotal: number;
  lineTaxTotal: number;
  lineTotal: number;
  total?: number;
  configuration?: any;
}

export interface QuoteOption {
  id: string;
  name: string;
  quote: Quote;
  reasoning: string;
  appliedRuleNames?: string[];
}

// Product Catalog Types
export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  listPrice: number;
  costPrice: number;
  minimumPrice: number;
  stock: number;
  unit: string;
  active: boolean;
  metadata?: Record<string, any>;
}

export interface ProductCategory {
  id: string;
  name: string;
  description: string;
  parentId?: string;
}

// Business Rules Types
export interface DiscountRule {
  id: string;
  name: string;
  description: string;
  type: 'percentage' | 'fixed' | 'tiered';
  value: number;
  conditions: DiscountCondition[];
  priority: number;
  active: boolean;
  stackable: boolean;
}

export interface DiscountCondition {
  field: 'customerTier' | 'quantity' | 'totalAmount' | 'productCategory' | 'custom';
  operator: 'equals' | 'greaterThan' | 'lessThan' | 'contains' | 'in';
  value: any;
}

export interface PricingRule {
  id: string;
  name: string;
  type: 'markup' | 'margin' | 'fixed';
  value: number;
  applicableTo: string[]; // product IDs or categories
  minimumMargin?: number;
  active: boolean;
}

export interface ApprovalRule {
  id: string;
  name: string;
  condition: string;
  threshold: number;
  approvers: string[];
  required: boolean;
  active: boolean;
}

// Configuration Types
export interface SystemConfiguration {
  businessRules: {
    discountRules: DiscountRule[];
    pricingRules: PricingRule[];
    approvalRules: ApprovalRule[];
  };
  productCatalog: Product[];
  productCategories: ProductCategory[];
  aiInstructions: {
    systemPrompt: string;
    quoteGenerationInstructions: string;
    discountGuidelines: string;
    complianceRules: string;
    customInstructions: string;
  };
  integrations: {
    erp?: ERPIntegration;
    crm?: CRMIntegration;
    email?: EmailIntegration;
  };
}

export interface ERPIntegration {
  type: 'sap' | 'netsuite' | 'dynamics' | 'custom';
  enabled: boolean;
  endpoint?: string;
  apiKey?: string;
  syncEnabled: boolean;
}

export interface CRMIntegration {
  type: 'salesforce' | 'hubspot' | 'dynamics' | 'custom';
  enabled: boolean;
  endpoint?: string;
  apiKey?: string;
  syncEnabled: boolean;
}

export interface EmailIntegration {
  enabled: boolean;
  provider: string;
  fromEmail: string;
  templates: EmailTemplate[];
}

export interface EmailTemplate {
  id: string;
  name: string;
  subject: string;
  body: string;
  type: 'quote' | 'approval' | 'reminder';
}

// Voice Input Types
export interface VoiceTranscript {
  text: string;
  confidence: number;
  timestamp: Date;
  isFinal: boolean;
}

export interface VoiceCommand {
  transcript: string;
  intent: 'create_quote' | 'search_quote' | 'update_quote' | 'configure' | 'help' | 'unknown';
  entities: Record<string, any>;
  confidence: number;
}

// AI Response Types
export interface AIQuoteResponse {
  quotes: QuoteOption[];
  reasoning: string;
  suggestions: string[];
  warnings: string[];
  needsApproval: boolean;
  approvalReasons?: string[];
}

// User Types
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'sales' | 'manager' | 'admin' | 'finance';
  permissions: string[];
}

// Quote Template Types
export interface QuoteTemplate {
  id: string;
  name: string;
  description: string;
  customerTier?: 'standard' | 'distributor' | 'enterprise' | 'vip';
  items: Omit<QuoteItem, 'id'>[];
  defaultDiscount?: number;
  autoApplyRules: string[]; // Rule IDs to auto-apply
  terms?: string;
  validityDays?: number;
  tags: string[];
  createdAt: Date;
  updatedAt: Date;
  createdBy: string;
  usageCount: number;
}

// Quote Version Types
export interface QuoteVersion {
  id: string;
  quoteId: string;
  version: number;
  snapshot: Quote;
  changes: QuoteChange[];
  createdAt: Date;
  createdBy: string;
  reason?: string;
}

export interface QuoteChange {
  field: string;
  oldValue: any;
  newValue: any;
  timestamp: Date;
}

// Analytics Types
export interface QuoteAnalytics {
  // Time metrics
  avgTimeToQuote: number; // minutes
  avgApprovalTime: number; // hours
  avgTimeToClose: number; // days

  // Conversion metrics
  totalQuotes: number;
  quotesApproved: number;
  quotesSent: number;
  quotesExpired: number;
  winRate: number; // percentage

  // Financial metrics
  totalQuoteValue: number;
  avgQuoteValue: number;
  totalDiscount: number;
  avgDiscount: number;
  avgMargin: number | null;

  // Productivity metrics
  quotesPerRep: Record<string, number>;
  quotesPerDay: number;

  // Period
  periodStart: Date;
  periodEnd: Date;
}

// Integration Types
export interface IntegrationSync {
  id: string;
  type: 'erp' | 'crm';
  direction: 'pull' | 'push' | 'bidirectional';
  entity: 'products' | 'customers' | 'quotes' | 'orders';
  status: 'pending' | 'in_progress' | 'completed' | 'failed';
  recordsProcessed: number;
  recordsFailed?: number;
  startedAt: Date;
  completedAt?: Date;
  error?: string;
}

// CPQ Sync Types
export type SyncStatus = 'not_synced' | 'pending' | 'synced' | 'failed' | 'conflict';

export interface CPQSyncDetails {
  status: 'not_synced' | 'pending' | 'synced' | 'failed' | 'conflict';
  lastSyncAt?: Date;
  lastSyncBy?: string;
  externalId?: string; // ID in the external system
  externalUrl?: string; // Deep link to external system
  error?: string;
  conflictReason?: string;
  retryCount?: number;
  nextRetryAt?: Date;
}

// Audit Log Types
export interface AuditLog {
  id: string;
  entityType: 'quote' | 'product' | 'customer' | 'user' | 'config';
  entityId: string;
  action: 'created' | 'updated' | 'deleted' | 'approved' | 'rejected' | 'sent' | 'synced' | 'reopened' | 'edited';
  userId: string;
  userName: string;
  userEmail: string;
  timestamp: Date;
  changes?: QuoteChange[];
  metadata?: Record<string, any>;
  reason?: string; // For actions like reopening or rejection
  ipAddress?: string;
  userAgent?: string;
}
