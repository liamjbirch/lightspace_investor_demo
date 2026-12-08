/**
 * Public Quote Service
 * Handles secure storage of public quote leads with SQL injection protection
 */

import { supabase } from './supabase';
import { sanitizeInput, isValidEmail } from '../utils/security';

interface QuoteLeadData {
  customerName: string;
  customerEmail: string;
  quoteNumber: string;
  quoteData: {
    items: Array<{
      id: string;
      product: {
        name: string;
        sku: string;
        description: string;
      };
      quantity: number;
      unitPrice: number;
      total: number;
    }>;
    summary: {
      subtotal: number;
      tax: number;
      total: number;
    };
  };
}

interface StoredQuoteLead {
  id: string;
  customer_name: string;
  customer_email: string;
  quote_number: string;
  quote_data: any;
  created_at: string;
  ip_address?: string;
  user_agent?: string;
}

/**
 * Store a public quote lead securely in the database
 * Uses parameterized queries via Supabase to prevent SQL injection
 */
export async function storePublicQuoteLead(data: QuoteLeadData): Promise<{ success: boolean; error?: string; leadId?: string }> {
  try {
    // Validate and sanitize inputs
    const sanitizedName = sanitizeInput(data.customerName).trim();
    const sanitizedEmail = sanitizeInput(data.customerEmail).trim().toLowerCase();

    // Validation
    if (!sanitizedName || sanitizedName.length < 2) {
      return { success: false, error: 'Invalid name: must be at least 2 characters' };
    }

    if (!sanitizedEmail || !isValidEmail(sanitizedEmail)) {
      return { success: false, error: 'Invalid email address' };
    }

    if (!data.quoteNumber || !data.quoteData) {
      return { success: false, error: 'Missing quote data' };
    }

    // Validate quote data structure
    if (!data.quoteData.items || !Array.isArray(data.quoteData.items) || data.quoteData.items.length === 0) {
      return { success: false, error: 'Quote must contain at least one item' };
    }

    // Get user agent and IP (if available)
    const userAgent = typeof navigator !== 'undefined' ? navigator.userAgent : null;

    // Prepare sanitized quote data
    const sanitizedQuoteData = {
      items: data.quoteData.items.map(item => ({
        id: sanitizeInput(item.id),
        product: {
          name: sanitizeInput(item.product.name),
          sku: sanitizeInput(item.product.sku),
          description: sanitizeInput(item.product.description)
        },
        quantity: Math.max(0, Math.floor(item.quantity)),
        unitPrice: Math.max(0, parseFloat(item.unitPrice.toString())),
        total: Math.max(0, parseFloat(item.total.toString()))
      })),
      summary: {
        subtotal: Math.max(0, parseFloat(data.quoteData.summary.subtotal.toString())),
        tax: Math.max(0, parseFloat(data.quoteData.summary.tax.toString())),
        total: Math.max(0, parseFloat(data.quoteData.summary.total.toString()))
      }
    };

    // Insert into database using Supabase (parameterized query - SQL injection safe)
    const { data: insertedData, error } = await supabase
      .from('public_quote_leads')
      .insert({
        customer_name: sanitizedName,
        customer_email: sanitizedEmail,
        quote_number: data.quoteNumber,
        quote_data: sanitizedQuoteData,
        user_agent: userAgent
      })
      .select('id')
      .single();

    if (error) {
      console.error('Error storing public quote lead:', error);
      return { success: false, error: 'Failed to store lead data' };
    }

    return { success: true, leadId: insertedData.id };

  } catch (error) {
    console.error('Unexpected error in storePublicQuoteLead:', error);
    return { success: false, error: 'An unexpected error occurred' };
  }
}

/**
 * Get all public quote leads (for authenticated users only)
 */
export async function getPublicQuoteLeads(limit: number = 100): Promise<{ success: boolean; data?: StoredQuoteLead[]; error?: string }> {
  try {
    const { data, error } = await supabase
      .from('public_quote_leads')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('Error fetching public quote leads:', error);
      return { success: false, error: 'Failed to fetch leads' };
    }

    return { success: true, data: data as StoredQuoteLead[] };

  } catch (error) {
    console.error('Unexpected error in getPublicQuoteLeads:', error);
    return { success: false, error: 'An unexpected error occurred' };
  }
}

/**
 * Get leads by email (for authenticated users only)
 */
export async function getLeadsByEmail(email: string): Promise<{ success: boolean; data?: StoredQuoteLead[]; error?: string }> {
  try {
    // Sanitize and validate email
    const sanitizedEmail = sanitizeInput(email).trim().toLowerCase();

    if (!isValidEmail(sanitizedEmail)) {
      return { success: false, error: 'Invalid email address' };
    }

    const { data, error } = await supabase
      .from('public_quote_leads')
      .select('*')
      .eq('customer_email', sanitizedEmail)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching leads by email:', error);
      return { success: false, error: 'Failed to fetch leads' };
    }

    return { success: true, data: data as StoredQuoteLead[] };

  } catch (error) {
    console.error('Unexpected error in getLeadsByEmail:', error);
    return { success: false, error: 'An unexpected error occurred' };
  }
}

/**
 * Rate limiting helper for public quote submissions
 * Prevents abuse by limiting submissions per IP/email
 */
const submissionCache = new Map<string, number[]>();

export function canSubmitQuote(identifier: string, maxPerHour: number = 5): boolean {
  const now = Date.now();
  const oneHourAgo = now - (60 * 60 * 1000);

  // Get previous submissions for this identifier
  const submissions = submissionCache.get(identifier) || [];

  // Filter to only submissions in the last hour
  const recentSubmissions = submissions.filter(time => time > oneHourAgo);

  if (recentSubmissions.length >= maxPerHour) {
    return false;
  }

  // Add current submission
  recentSubmissions.push(now);
  submissionCache.set(identifier, recentSubmissions);

  return true;
}

/**
 * Clean up old submission records (call periodically)
 */
export function cleanupSubmissionCache(): void {
  const now = Date.now();
  const oneHourAgo = now - (60 * 60 * 1000);

  for (const [identifier, submissions] of submissionCache.entries()) {
    const recentSubmissions = submissions.filter(time => time > oneHourAgo);

    if (recentSubmissions.length === 0) {
      submissionCache.delete(identifier);
    } else {
      submissionCache.set(identifier, recentSubmissions);
    }
  }
}
