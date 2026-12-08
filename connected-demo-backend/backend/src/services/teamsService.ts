import { TurnContext, ConversationReference } from 'botbuilder';
import crypto from 'crypto';
import { logger } from '../utils/logger';
import quotesService from './quotesService';
import { db, Product, BusinessRule } from './databaseService';
import { invokeBedrockModel } from './bedrockService';
import { getPool } from '../config/database';

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

interface TeamsConnectionContext {
  orgId: string;
  defaultUserEmail: string;
  defaultUserId?: string;
  defaultUserName?: string;
  tenantId?: string;
}

interface TeamsIntentAnalysis {
  intent: 'create_quote' | 'quote_lookup' | 'product_lookup' | 'pricing_rules' | 'stats' | 'help' | 'general_chat';
  query?: string;
  responseText?: string;
}

interface TeamsConversationState {
  turns: Array<{ role: 'user' | 'assistant'; text: string }>;
  updatedAt: number;
}

interface ParsedTeamsQuoteLineItem {
  productName: string;
  sku?: string | null;
  quantity?: number | null;
}

interface ParsedTeamsQuoteRequest {
  customerName?: string | null;
  customerEmail?: string | null;
  company?: string | null;
  lineItems: ParsedTeamsQuoteLineItem[];
  unknownProducts: string[];
  discountPercent?: number | null;
  discountReason?: string | null;
  specialInstructions?: string | null;
  missingFields?: string[];
}

// ---------------------------------------------------------------------------
// Conversation memory (in-process, single tenant)
// ---------------------------------------------------------------------------

const teamsConversationStore = new Map<string, TeamsConversationState>();

function getConversationKey(tenantId: string | undefined, conversationId: string | undefined, userId: string | undefined): string | null {
  if (!conversationId) return null;
  return [tenantId || 'no-tenant', conversationId, userId || 'no-user'].join(':');
}

function getConversationContext(key: string | null): string {
  if (!key) return '';
  const state = teamsConversationStore.get(key);
  if (!state) return '';
  if (Date.now() - state.updatedAt > 30 * 60 * 1000) {
    teamsConversationStore.delete(key);
    return '';
  }
  return state.turns
    .slice(-6)
    .map((t) => `${t.role === 'user' ? 'User' : 'Assistant'}: ${t.text}`)
    .join('\n');
}

function appendConversationTurn(key: string | null, role: 'user' | 'assistant', text: string) {
  if (!key || !text.trim()) return;
  const existing = teamsConversationStore.get(key) || { turns: [], updatedAt: Date.now() };
  existing.turns.push({ role, text: text.trim().slice(0, 1000) });
  existing.turns = existing.turns.slice(-8);
  existing.updatedAt = Date.now();
  teamsConversationStore.set(key, existing);
}

// ---------------------------------------------------------------------------
// DB context resolution
// ---------------------------------------------------------------------------

async function resolveTeamsContext(tenantId?: string): Promise<TeamsConnectionContext | null> {
  const baseQuery = `
    SELECT ic.org_id, ic.settings
    FROM integration_connections ic
    LEFT JOIN integration_providers ip ON ic.provider_id = ip.id
    WHERE ic.status = 'connected' AND ip.name = 'MicrosoftTeams'
    ORDER BY ic.connected_at DESC
    LIMIT 1
  `;

  const tenantQuery = `
    SELECT ic.org_id, ic.settings
    FROM integration_connections ic
    LEFT JOIN integration_providers ip ON ic.provider_id = ip.id
    WHERE ic.status = 'connected'
      AND ip.name = 'MicrosoftTeams'
      AND ic.settings ->> 'tenantId' = $1
    ORDER BY ic.connected_at DESC
    LIMIT 1
  `;

  const result = tenantId
    ? await getPool().query(tenantQuery, [tenantId])
    : await getPool().query(baseQuery);

  const fallback =
    tenantId && result.rows.length === 0
      ? await getPool().query(baseQuery)
      : result;

  const row = fallback.rows[0];
  if (!row) return null;

  const settings = typeof row.settings === 'string' ? JSON.parse(row.settings) : row.settings || {};
  let defaultUserEmail = settings.defaultUserEmail || '';
  let defaultUserId = '';
  let defaultUserName = '';

  if (defaultUserEmail) {
    const byEmail = await getPool().query(
      `SELECT id, name, email FROM users WHERE org_id = $1 AND LOWER(email) = LOWER($2) LIMIT 1`,
      [row.org_id, defaultUserEmail]
    );
    if (byEmail.rows[0]) {
      defaultUserId = byEmail.rows[0].id || '';
      defaultUserName = byEmail.rows[0].name || '';
      defaultUserEmail = byEmail.rows[0].email || defaultUserEmail;
    }
  }

  if (!defaultUserId) {
    const first = await getPool().query(
      'SELECT id, name, email FROM users WHERE org_id = $1 ORDER BY created_at ASC LIMIT 1',
      [row.org_id]
    );
    defaultUserId = first.rows[0]?.id || '';
    defaultUserName = first.rows[0]?.name || '';
    defaultUserEmail = defaultUserEmail || first.rows[0]?.email || '';
  }

  return {
    orgId: row.org_id,
    defaultUserEmail,
    defaultUserId,
    defaultUserName,
    tenantId: settings.tenantId,
  };
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatCurrency(value: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(Number(value || 0));
}

function quoteStatusEmoji(status?: string) {
  switch (status) {
    case 'approved': return '✅';
    case 'sent': return '📤';
    case 'rejected': return '❌';
    case 'pending_approval': return '⏳';
    default: return '📝';
  }
}

function normalizeInput(text: string): string {
  // strip Teams @mention XML tags and extra whitespace
  return text.replace(/<at>[^<]*<\/at>/gi, '').replace(/\s+/g, ' ').trim();
}

function clampDiscountPercent(value: number | null | undefined): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Number(value || 0)));
}

function buildHelpText(): string {
  return [
    '**DocuScout for Microsoft Teams**',
    '',
    'Chat naturally — I can help you with quotes, products, and pricing rules:',
    '• `show me the latest quotes` — retrieve quotes',
    '• `quotes for Acme` — find quotes by customer',
    '• `show products for laptops` — search catalog',
    '• `create quote for Acme Corp with 3 Laptop Pro` — draft an AI quote',
    '• `show pricing rules for discounts` — business rules',
    '• `stats` — quote pipeline summary',
  ].join('\n');
}

// ---------------------------------------------------------------------------
// Intent analysis
// ---------------------------------------------------------------------------

async function analyzeIntent(inputText: string, conversationContext = ''): Promise<TeamsIntentAnalysis> {
  const prompt = `You are the conversational Teams bot router for DocuScout, a CPQ and AI Quote assistant.

Recent conversation context:
${conversationContext || '(none)'}

User message:
"""
${inputText}
"""

Return ONLY valid JSON with this shape:
{
  "intent": "create_quote" | "quote_lookup" | "product_lookup" | "pricing_rules" | "stats" | "help" | "general_chat",
  "query": string,
  "responseText": string
}

Rules:
- Use "create_quote" when the user wants to create, draft, or continue building a quote.
- Use "quote_lookup" when the user wants to search or review existing quotes.
- Use "product_lookup" when the user asks about products, catalog, SKUs, or pricing.
- Use "pricing_rules" when the user asks about discount rules, markups, or approval thresholds.
- Use "stats" for pipeline, totals, or analytics.
- Use "help" when the user asks what the bot can do.
- Use "general_chat" for greetings or ambiguous messages.
- For "general_chat" or "help", set "responseText" to a short helpful reply in the same language as the user.
- For lookup intents, "query" must contain only the meaningful search target (customer name, product, SKU).
- If asking for a general list with no filter, set "query" to an empty string.
- Never return markdown code fences. Return JSON only.`;

  try {
    const response = await Promise.race([
      invokeBedrockModel(
        [{ role: 'user', content: prompt }],
        120,
        'You classify Teams messages for DocuScout and return strict JSON only.',
        0.1,
      ),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Teams intent analysis timed out')), 9000)
      ),
    ]);

    const text = response.content?.map((p) => p.text || '').join('\n').trim() || '';
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('No JSON in intent response');

    const parsed = JSON.parse(jsonMatch[0]);
    const validIntents = ['create_quote', 'quote_lookup', 'product_lookup', 'pricing_rules', 'stats', 'help', 'general_chat'];
    const intent = validIntents.includes(parsed.intent) ? parsed.intent : 'general_chat';

    return {
      intent,
      query: typeof parsed.query === 'string' ? parsed.query.trim() : inputText,
      responseText: typeof parsed.responseText === 'string' ? parsed.responseText.trim() : '',
    };
  } catch (error) {
    logger.warn('Teams intent analysis failed', {
      error: error instanceof Error ? error.message : String(error),
    });
    return { intent: 'general_chat', query: inputText, responseText: '' };
  }
}

// ---------------------------------------------------------------------------
// Lookup handlers
// ---------------------------------------------------------------------------

async function handleQuoteLookup(orgId: string, rawQuery: string): Promise<string> {
  const quotes = await quotesService.getQuotes(orgId, 25, 0);
  const query = normalizeInput(rawQuery).toLowerCase();
  const filtered = query
    ? quotes.filter(
        (q) =>
          q.quoteNumber?.toLowerCase().includes(query) ||
          q.customerName?.toLowerCase().includes(query) ||
          q.customerEmail?.toLowerCase().includes(query)
      )
    : quotes;

  if (!filtered.length) {
    return `I couldn't find any quotes matching **${rawQuery || 'your request'}**.`;
  }

  return [
    query ? `**Matching quotes for** \`${rawQuery}\`` : '**Latest quotes**',
    ...filtered.slice(0, 5).map(
      (q) =>
        `${quoteStatusEmoji(q.status)} **${q.quoteNumber}** — ${q.customerName || 'Unknown'} — ${formatCurrency(q.total)} — \`${q.status}\``
    ),
  ].join('\n\n');
}

async function handleProductLookup(userEmail: string, rawQuery: string): Promise<string> {
  const query = normalizeInput(rawQuery).toLowerCase();
  const products = await db.getProducts(userEmail, {
    search: query || undefined,
    limit: 10,
    offset: 0,
  });

  if (!products.length) {
    return `I couldn't find any products matching **${query || rawQuery || 'your request'}**.`;
  }

  return [
    query ? `**Products matching** \`${query}\`` : '**Latest products**',
    ...products.slice(0, 8).map(
      (p) =>
        `• **${p.name}** (${p.sku}) — Sell: **${formatCurrency(p.listPrice)}** | Cost: **${formatCurrency(p.costPrice)}**${p.category ? ` | ${p.category}` : ''}`
    ),
  ].join('\n\n');
}

async function handlePricingRuleLookup(userEmail: string, rawQuery: string): Promise<string> {
  const rules = await db.getBusinessRules(userEmail);
  const query = normalizeInput(rawQuery).toLowerCase();
  const filtered = query
    ? rules.filter((r) =>
        [r.name, r.description, r.category, JSON.stringify(r.inputs || []), JSON.stringify(r.outputs || [])].some(
          (f) => String(f || '').toLowerCase().includes(query)
        )
      )
    : rules;

  if (!filtered.length) {
    return `I couldn't find any pricing rules matching **${rawQuery || 'your request'}**.`;
  }

  return [
    query ? `**Pricing rules matching** \`${rawQuery}\`` : '**Pricing rules**',
    ...filtered.slice(0, 8).map(
      (r) =>
        `• **${r.name}** — ${r.category || 'rule'} — priority **${r.priority}** — ${r.enabled ? 'enabled' : 'disabled'}\n  ${r.description || ''}`
    ),
  ].join('\n\n');
}

async function handleStats(orgId: string): Promise<string> {
  const quotes = await quotesService.getQuotes(orgId, 100, 0);
  const totalValue = quotes.reduce((sum, q) => sum + Number(q.total || 0), 0);
  return [
    '**DocuScout quote summary**',
    `• Total quotes: **${quotes.length}**`,
    `• Drafts: **${quotes.filter((q) => q.status === 'draft').length}**`,
    `• Pending approval: **${quotes.filter((q) => q.status === 'pending_approval').length}**`,
    `• Sent: **${quotes.filter((q) => q.status === 'sent').length}**`,
    `• Total pipeline value: **${formatCurrency(totalValue)}**`,
  ].join('\n');
}

// ---------------------------------------------------------------------------
// AI quote creation
// ---------------------------------------------------------------------------

async function extractQuoteRequestWithAI(
  rawRequest: string,
  products: Product[],
  businessRules: BusinessRule[] = [],
): Promise<ParsedTeamsQuoteRequest> {
  const catalogSummary = products.slice(0, 120).map((p) => ({
    name: p.name,
    sku: p.sku,
    category: p.category,
    listPrice: Number(p.listPrice || 0),
  }));

  const prompt = `Analyze the following Teams message and turn it into a quote request for DocuScout.

Message:
"""
${rawRequest}
"""

Available catalog products:
${JSON.stringify(catalogSummary, null, 2)}

Business rules:
${JSON.stringify(businessRules, null, 2)}

Return ONLY valid JSON:
{
  "customerName": string | null,
  "customerEmail": string | null,
  "company": string | null,
  "lineItems": [{ "productName": string, "sku": string | null, "quantity": number | null }],
  "unknownProducts": string[],
  "discountPercent": number,
  "discountReason": string | null,
  "specialInstructions": string | null,
  "missingFields": string[]
}

Rules:
- Match products to catalog by name. Unknown products go in unknownProducts.
- Determine discounts only from the message and business rules.
- If quantity is missing, set to null and include "quantity" in missingFields.
- Return JSON only, no markdown.`;

  const response = await Promise.race([
    invokeBedrockModel(
      [{ role: 'user', content: prompt }],
      700,
      'You extract quote requests for a CPQ system and return strict JSON only.',
      0.2
    ),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Teams quote AI parsing timed out')), 9000)
    ),
  ]);

  const text = response.content?.map((p) => p.text || '').join('\n').trim() || '';
  const jsonMatch = text.match(/\{[\s\S]*\}/);
  if (!jsonMatch) throw new Error('AI parser did not return valid JSON');

  const parsed = JSON.parse(jsonMatch[0]);

  return {
    customerName: typeof parsed.customerName === 'string' ? parsed.customerName.trim() : null,
    customerEmail: typeof parsed.customerEmail === 'string' ? parsed.customerEmail.trim() : null,
    company: typeof parsed.company === 'string' ? parsed.company.trim() : null,
    lineItems: Array.isArray(parsed.lineItems)
      ? parsed.lineItems
          .map((item: any) => {
            const rawQty = Number.parseInt(String(item?.quantity ?? ''), 10);
            return {
              productName: String(item?.productName || '').trim(),
              sku: item?.sku ? String(item.sku).trim() : null,
              quantity: Number.isFinite(rawQty) && rawQty > 0 ? rawQty : null,
            };
          })
          .filter((item: ParsedTeamsQuoteLineItem) => item.productName)
      : [],
    unknownProducts: Array.isArray(parsed.unknownProducts)
      ? parsed.unknownProducts.map((i: any) => String(i).trim()).filter(Boolean)
      : [],
    discountPercent: clampDiscountPercent(Number(parsed.discountPercent || 0)),
    discountReason: typeof parsed.discountReason === 'string' ? parsed.discountReason.trim() : null,
    specialInstructions:
      typeof parsed.specialInstructions === 'string' ? parsed.specialInstructions.trim() : null,
    missingFields: Array.isArray(parsed.missingFields)
      ? parsed.missingFields.map((i: any) => String(i).trim()).filter(Boolean)
      : [],
  };
}

function findCatalogProduct(products: Product[], productName?: string | null, sku?: string | null): Product | null {
  const norm = (v: string) =>
    v.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();

  const normalizedName = norm(String(productName || ''));
  const normalizedSku = String(sku || '').trim().toLowerCase();

  if (normalizedSku) {
    const bySku = products.find((p) => String(p.sku || '').trim().toLowerCase() === normalizedSku);
    if (bySku) return bySku;
  }

  if (!normalizedName) return null;

  const exact = products.find((p) => norm(String(p.name || '')) === normalizedName);
  if (exact) return exact;

  return (
    products.find((p) => {
      const c = norm(String(p.name || ''));
      return c.length >= 4 && normalizedName.length >= 4 && (c.includes(normalizedName) || normalizedName.includes(c));
    }) || null
  );
}

async function handleAiQuoteCreation(context: TeamsConnectionContext, rawRequest: string): Promise<string> {
  if (!rawRequest.trim()) {
    return 'Sure — try something like `create quote for Acme Corp with 3 Laptop Pro`.';
  }

  if (!context.defaultUserEmail) {
    return 'Teams is connected, but I could not find a default DocuScout user. Set the default user email in **Channels → Microsoft Teams** first.';
  }

  const products = await db.getProducts(context.defaultUserEmail, { limit: 200, offset: 0 });

  if (!products.length) {
    return 'I can create AI quotes from Teams, but the product catalog is empty. Add products in DocuScout first.';
  }

  const businessRules = await db.getBusinessRules(context.defaultUserEmail).catch(() => [] as BusinessRule[]);

  let parsedRequest: ParsedTeamsQuoteRequest;
  try {
    parsedRequest = await extractQuoteRequestWithAI(rawRequest, products, businessRules);
  } catch (error) {
    logger.warn('Teams quote AI parsing failed', { error: error instanceof Error ? error.message : String(error) });
    return 'I had trouble parsing your quote request. Could you rephrase it? Example: `create quote for Acme Corp, 3 Laptop Pro, 10% discount`.';
  }

  const discountPercent = clampDiscountPercent(parsedRequest.discountPercent);
  const customerName = String(parsedRequest.customerName || '').trim();
  const unresolvedProducts = new Set<string>();

  const lineItems = parsedRequest.lineItems
    .map((item) => {
      const match = findCatalogProduct(products, item.productName, item.sku);
      if (!match) {
        unresolvedProducts.add(item.productName);
        return null;
      }
      const quantity = item.quantity || 1;
      const unitPrice = Number(match.listPrice || 0);
      const lineDiscountTotal = Number((unitPrice * quantity * (discountPercent / 100)).toFixed(2));
      const lineTotal = Number((unitPrice * quantity - lineDiscountTotal).toFixed(2));
      return {
        productId: match.id,
        name: match.name,
        sku: match.sku,
        quantity,
        unitPrice,
        costBasis: Number(match.costPrice || 0),
        lineDiscountTotal,
        lineTaxTotal: 0,
        lineTotal,
        configuration: {
          source: 'teams_ai',
          category: match.category || null,
          discountReason: parsedRequest.discountReason || null,
        },
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  const hasMissingCustomer = !customerName;
  const hasMissingItems = lineItems.length === 0 && parsedRequest.lineItems.length > 0;

  if (hasMissingCustomer || (lineItems.length === 0 && parsedRequest.unknownProducts.length === 0)) {
    const reminders: string[] = [];
    if (hasMissingCustomer) reminders.push('customer name');
    if (lineItems.length === 0) reminders.push('at least one product from the catalog');
    const examples = products.slice(0, 4).map((p) => p.name);
    return [
      'I can create the quote, but I still need a couple of required details.',
      `Please provide: ${reminders.join('; ')}.`,
      examples.length ? `Catalog examples: ${examples.join(', ')}.` : '',
    ]
      .filter(Boolean)
      .join('\n');
  }

  const subtotal = Number(lineItems.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0).toFixed(2));
  const discountTotal = Number(lineItems.reduce((sum, item) => sum + item.lineDiscountTotal, 0).toFixed(2));
  const total = Number((subtotal - discountTotal).toFixed(2));
  const totalCost = Number(lineItems.reduce((sum, item) => sum + item.costBasis * item.quantity, 0).toFixed(2));
  const marginPercent = total > 0 ? Number((((total - totalCost) / total) * 100).toFixed(2)) : 0;
  const quoteNumber = `Q-TEAMS-${Date.now()}`;

  const quote = await quotesService.createQuote({
    orgId: context.orgId,
    customerId: crypto.randomUUID(),
    customerName,
    customerEmail: parsedRequest.customerEmail || undefined,
    quoteNumber,
    status: 'draft',
    subtotal,
    discountTotal,
    taxTotal: 0,
    feesTotal: 0,
    total,
    marginPercent,
    currency: 'USD',
    lineItems,
    createdBy: context.defaultUserId || undefined,
    metadata: {
      source: 'teams_ai',
      rawRequest,
      company: parsedRequest.company || null,
      specialInstructions: parsedRequest.specialInstructions || null,
      unmatchedProducts: Array.from(unresolvedProducts),
      aiDiscountPercent: discountPercent,
      aiDiscountReason: parsedRequest.discountReason || null,
      tenantId: context.tenantId || null,
      defaultUserEmail: context.defaultUserEmail,
    },
  });

  const frontendUrl = process.env.FRONTEND_URL || 'https://www.docuscout.com';
  const summaryLines = [
    `✅ **Quote created: ${quote.quoteNumber}**`,
    `**Customer:** ${customerName}`,
    ...lineItems.map((item) => `• ${item.quantity} x **${item.name}** (${item.sku || 'no SKU'}) — ${formatCurrency(item.lineTotal)}`),
    discountPercent > 0
      ? `**Discount:** ${discountPercent}%${parsedRequest.discountReason ? ` — ${parsedRequest.discountReason}` : ''}`
      : '',
    `**Total: ${formatCurrency(total)}**`,
    unresolvedProducts.size > 0 ? `⚠️ Not found in catalog: ${Array.from(unresolvedProducts).join(', ')}` : '',
    `[Open in DocuScout](${frontendUrl.replace(/\/$/, '')}/quotes)`,
  ].filter(Boolean);

  return summaryLines.join('\n');
}

// ---------------------------------------------------------------------------
// Public: process a Teams message activity
// ---------------------------------------------------------------------------

export interface TeamsMessagePayload {
  tenantId?: string;
  conversationId?: string;
  userId?: string;
  text: string;
}

export async function processTeamsMessage(payload: TeamsMessagePayload): Promise<string> {
  const { tenantId, conversationId, userId, text } = payload;
  const input = normalizeInput(text || '');

  if (!input) return buildHelpText();

  const teamsContext = await resolveTeamsContext(tenantId);
  if (!teamsContext) {
    return 'DocuScout is not connected to Microsoft Teams yet. Go to **Channels → Microsoft Teams** in the DocuScout app to connect your workspace.';
  }

  const convKey = getConversationKey(tenantId, conversationId, userId);
  const conversationContext = getConversationContext(convKey);

  appendConversationTurn(convKey, 'user', input);

  const intentAnalysis = await analyzeIntent(input, conversationContext);

  let replyText: string;

  switch (intentAnalysis.intent) {
    case 'create_quote':
      replyText = await handleAiQuoteCreation(teamsContext, intentAnalysis.query ?? input);
      break;

    case 'quote_lookup':
      replyText = await handleQuoteLookup(teamsContext.orgId, intentAnalysis.query ?? input);
      break;

    case 'product_lookup':
      replyText = await handleProductLookup(teamsContext.defaultUserEmail, intentAnalysis.query ?? input);
      break;

    case 'pricing_rules':
      replyText = await handlePricingRuleLookup(teamsContext.defaultUserEmail, intentAnalysis.query ?? input);
      break;

    case 'stats':
      replyText = await handleStats(teamsContext.orgId);
      break;

    case 'help':
    case 'general_chat':
      replyText = intentAnalysis.responseText || buildHelpText();
      break;

    default:
      replyText = buildHelpText();
  }

  appendConversationTurn(convKey, 'assistant', replyText);
  return replyText;
}
