import { useContext, createContext } from 'react';
import type {
  Quote,
  Product,
  SystemConfiguration,
  User,
  AuditLog,
} from '../types';
import type { EmailThread } from '../services/emailService';
import type { CalendarEvent } from '../services/calendarService';

interface AppContextType {
  // Quotes
  quotes: Quote[];
  addQuote: (quote: Quote) => Promise<void>;
  updateQuote: (id: string, quote: Partial<Quote>, reason?: string) => Promise<void>;
  deleteQuote: (id: string) => Promise<void>;
  getQuote: (id: string) => Quote | undefined;
  approveQuote: (id: string) => void;
  rejectQuote: (id: string, reason?: string) => void;
  sendQuote: (id: string, system?: string) => void;
  reopenQuote: (id: string, reason: string) => void;
  loadQuotes: () => Promise<void>;

  // Configuration
  configuration: SystemConfiguration;
  updateConfiguration: (config: Partial<SystemConfiguration>) => void;

  // Products
  products: Product[];
  addProduct: (product: Product) => Promise<void>;
  updateProduct: (id: string, product: Partial<Product>) => Promise<void>;
  deleteProduct: (id: string) => Promise<void>;
  bulkDeleteProducts: (ids: string[]) => Promise<{ deletedIds: string[]; failedIds: string[]; deletedCount: number }>;
  importProducts: (products: Product[]) => Promise<void>;

  // Current User
  currentUser: User;

  // Email & Calendar
  emailThreads: EmailThread[];
  calendarEvents: CalendarEvent[];
  refreshEmailThreads: () => void;
  refreshCalendarEvents: () => void;

  // Audit Logs
  getQuoteAuditLogs: (quoteId: string) => AuditLog[];
  getRecentAuditLogs: (limit?: number) => AuditLog[];

  // Utilities
  clearAllQuotes: () => Promise<{ success: boolean; deletedCount?: number; error?: string }>;
  clearAllProducts: () => Promise<{ success: boolean; deletedCount?: number; error?: string }>;
}

export const AppContext = createContext<AppContextType | undefined>(undefined);

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within AppProvider');
  }
  return context;
}