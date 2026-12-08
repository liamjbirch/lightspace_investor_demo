import crypto from 'crypto';
import { logger } from '../utils/logger';
import { invokeBedrockModel } from './bedrockService';
import { db, Product } from './databaseService';
import { getPool } from '../config/database';
import quotesService, { QuoteInput } from './quotesService';

export interface VoiceTurn {
  role: 'user' | 'assistant';
  text: string;
}

export interface VoiceTurnRequest {
  transcript: string;
  history: VoiceTurn[];
  customerPhone: string;
  callId: string;
}

export type VoiceTurnResult =
  | { done: false; nextQuestion: string }
  | { done: true; summary: string };

interface VoiceContext {
  orgId: string;
  defaultUserEmail: string;
  defaultUserId: string;
}

async function resolveVoiceContext(userEmail: string = 'hugo@codestacksystems.com'): Promise<VoiceContext | null> {
  try {
    const result = await getPool().query(
      `SELECT u.org_id, u.id, u.email
       FROM users u
       WHERE u.email = $1
       LIMIT 1`,
      [userEmail],
    );

    if (!result.rows[0]) return null;

    return {
      orgId: result.rows[0].org_id,
      defaultUserEmail: result.rows[0].email,
      defaultUserId: result.rows[0].id,
    };
  } catch (error) {
    logger.error('resolveVoiceContext failed', { error, userEmail });
    return null;
  }
}

export async function getVoiceAvailableProducts(limit = 8, userEmail?: string): Promise<string[]> {
  const context = await resolveVoiceContext(userEmail || 'hugo@codestacksystems.com');
  if (!context) {
    logger.error('No org context found for available voice products');
    return [];
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 8, 20));
  const result = await getPool().query<{ name: string }>(
    `SELECT name
     FROM products
     WHERE org_id = $1
       AND name IS NOT NULL
       AND TRIM(name) <> ''
     ORDER BY name
     LIMIT $2`,
    [context.orgId, safeLimit],
  );

  return result.rows
    .map((p) => String(p.name || '').trim())
    .filter(Boolean);
}

interface AIVoiceIncomplete {
  done: false;
  nextQuestion: string;
}

interface AIVoiceComplete {
  done: true;
  customerName: string;
  lineItems: Array<{ productName: string; sku: string; quantity: number }>;
}

async function analyzeVoiceConversation(
  transcript: string,
  history: VoiceTurn[],
  products: Product[],
): Promise<AIVoiceIncomplete | AIVoiceComplete> {
  const catalogSummary = products.slice(0, 80).map((p) => ({
    name: p.name,
    sku: p.sku || '',
    listPrice: Number(p.listPrice || 0),
  }));

  const historyText = history.length
    ? history
        .map((t) => `${t.role === 'user' ? 'Customer' : 'Assistant'}: ${t.text}`)
        .join('\n')
    : '(none)';

  const prompt = `You are a voice quote assistant for DocuScout. You are on a phone call collecting information to create a product quote.

CONVERSATION SO FAR:
${historyText}

LATEST CUSTOMER RESPONSE: "${transcript}"

AVAILABLE PRODUCT CATALOG:
${JSON.stringify(catalogSummary, null, 2)}

YOUR TASK:
1. Review the entire conversation to determine what has been collected:
   - customerName (required — person or company to quote for)
   - lineItems: array of {productName, sku, quantity} — only products that clearly match the catalog
2. Determine what required information is still missing:
   - customerName must be provided and non-empty
   - At least one product from the catalog with a confirmed positive quantity is required
3. If anything is missing, ask ONE short question (max 22 words, plain speech, no markdown).
4. Always respond in ENGLISH.
5. If the customer asks what products are available, answer with a short spoken list (max 8 product names) and then ask which one they want.
6. Parse quantities from both digits and words (e.g., "2 laptops", "two laptops", "ten monitors").
7. Do NOT invent products that are not in the catalog. If the customer mentions a product not in the catalog, ask them to clarify.
8. When ALL required info is present, respond with done=true.

Return ONLY valid JSON — no explanation, no markdown:

If still collecting:
{"done": false, "nextQuestion": "What is the customer name?"}

If all info is present:
{"done": true, "customerName": "...", "lineItems": [{"productName": "...", "sku": "...", "quantity": 5}]}`;

  const response = await Promise.race([
    invokeBedrockModel(
      [{ role: 'user', content: prompt }],
      150,
      'You are a voice quote assistant. Return strict JSON only.',
      0.1,
    ),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Voice AI timed out after 10s')), 10000),
    ),
  ]);

  const text = (response.content as Array<{ text?: string }>)
    ?.map((p) => p.text || '')
    .join('\n')
    .trim() || '';

  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) {
    throw new Error('Voice AI did not return valid JSON');
  }

  return JSON.parse(jsonMatch[0]) as AIVoiceIncomplete | AIVoiceComplete;
}

export async function processVoiceTurn(req: VoiceTurnRequest): Promise<VoiceTurnResult> {
  logger.info('Voice conversation turn', {
    callId: req.callId,
    historyLength: req.history.length,
    transcriptPreview: req.transcript.slice(0, 80),
  });

  const context = await resolveVoiceContext();
  if (!context) {
    logger.error('No org context found for voice conversation');
    return {
      done: true,
      summary: 'Sorry, the system is not configured. Please call back later.',
    };
  }

  const products = await db.getProducts(context.defaultUserEmail, { limit: 200, offset: 0 });
  if (!products.length) {
    return {
      done: true,
      summary: 'The product catalog is empty. Please contact support to set up your account.',
    };
  }

  const aiResult = await analyzeVoiceConversation(req.transcript, req.history, products).catch(
    (error): AIVoiceIncomplete => {
      logger.warn('Voice AI analysis failed', {
        error: error instanceof Error ? error.message : String(error),
        callId: req.callId,
      });
      return {
        done: false,
        nextQuestion: 'Sorry, I had trouble understanding that. Could you please repeat?',
      };
    },
  );

  if (aiResult.done === false) {
    return { done: false, nextQuestion: aiResult.nextQuestion };
  }

  // All info collected — create the quote
  const { customerName, lineItems } = aiResult;

  const matchedLineItems = lineItems
    .map((item) => {
      const product =
        products.find((p) => p.name === item.productName) ||
        products.find((p) => p.sku === item.sku) ||
        products.find((p) =>
          p.name.toLowerCase().includes(item.productName.toLowerCase()),
        );
      if (!product) {
        logger.warn('Voice quote: product not matched', { productName: item.productName });
        return null;
      }
      const qty = Math.round(Number(item.quantity));
      return qty > 0 ? { product, quantity: qty } : null;
    })
    .filter((item): item is { product: Product; quantity: number } => !!item);

  if (!matchedLineItems.length) {
    return {
      done: false,
      nextQuestion: 'I could not find those products in our catalog. Which products would you like to quote?',
    };
  }

  const lineItemsForQuote: QuoteInput['lineItems'] = matchedLineItems.map(({ product, quantity }) => {
    const unitPrice = Number(product.listPrice || 0);
    const lineTotal = Number((unitPrice * quantity).toFixed(2));
    return {
      productId: product.id,
      name: product.name,
      sku: product.sku,
      quantity,
      unitPrice,
      costBasis: Number(product.costPrice || 0),
      lineDiscountTotal: 0,
      lineTaxTotal: 0,
      lineTotal,
    };
  });

  const subtotal = Number(
    lineItemsForQuote.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2),
  );
  const total = Number(
    lineItemsForQuote.reduce((sum, item) => sum + item.lineTotal, 0).toFixed(2),
  );
  const totalCost = lineItemsForQuote.reduce(
    (sum, item) => sum + (item.costBasis || 0) * item.quantity,
    0,
  );
  const marginPercent =
    total > 0 ? Number((((total - totalCost) / total) * 100).toFixed(2)) : 0;

  const quoteNumber = `VOICE-${Date.now()}`;

  try {
    const quote = await quotesService.createQuote({
      orgId: context.orgId,
      customerId: crypto.randomUUID(),
      customerName,
      quoteNumber,
      status: 'draft',
      subtotal,
      discountTotal: 0,
      taxTotal: 0,
      feesTotal: 0,
      total,
      marginPercent,
      currency: 'USD',
      lineItems: lineItemsForQuote,
      createdBy: context.defaultUserId || undefined,
      metadata: {
        source: 'voice_chime',
        customerPhone: req.customerPhone,
        callId: req.callId,
      },
    });

    const itemSummary = matchedLineItems
      .map(({ product, quantity }) => `${quantity} ${product.name}`)
      .join(', ');

    const summary = `Great! I created quote ${quote.quoteNumber} for ${customerName} with ${itemSummary}. The total is ${total.toFixed(2)} dollars. You can review it in DocuScout. Goodbye!`;

    logger.info('Voice quote created', {
      quoteId: quote.id,
      quoteNumber: quote.quoteNumber,
      callId: req.callId,
    });

    return { done: true, summary };
  } catch (error) {
    logger.error('Voice quote creation failed', {
      error: error instanceof Error ? error.message : String(error),
      callId: req.callId,
    });
    return {
      done: true,
      summary: 'I collected your information but had trouble saving the quote. Please contact us and we will create it manually.',
    };
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Create quote directly from Lambda-extracted data (fire-and-forget path)
// Accepts { customerName, lineItems: [{name, qty}], fromNumber, callId }
// ─────────────────────────────────────────────────────────────────────────────

export async function createVoiceQuoteFromItems(
  customerName: string,
  lineItems: Array<{ name: string; qty: number }>,
  fromNumber: string,
  callId: string,
  userEmail?: string,
): Promise<{ quoteNumber: string; total: number }> {
  const context = await resolveVoiceContext(userEmail || 'hugo@codestacksystems.com');
  if (!context) throw new Error('Could not resolve voice org context');

  const pool = getPool();
  const productsResult = await pool.query<Product>(
    `SELECT id, name, sku, list_price AS "listPrice", cost_price AS "costPrice"
     FROM products WHERE org_id = $1 ORDER BY name LIMIT 200`,
    [context.orgId],
  );
  const products = productsResult.rows;

  const matchedLineItems = lineItems
    .map((item) => {
      const lower = item.name.toLowerCase();
      const product =
        products.find((p) => p.name.toLowerCase() === lower) ||
        products.find((p) => p.name.toLowerCase().includes(lower)) ||
        products.find((p) => lower.includes(p.name.toLowerCase()));
      if (!product) {
        logger.warn('createVoiceQuoteFromItems: product not matched', { name: item.name });
        return null;
      }
      const qty = Math.round(Number(item.qty));
      return qty > 0 ? { product, quantity: qty } : null;
    })
    .filter((item): item is { product: Product; quantity: number } => !!item);

  if (!matchedLineItems.length) {
    throw new Error('No products matched from voice line items');
  }

  const lineItemsForQuote: QuoteInput['lineItems'] = matchedLineItems.map(({ product, quantity }) => {
    const unitPrice = Number(product.listPrice || 0);
    const lineTotal = Number((unitPrice * quantity).toFixed(2));
    return {
      productId: product.id,
      name: product.name,
      sku: product.sku,
      quantity,
      unitPrice,
      costBasis: Number(product.costPrice || 0),
      lineDiscountTotal: 0,
      lineTaxTotal: 0,
      lineTotal,
    };
  });

  const subtotal = Number(lineItemsForQuote.reduce((s, i) => s + i.unitPrice * i.quantity, 0).toFixed(2));
  const total = Number(lineItemsForQuote.reduce((s, i) => s + i.lineTotal, 0).toFixed(2));
  const totalCost = lineItemsForQuote.reduce((s, i) => s + (i.costBasis || 0) * i.quantity, 0);
  const marginPercent = total > 0 ? Number((((total - totalCost) / total) * 100).toFixed(2)) : 0;
  const quoteNumber = `VOICE-${Date.now()}`;

  const quote = await quotesService.createQuote({
    orgId: context.orgId,
    customerId: crypto.randomUUID(),
    customerName,
    quoteNumber,
    status: 'draft',
    subtotal,
    discountTotal: 0,
    taxTotal: 0,
    feesTotal: 0,
    total,
    marginPercent,
    currency: 'USD',
    lineItems: lineItemsForQuote,
    createdBy: context.defaultUserId || undefined,
    metadata: { source: 'voice_chime', customerPhone: fromNumber, callId },
  });

  logger.info('Voice quote created (async path)', { quoteId: quote.id, quoteNumber: quote.quoteNumber, callId });
  return { quoteNumber: quote.quoteNumber, total };
}
