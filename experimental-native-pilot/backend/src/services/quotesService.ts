import { PoolClient } from 'pg';
import pool from '../config/database';
import { logger } from '../utils/logger';
import { v4 as uuidv4 } from 'uuid';
import { quoteProfitability, snapshotCost, storedDecimal, unitCost } from '../utils/quoteProfitability';
import { authenticatedBilling, BillingContractError } from './billingContract';
import { requirePaidAccess } from './billingAccess';

export interface QuoteLineItem {
  id?: string;
  productId?: string;
  name: string;
  sku?: string;
  quantity: number;
  unitPrice: number;
  costBasis?: number | null;
  lineDiscountTotal: number;
  lineTaxTotal: number;
  lineTotal: number;
  configuration?: any;
}

export interface QuoteInput {
  orgId: string;
  customerId: string;
  customerName: string;
  customerEmail?: string;
  quoteNumber: string;
  status?: 'draft' | 'pending_approval' | 'approved' | 'rejected' | 'sent' | 'fulfilled' | 'expired';
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  feesTotal: number;
  total: number;
  marginPercent?: number | null;
  currency?: string;
  lineItems: QuoteLineItem[];
  createdBy?: string;
  metadata?: any;
}

export interface Quote extends QuoteInput {
  margin?: number | null;
  id: string;
  currentVersionId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface QuoteVersion {
  id: string;
  quoteId: string;
  versionNumber: number;
  statusSnapshot: string;
  currency: string;
  subtotal: number;
  discountTotal: number;
  taxTotal: number;
  feesTotal: number;
  total: number;
  marginPercent?: number | null;
  createdBy?: string;
  createdAt: Date;
}

class QuotesService {
  private quoteVersionRulesetSnapshotExists: boolean | null = null;

  private async hasQuoteVersionRulesetSnapshotColumn(client?: PoolClient): Promise<boolean> {
    if (this.quoteVersionRulesetSnapshotExists !== null) {
      return this.quoteVersionRulesetSnapshotExists;
    }

    const dbClient = client || pool;
    const result = await dbClient.query(
      `SELECT EXISTS (
         SELECT 1
         FROM information_schema.columns
         WHERE table_name = 'quote_versions'
           AND column_name = 'ruleset_snapshot'
       ) as exists`
    );

    this.quoteVersionRulesetSnapshotExists = !!result.rows[0]?.exists;
    return this.quoteVersionRulesetSnapshotExists;
  }

  /**
   * Create a new organization if it doesn't exist (auto-provisioning)
   */
  private async ensureOrganization(orgId: string, orgName?: string, client?: PoolClient): Promise<void> {
    const dbClient = client || await pool.connect();
    try {
      const result = await dbClient.query(
        'SELECT id FROM organizations WHERE id = $1',
        [orgId]
      );

      if (result.rows.length === 0) {
        await dbClient.query(
          `INSERT INTO organizations (id, name, status, default_currency, locale, timezone)
           VALUES ($1, $2, 'active', 'USD', 'en-US', 'UTC')`,
          [orgId, orgName || 'Default Organization']
        );
        logger.info('Auto-created organization', { orgId });
      }
    } finally {
      if (!client) {
        dbClient.release();
      }
    }
  }

  /**
   * Create a new customer if it doesn't exist
   */
  private async ensureCustomer(orgId: string, customerId: string, customerName: string, customerEmail?: string, client?: PoolClient): Promise<void> {
    const dbClient = client || await pool.connect();
    try {
      const result = await dbClient.query(
        'SELECT id FROM customers WHERE id = $1 AND org_id = $2',
        [customerId, orgId]
      );

      if (result.rows.length === 0) {
        await dbClient.query(
          `INSERT INTO customers (id, org_id, name, primary_email, segment)
           VALUES ($1, $2, $3, $4, 'STANDARD')`,
          [customerId, orgId, customerName, customerEmail]
        );
        logger.info('Auto-created customer', { orgId, customerId });
      }
    } finally {
      if (!client) {
        dbClient.release();
      }
    }
  }

  /**
   * Create a new quote with line items
   * An optional caller-owned transaction keeps integration records atomic with the quote.
   * The caller must BEGIN/COMMIT/ROLLBACK and release that client. Existing callers retain
   * the original self-managed transaction behavior.
   */
  async createQuote(input: QuoteInput, transactionClient?: PoolClient): Promise<Quote> {
    if (authenticatedBilling()) {
      if (!input.createdBy) throw new BillingContractError(403, 'An assigned quote creator is required');
      await requirePaidAccess({ id: input.createdBy, organizationId: input.orgId });
    }
    const lineItems = input.lineItems.map(item => ({
      ...item, costBasis: unitCost(item.costBasis), quantity: storedDecimal(item.quantity) ?? item.quantity,
    }));
    const profitability = quoteProfitability(input, snapshotCost(lineItems));
    // The historical DECIMAL(5,2) column cannot hold extremely negative margins.
    // Preserve the cost snapshots and return the derived percentage without
    // clamping it or changing the original schema.
    const storedMargin = profitability.marginPercent !== null && Math.abs(profitability.marginPercent) <= 999.99
      ? profitability.marginPercent : null;
    input = { ...input, lineItems, marginPercent: storedMargin };
    const client = transactionClient || await pool.connect();

    try {
      if (!transactionClient) await client.query('BEGIN');
      const hasRulesetSnapshot = await this.hasQuoteVersionRulesetSnapshotColumn(client);

      // Ensure organization and customer exist using the same transaction client
      await this.ensureOrganization(input.orgId, undefined, client);
      await this.ensureCustomer(input.orgId, input.customerId, input.customerName, input.customerEmail, client);

      const quoteId = uuidv4();
      const versionId = uuidv4();
      const status = input.status || 'draft';

      // Insert quote WITHOUT current_version_id first
      const quoteResult = await client.query(
        `INSERT INTO quotes (id, org_id, quote_number, customer_id, status, created_by)
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING id, created_at, updated_at`,
        [quoteId, input.orgId, input.quoteNumber, input.customerId, status, input.createdBy || null]
      );

      // Insert quote version
      if (hasRulesetSnapshot) {
        await client.query(
          `INSERT INTO quote_versions (
            id, quote_id, version_number, status_snapshot, ruleset_snapshot, currency,
            subtotal, discount_total, tax_total, fees_total, total, margin_percent, created_by
           )
           VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            versionId,
            quoteId,
            status,
            input.metadata || {},
            input.currency || 'USD',
            input.subtotal,
            input.discountTotal,
            input.taxTotal,
            input.feesTotal,
            input.total,
            input.marginPercent ?? null,
            input.createdBy || null
          ]
        );
      } else {
        await client.query(
          `INSERT INTO quote_versions (
            id, quote_id, version_number, status_snapshot, currency,
            subtotal, discount_total, tax_total, fees_total, total, margin_percent, created_by
           )
           VALUES ($1, $2, 1, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
          [
            versionId,
            quoteId,
            status,
            input.currency || 'USD',
            input.subtotal,
            input.discountTotal,
            input.taxTotal,
            input.feesTotal,
            input.total,
            input.marginPercent ?? null,
            input.createdBy || null
          ]
        );
      }

      // Now update quote with current_version_id
      await client.query(
        `UPDATE quotes SET current_version_id = $1 WHERE id = $2`,
        [versionId, quoteId]
      );

      // Insert line items
      for (const item of input.lineItems) {
        // Validate productId - only use if it's a valid UUID, otherwise set to null
        const validProductId = item.productId && 
          /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.productId) 
          ? item.productId 
          : null;

        // Debug logging
        logger.info('Inserting line item', {
          originalProductId: item.productId,
          validatedProductId: validProductId,
          name: item.name,
          sku: item.sku
        });

        await client.query(
          `INSERT INTO quote_line_items (
            id, quote_version_id, product_id, name_snapshot, sku_snapshot,
            quantity, unit_price, cost_basis, line_discount_total, line_tax_total, line_total, configuration
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)`,
          [
            uuidv4(),
            versionId,
            validProductId,
            item.name,
            item.sku || null,
            item.quantity,
            item.unitPrice,
            item.costBasis ?? null,
            item.lineDiscountTotal,
            item.lineTaxTotal,
            item.lineTotal,
            item.configuration || null
          ]
        );
      }

      // Log to event log
      await client.query(
        `INSERT INTO event_log (id, org_id, entity_type, entity_id, event_type, actor_type, actor_id, payload)
         VALUES ($1, $2, 'quote', $3, 'quote_created', 'user', $4, $5)`,
        [uuidv4(), input.orgId, quoteId, input.createdBy || null, JSON.stringify({ quoteNumber: input.quoteNumber, total: input.total })]
      );

      if (!transactionClient) await client.query('COMMIT');

      const quote: Quote = {
        id: quoteId,
        ...input,
        ...profitability,
        status,
        currentVersionId: versionId,
        createdAt: quoteResult.rows[0].created_at,
        updatedAt: quoteResult.rows[0].updated_at,
      };

      logger.info('Quote created', { quoteId, quoteNumber: input.quoteNumber, orgId: input.orgId });
      return quote;
    } catch (error) {
      if (!transactionClient) await client.query('ROLLBACK');
      logger.error('Failed to create quote', { error, orgId: input.orgId });
      throw error;
    } finally {
      if (!transactionClient) client.release();
    }
  }

  /**
   * Get all quotes for an organization
   */
  async getQuotes(orgId: string, limit: number = 100, offset: number = 0): Promise<Quote[]> {
    try {
      const hasRulesetSnapshot = await this.hasQuoteVersionRulesetSnapshotColumn();
      const result = await pool.query(
        `SELECT
          q.id,
          q.org_id as "orgId",
          q.quote_number as "quoteNumber",
          q.customer_id as "customerId",
          c.name as "customerName",
          c.primary_email as "customerEmail",
          q.status,
          q.current_version_id as "currentVersionId",
          q.created_by as "createdBy",
          q.created_at as "createdAt",
          q.updated_at as "updatedAt",
          qv.currency,
          ${hasRulesetSnapshot ? 'qv.ruleset_snapshot' : `'{}'::jsonb`} as metadata,
          qv.subtotal,
          qv.discount_total as "discountTotal",
          qv.tax_total as "taxTotal",
          qv.fees_total as "feesTotal",
          qv.total,
          qv.margin_percent as "marginPercent",
          COALESCE(li.item_count, 0) as "itemCount",
          li.total_cost as "totalCost",
          li.cost_complete as "costComplete"
         FROM quotes q
         LEFT JOIN quote_versions qv ON q.current_version_id = qv.id
         LEFT JOIN customers c ON q.customer_id = c.id
         LEFT JOIN LATERAL (
           SELECT COALESCE(SUM(quantity), 0) as item_count,
                  SUM(cost_basis * quantity) as total_cost,
                  COUNT(*) > 0 AND BOOL_AND(cost_basis IS NOT NULL AND cost_basis >= 0 AND quantity > 0) as cost_complete
           FROM quote_line_items
           WHERE quote_version_id = q.current_version_id
         ) li ON true
         WHERE q.org_id = $1
         ORDER BY q.created_at DESC
         LIMIT $2 OFFSET $3`,
        [orgId, limit, offset]
      );

      const quotes: Quote[] = result.rows.map(row => ({
        id: row.id,
        orgId: row.orgId,
        quoteNumber: row.quoteNumber,
        customerId: row.customerId,
        customerName: row.customerName,
        customerEmail: row.customerEmail,
        status: row.status,
        currentVersionId: row.currentVersionId,
        createdBy: row.createdBy,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        currency: row.currency,
        metadata: row.metadata || undefined,
        subtotal: parseFloat(row.subtotal),
        discountTotal: parseFloat(row.discountTotal),
        taxTotal: parseFloat(row.taxTotal),
        feesTotal: parseFloat(row.feesTotal),
        total: parseFloat(row.total),
        ...quoteProfitability({ total: parseFloat(row.total), taxTotal: parseFloat(row.taxTotal), feesTotal: parseFloat(row.feesTotal) },
          row.costComplete ? row.totalCost : null),
        itemCount: Number(row.itemCount || 0),
        lineItems: [], // Will be loaded separately if needed
      }));

      logger.info('Retrieved quotes', { orgId, count: quotes.length });
      return quotes;
    } catch (error) {
      logger.error('Failed to get quotes', { error, orgId });
      throw error;
    }
  }

  /**
   * Get a single quote by ID with line items
   * A caller-owned client can read a quote before its outer transaction commits.
   */
  async getQuoteById(orgId: string, quoteId: string, transactionClient?: PoolClient): Promise<Quote | null> {
    const client = transactionClient || await pool.connect();

    try {
      const hasRulesetSnapshot = await this.hasQuoteVersionRulesetSnapshotColumn(client);
      // Get quote with customer and version data
      const quoteResult = await client.query(
        `SELECT
          q.id,
          q.org_id as "orgId",
          q.quote_number as "quoteNumber",
          q.customer_id as "customerId",
          c.name as "customerName",
          c.primary_email as "customerEmail",
          q.status,
          q.current_version_id as "currentVersionId",
          q.created_by as "createdBy",
          q.created_at as "createdAt",
          q.updated_at as "updatedAt",
          qv.currency,
          ${hasRulesetSnapshot ? 'qv.ruleset_snapshot' : `'{}'::jsonb`} as metadata,
          qv.subtotal,
          qv.discount_total as "discountTotal",
          qv.tax_total as "taxTotal",
          qv.fees_total as "feesTotal",
          qv.total,
          qv.margin_percent as "marginPercent"
         FROM quotes q
         LEFT JOIN quote_versions qv ON q.current_version_id = qv.id
         LEFT JOIN customers c ON q.customer_id = c.id
         WHERE q.id = $1 AND q.org_id = $2`,
        [quoteId, orgId]
      );

      if (quoteResult.rows.length === 0) {
        return null;
      }

      const row = quoteResult.rows[0];

      // Get line items
      const lineItemsResult = await client.query(
        `SELECT
          id,
          product_id as "productId",
          name_snapshot as "name",
          sku_snapshot as "sku",
          quantity,
          unit_price as "unitPrice",
          cost_basis as "costBasis",
          line_discount_total as "lineDiscountTotal",
          line_tax_total as "lineTaxTotal",
          line_total as "lineTotal",
          configuration
         FROM quote_line_items
         WHERE quote_version_id = $1
         ORDER BY created_at`,
        [row.currentVersionId]
      );

      const quote: Quote = {
        id: row.id,
        orgId: row.orgId,
        quoteNumber: row.quoteNumber,
        customerId: row.customerId,
        customerName: row.customerName,
        customerEmail: row.customerEmail,
        status: row.status,
        currentVersionId: row.currentVersionId,
        createdBy: row.createdBy,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
        currency: row.currency,
        metadata: row.metadata || undefined,
        subtotal: parseFloat(row.subtotal),
        discountTotal: parseFloat(row.discountTotal),
        taxTotal: parseFloat(row.taxTotal),
        feesTotal: parseFloat(row.feesTotal),
        total: parseFloat(row.total),
        ...quoteProfitability({ total: parseFloat(row.total), taxTotal: parseFloat(row.taxTotal), feesTotal: parseFloat(row.feesTotal) },
          snapshotCost(lineItemsResult.rows.map(item => ({ costBasis: item.costBasis == null ? null : parseFloat(item.costBasis), quantity: parseFloat(item.quantity) })))),
        lineItems: lineItemsResult.rows.map(item => ({
          id: item.id,
          productId: item.productId,
          name: item.name,
          sku: item.sku,
          quantity: parseFloat(item.quantity),
          unitPrice: parseFloat(item.unitPrice),
          costBasis: item.costBasis == null ? null : parseFloat(item.costBasis),
          lineDiscountTotal: parseFloat(item.lineDiscountTotal),
          lineTaxTotal: parseFloat(item.lineTaxTotal),
          lineTotal: parseFloat(item.lineTotal),
          configuration: item.configuration,
        })),
      };

      return quote;
    } catch (error) {
      logger.error('Failed to get quote', { error, quoteId, orgId });
      throw error;
    } finally {
      if (!transactionClient) client.release();
    }
  }

  /**
   * Update quote status
   */
  async updateQuoteStatus(orgId: string, quoteId: string, status: string, userId?: string, transactionClient?: PoolClient): Promise<boolean> {
    const client = transactionClient || await pool.connect();

    try {
      if (!transactionClient) await client.query('BEGIN');

      // Get current status
      const current = await client.query(
        'SELECT status FROM quotes WHERE id = $1 AND org_id = $2',
        [quoteId, orgId]
      );

      if (current.rows.length === 0) {
        if (!transactionClient) await client.query('ROLLBACK');
        return false;
      }

      const oldStatus = current.rows[0].status;

      // Update status
      await client.query(
        'UPDATE quotes SET status = $1, updated_at = NOW() WHERE id = $2 AND org_id = $3',
        [status, quoteId, orgId]
      );

      // Log status change
      await client.query(
        `INSERT INTO quote_status_history (id, quote_id, from_status, to_status, actor_type, actor_id)
         VALUES ($1, $2, $3, $4, 'user', $5)`,
        [uuidv4(), quoteId, oldStatus, status, userId || null]
      );

      // Log to event log
      await client.query(
        `INSERT INTO event_log (id, org_id, entity_type, entity_id, event_type, actor_type, actor_id, payload)
         VALUES ($1, $2, 'quote', $3, 'quote_status_changed', 'user', $4, $5)`,
        [uuidv4(), orgId, quoteId, userId || null, JSON.stringify({ from: oldStatus, to: status })]
      );

      if (!transactionClient) await client.query('COMMIT');

      logger.info('Quote status updated', { quoteId, orgId, oldStatus, newStatus: status });
      return true;
    } catch (error) {
      if (!transactionClient) await client.query('ROLLBACK');
      logger.error('Failed to update quote status', { error, quoteId, orgId });
      throw error;
    } finally {
      if (!transactionClient) client.release();
    }
  }

  /**
   * Delete quote
   */
  async deleteQuote(orgId: string, quoteId: string): Promise<boolean> {
    try {
      const result = await pool.query(
        'DELETE FROM quotes WHERE id = $1 AND org_id = $2',
        [quoteId, orgId]
      );

      const deleted = result.rowCount ? result.rowCount > 0 : false;

      if (deleted) {
        logger.info('Quote deleted', { quoteId, orgId });
      } else {
        logger.warn('Quote not found for deletion', { quoteId, orgId });
      }

      return deleted;
    } catch (error) {
      logger.error('Failed to delete quote', { error, quoteId, orgId });
      throw error;
    }
  }
}

export default new QuotesService();
