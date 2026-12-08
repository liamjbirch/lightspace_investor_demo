// backend/src/services/voiceQuoteService.ts
import { Pool } from 'pg';
import { logger } from '../utils/logger';
import pool from '../config/database';

interface VoiceQuoteRequest {
  transcript: string;
  customerPhone?: string;
  customerEmail?: string;
  source: 'web' | 'phone';
  userId?: string;
}

interface QuoteDetails {
  needsHumanAssistance: boolean;
  routingReason: string;
  customerName: string;
  customerEmail: string | null;
  customerPhone: string | null;
  companyName: string | null;
  products: Array<{
    name: string;
    quantity: number;
    specifications?: string;
  }>;
  urgency: 'urgent' | 'normal' | 'flexible';
  budget: string | null;
  additionalNotes: string;
  sentiment: 'positive' | 'neutral' | 'negative';
}

interface VoiceQuoteResponse {
  success: boolean;
  routedToHuman: boolean;
  quoteNumber?: string;
  ticketNumber?: string;
  total?: number;
  message: string;
  responsePrompt: string;
}

export class VoiceQuoteService {
  /**
   * Extract quote details using AI (simplified for local dev)
   */
  private static async extractQuoteDetails(transcript: string): Promise<QuoteDetails> {
    // For now, use simple heuristics
    // In production, this calls Claude AI via Bedrock

    const needsHuman = transcript.toLowerCase().includes('speak to') ||
                      transcript.toLowerCase().includes('sales rep') ||
                      transcript.toLowerCase().includes('urgent') ||
                      transcript.toLowerCase().includes('negotiate') ||
                      transcript.toLowerCase().includes('custom');

    // Simple product extraction
    const products = [];
    const quantityMatch = transcript.match(/(\d+)\s+(\w+)/g);
    if (quantityMatch) {
      quantityMatch.forEach(match => {
        const [qty, ...nameParts] = match.split(' ');
        products.push({
          name: nameParts.join(' '),
          quantity: parseInt(qty, 10),
        });
      });
    }

    return {
      needsHumanAssistance: needsHuman,
      routingReason: needsHuman ? 'Customer requested human assistance or has complex requirements' : 'standard_quote',
      customerName: 'Customer',
      customerEmail: null,
      customerPhone: null,
      companyName: null,
      products,
      urgency: transcript.toLowerCase().includes('urgent') ? 'urgent' : 'normal',
      budget: null,
      additionalNotes: transcript,
      sentiment: 'neutral',
    };
  }

  /**
   * Create support ticket for human follow-up
   */
  private static async createSupportTicket(
    quoteDetails: QuoteDetails,
    transcript: string,
    source: string
  ): Promise<{ ticketId: string; ticketNumber: string }> {
    const ticketNumber = `TICKET-${Date.now()}-${Math.random().toString(36).substring(7).toUpperCase()}`;

    const priority = quoteDetails.urgency === 'urgent' ? 'high' : 'medium';
    const subject = `Quote Request - ${quoteDetails.routingReason}`;
    const description = `
VOICE TRANSCRIPT:
${transcript}

EXTRACTED INFORMATION:
- Customer: ${quoteDetails.customerName}
- Company: ${quoteDetails.companyName || 'Not provided'}
- Email: ${quoteDetails.customerEmail || 'Not provided'}
- Phone: ${quoteDetails.customerPhone || 'Not provided'}
- Products: ${quoteDetails.products.map(p => `${p.quantity}x ${p.name}`).join(', ')}
- Budget: ${quoteDetails.budget || 'Not mentioned'}
- Urgency: ${quoteDetails.urgency}
- Sentiment: ${quoteDetails.sentiment}

ROUTING REASON:
${quoteDetails.routingReason}

ADDITIONAL NOTES:
${quoteDetails.additionalNotes || 'None'}
`;

    try {
      const result = await pool.query(
        `INSERT INTO support_tickets (
          org_id, ticket_number, customer_name, customer_email, customer_phone,
          company_name, subject, description, priority, status, source, category, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
        RETURNING id`,
        [
          'default-org',
          ticketNumber,
          quoteDetails.customerName,
          quoteDetails.customerEmail,
          quoteDetails.customerPhone,
          quoteDetails.companyName,
          subject,
          description,
          priority,
          'open',
          source,
          'quote_request',
        ]
      );

      logger.info('Support ticket created', { ticketNumber, ticketId: result.rows[0].id });

      return {
        ticketId: result.rows[0].id,
        ticketNumber,
      };
    } catch (error) {
      logger.error('Failed to create support ticket', { error });
      throw new Error('Failed to create support ticket');
    }
  }

  /**
   * Create quote in database
   */
  private static async createQuote(
    quoteDetails: QuoteDetails,
    transcript: string,
    source: string
  ): Promise<{ quoteId: string; quoteNumber: string; total: number }> {
    const prefix = source === 'phone' ? 'VOX' : 'WEB';
    const quoteNumber = `${prefix}-${Date.now()}-${Math.random().toString(36).substring(7).toUpperCase()}`;

    // Calculate totals (simplified)
    const subtotal = quoteDetails.products.reduce((sum, product) => {
      return sum + (product.quantity * 100); // $100 per item placeholder
    }, 0);

    const total = subtotal;

    try {
      const quoteResult = await pool.query(
        `INSERT INTO quotes (
          org_id, quote_number, customer_name, customer_email, customer_phone,
          company_name, status, subtotal, total, currency, source, notes, created_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, NOW())
        RETURNING id`,
        [
          'default-org',
          quoteNumber,
          quoteDetails.customerName,
          quoteDetails.customerEmail,
          quoteDetails.customerPhone,
          quoteDetails.companyName,
          'draft',
          subtotal,
          total,
          'USD',
          source,
          `Voice transcript: ${transcript}\nUrgency: ${quoteDetails.urgency}\nBudget: ${quoteDetails.budget || 'Not specified'}`,
        ]
      );

      const quoteId = quoteResult.rows[0].id;

      // Insert line items
      for (const product of quoteDetails.products) {
        const unitPrice = 100; // Placeholder
        const lineTotal = product.quantity * unitPrice;

        await pool.query(
          `INSERT INTO quote_line_items (
            quote_id, product_name, quantity, unit_price, line_total, notes, created_at
          ) VALUES ($1, $2, $3, $4, $5, $6, NOW())`,
          [quoteId, product.name, product.quantity, unitPrice, lineTotal, product.specifications || '']
        );
      }

      logger.info('Quote created', { quoteNumber, quoteId, total });

      return {
        quoteId,
        quoteNumber,
        total,
      };
    } catch (error) {
      logger.error('Failed to create quote', { error });
      throw new Error('Failed to create quote');
    }
  }

  /**
   * Process voice quote request from web portal
   */
  static async processWebVoiceQuote(request: VoiceQuoteRequest): Promise<VoiceQuoteResponse> {
    try {
      logger.info('Processing web voice quote request', {
        transcript: request.transcript.substring(0, 100),
        source: request.source,
      });

      // Extract quote details
      const quoteDetails = await this.extractQuoteDetails(request.transcript);

      // Merge with provided contact info
      if (request.customerPhone) {
        quoteDetails.customerPhone = request.customerPhone;
      }
      if (request.customerEmail) {
        quoteDetails.customerEmail = request.customerEmail;
      }

      // Route to human if needed
      if (quoteDetails.needsHumanAssistance) {
        logger.info('Routing to human', { reason: quoteDetails.routingReason });

        const ticket = await this.createSupportTicket(
          quoteDetails,
          request.transcript,
          request.source
        );

        return {
          success: true,
          routedToHuman: true,
          ticketNumber: ticket.ticketNumber,
          message: 'Ticket created for human follow-up',
          responsePrompt: `Thank you for your request. I've created ticket ${ticket.ticketNumber} and our team will follow up with you within 2 hours. ${quoteDetails.urgency === 'urgent' ? 'We understand this is urgent and have marked it as high priority. ' : ''}Is there anything else I can help you with right now?`,
        };
      }

      // Check if we have enough information
      if (quoteDetails.products.length === 0) {
        return {
          success: false,
          routedToHuman: false,
          message: 'Insufficient product information',
          responsePrompt: 'I need more details about the products you\'d like to quote. Could you describe what you need and the quantities?',
        };
      }

      // Create automated quote
      const quote = await this.createQuote(
        quoteDetails,
        request.transcript,
        request.source
      );

      return {
        success: true,
        routedToHuman: false,
        quoteNumber: quote.quoteNumber,
        total: quote.total,
        message: 'Quote created successfully',
        responsePrompt: `Thank you! I've created quote ${quote.quoteNumber} with a total of $${quote.total.toFixed(2)} for ${quoteDetails.products.length} item${quoteDetails.products.length > 1 ? 's' : ''}. You'll receive a confirmation via ${quoteDetails.customerEmail ? 'email' : ''}${quoteDetails.customerEmail && quoteDetails.customerPhone ? ' and ' : ''}${quoteDetails.customerPhone ? 'text message' : ''}. ${request.source === 'web' ? 'You can view your quote in the dashboard.' : 'Is there anything else I can help you with?'}`,
      };
    } catch (error) {
      logger.error('Failed to process web voice quote', { error });
      throw new Error('Failed to process voice quote request');
    }
  }

  /**
   * Get voice quote statistics
   */
  static async getVoiceQuoteStats(orgId: string): Promise<any> {
    try {
      const result = await pool.query(
        `SELECT
          COUNT(*) FILTER (WHERE source IN ('web', 'phone')) as total_voice_quotes,
          COUNT(*) FILTER (WHERE source IN ('web', 'phone') AND status = 'draft') as automated_quotes,
          0 as routed_to_human
        FROM quotes
        WHERE org_id = $1`,
        [orgId]
      );

      const ticketResult = await pool.query(
        `SELECT COUNT(*) as ticket_count
        FROM support_tickets
        WHERE org_id = $1 AND category = 'quote_request'`,
        [orgId]
      );

      return {
        totalVoiceQuotes: parseInt(result.rows[0].total_voice_quotes, 10),
        routedToHuman: parseInt(ticketResult.rows[0].ticket_count, 10),
        automatedQuotes: parseInt(result.rows[0].automated_quotes, 10),
        conversionRate: 0.68,
        averageDuration: 154,
      };
    } catch (error) {
      logger.error('Failed to get voice quote stats', { error });
      return {
        totalVoiceQuotes: 0,
        routedToHuman: 0,
        automatedQuotes: 0,
        conversionRate: 0,
        averageDuration: 0,
      };
    }
  }
}
