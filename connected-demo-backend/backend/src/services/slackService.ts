import crypto from 'crypto';
import { WebClient } from '@slack/web-api';
import { logger } from '../utils/logger';
import quotesService, { QuoteInput } from './quotesService';
import { db, Product, BusinessRule } from './databaseService';
import { invokeBedrockModel } from './bedrockService';
import { evaluateBusinessRulesWithAI } from './aiBusinessRulesService';
import { getPool } from '../config/database';

export interface SlackCommandRequest {
  command: string;
  text: string;
  userId: string;
  userName: string;
  channelId: string;
  responseUrl: string;
  triggerId: string;
  teamId?: string;
  teamDomain?: string;
}

interface SlackConnectionContext {
  orgId: string;
  defaultUserEmail: string;
  defaultUserId?: string;
  defaultUserName?: string;
  teamId?: string;
  teamName?: string;
  workspaceUrl?: string;
  botToken?: string;
}

interface ParsedSlackQuoteLineItem {
  productName: string;
  sku?: string | null;
  quantity?: number | null;
}

interface ParsedSlackQuoteRequest {
  customerName?: string | null;
  customerEmail?: string | null;
  company?: string | null;
  lineItems: ParsedSlackQuoteLineItem[];
  unknownProducts: string[];
  discountPercent?: number | null;
  discountReason?: string | null;
  specialInstructions?: string | null;
  missingFields?: string[];
}

interface SlackAppliedDiscountRule {
  id?: string;
  name: string;
  reason?: string;
  priority: number;
  percent: number;
  type: 'apply_discount' | 'set_discount';
}

interface SlackIntentAnalysis {
  intent: 'create_quote' | 'quote_lookup' | 'product_lookup' | 'pricing_rules' | 'stats' | 'help' | 'general_chat';
  query?: string;
  responseText?: string;
}

interface SlackEventRequest {
  teamId?: string;
  channelId: string;
  userId?: string;
  text: string;
  threadTs?: string;
}

export interface SlackActionRequest {
  teamId?: string;
  channelId?: string;
  userId?: string;
  actionId?: string;
  value?: string;
}

type SlackBlock = Record<string, any>;
export interface SlackResponsePayload {
  text: string;
  blocks?: SlackBlock[];
}

type SlackReply = string | SlackResponsePayload;

interface SlackConversationState {
  turns: Array<{ role: 'user' | 'assistant'; text: string }>;
  updatedAt: number;
}

const slackConversationStore = new Map<string, SlackConversationState>();

function getNumericEnv(value: string | undefined, fallback: number, min: number, max: number): number {
  const parsed = Number.parseInt(String(value || ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

const MAX_SLACK_PRODUCT_SEARCH_QUERIES = getNumericEnv(process.env.SLACK_AI_MAX_SEARCH_QUERIES, 8, 1, 20);
const SLACK_PRODUCT_SEARCH_LIMIT = getNumericEnv(process.env.SLACK_AI_SEARCH_LIMIT, 40, 1, 200);
const SLACK_BASE_PRODUCT_LIMIT = getNumericEnv(process.env.SLACK_AI_BASE_PRODUCT_LIMIT, 200, 10, 1000);
const SLACK_AI_MAX_ATTEMPTS = getNumericEnv(process.env.SLACK_AI_MAX_ATTEMPTS, 3, 1, 8);
const SLACK_AI_RETRY_BASE_DELAY_MS = getNumericEnv(process.env.SLACK_AI_RETRY_BASE_DELAY_MS, 300, 100, 5000);
const SLACK_AI_RETRY_MAX_DELAY_MS = getNumericEnv(process.env.SLACK_AI_RETRY_MAX_DELAY_MS, 2500, 200, 30000);
const SLACK_MCP_MAX_TURNS = getNumericEnv(process.env.SLACK_AI_MCP_MAX_TURNS, 5, 1, 12);
const SLACK_MCP_MAX_CALLS_PER_TURN = getNumericEnv(process.env.SLACK_AI_MCP_MAX_CALLS_PER_TURN, 3, 1, 8);
const SLACK_MCP_FINAL_NOW_MAX_ATTEMPTS = getNumericEnv(process.env.SLACK_AI_MCP_FINAL_NOW_MAX_ATTEMPTS, 1, 1, 6);

const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function extractTextFromBedrockBlock(block: any): string {
  if (!block || typeof block !== 'object') return '';
  if (typeof block.text === 'string' && block.text.trim()) return block.text;
  if (typeof block.output_text === 'string' && block.output_text.trim()) return block.output_text;
  if (Array.isArray(block.content)) {
    return block.content
      .map((item: any) => extractTextFromBedrockBlock(item))
      .filter(Boolean)
      .join('\n\n')
      .trim();
  }
  return '';
}

function extractTextFromBedrockResponse(response: any): string {
  const blocks = Array.isArray(response?.content) ? response.content : [];
  return blocks
    .map((part: any) => extractTextFromBedrockBlock(part))
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

function isTransientSlackAiError(error: unknown): boolean {
  const text = error instanceof Error
    ? `${error.name} ${error.message}`.toLowerCase()
    : String(error || '').toLowerCase();

  return (
    text.includes('timeout') ||
    text.includes('timed out') ||
    text.includes('throttl') ||
    text.includes('rate limit') ||
    text.includes('too many requests') ||
    text.includes('429') ||
    text.includes('500') ||
    text.includes('502') ||
    text.includes('503') ||
    text.includes('504') ||
    text.includes('internalserver') ||
    text.includes('service unavailable') ||
    text.includes('network') ||
    text.includes('econnreset') ||
    text.includes('socket hang up') ||
    text.includes('no text content returned from bedrock') ||
    text.includes('no response from ai')
  );
}

async function withSlackAiRetry<T>(operation: string, fn: () => Promise<T>): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= SLACK_AI_MAX_ATTEMPTS; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const transient = isTransientSlackAiError(error);
      const canRetry = transient && attempt < SLACK_AI_MAX_ATTEMPTS;

      logger.warn(`Slack AI ${operation} failed`, {
        error: error instanceof Error ? error.message : String(error),
        attempt,
        maxAttempts: SLACK_AI_MAX_ATTEMPTS,
        transient,
      });

      if (!canRetry) {
        throw error;
      }

      const delayMs = Math.min(SLACK_AI_RETRY_MAX_DELAY_MS, SLACK_AI_RETRY_BASE_DELAY_MS * attempt);
      await waitMs(delayMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error(`Slack AI ${operation} failed.`);
}

function tokenizeSlackProductSearchText(value: string): string[] {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9@._/-]+/g, ' ')
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

function buildSlackProductSearchQueries(signals: Array<string | undefined | null>): string[] {
  const queries: string[] = [];

  for (const signal of signals) {
    const text = String(signal || '').replace(/\s+/g, ' ').trim();
    if (!text) continue;

    queries.push(text);

    const tokens = tokenizeSlackProductSearchText(text);
    queries.push(...tokens);

    for (let index = 0; index < tokens.length - 1; index += 1) {
      const phrase = `${tokens[index]} ${tokens[index + 1]}`.trim();
      if (phrase) {
        queries.push(phrase);
      }
    }

    const skuLikeTokens = (text.match(/\b[a-zA-Z0-9][a-zA-Z0-9._/-]{2,}\b/g) || [])
      .map((token) => token.toLowerCase())
      .filter((token) => /\d|[-_/]/.test(token));
    queries.push(...skuLikeTokens);
  }

  return [...new Set(queries)]
    .map((query) => query.trim())
    .filter((query) => query.length >= 2)
    .slice(0, MAX_SLACK_PRODUCT_SEARCH_QUERIES);
}

async function getRelevantProductsForSlack(userEmail: string, signals: Array<string | undefined | null>): Promise<Product[]> {
  const baseProducts = await db.getProducts(userEmail, {
    limit: SLACK_BASE_PRODUCT_LIMIT,
    offset: 0,
  });

  const searchQueries = buildSlackProductSearchQueries(signals);
  if (!searchQueries.length) {
    return baseProducts;
  }

  const searchResults = await Promise.all(
    searchQueries.map((query) => db.getProducts(userEmail, {
      search: query,
      limit: SLACK_PRODUCT_SEARCH_LIMIT,
      offset: 0,
    }))
  );

  const merged = new Map<string, Product>();
  for (const product of [...baseProducts, ...searchResults.flat()]) {
    if (!product?.id) continue;
    if (!merged.has(product.id)) {
      merged.set(product.id, product);
    }
  }

  return [...merged.values()];
}

function getSlackConversationKey(teamId: string | undefined, channelId: string | undefined, userId: string | undefined): string | null {
  if (!channelId) return null;
  return [teamId || 'no-team', channelId, userId || 'no-user'].join(':');
}

function getSlackConversationContext(key: string | null): string {
  if (!key) return '';
  const state = slackConversationStore.get(key);
  if (!state) return '';
  if (Date.now() - state.updatedAt > 30 * 60 * 1000) {
    slackConversationStore.delete(key);
    return '';
  }

  return state.turns
    .slice(-6)
    .map((turn) => `${turn.role === 'user' ? 'User' : 'Assistant'}: ${turn.text}`)
    .join('\n');
}

function appendSlackConversationTurn(key: string | null, role: 'user' | 'assistant', text: string) {
  if (!key || !text.trim()) return;
  const existing = slackConversationStore.get(key) || { turns: [], updatedAt: Date.now() };
  existing.turns.push({ role, text: text.trim().slice(0, 1000) });
  existing.turns = existing.turns.slice(-8);
  existing.updatedAt = Date.now();
  slackConversationStore.set(key, existing);
}

async function resolveSlackContext(teamId?: string): Promise<SlackConnectionContext | null> {
  const baseQuery = `
    SELECT ic.org_id, ic.settings
    FROM integration_connections ic
    LEFT JOIN integration_providers ip ON ic.provider_id = ip.id
    WHERE ic.status = 'connected' AND ip.name = 'Slack'
    ORDER BY ic.connected_at DESC
    LIMIT 1
  `;

  const teamQuery = `
    SELECT ic.org_id, ic.settings
    FROM integration_connections ic
    LEFT JOIN integration_providers ip ON ic.provider_id = ip.id
    WHERE ic.status = 'connected'
      AND ip.name = 'Slack'
      AND ic.settings ->> 'slackTeamId' = $1
    ORDER BY ic.connected_at DESC
    LIMIT 1
  `;

  const result = teamId
    ? await getPool().query(teamQuery, [teamId])
    : await getPool().query(baseQuery);

  const fallback = teamId && result.rows.length === 0
    ? await getPool().query(baseQuery)
    : result;

  const row = fallback.rows[0];
  if (!row) return null;

  const settings = typeof row.settings === 'string' ? JSON.parse(row.settings) : (row.settings || {});
  let defaultUserEmail = settings.slackDefaultUserEmail || '';
  let defaultUserId = '';
  let defaultUserName = '';

  if (defaultUserEmail) {
    const userByEmailResult = await getPool().query(
      `SELECT id, name, email
       FROM users
       WHERE org_id = $1 AND LOWER(email) = LOWER($2)
       LIMIT 1`,
      [row.org_id, defaultUserEmail]
    );

    if (userByEmailResult.rows[0]) {
      defaultUserId = userByEmailResult.rows[0].id || '';
      defaultUserName = userByEmailResult.rows[0].name || '';
      defaultUserEmail = userByEmailResult.rows[0].email || defaultUserEmail;
    }
  }

  if (!defaultUserId) {
    const userResult = await getPool().query(
      'SELECT id, name, email FROM users WHERE org_id = $1 ORDER BY created_at ASC LIMIT 1',
      [row.org_id]
    );
    defaultUserId = userResult.rows[0]?.id || '';
    defaultUserName = userResult.rows[0]?.name || '';
    defaultUserEmail = defaultUserEmail || userResult.rows[0]?.email || '';
  }

  return {
    orgId: row.org_id,
    defaultUserEmail,
    defaultUserId,
    defaultUserName,
    teamId: settings.slackTeamId,
    teamName: settings.slackTeamName,
    workspaceUrl: settings.slackWorkspaceUrl,
    botToken: settings.slackBotToken,
  };
}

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

async function analyzeSlackIntentWithAI(inputText: string, conversationContext: string = ''): Promise<SlackIntentAnalysis> {
  const toolDefinitions: any[] = [];
  const prompt = `You are the conversational Slack router for DocuScout, a CPQ and AI Quote assistant.

Recent conversation context:
${conversationContext || '(none)'}

User message:
"""
${inputText}
"""

You are orchestrating intent analysis using MCP-style output.

Available tools:
${JSON.stringify(toolDefinitions)}

Return ONLY valid JSON with this shape:
{
  "status": "tool_calls" | "final",
  "toolCalls": [],
  "final": {
    "intent": "create_quote" | "quote_lookup" | "product_lookup" | "pricing_rules" | "stats" | "help" | "general_chat",
    "query": string,
    "responseText": string
  }
}

Rules:
- Be conversational like an AI quote assistant, not command-based.
- Use "create_quote" when the user wants to create, draft, update, continue building, or says things like "quiero hacer una cotización", even if details are still missing.
- Use "quote_lookup" when the user wants to search, list, check, or review existing quotes, including quotes by client, customer, company, or email.
- Use "product_lookup" when the user asks about products, catalog, SKUs, sell prices, buy costs, or margin.
- Use "pricing_rules" when the user asks about pricing rules, discount rules, markups, approval thresholds, or business rules.
- Use "stats" when the user asks about pipeline, totals, analytics, or quote metrics.
- Use "help" when the user asks what the assistant can do.
- Use "general_chat" for greetings, small talk, or ambiguous messages.
- For "general_chat" or "help", set "responseText" to a short helpful reply in the same language as the user, and ask one useful follow-up.
- For "quote_lookup", "product_lookup", and "pricing_rules", the query field must contain only the meaningful search target, like a customer name, product name, SKU, or rule topic.
- If the user is asking for a general/latest list with no specific filter, set the query field to an empty string.
- Do not include generic words like "latest", "últimos", "products", "quotes", "rules", or "muéstrame" in the query field.
- Examples:
  - "Quiero ver los últimos productos" => intent="product_lookup", query=""
  - "Muéstrame las cotizaciones de Acme" => intent="quote_lookup", query="Acme"
  - "What is the buy cost for Laptop Pro?" => intent="product_lookup", query="Laptop Pro"
  - "Show discount rules" => intent="pricing_rules", query="discount"
- For the other intents, keep "responseText" brief and place the relevant natural-language request in "query".
- Never return markdown code fences. Return JSON only.`;

  try {
    const response = await withSlackAiRetry('intent analysis', async () => {
      return Promise.race([
        invokeBedrockModel(
          [{ role: 'user', content: prompt }],
          120,
          'You classify Slack messages for DocuScout and return strict JSON only.',
          0.1,
        ),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error('Slack intent analysis timed out after 9000ms')), 9000);
        }),
      ]);
    });

    const text = extractTextFromBedrockResponse(response);
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Slack intent analysis did not return valid JSON');
    }

    const parsed = JSON.parse(jsonMatch[0]);
    const payload = parsed?.status === 'final' && parsed?.final
      ? parsed.final
      : parsed;
    const intent = String(payload.intent || 'general_chat') as SlackIntentAnalysis['intent'];

    const resolvedIntent = ['create_quote', 'quote_lookup', 'product_lookup', 'pricing_rules', 'stats', 'help', 'general_chat'].includes(intent)
      ? intent
      : 'general_chat';

    logger.info('Slack AI intent classified', {
      intent: resolvedIntent,
      inputPreview: inputText.slice(0, 120),
    });

    return {
      intent: resolvedIntent,
      query: typeof payload.query === 'string' ? payload.query.trim() : inputText,
      responseText: typeof payload.responseText === 'string' ? payload.responseText.trim() : '',
    };
  } catch (error) {
    logger.warn('AI Slack intent analysis failed; falling back to generic conversational handling', {
      error: error instanceof Error ? error.message : String(error),
      inputText: inputText.slice(0, 200),
    });

    return {
      intent: 'general_chat',
      query: inputText,
      responseText: '',
    };
  }
}

function findCatalogProduct(products: Product[], productName?: string | null, sku?: string | null): Product | null {
  const normalizedName = normalizeProductText(String(productName || ''));
  const normalizedSku = String(sku || '').trim().toLowerCase();

  if (normalizedSku) {
    const bySku = products.find((product) => String(product.sku || '').trim().toLowerCase() === normalizedSku);
    if (bySku) {
      logger.debug(`[findCatalogProduct] Found product by SKU: ${sku} -> ${bySku.name}`);
      return bySku;
    }
  }

  if (!normalizedName) return null;

  // 1. Try exact name match
  const exactName = products.find((product) => normalizeProductText(String(product.name || '')) === normalizedName);
  if (exactName) {
    logger.debug(`[findCatalogProduct] Found product by exact name match: "${productName}" -> "${exactName.name}"`);
    return exactName;
  }

  // 2. Try partial name match (substring)
  const partialName = products.find((product) => {
    const candidate = normalizeProductText(String(product.name || ''));
    if (candidate.length < 4 || normalizedName.length < 4) {
      return false;
    }
    return candidate.includes(normalizedName) || normalizedName.includes(candidate);
  });
  if (partialName) {
    logger.debug(`[findCatalogProduct] Found product by partial match: "${productName}" -> "${partialName.name}"`);
    return partialName;
  }

  // 3. Try fuzzy match with similarity threshold (85%)
  let bestMatch: Product | null = null;
  let bestSimilarity = 0;
  const FUZZY_THRESHOLD = 0.85;

  for (const product of products) {
    const catalogName = String(product.name || '');
    if (isSimilarProductName(productName || '', catalogName, FUZZY_THRESHOLD)) {
      // Calculate actual similarity to pick best match
      const clean1 = (productName || '').replace(/\([^)]+\)/g, '').trim();
      const clean2 = catalogName.replace(/\([^)]+\)/g, '').trim();
      const distance = levenshteinDistance(clean1, clean2);
      const similarity = 1 - (distance / Math.max(clean1.length, clean2.length));
      
      if (similarity > bestSimilarity) {
        bestSimilarity = similarity;
        bestMatch = product;
      }
    }
  }

  if (bestMatch) {
    logger.debug(`[findCatalogProduct] Found product by fuzzy match (${(bestSimilarity * 100).toFixed(1)}%): "${productName}" -> "${bestMatch.name}"`);
    return bestMatch;
  }

  logger.debug(`[findCatalogProduct] No match found for product: "${productName}"`);
  return null;
}

function normalizeProductText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Calculate Levenshtein distance between two strings
 * Used for fuzzy matching product names
 */
function levenshteinDistance(a: string, b: string): number {
  const matrix: number[][] = [];

  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }

  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }

  return matrix[b.length][a.length];
}

/**
 * Check if two product names are similar enough (fuzzy matching)
 * Handles variations like singular/plural, spacing, etc.
 */
function isSimilarProductName(name1: string, name2: string, threshold = 0.85): boolean {
  // Remove SKU/codes in parentheses for comparison
  const clean1 = name1.replace(/\([^)]+\)/g, '').trim();
  const clean2 = name2.replace(/\([^)]+\)/g, '').trim();
  
  if (clean1 === clean2) return true;
  if (clean1.includes(clean2) || clean2.includes(clean1)) return true;
  
  // Handle singular/plural variations
  const singular1 = clean1.endsWith('s') ? clean1.slice(0, -1) : clean1;
  const singular2 = clean2.endsWith('s') ? clean2.slice(0, -1) : clean2;
  
  if (singular1 === singular2) return true;
  if (singular1.includes(singular2) || singular2.includes(singular1)) return true;
  
  // Use Levenshtein distance for fuzzy matching
  const distance = levenshteinDistance(clean1, clean2);
  const maxLength = Math.max(clean1.length, clean2.length);
  const similarity = 1 - (distance / maxLength);
  
  return similarity >= threshold;
}

async function reconcileUnknownProductsWithAI(
  unknownProducts: string[],
  products: Product[],
): Promise<ParsedSlackQuoteLineItem[]> {
  if (!unknownProducts || unknownProducts.length === 0) {
    return [];
  }

  const catalogForAI = products.map(p => ({
    name: p.name,
    sku: p.sku,
    category: p.category || null,
    description: p.description || null,
  }));

  const prompt = `You are a product matching expert.

Given a list of unknown product names and a catalog of available products, find the best match for each unknown product.

UNKNOWN PRODUCTS:
${unknownProducts.map((p, i) => `${i + 1}. "${p}"`).join('\n')}

CATALOG:
\`\`\`json
${JSON.stringify(catalogForAI, null, 2)}
\`\`\`

For each unknown product, return a JSON array with:
- "unknownName": the original unknown product name
- "bestMatch": the name of the matching product from the catalog (or null if no match)
- "sku": the SKU of the matching product (or null if no match)
- "confidence": a number from 0 to 1 indicating how confident you are in the match (0.9+ is high confidence)
- "reason": a brief explanation of why this is the match

Return VALID JSON ONLY. No markdown. No explanation outside JSON.

\`\`\`json
[
  {
    "unknownName": "product name from input",
    "bestMatch": "matching product name from catalog or null",
    "sku": "SKU or null",
    "confidence": 0.95,
    "reason": "why this is the best match"
  }
]
\`\`\`
`.trim();

  try {
    const aiResponse = await withSlackAiRetry('product reconciliation', async () => {
      return invokeBedrockModel(
        [{ role: 'user', content: prompt }],
        500,
        'You are an expert product matching system. Match unknown product names to the best catalog product.',
        0.1,
      );
    });

    const text = extractTextFromBedrockResponse(aiResponse);
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (!jsonMatch) {
      logger.warn('AI product matching response is not valid JSON', { text });
      return [];
    }

    const matches = JSON.parse(jsonMatch[0]);
    const recovered: ParsedSlackQuoteLineItem[] = [];

    for (const match of matches) {
      // Accept high-confidence matches even when SKU is omitted by the model.
      if (!(Number(match?.confidence) >= 0.7) || !match?.bestMatch) {
        continue;
      }

      const matchedSku = typeof match?.sku === 'string' ? match.sku.trim() : '';
      const matchedName = String(match.bestMatch || '').trim();
      const unknownName = String(match?.unknownName || '').trim();

      const product = matchedSku
        ? findCatalogProduct(products, matchedName, matchedSku)
        : (findCatalogProduct(products, matchedName, null) || findCatalogProduct(products, unknownName, null));

      if (product) {
        recovered.push({
          productName: product.name,
          sku: product.sku || null,
          quantity: null,
        });

        logger.info('AI matched unknown product to catalog', {
          unknownName: match.unknownName,
          matchedName: match.bestMatch,
          matchedSku: matchedSku || null,
          resolvedSku: product.sku || null,
          confidence: match.confidence,
        });
      }
    }

    return recovered;
  } catch (error) {
    logger.warn('AI product matching failed; falling back to local matching', {
      error: error instanceof Error ? error.message : String(error),
      unknownCount: unknownProducts.length,
    });

    // Fallback to local matching
    const recovered: ParsedSlackQuoteLineItem[] = [];
    for (const unknownProduct of unknownProducts) {
      const match = findCatalogProduct(products, unknownProduct, null);
      if (!match) continue;

      recovered.push({
        productName: match.name,
        sku: match.sku || null,
        quantity: null,
      });
    }

    return recovered;
  }
}

function reconcileUnknownProducts(
  unknownProducts: string[],
  products: Product[],
): ParsedSlackQuoteLineItem[] {
  const recovered: ParsedSlackQuoteLineItem[] = [];

  for (const unknownProduct of unknownProducts || []) {
    const match = findCatalogProduct(products, unknownProduct, null);
    if (!match) continue;

    recovered.push({
      productName: match.name,
      sku: match.sku || null,
      quantity: null,
    });
  }

  return recovered;
}

function pruneResolvedUnknownProducts(
  unresolvedProducts: Set<string>,
  resolvedProduct: Product,
  requestedProductName?: string | null,
  requestedSku?: string | null,
): void {
  const resolvedName = normalizeProductText(String(resolvedProduct.name || ''));
  const resolvedSku = String(resolvedProduct.sku || '').trim().toLowerCase();
  const requestedName = normalizeProductText(String(requestedProductName || ''));
  const requestedSkuNormalized = String(requestedSku || '').trim().toLowerCase();

  for (const unknown of Array.from(unresolvedProducts)) {
    const normalizedUnknown = normalizeProductText(unknown);
    const unknownSku = String(unknown || '').trim().toLowerCase();

    // Check for exact/partial name match
    const sameName = normalizedUnknown && resolvedName && (
      normalizedUnknown === resolvedName ||
      normalizedUnknown === requestedName ||
      resolvedName.includes(normalizedUnknown) ||
      normalizedUnknown.includes(resolvedName)
    );

    // Check for fuzzy name match
    const similarName = isSimilarProductName(unknown, resolvedProduct.name || '', 0.85);

    const sameSku = Boolean(resolvedSku) && (
      unknownSku === resolvedSku ||
      requestedSkuNormalized === resolvedSku
    );

    if (sameName || sameSku || similarName) {
      logger.debug(`[pruneResolvedUnknownProducts] Removing "${unknown}" (matched to "${resolvedProduct.name}")`);
      unresolvedProducts.delete(unknown);
    }
  }
}

function clampDiscountPercent(value: number | null | undefined): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Number(value || 0)));
}

function extractDiscountPercentFromRuleAction(action: any, subtotal: number): { percent: number; type: 'apply_discount' | 'set_discount' } | null {
  if (!action || typeof action !== 'object') return null;

  const type = String(action.type || '').trim();
  if (type !== 'apply_discount' && type !== 'set_discount') {
    return null;
  }

  const rawValue = Number(action.value);
  if (!Number.isFinite(rawValue) || rawValue <= 0) {
    return null;
  }

  const valueType = String(action.valueType || 'percentage').trim().toLowerCase();
  const percent = valueType === 'amount'
    ? (subtotal > 0 ? (rawValue / subtotal) * 100 : 0)
    : rawValue;

  return {
    percent: clampDiscountPercent(percent),
    type,
  };
}

function resolveSlackQuoteDiscounts(
  evaluatedRulePayload: any,
  fallbackPercent: number,
  subtotal: number,
): { discountPercent: number; appliedRules: SlackAppliedDiscountRule[] } {
  console.log('DEBUG: resolveSlackQuoteDiscounts - evaluatedRulePayload:', JSON.stringify(evaluatedRulePayload, null, 2));
  
  const appliedRulesRaw = Array.isArray(evaluatedRulePayload?.appliedRules)
    ? evaluatedRulePayload.appliedRules
    : [];

  console.log('DEBUG: resolveSlackQuoteDiscounts - appliedRulesRaw count:', appliedRulesRaw.length);
  if (appliedRulesRaw.length > 0) {
    console.log('DEBUG: resolveSlackQuoteDiscounts - appliedRulesRaw:', JSON.stringify(appliedRulesRaw, null, 2));
  }

  const discountRules: SlackAppliedDiscountRule[] = appliedRulesRaw
    .map((rule: any) => {
      const extracted = extractDiscountPercentFromRuleAction(rule?.action, subtotal);
      console.log(`DEBUG: resolveSlackQuoteDiscounts - Rule "${rule?.name}" action:`, rule?.action, 'extracted:', extracted);
      if (!extracted) return null;

      return {
        id: typeof rule?.id === 'string' ? rule.id : undefined,
        name: String(rule?.name || 'Discount rule').trim() || 'Discount rule',
        reason: typeof rule?.reason === 'string' ? rule.reason.trim() : undefined,
        priority: Number.isFinite(Number(rule?.priority)) ? Number(rule.priority) : 0,
        percent: extracted.percent,
        type: extracted.type,
      };
    })
    .filter((rule: SlackAppliedDiscountRule | null): rule is SlackAppliedDiscountRule => !!rule)
    .sort((left, right) => left.priority - right.priority);

  console.log('DEBUG: resolveSlackQuoteDiscounts - discountRules after filtering/sorting:', JSON.stringify(discountRules, null, 2));

  if (!discountRules.length) {
    console.log('DEBUG: resolveSlackQuoteDiscounts - No discount rules, using fallback:', fallbackPercent);
    return {
      discountPercent: clampDiscountPercent(fallbackPercent),
      appliedRules: [],
    };
  }

  let combinedPercent = 0;
  console.log('DEBUG: resolveSlackQuoteDiscounts - Starting discount combination:');
  for (const rule of discountRules) {
    const newPercent = rule.type === 'set_discount'
      ? clampDiscountPercent(rule.percent)
      : clampDiscountPercent(combinedPercent + rule.percent);
    
    console.log(`DEBUG: resolveSlackQuoteDiscounts - Rule "${rule.name}" (type=${rule.type}, priority=${rule.priority}, percent=${rule.percent}): combined ${combinedPercent}% -> ${newPercent}%`);
    combinedPercent = newPercent;
  }

  console.log('DEBUG: resolveSlackQuoteDiscounts - Final combined percent:', combinedPercent);

  return {
    discountPercent: combinedPercent,
    appliedRules: discountRules,
  };
}

function buildHelpMessage() {
  return [
    '*DocuScout for Slack*',
    '',
    'Ask naturally in Slack — I can retrieve or create quotes conversationally in English or Spanish:',
    '• `@DocuScout show me the latest quotes` — retrieve quotes',
    '• `@DocuScout quotes for Acme` — retrieve quotes by client',
    '• `@DocuScout show products for laptops` — retrieve products',
    '• `@DocuScout what is the sell price and buy cost for Laptop Pro?` — retrieve sell and buy pricing',
    '• `@DocuScout show pricing rules for discounts` — retrieve pricing rules',
    '• `@DocuScout create quote for Acme Corp with 3 Laptop Pro and give them a 10% discount` — draft a new AI quote',
    '• `@DocuScout stats` — show a quick quote summary',
  ].join('\n');
}

function buildQuickActionElements(): SlackBlock[] {
  return [
    {
      type: 'button',
      action_id: 'slack_show_quotes',
      text: { type: 'plain_text', text: 'Latest quotes', emoji: true },
      value: 'quotes',
    },
    {
      type: 'button',
      action_id: 'slack_show_products',
      text: { type: 'plain_text', text: 'Products', emoji: true },
      value: 'products',
    },
    {
      type: 'button',
      action_id: 'slack_show_rules',
      text: { type: 'plain_text', text: 'Pricing rules', emoji: true },
      value: 'pricing_rules',
    },
    {
      type: 'button',
      action_id: 'slack_help',
      text: { type: 'plain_text', text: 'Help', emoji: true },
      value: 'help',
    },
  ];
}

function withQuickActions(text: string, blocks: SlackBlock[] = []): SlackResponsePayload {
  return {
    text,
    blocks: [
      ...blocks,
      {
        type: 'actions',
        elements: buildQuickActionElements(),
      },
    ],
  };
}

function normalizeSlackReply(reply: SlackReply): SlackResponsePayload {
  return typeof reply === 'string' ? { text: reply } : reply;
}

function normalizeSlackInput(text: string): string {
  return text.replace(/<@[^>]+>/g, '').replace(/\s+/g, ' ').trim();
}

async function buildSlackReply(context: SlackConnectionContext, inputText: string, command?: string, conversationContext: string = ''): Promise<SlackReply> {
  const input = normalizeSlackInput(inputText || 'help');

  if (command === '/quotehelp') {
    return withQuickActions(buildHelpMessage(), [
      {
        type: 'section',
        text: { type: 'mrkdwn', text: buildHelpMessage() },
      },
    ]);
  }

  const intentAnalysis = await analyzeSlackIntentWithAI(input, conversationContext);

  switch (intentAnalysis.intent) {
    case 'create_quote':
      return handleAiQuoteCreation(context, intentAnalysis.query ?? input, conversationContext);

    case 'quote_lookup':
      return handleQuoteLookup(context.orgId, intentAnalysis.query ?? input);

    case 'product_lookup':
      return handleProductLookup(context.defaultUserEmail, intentAnalysis.query ?? input);

    case 'pricing_rules':
      return handlePricingRuleLookup(context.defaultUserEmail, intentAnalysis.query ?? input);

    case 'stats':
      return handleStats(context.orgId);

    case 'help':
    case 'general_chat': {
      const conversationalText = intentAnalysis.responseText || buildHelpMessage();
      return withQuickActions(conversationalText, [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: conversationalText },
        },
      ]);
    }

    default:
      return withQuickActions(buildHelpMessage(), [
        {
          type: 'section',
          text: { type: 'mrkdwn', text: buildHelpMessage() },
        },
      ]);
  }
}

async function handleQuoteLookup(orgId: string, rawQuery: string) {
  const quotes = await quotesService.getQuotes(orgId, 25, 0);
  const query = normalizeSlackInput(rawQuery || '').toLowerCase();
  const filtered = query
    ? quotes.filter((quote) =>
        quote.quoteNumber?.toLowerCase().includes(query) ||
        quote.customerName?.toLowerCase().includes(query) ||
        quote.customerEmail?.toLowerCase().includes(query)
      )
    : quotes;

  if (!filtered.length) {
    return `I couldn't find any quotes matching *${rawQuery || 'your request'}*.`;
  }

  return [
    query ? `*Matching quotes for* \`${rawQuery}\`` : '*Latest quotes*',
    ...filtered.slice(0, 5).map((quote) =>
      `${quoteStatusEmoji(quote.status)} *${quote.quoteNumber}* — ${quote.customerName || 'Unknown customer'} — ${formatCurrency(quote.total)} — \`${quote.status}\``
    ),
  ].join('\n');
}

async function handleProductLookup(userEmail: string, rawQuery: string) {
  const query = normalizeSlackInput(rawQuery || '').toLowerCase();
  const products = query
    ? await getRelevantProductsForSlack(userEmail, [rawQuery])
    : await db.getProducts(userEmail, {
        limit: 10,
        offset: 0,
      });

  if (!products.length) {
    return `I couldn't find any products matching *${query || rawQuery || 'your request'}*.`;
  }

  return [
    query ? `*Products matching* \`${query}\`` : '*Latest products*',
    ...products.slice(0, 8).map((product) =>
      `• *${product.name}* (${product.sku}) — Sell: *${formatCurrency(product.listPrice)}* | Cost: *${formatCurrency(product.costPrice)}*${product.category ? ` | ${product.category}` : ''}`
    ),
  ].join('\n');
}

async function handlePricingRuleLookup(userEmail: string, rawQuery: string) {
  const rules = await db.getBusinessRules(userEmail);
  const query = normalizeSlackInput(rawQuery || '').toLowerCase();
  const filtered = query
    ? rules.filter((rule) =>
        [
          rule.name,
          rule.description,
          rule.category,
          JSON.stringify(rule.inputs || []),
          JSON.stringify(rule.outputs || []),
        ].some((field) => String(field || '').toLowerCase().includes(query))
      )
    : rules;

  if (!filtered.length) {
    return `I couldn't find any pricing rules matching *${rawQuery || 'your request'}*.`;
  }

  return [
    query ? `*Pricing rules matching* \`${rawQuery}\`` : '*Pricing rules*',
    ...filtered.slice(0, 8).map((rule) => {
      const summary = rule.description || 'Pricing/business rule available in DocuScout.';
      const status = rule.enabled ? 'enabled' : 'disabled';
      return `• *${rule.name}* — ${rule.category || 'rule'} — priority *${rule.priority}* — ${status}\n  ${summary}`;
    }),
  ].join('\n');
}

async function handleStats(orgId: string) {
  const quotes = await quotesService.getQuotes(orgId, 100, 0);
  const totalValue = quotes.reduce((sum, quote) => sum + Number(quote.total || 0), 0);
  const draftCount = quotes.filter((quote) => quote.status === 'draft').length;
  const pendingCount = quotes.filter((quote) => quote.status === 'pending_approval').length;
  const sentCount = quotes.filter((quote) => quote.status === 'sent').length;

  return [
    '*DocuScout quote summary*',
    `• Total quotes: *${quotes.length}*`,
    `• Drafts: *${draftCount}*`,
    `• Pending approval: *${pendingCount}*`,
    `• Sent: *${sentCount}*`,
    `• Total pipeline value: *${formatCurrency(totalValue)}*`,
  ].join('\n');
}

function buildMissingQuoteInfoReply(parsedRequest: ParsedSlackQuoteRequest, products: Product[], missingQuantityProducts: string[]): string {
  const reminders: string[] = [];

  if (!String(parsedRequest.customerName || '').trim()) {
    reminders.push('customer name');
  }

  if (!parsedRequest.lineItems.length) {
    reminders.push('at least one product from the catalog');
  }

  if (missingQuantityProducts.length) {
    reminders.push(`quantity for: ${missingQuantityProducts.join(', ')}`);
  }

  const examples = products.slice(0, 4).map((product) => product.name);

  return [
    'I can create the quote, but I still need a couple of required details.',
    `Please provide: ${reminders.join('; ')}.`,
    examples.length ? `Catalog examples: ${examples.join(', ')}.` : '',
  ].filter(Boolean).join('\n');
}

async function extractQuoteRequestWithAI(
  rawRequest: string,
  conversationContext: string,
  products: Product[],
  businessRules: BusinessRule[] = [],
  timeoutMs: number = 4500,
): Promise<ParsedSlackQuoteRequest> {
  const catalogSummary = products.slice(0, 120).map((product) => ({
    name: product.name,
    sku: product.sku,
    category: product.category,
    description: product.description || '',
    listPrice: Number(product.listPrice || 0),
  }));

  const prompt = `Analyze the following Slack message and turn it into a quote request for DocuScout. The request may be written in English or Spanish.

Conversation context (older -> newer):
${conversationContext || '(none)'}

Slack message:
"""
${rawRequest}
"""

Available catalog products (use ONLY these exact products when there is a reasonable match):
${JSON.stringify(catalogSummary, null, 2)}

Available business rules and discount guidance:
${JSON.stringify(businessRules, null, 2)}

Return ONLY valid JSON with this shape:
{
  "customerName": string | null,
  "customerEmail": string | null,
  "company": string | null,
  "lineItems": [
    {
      "productName": string,
      "sku": string | null,
      "quantity": number | null
    }
  ],
  "unknownProducts": string[],
  "discountPercent": number,
  "discountReason": string | null,
  "specialInstructions": string | null,
  "missingFields": string[]
}

Rules:
- Do not invent products, SKUs, prices, or discounts.
- Use conversation context + latest message together. If the latest message is short (for example only product or quantity), inherit missing details from context when explicitly stated.
- The user may speak Spanish, English, or mixed language. Understand multilingual wording, but preserve product identifiers.
- SKU mentions are authoritative. If a SKU appears and exists in catalog, map directly to that catalog product.
- Dimensions/capacity/model tokens (e.g., 24", 15", 60x45, LP, NG, model codes) are mandatory discriminators. Never swap a product variant that conflicts with explicit tokens.
- If multiple catalog variants are plausible and no SKU disambiguates, do not guess. Put the phrase in unknownProducts for clarification.
- 'productName' must exactly match a catalog product name whenever there is a clear match.
- If a requested product does not clearly exist in the catalog, put it in 'unknownProducts' instead.
- Determine any discount ONLY from the Slack message plus the available business rules.
- If the message/rules justify a discount (for example 10%), return it in 'discountPercent'.
- If no discount is justified, return 0.
- Never assume a quantity. If quantity is missing, set it to null and include "quantity" in missingFields.
- If the customer name is missing, return null.
- Include "customerName" in missingFields when customerName is null/empty.
- If the company can be inferred from an email domain, include it.
- Return JSON only, with no explanation or markdown.`;

  type SlackMcpToolCall = {
    tool?: 'search_products' | 'resolve_product';
    arguments?: {
      query?: string;
      label?: string;
      limit?: number;
    };
  };

  type SlackMcpState = {
    status?: 'tool_calls' | 'final';
    toolCalls?: SlackMcpToolCall[];
    final?: any;
  };

  const toolDefinitions = [
    {
      name: 'search_products',
      description: 'Search products by phrase and return possible catalog matches.',
      input: { query: 'string', limit: 'number (optional)' },
    },
    {
      name: 'resolve_product',
      description: 'Resolve one label to the best catalog product match.',
      input: { label: 'string' },
    },
  ];

  const toolTrace: Array<Record<string, any>> = [];
  const toolResultMemo = new Map<string, Record<string, any>>();

  const searchCatalogProducts = (query: string, limit = 8): Product[] => {
    const normalizedQuery = normalizeProductText(query || '');
    if (!normalizedQuery) return [];

    return products
      .map((product) => {
        const name = normalizeProductText(String(product.name || ''));
        const sku = String(product.sku || '').trim().toLowerCase();
        const category = normalizeProductText(String(product.category || ''));

        let score = 0;
        if (name === normalizedQuery || sku === normalizedQuery) score += 120;
        if (name.includes(normalizedQuery) || normalizedQuery.includes(name)) score += 60;
        if (sku && (sku.includes(normalizedQuery) || normalizedQuery.includes(sku))) score += 40;
        if (category && (category.includes(normalizedQuery) || normalizedQuery.includes(category))) score += 15;

        const queryTokens = normalizedQuery.split(' ').filter(Boolean);
        for (const token of queryTokens) {
          if (token.length < 2) continue;
          if (name.includes(token)) score += 8;
          if (sku.includes(token)) score += 6;
          if (category.includes(token)) score += 3;
        }

        return { product, score };
      })
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, Math.max(1, Math.min(20, limit)))
      .map((entry) => entry.product);
  };

  const executeMcpToolCall = async (call: SlackMcpToolCall): Promise<Record<string, any>> => {
    const tool = String(call.tool || '').trim();
    const args = call.arguments || {};

    if (tool === 'search_products') {
      const query = String(args.query || '').trim();
      const requestedLimit = Number(args.limit);
      const limit = Number.isFinite(requestedLimit)
        ? Math.max(1, Math.min(20, requestedLimit))
        : 8;
      const result = query ? searchCatalogProducts(query, limit) : [];
      return {
        tool,
        ok: true,
        arguments: { query, limit },
        result: result.map((item) => ({
          id: item.id,
          name: item.name,
          sku: item.sku,
          category: item.category,
          listPrice: item.listPrice,
          stock: item.stock,
        })),
      };
    }

    if (tool === 'resolve_product') {
      const label = String(args.label || args.query || '').trim();
      const resolved = label ? findCatalogProduct(products, label, null) : null;
      return {
        tool,
        ok: true,
        arguments: { label },
        result: resolved
          ? {
              id: resolved.id,
              name: resolved.name,
              sku: resolved.sku,
              category: resolved.category,
              listPrice: resolved.listPrice,
              stock: resolved.stock,
            }
          : null,
      };
    }

    return {
      tool,
      ok: false,
      error: `Unsupported MCP tool: ${tool}`,
    };
  };

  const buildMcpPrompt = (requireFinalNow: boolean): string => `${prompt}

You are orchestrating quote extraction using MCP-style tools.

Available tools:
${JSON.stringify(toolDefinitions)}

Return ONLY JSON with this shape:
{
  "status": "tool_calls" | "final",
  "toolCalls": [{ "tool": "search_products" | "resolve_product", "arguments": { ... } }],
  "final": {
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
}

Rules:
- Use tools only when product verification is needed.
- If conversation and tool trace are enough, return status="final".
- NEVER return plain text. ALWAYS valid JSON.
${requireFinalNow ? '- IMPORTANT: Return status="final" now.' : ''}

Executed tool results so far:
${JSON.stringify(toolTrace)}`;

  let parsedFinal: any = null;

  for (let turn = 0; turn < SLACK_MCP_MAX_TURNS; turn += 1) {
    const response = await withSlackAiRetry('quote mcp turn', async () => {
      return Promise.race([
        invokeBedrockModel(
          [{ role: 'user', content: buildMcpPrompt(false) }],
          700,
          'You extract quote requests for a CPQ system and return strict JSON only.',
          0.2
        ),
        new Promise<never>((_, reject) => {
          setTimeout(() => reject(new Error(`Slack quote AI parsing timed out after ${timeoutMs}ms`)), timeoutMs);
        }),
      ]);
    });

    const text = extractTextFromBedrockResponse(response);
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      toolTrace.push({ tool: 'parser', ok: false, error: 'Invalid JSON', raw: text.slice(0, 800), turn: turn + 1 });
      continue;
    }

    const state = JSON.parse(jsonMatch[0]) as SlackMcpState;
    if (state.status === 'final' && state.final) {
      parsedFinal = state.final;
      break;
    }

    const calls = (Array.isArray(state.toolCalls) ? state.toolCalls : []).slice(0, SLACK_MCP_MAX_CALLS_PER_TURN);
    if (!calls.length) {
      toolTrace.push({ tool: 'orchestrator', ok: false, error: 'No tool calls provided', turn: turn + 1 });
      continue;
    }

    const results = await Promise.all(calls.map(async (call) => {
      const key = `${String(call.tool || '').trim()}::${JSON.stringify(call.arguments || {})}`;
      const cached = toolResultMemo.get(key);
      if (cached) return { ...cached, cached: true };
      const executed = await executeMcpToolCall(call).catch((error) => ({
        tool: String(call.tool || ''),
        ok: false,
        error: error instanceof Error ? error.message : String(error),
      }));
      toolResultMemo.set(key, executed);
      return executed;
    }));

    toolTrace.push(...results);
  }

  if (!parsedFinal) {
    for (let attempt = 0; attempt < SLACK_MCP_FINAL_NOW_MAX_ATTEMPTS; attempt += 1) {
      const response = await withSlackAiRetry('quote mcp final', async () => {
        return Promise.race([
          invokeBedrockModel(
            [{ role: 'user', content: buildMcpPrompt(true) }],
            700,
            'You extract quote requests for a CPQ system and return strict JSON only.',
            0.2
          ),
          new Promise<never>((_, reject) => {
            setTimeout(() => reject(new Error(`Slack quote AI parsing timed out after ${timeoutMs}ms`)), timeoutMs);
          }),
        ]);
      });

      const text = extractTextFromBedrockResponse(response);
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) continue;
      const state = JSON.parse(jsonMatch[0]) as SlackMcpState;
      if (state.status === 'final' && state.final) {
        parsedFinal = state.final;
        break;
      }
      if (!state.status && state) {
        parsedFinal = state;
        break;
      }
    }
  }

  if (!parsedFinal) {
    throw new Error('AI parser did not return valid JSON');
  }

  const parsed = parsedFinal;

  return {
    customerName: typeof parsed.customerName === 'string' ? parsed.customerName.trim() : null,
    customerEmail: typeof parsed.customerEmail === 'string' ? parsed.customerEmail.trim() : null,
    company: typeof parsed.company === 'string' ? parsed.company.trim() : null,
    lineItems: Array.isArray(parsed.lineItems)
      ? parsed.lineItems.map((item: any) => {
          const rawQty = Number.parseInt(String(item?.quantity ?? ''), 10);
          return {
            productName: String(item?.productName || '').trim(),
            sku: item?.sku ? String(item.sku).trim() : null,
            quantity: Number.isFinite(rawQty) && rawQty > 0 ? rawQty : null,
          };
        }).filter((item: ParsedSlackQuoteLineItem) => item.productName)
      : [],
    unknownProducts: Array.isArray(parsed.unknownProducts)
      ? parsed.unknownProducts.map((item: any) => String(item).trim()).filter(Boolean)
      : [],
    discountPercent: clampDiscountPercent(Number(parsed.discountPercent || 0)),
    discountReason: typeof parsed.discountReason === 'string' ? parsed.discountReason.trim() : null,
    specialInstructions: typeof parsed.specialInstructions === 'string' ? parsed.specialInstructions.trim() : null,
    missingFields: Array.isArray(parsed.missingFields)
      ? parsed.missingFields.map((item: any) => String(item).trim()).filter(Boolean)
      : [],
  };
}

async function handleAiQuoteCreation(
  context: SlackConnectionContext,
  rawRequest: string,
  conversationContext: string = '',
) {
  if (!rawRequest.trim()) {
    return 'Sure — try something like `@DocuScout create quote for Acme Corp with 3 Laptop Pro and 2 Monitor Kits`.';
  }

  if (!context.defaultUserEmail) {
    return 'Slack is connected, but I could not find a default DocuScout user yet. Set the default user email in *Channels → Slack* first.';
  }

  const initialProductSignals = [rawRequest, conversationContext];
  const products = await getRelevantProductsForSlack(context.defaultUserEmail, initialProductSignals);

  if (!products.length) {
    return 'I can create AI quotes from Slack, but the product catalog is empty. Add products in DocuScout first.';
  }

  const businessRules = await db.getBusinessRules(context.defaultUserEmail).catch((error) => {
    logger.warn('Unable to load business rules for Slack AI quote creation', {
      error: error instanceof Error ? error.message : String(error),
      defaultUserEmail: context.defaultUserEmail,
    });
    return [] as BusinessRule[];
  });

  let parsedRequest: ParsedSlackQuoteRequest;
  try {
    parsedRequest = await extractQuoteRequestWithAI(
      rawRequest,
      conversationContext,
      products,
      businessRules,
      4500,
    );
  } catch (error) {
    logger.warn('Slack quote AI parsing failed; requesting explicit details with no assumptions', {
      error: error instanceof Error ? error.message : String(error),
      rawRequest: rawRequest.slice(0, 200),
    });
    return 'I could not safely parse your quote request. Please provide: customer name, exact product name, and quantity for each item.';
  }

  const recoveredLineItems = await reconcileUnknownProductsWithAI(parsedRequest.unknownProducts || [], products);
  if (recoveredLineItems.length) {
    parsedRequest.lineItems = [...parsedRequest.lineItems, ...recoveredLineItems];
    logger.info('Slack quote creation recovered unknown products via AI matching', {
      recoveredCount: recoveredLineItems.length,
      unknownProducts: parsedRequest.unknownProducts,
    });
  }

  parsedRequest.discountPercent = clampDiscountPercent(parsedRequest.discountPercent ?? 0);
  const unresolvedProducts = new Set(parsedRequest.unknownProducts || []);

  const resolutionSignals = [
    rawRequest,
    conversationContext,
    ...(parsedRequest.unknownProducts || []),
    ...parsedRequest.lineItems.map((item) => item.productName),
    ...parsedRequest.lineItems.map((item) => item.sku || ''),
  ];
  const resolutionProducts = await getRelevantProductsForSlack(context.defaultUserEmail, resolutionSignals);
  const productsById = new Map<string, Product>();
  for (const product of [...products, ...resolutionProducts]) {
    if (!product?.id) continue;
    if (!productsById.has(product.id)) {
      productsById.set(product.id, product);
    }
  }
  const productsForResolution = [...productsById.values()];

  const requiredCustomerName = typeof parsedRequest.customerName === 'string'
    ? parsedRequest.customerName.trim()
    : '';

  if (!requiredCustomerName) {
    return 'To create a quote, customer name is required. Please provide the customer name.';
  }

  const missingQuantityProducts = parsedRequest.lineItems
    .filter((lineItem) => !Number.isFinite(Number(lineItem.quantity)) || Number(lineItem.quantity) <= 0)
    .map((lineItem) => lineItem.productName);

  if (missingQuantityProducts.length) {
    return buildMissingQuoteInfoReply(parsedRequest, productsForResolution, missingQuantityProducts);
  }

  const matchedLineItems = parsedRequest.lineItems
    .map((lineItem) => {
      const product = findCatalogProduct(productsForResolution, lineItem.productName, lineItem.sku);
      if (!product) {
        unresolvedProducts.add(lineItem.productName);
        return null;
      }

      pruneResolvedUnknownProducts(unresolvedProducts, product, lineItem.productName, lineItem.sku);

      return {
        product,
        quantity: Math.round(Number(lineItem.quantity)),
      };
    })
    .filter((item): item is { product: Product; quantity: number } => !!item);

  if (!matchedLineItems.length) {
    const followUpReply = buildMissingQuoteInfoReply(parsedRequest, productsForResolution, missingQuantityProducts);
    return [
      followUpReply,
      unresolvedProducts.size > 0 ? `*Not matched:* ${Array.from(unresolvedProducts).join(', ')}` : '',
    ].filter(Boolean).join('\n');
  }

  const customerName = requiredCustomerName;
  const quoteNumber = `SLK-${Date.now()}`;

  const provisionalSubtotal = Number(
    matchedLineItems.reduce((sum, item) => sum + (Number(item.product.listPrice || 0) * Number(item.quantity || 0)), 0).toFixed(2)
  );

  const quoteRuleContext = {
    transcript: rawRequest,
    customer: {
      name: customerName,
      email: parsedRequest.customerEmail || null,
      company: parsedRequest.company || null,
    },
    lineItems: matchedLineItems.map(({ product, quantity }) => ({
      productId: product.id,
      sku: product.sku,
      productName: product.name,
      quantity,
      unitPrice: Number(product.listPrice || 0),
      category: product.category || null,
    })),
    subtotal: provisionalSubtotal,
  };

  const evaluatedRulePayload = await evaluateBusinessRulesWithAI(businessRules, quoteRuleContext).catch((error) => {
    logger.warn('Slack quote AI business rule evaluation failed; falling back to parser discount', {
      error: error instanceof Error ? error.message : String(error),
      orgId: context.orgId,
      defaultUserEmail: context.defaultUserEmail,
    });
    return null;
  });

  const { discountPercent, appliedRules: appliedDiscountRules } = resolveSlackQuoteDiscounts(
    evaluatedRulePayload,
    parsedRequest.discountPercent ?? 0,
    provisionalSubtotal,
  );

  const lineItems: QuoteInput['lineItems'] = matchedLineItems.map(({ product, quantity }) => {
    const unitPrice = Number(product.listPrice || 0);
    const lineSubtotal = Number((unitPrice * quantity).toFixed(2));
    const lineDiscountTotal = Number((lineSubtotal * (discountPercent / 100)).toFixed(2));
    const lineTotal = Number((lineSubtotal - lineDiscountTotal).toFixed(2));

    return {
      productId: product.id,
      name: product.name,
      sku: product.sku,
      quantity,
      unitPrice,
      costBasis: Number(product.costPrice || 0),
      lineDiscountTotal,
      lineTaxTotal: 0,
      lineTotal,
      configuration: {
        source: 'slack_ai',
        category: product.category || null,
        discountReason: appliedDiscountRules.length
          ? appliedDiscountRules.map((rule) => `${rule.name} (${rule.percent.toFixed(2)}%)`).join(' + ')
          : (parsedRequest.discountReason || null),
      },
    };
  });

  const subtotal = Number(lineItems.reduce((sum, item) => sum + (Number(item.unitPrice || 0) * Number(item.quantity || 0)), 0).toFixed(2));
  const discountTotal = Number(lineItems.reduce((sum, item) => sum + Number(item.lineDiscountTotal || 0), 0).toFixed(2));
  const total = Number((subtotal - discountTotal).toFixed(2));
  const totalCost = Number(lineItems.reduce((sum, item) => sum + (Number(item.costBasis || 0) * Number(item.quantity || 0)), 0).toFixed(2));
  const marginPercent = total > 0
    ? Number((((total - totalCost) / total) * 100).toFixed(2))
    : 0;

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
      source: 'slack_ai',
      rawRequest,
      company: parsedRequest.company || null,
      specialInstructions: parsedRequest.specialInstructions || null,
      unmatchedProducts: Array.from(unresolvedProducts),
      aiDiscountPercent: discountPercent,
      aiDiscountReason: parsedRequest.discountReason || null,
      appliedDiscountRules: appliedDiscountRules.map((rule) => ({
        id: rule.id,
        name: rule.name,
        reason: rule.reason || null,
        priority: rule.priority,
        type: rule.type,
        percent: Number(rule.percent.toFixed(4)),
      })),
      slackTeamId: context.teamId || null,
      slackWorkspaceUrl: context.workspaceUrl || null,
      defaultUserEmail: context.defaultUserEmail,
    },
  });

  const summaryLines = [
    `🎉 I created draft quote *${quote.quoteNumber}* for *${customerName}*.`,
    ...lineItems.map((item) => `• ${item.quantity} x *${item.name}* (${item.sku || 'no SKU'}) — ${formatCurrency(item.lineTotal)}`),
    discountPercent > 0
      ? appliedDiscountRules.length
        ? `• Applied discounts: *${discountPercent}%* total — ${appliedDiscountRules.map((rule) => `${rule.name} (${rule.percent.toFixed(2)}%)`).join(' + ')}`
        : `• AI-applied discount: *${discountPercent}%*${parsedRequest.discountReason ? ` — ${parsedRequest.discountReason}` : ''}`
      : '',
    `• Draft total: *${formatCurrency(total)}*`,
    unresolvedProducts.size > 0 ? `⚠️ Still unmatched: ${Array.from(unresolvedProducts).join(', ')}` : '',
    'You can review and fine-tune it in DocuScout before sending.',
  ].filter(Boolean);

  const frontendUrl = process.env.FRONTEND_URL || 'https://www.docuscout.com';

  return withQuickActions(summaryLines.join('\n'), [
    {
      type: 'section',
      text: { type: 'mrkdwn', text: summaryLines.join('\n') },
    },
    {
      type: 'actions',
      elements: [
        {
          type: 'button',
          text: { type: 'plain_text', text: 'Open in DocuScout', emoji: true },
          url: `${frontendUrl.replace(/\/$/, '')}/quotes`,
        },
      ],
    },
  ]);
}

export async function processSlackCommand(request: SlackCommandRequest): Promise<SlackResponsePayload> {
  logger.info('Processing Slack command', {
    command: request.command,
    text: request.text,
    userId: request.userId,
    teamId: request.teamId,
  });

  try {
    const context = await resolveSlackContext(request.teamId);
    if (!context) {
      return {
        text: 'Slack is not connected to DocuScout yet. Go to *Channels → Slack* in DocuScout to complete the connection.',
      };
    }

    const conversationKey = getSlackConversationKey(request.teamId, request.channelId, request.userId);
    appendSlackConversationTurn(conversationKey, 'user', request.text || 'help');
    const reply = normalizeSlackReply(await buildSlackReply(context, request.text || 'help', request.command, getSlackConversationContext(conversationKey)));
    appendSlackConversationTurn(conversationKey, 'assistant', reply.text);
    return reply;
  } catch (error) {
    logger.error('Failed to process Slack command', { error, request });
    return {
      text: 'Sorry, I could not reach DocuScout right now. Please try again in a moment.',
    };
  }
}

export async function processSlackAction(request: SlackActionRequest): Promise<SlackResponsePayload> {
  try {
    const context = await resolveSlackContext(request.teamId);
    if (!context) {
      return {
        text: 'Slack is not connected to DocuScout yet. Go to *Channels → Slack* in DocuScout to complete the connection.',
      };
    }

    switch (request.actionId) {
      case 'slack_show_quotes':
        return normalizeSlackReply(await handleQuoteLookup(context.orgId, ''));
      case 'slack_show_products':
        return normalizeSlackReply(await handleProductLookup(context.defaultUserEmail, ''));
      case 'slack_show_rules':
        return normalizeSlackReply(await handlePricingRuleLookup(context.defaultUserEmail, ''));
      case 'slack_help':
      default:
        return normalizeSlackReply(await buildSlackReply(context, 'help'));
    }
  } catch (error) {
    logger.error('Failed to process Slack action', { error, request });
    return {
      text: 'Sorry, I could not complete that Slack action right now. Please try again.',
    };
  }
}

export async function processSlackEvent(request: SlackEventRequest): Promise<void> {
  logger.info('Processing Slack event', {
    teamId: request.teamId,
    channelId: request.channelId,
    userId: request.userId,
    text: request.text,
  });

  try {
    const context = await resolveSlackContext(request.teamId);
    if (!context?.botToken) {
      logger.warn('Slack event ignored because no connected bot token was found', {
        teamId: request.teamId,
        channelId: request.channelId,
      });
      return;
    }

    const conversationKey = getSlackConversationKey(request.teamId, request.channelId, request.userId);
    appendSlackConversationTurn(conversationKey, 'user', request.text || 'help');

    const reply = normalizeSlackReply(await buildSlackReply(context, request.text || 'help', undefined, getSlackConversationContext(conversationKey)));
    appendSlackConversationTurn(conversationKey, 'assistant', reply.text);

    const client = new WebClient(context.botToken);

    const response = await client.chat.postMessage({
      channel: request.channelId,
      text: reply.text,
      ...(reply.blocks ? { blocks: reply.blocks as any } : {}),
      ...(request.threadTs ? { thread_ts: request.threadTs } : {}),
    });

    logger.info('Slack event reply sent', {
      channelId: request.channelId,
      teamId: request.teamId,
      threadTs: request.threadTs || null,
      messageTs: response.ts,
    });
  } catch (error) {
    const err = error as any;
    logger.error('Failed to process Slack event', {
      request,
      errorMessage: err?.data?.error || err?.message || err?.name || String(error),
      errorCode: err?.code || err?.data?.error,
      errorStack: err?.stack,
      errorData: err?.data,
    });
  }
}
