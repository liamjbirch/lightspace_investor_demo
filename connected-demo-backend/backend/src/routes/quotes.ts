import express, { Request, Response } from 'express';
import crypto from 'crypto';
import { logger } from '../utils/logger';
import quotesService, { QuoteInput } from '../services/quotesService';
import { getOrCreateUser } from '../utils/initializeDatabase';
import {
  validateQuoteInput,
  validateStatusUpdate,
  validateQuoteQuery,
  validateUUIDParam,
} from '../validators/quoteValidation';
import { ZodError } from 'zod';
import { getRequiredUserIdentifier } from '../utils/requestUser';

const router = express.Router();

// Helper function to get user from header (now using real database users)
const getUserFromHeader = async (req: Request) => {
  const userIdentifier = getRequiredUserIdentifier(req);
  const user = await getOrCreateUser(userIdentifier);
  return { 
    id: user.id, 
    organizationId: user.orgId,
    email: user.email,
    name: user.name 
  };
};

// Test endpoint to check if quotes service works
router.get('/test', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await getUserFromHeader(req);
    const orgId = user.organizationId;
    const quotes = await quotesService.getQuotes(orgId, 10, 0);
    res.json({
      success: true,
      count: quotes.length,
      quotes: quotes.slice(0, 3), // First 3 quotes only
      user: { id: user.id, name: user.name, email: user.email, orgId: user.organizationId },
      message: 'Quotes service is working'
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to test quotes service',
      message: error.message
    });
  }
});

// Test endpoint to create a simple quote
router.post('/test', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await getUserFromHeader(req);
    
    const testQuoteData: QuoteInput = {
      orgId: user.organizationId,
      customerId: user.id, // Use the user as customer for testing
      customerName: user.name,
      customerEmail: user.email,
      quoteNumber: `Q-TEST-${Date.now()}`,
      status: 'draft',
      subtotal: 100.00,
      discountTotal: 0,
      taxTotal: 8.25,
      feesTotal: 0,
      total: 108.25,
      currency: 'USD',
      lineItems: [
        {
          name: 'Test Product',
          sku: 'TEST-001',
          quantity: 1,
          unitPrice: 100.00,
          lineDiscountTotal: 0,
          lineTaxTotal: 8.25,
          lineTotal: 108.25
        }
      ],
      createdBy: user.id
    };

    const quote = await quotesService.createQuote(testQuoteData);

    res.status(201).json({
      success: true,
      quote,
      message: 'Test quote created successfully'
    });
  } catch (error: any) {
    res.status(500).json({
      success: false,
      error: 'Failed to create test quote',
      message: error.message
    });
  }
});

/**
 * POST /api/quotes
 * Create a new quote
 */
router.post('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await getUserFromHeader(req);
    const orgId = user.organizationId;

    // Validate input with Zod
    const validatedData = validateQuoteInput(req.body);

    // Add user context and required defaults
    const providedCustomerId = validatedData.customerId;
    const isValidUuid = typeof providedCustomerId === 'string'
      ? /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(providedCustomerId)
      : false;
    const customerId = isValidUuid ? providedCustomerId : crypto.randomUUID();

    const quoteData: QuoteInput = {
      orgId,
      customerId,
      customerName: validatedData.customerName || 'Unknown Customer',
      customerEmail: validatedData.customerEmail,
      quoteNumber: validatedData.quoteNumber || `QT-${Date.now()}`,
      status: validatedData.status || 'draft',
      subtotal: validatedData.subtotal || 0,
      discountTotal: validatedData.discountTotal || 0,
      taxTotal: validatedData.taxTotal || 0,
      feesTotal: validatedData.feesTotal || 0,
      total: validatedData.total ?? validatedData.subtotal ?? 0,
      marginPercent: validatedData.marginPercent,
      currency: validatedData.currency || 'USD',
      lineItems: (validatedData.lineItems || []).map(item => ({
        productId: item.productId || crypto.randomUUID(),
        name: item.name || 'Unknown Product',
        sku: item.sku || '',
        quantity: item.quantity || 1,
        unitPrice: item.unitPrice || 0,
        costBasis: item.costBasis ?? null,
        lineDiscountTotal: item.lineDiscountTotal || 0,
        lineTaxTotal: item.lineTaxTotal || 0,
        lineTotal: item.lineTotal ?? (item.quantity || 1) * (item.unitPrice || 0),
        configuration: item.configuration,
      })),
      createdBy: user.id,
      metadata: {
        ...(validatedData.metadata || {}),
        ...(isValidUuid ? {} : { externalCustomerId: providedCustomerId || null }),
      },
    };

    const quote = await quotesService.createQuote(quoteData);

    logger.info('Quote created via API', {
      quoteId: quote.id,
      quoteNumber: quote.quoteNumber,
      userId: user.id,
      orgId,
    });

    res.status(201).json({
      success: true,
      quote,
    });
  } catch (error) {
    // Handle validation errors
    if (error instanceof ZodError) {
      logger.warn('Quote validation failed', {
        errors: error.errors,
        userId: req.user?.id,
      });
      res.status(400).json({
        success: false,
        error: 'Validation failed',
        details: error.errors.map(err => ({
          field: err.path.join('.'),
          message: err.message,
        })),
      });
      return;
    }

    logger.error('Failed to create quote via API', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId: req.user?.id,
    });
    res.status(500).json({
      success: false,
      error: 'Failed to create quote',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/quotes
 * Get all quotes for the user's organization
 */
router.get('/', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await getUserFromHeader(req);
    const orgId = user.organizationId;

    // Validate query parameters
    const { limit, offset } = validateQuoteQuery(req.query);

    const quotes = await quotesService.getQuotes(orgId, limit || 100, offset || 0);

    logger.info('Quotes retrieved via API', {
      userId: user.id,
      orgId,
      count: quotes.length,
    });

    res.json({
      success: true,
      quotes,
      pagination: {
        limit,
        offset,
        total: quotes.length,
      },
    });
  } catch (error) {
    logger.error('Failed to get quotes via API', {
      error: error instanceof Error ? error.message : 'Unknown error',
      userId: req.user?.id,
    });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve quotes',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/quotes/:id
 * Get a single quote by ID with line items
 */
router.get('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await getUserFromHeader(req);
    const orgId = user.organizationId;

    // Validate UUID parameter
    const { id: quoteId } = validateUUIDParam(req.params);

    const quote = await quotesService.getQuoteById(orgId, quoteId);

    if (!quote) {
      res.status(404).json({
        success: false,
        error: 'Quote not found',
      });
      return;
    }

    logger.info('Quote retrieved via API', {
      quoteId,
      userId: user.id,
      orgId,
    });

    res.json({
      success: true,
      quote,
    });
  } catch (error) {
    logger.error('Failed to get quote via API', {
      error: error instanceof Error ? error.message : 'Unknown error',
      quoteId: req.params.id,
      userId: req.user?.id,
    });
    res.status(500).json({
      success: false,
      error: 'Failed to retrieve quote',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * PUT /api/quotes/:id/status
 * Update quote status
 */
router.put('/:id/status', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await getUserFromHeader(req);
    const orgId = user.organizationId;

    // Validate UUID parameter and status
    const { id: quoteId } = validateUUIDParam(req.params);
    const { status } = validateStatusUpdate(req.body);

    const updated = await quotesService.updateQuoteStatus(orgId, quoteId, status, user.id);

    if (!updated) {
      res.status(404).json({
        success: false,
        error: 'Quote not found',
      });
      return;
    }

    logger.info('Quote status updated via API', {
      quoteId,
      status,
      userId: user.id,
      orgId,
    });

    res.json({
      success: true,
      message: 'Quote status updated',
    });
  } catch (error) {
    logger.error('Failed to update quote status via API', {
      error: error instanceof Error ? error.message : 'Unknown error',
      quoteId: req.params.id,
      userId: req.user?.id,
    });
    res.status(500).json({
      success: false,
      error: 'Failed to update quote status',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/quotes/:id
 * Delete a quote
 */
router.delete('/:id', async (req: Request, res: Response): Promise<void> => {
  try {
    const user = await getUserFromHeader(req);
    const orgId = user.organizationId;

    // Validate UUID parameter
    const { id: quoteId } = validateUUIDParam(req.params);

    const deleted = await quotesService.deleteQuote(orgId, quoteId);

    if (!deleted) {
      res.status(404).json({
        success: false,
        error: 'Quote not found',
      });
      return;
    }

    logger.info('Quote deleted via API', {
      quoteId,
      userId: user.id,
      orgId,
    });

    res.json({
      success: true,
      message: 'Quote deleted',
    });
  } catch (error) {
    logger.error('Failed to delete quote via API', {
      error: error instanceof Error ? error.message : 'Unknown error',
      quoteId: req.params.id,
      userId: req.user?.id,
    });
    res.status(500).json({
      success: false,
      error: 'Failed to delete quote',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
