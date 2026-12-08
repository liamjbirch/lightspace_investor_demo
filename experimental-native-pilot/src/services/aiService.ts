import type { AIQuoteResponse, Product, Quote, QuoteItem, QuoteOption, SystemConfiguration, VoiceCommand } from '../types';
import { getBedrockService } from './bedrockService';
import { productsAPI } from './apiService';

export interface QuoteConversationAnalysis {
  checklist: {
    hasCatalog: boolean;
    hasCustomer: boolean;
    hasCustomerName: boolean;
    hasProducts: boolean;
    hasQuantity: boolean;
    hasTier: boolean;
  };
  matchedProducts: string[];
  customerReference?: string;
  applicableRules: Array<{ id?: string; name: string; reason: string; evidence?: string }>;
  missingFields: string[];
  assistantMessage: string;
  nextQuestion: string;
  canGenerate: boolean;
  readyToGenerate?: boolean;
  normalizedRequest: string;
  confirmedProductReplacements?: Array<{ original: string; resolved: string }>;
}

const normalize = (value: string) => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ')
  .trim();

const getEnvNumber = (value: string | undefined, fallback: number, min: number, max: number): number => {
  const parsed = Number.parseInt(String(value || ''), 10);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
};

const ANALYSIS_MAX_TOKENS = getEnvNumber(import.meta.env.VITE_AI_ANALYSIS_MAX_TOKENS, 700, 128, 4000);
const ANALYSIS_TEMPERATURE = Number(import.meta.env.VITE_AI_ANALYSIS_TEMPERATURE ?? 0.2);
const DEFAULT_CUSTOMER_TIER: Quote['customerTier'] = 'standard';
const PRODUCT_SEARCH_LIMIT = getEnvNumber(import.meta.env.VITE_AI_DB_PRODUCT_SEARCH_LIMIT, 25, 1, 200);
const PRODUCT_SEARCH_QUERY_LIMIT = getEnvNumber(import.meta.env.VITE_AI_MAX_PRODUCT_SEARCH_QUERIES, 4, 1, 12);
const PRODUCT_SEARCH_MAX_PAGES_PER_QUERY = getEnvNumber(import.meta.env.VITE_AI_DB_PRODUCT_SEARCH_MAX_PAGES_PER_QUERY, 40, 1, 500000);
const PRODUCT_SEARCH_MAX_RESULTS_PER_QUERY = getEnvNumber(import.meta.env.VITE_AI_DB_PRODUCT_SEARCH_MAX_RESULTS_PER_QUERY, 4000, 1, 1000000);
const PRODUCT_REQUESTED_LABEL_LIMIT = getEnvNumber(import.meta.env.VITE_AI_MAX_REQUESTED_PRODUCT_LABELS, 24, 1, 2000);
const PRODUCT_SEARCH_CACHE_TTL_MS = getEnvNumber(import.meta.env.VITE_AI_PRODUCT_SEARCH_CACHE_TTL_MS, 600000, 0, 3600000);
const PRODUCT_RESOLUTION_CACHE_TTL_MS = getEnvNumber(import.meta.env.VITE_AI_PRODUCT_RESOLUTION_CACHE_TTL_MS, 600000, 0, 3600000);
const PRODUCT_MATCH_MIN_SCORE = getEnvNumber(import.meta.env.VITE_AI_PRODUCT_MATCH_MIN_SCORE, 300, 1, 1000);
const PRODUCT_SUGGESTION_LIMIT = getEnvNumber(import.meta.env.VITE_AI_PRODUCT_SUGGESTION_LIMIT, 3, 1, 10);
const PRODUCT_SUGGESTION_MIN_SCORE = getEnvNumber(import.meta.env.VITE_AI_PRODUCT_SUGGESTION_MIN_SCORE, 80, 1, 1000);
const MCP_TOOL_MAX_TURNS = getEnvNumber(import.meta.env.VITE_AI_MCP_TOOL_MAX_TURNS, 8, 1, 20);
const MCP_TOOL_MAX_CALLS_PER_TURN = getEnvNumber(import.meta.env.VITE_AI_MCP_TOOL_MAX_CALLS_PER_TURN, 4, 1, 12);
const MCP_MODEL_RESPONSE_MAX_ATTEMPTS = getEnvNumber(import.meta.env.VITE_AI_MCP_MODEL_RESPONSE_MAX_ATTEMPTS, 3, 1, 6);
const MCP_ORCHESTRATION_MAX_ATTEMPTS = getEnvNumber(import.meta.env.VITE_AI_MCP_ORCHESTRATION_MAX_ATTEMPTS, 3, 1, 6);
const MCP_FINAL_NOW_MAX_ATTEMPTS = getEnvNumber(import.meta.env.VITE_AI_MCP_FINAL_NOW_MAX_ATTEMPTS, 1, 1, 6);
const MCP_MAX_CONSECUTIVE_NO_PROGRESS = getEnvNumber(import.meta.env.VITE_AI_MCP_MAX_CONSECUTIVE_NO_PROGRESS, 2, 1, 8);
const PROGRESS_STATE_MAX_TOKENS = getEnvNumber(import.meta.env.VITE_AI_PROGRESS_STATE_MAX_TOKENS, 220, 64, 1000);

const generateQuoteNumber = (): string => {
  const timestampBase36 = Date.now().toString(36).toUpperCase();
  const randomBase36 = Math.random().toString(36).slice(2, 8).toUpperCase();
  return `Q-${timestampBase36}-${randomBase36}`;
};

type ProductSearchCacheEntry = {
  expiresAt: number;
  data: Product[];
};

type ProductResolutionCacheEntry = {
  expiresAt: number;
  product: Product | null;
};

const productSearchCache = new Map<string, ProductSearchCacheEntry>();
const productSearchInFlight = new Map<string, Promise<Product[]>>();
const productResolutionByLabelCache = new Map<string, ProductResolutionCacheEntry>();
const productByIdCache = new Map<string, ProductResolutionCacheEntry>();


type BedrockConversationState = {
  assistantMessage?: string;
  nextQuestion?: string;
  customerName?: string | null;
  quantity?: number | null;
  productRequests?: Array<{ product?: string; quantity?: number | null }>;
  requestedProducts?: string[];
  canGenerate?: boolean;
  userConfirmedGeneration?: boolean;
  readyToGenerate?: boolean;
  confirmedProductReplacements?: Array<{ original?: string; resolved?: string }>;
  normalizedRequest?: string;
};

type RequestedProductQuantity = {
  label: string;
  quantity?: number;
};

type BedrockSuggestionResolutionState = {
  replacements?: Array<{ original?: string; resolved?: string }>;
};

type BedrockMcpToolCall = {
  tool?: 'search_products' | 'resolve_product';
  arguments?: {
    query?: string;
    label?: string;
    limit?: number;
  };
};

type BedrockMcpQuoteState = {
  status?: 'tool_calls' | 'final';
  toolCalls?: BedrockMcpToolCall[];
  final?: BedrockConversationState;
};

const toDomainProduct = (value: any): Product | null => {
  const id = String(value?.id || '').trim();
  const name = String(value?.name || '').trim();
  const sku = String(value?.sku || '').trim();
  if (!id || !name || !sku) return null;

  return {
    id,
    sku,
    name,
    description: String(value?.description || ''),
    category: String(value?.category || ''),
    listPrice: Number(value?.listPrice || 0),
    costPrice: Number(value?.costPrice || 0),
    minimumPrice: Number(value?.minimumPrice || 0),
    stock: Number(value?.stock || 0),
    unit: String(value?.unit || 'unit'),
    active: value?.active !== false,
    metadata: value?.metadata,
  };
};

const dedupeProducts = (products: Product[]): Product[] => {
  const byKey = new Map<string, Product>();
  for (const product of products) {
    const idKey = String(product.id || '').trim();
    const key = idKey || normalize(product.name);
    if (!key) continue;
    if (!byKey.has(key)) {
      byKey.set(key, product);
    }
  }
  return [...byKey.values()];
};

const buildLabelSet = (labels: string[]): Set<string> => new Set(
  labels
    .map((label) => normalize(String(label || '')))
    .filter(Boolean)
);

const areEquivalentLabelSets = (left: string[], right: string[]): boolean => {
  const leftSet = buildLabelSet(left);
  const rightSet = buildLabelSet(right);
  if (leftSet.size !== rightSet.size) return false;
  for (const key of leftSet) {
    if (!rightSet.has(key)) return false;
  }
  return true;
};

const tokenize = (value: string): string[] => normalize(value).split(' ').filter(Boolean);

const isLikelySkuToken = (value: string): boolean => /\d|[-_/]/.test(String(value || ''));

const scoreProductForLabel = (product: Product, label: string): number => {
  const target = normalize(label);
  if (!target) return 0;

  const productName = normalize(product.name);
  const productSku = normalize(product.sku);

  if (productName === target || productSku === target) return 1000;
  if (productName.includes(target) || target.includes(productName)) return 600;
  if (productSku.includes(target) || target.includes(productSku)) return 550;

  const labelTokens = tokenize(label);
  if (labelTokens.length === 0) return 0;

  const nameTokens = new Set(tokenize(product.name));
  const skuTokens = new Set(tokenize(product.sku));
  const overlap = labelTokens.reduce((acc, token) => acc + (nameTokens.has(token) || skuTokens.has(token) ? 1 : 0), 0);
  const coverage = overlap / labelTokens.length;

  if (coverage <= 0) return 0;
  return Math.round(coverage * 400);
};

const pickBestProductsForRequestedLabels = (candidates: Product[], labels: string[]): Product[] => {
  const cleanedLabels = labels.map((label) => String(label || '').trim()).filter(Boolean);
  if (cleanedLabels.length === 0 || candidates.length === 0) return [];

  const selected: Product[] = [];

  for (const label of cleanedLabels) {
    let best: Product | null = null;
    let bestScore = 0;

    for (const candidate of candidates) {
      const score = scoreProductForLabel(candidate, label);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best && bestScore > 0) {
      selected.push(best);
    }
  }

  return dedupeProducts(selected);
};

const buildSearchTermsForLabel = (label: string): string[] => {
  const raw = String(label || '').trim();
  if (!raw) return [];

  const words = tokenize(raw);
  const isLongDescriptivePhrase = words.length >= 3;
  const keywordTerms = (isLongDescriptivePhrase
    ? words.filter((word) => isLikelySkuToken(word))
    : words.filter((word) => word.length >= 4)
  ).slice(0, PRODUCT_SEARCH_QUERY_LIMIT);

  return [...new Set([raw, ...keywordTerms])];
};

const getCachedResolvedProductByLabel = (label: string): Product | null | undefined => {
  const cacheKey = normalize(label);
  if (!cacheKey || PRODUCT_RESOLUTION_CACHE_TTL_MS <= 0) return undefined;
  const cached = productResolutionByLabelCache.get(cacheKey);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    productResolutionByLabelCache.delete(cacheKey);
    return undefined;
  }
  return cached.product;
};

const setCachedResolvedProductByLabel = (label: string, product: Product | null): void => {
  const cacheKey = normalize(label);
  if (!cacheKey || PRODUCT_RESOLUTION_CACHE_TTL_MS <= 0) return;
  productResolutionByLabelCache.set(cacheKey, {
    expiresAt: Date.now() + PRODUCT_RESOLUTION_CACHE_TTL_MS,
    product,
  });
};

const getCachedProductById = (id: string): Product | null | undefined => {
  const cacheKey = String(id || '').trim();
  if (!cacheKey || PRODUCT_RESOLUTION_CACHE_TTL_MS <= 0) return undefined;
  const cached = productByIdCache.get(cacheKey);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    productByIdCache.delete(cacheKey);
    return undefined;
  }
  return cached.product;
};

const setCachedProductById = (id: string, product: Product | null): void => {
  const cacheKey = String(id || '').trim();
  if (!cacheKey || PRODUCT_RESOLUTION_CACHE_TTL_MS <= 0) return;
  productByIdCache.set(cacheKey, {
    expiresAt: Date.now() + PRODUCT_RESOLUTION_CACHE_TTL_MS,
    product,
  });
};

const getProductByIdFromApiCached = async (id: string): Promise<Product | null> => {
  const productId = String(id || '').trim();
  if (!productId) return null;

  const cached = getCachedProductById(productId);
  if (cached !== undefined) {
    return cached;
  }

  const response = await productsAPI.getById(productId);
  const product = response.success && response.data ? toDomainProduct(response.data) : null;
  setCachedProductById(productId, product);
  return product;
};

const resolveBestProductByLabelFromApi = async (label: string): Promise<Product | null> => {
  const cached = getCachedResolvedProductByLabel(label);
  if (cached !== undefined) {
    return cached;
  }

  const terms = buildSearchTermsForLabel(label);
  if (terms.length === 0) {
    setCachedResolvedProductByLabel(label, null);
    return null;
  }

  const allCandidates: Product[] = [];
  let best: Product | null = null;
  let bestScore = 0;

  for (const term of terms) {
    const candidatesForTerm = await fetchProductsBySearchWithPaging(term, {
      shouldStop: (currentCandidates) => {
        const exactNow = findExactProducts(currentCandidates, [label]);
        if (exactNow.length > 0) return true;

        let localBest = 0;
        for (const candidate of currentCandidates) {
          const score = scoreProductForLabel(candidate, label);
          if (score > localBest) localBest = score;
        }

        return localBest >= PRODUCT_MATCH_MIN_SCORE;
      },
    }).catch(() => [] as Product[]);

    allCandidates.push(...candidatesForTerm);
    const candidates = dedupeProducts(allCandidates);
    if (candidates.length === 0) continue;

    const exact = findExactProducts(candidates, [label]);
    if (exact.length > 0) {
      setCachedResolvedProductByLabel(label, exact[0]);
      return exact[0];
    }

    for (const candidate of candidates) {
      const score = scoreProductForLabel(candidate, label);
      if (score > bestScore) {
        bestScore = score;
        best = candidate;
      }
    }

    if (best && bestScore >= PRODUCT_MATCH_MIN_SCORE) {
      setCachedResolvedProductByLabel(label, best);
      return best;
    }
  }

  setCachedResolvedProductByLabel(label, null);
  return null;
};

const getTopProductSuggestionsByLabelFromApi = async (label: string): Promise<string[]> => {
  const terms = buildSearchTermsForLabel(label);
  if (terms.length === 0) return [];

  const allCandidates: Product[] = [];
  for (const term of terms) {
    const candidatesForTerm = await fetchProductsBySearchWithPaging(term, {
      shouldStop: (currentCandidates) => {
        const topScores = currentCandidates
          .map((product) => scoreProductForLabel(product, label))
          .filter((score) => score >= PRODUCT_SUGGESTION_MIN_SCORE)
          .sort((a, b) => b - a)
          .slice(0, PRODUCT_SUGGESTION_LIMIT);
        return topScores.length >= PRODUCT_SUGGESTION_LIMIT;
      },
    }).catch(() => [] as Product[]);

    allCandidates.push(...candidatesForTerm);

    const ranked = dedupeProducts(allCandidates)
      .map((product) => ({
        product,
        score: scoreProductForLabel(product, label),
      }))
      .filter((item) => item.score >= PRODUCT_SUGGESTION_MIN_SCORE)
      .sort((a, b) => b.score - a.score)
      .slice(0, PRODUCT_SUGGESTION_LIMIT)
      .map((item) => item.product.name);

    if (ranked.length >= PRODUCT_SUGGESTION_LIMIT) {
      return [...new Set(ranked)];
    }
  }

  const ranked = dedupeProducts(allCandidates)
    .map((product) => ({
      product,
      score: scoreProductForLabel(product, label),
    }))
    .filter((item) => item.score >= PRODUCT_SUGGESTION_MIN_SCORE)
    .sort((a, b) => b.score - a.score)
    .slice(0, PRODUCT_SUGGESTION_LIMIT)
    .map((item) => item.product.name);

  return [...new Set(ranked)];
};

const buildUnresolvedProductSuggestions = async (
  unresolvedProducts: string[],
): Promise<Record<string, string[]>> => {
  const labels = unresolvedProducts
    .map((label) => String(label || '').trim())
    .filter(Boolean)
    .slice(0, PRODUCT_REQUESTED_LABEL_LIMIT);

  if (labels.length === 0) return {};

  const suggestions = await Promise.all(
    labels.map(async (label) => ({
      label,
      options: await getTopProductSuggestionsByLabelFromApi(label),
    }))
  ).catch(() => [] as Array<{ label: string; options: string[] }>);

  return suggestions.reduce<Record<string, string[]>>((acc, item) => {
    acc[item.label] = item.options;
    return acc;
  }, {});
};

const findExactProducts = (catalog: Product[], labels: string[]): Product[] => {
  const requested = new Set(labels.map((label) => normalize(String(label || ''))).filter(Boolean));
  if (requested.size === 0) return [];

  const matches = catalog.filter((product) => {
    const normalizedName = normalize(product.name);
    const normalizedSku = normalize(product.sku);
    return requested.has(normalizedName) || requested.has(normalizedSku);
  });

  return dedupeProducts(matches);
};

const extractJsonObject = (rawText: string): string | null => {
  const text = String(rawText || '').trim();
  if (!text) return null;

  const fencedMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : text;

  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = 0; i < candidate.length; i += 1) {
    const ch = candidate[i];

    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{') {
      if (start < 0) start = i;
      depth += 1;
      continue;
    }

    if (ch === '}') {
      if (depth > 0) depth -= 1;
      if (start >= 0 && depth === 0) {
        return candidate.slice(start, i + 1);
      }
    }
  }

  const regexMatch = candidate.match(/\{[\s\S]*\}/);
  return regexMatch ? regexMatch[0] : null;
};

const parseBedrockJson = <T,>(text: string): T => {
  const jsonText = extractJsonObject(text);
  if (!jsonText) {
    throw new Error('Bedrock did not return valid JSON.');
  }

  try {
    return JSON.parse(jsonText) as T;
  } catch {
    // Common non-strict JSON issues from LLM output.
    const sanitized = jsonText
      .replace(/,\s*([}\]])/g, '$1')
      .replace(/[\u201C\u201D]/g, '"')
      .replace(/[\u2018\u2019]/g, "'");
    return JSON.parse(sanitized) as T;
  }
};

const extractRequestedProductQuantities = (state: BedrockConversationState): RequestedProductQuantity[] => {
  const fallbackQuantity = Number(state.quantity);
  const quantity = Number.isFinite(fallbackQuantity) && fallbackQuantity > 0 ? fallbackQuantity : undefined;

  const fromStructured: RequestedProductQuantity[] = Array.isArray(state.productRequests)
    ? state.productRequests.reduce<RequestedProductQuantity[]>((acc, item) => {
      const label = String(item?.product || '').trim();
      const parsedQuantity = Number(item?.quantity);
      const explicitQuantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : undefined;
      if (!label) return acc;
      acc.push({ label, quantity: explicitQuantity ?? quantity });
      return acc;
    }, [])
    : [];

  if (fromStructured.length > 0) {
    return fromStructured;
  }

  return (Array.isArray(state.requestedProducts) ? state.requestedProducts : [])
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .map((label) => ({ label, quantity }));
};

const mergeRequestedProductQuantities = (
  ...groups: RequestedProductQuantity[][]
): RequestedProductQuantity[] => {
  const byLabel = new Map<string, RequestedProductQuantity>();

  for (const group of groups) {
    for (const item of group) {
      const label = String(item?.label || '').trim();
      if (!label) continue;

      const key = normalize(label);
      const parsedQuantity = Number(item.quantity);
      const quantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : undefined;
      const existing = byLabel.get(key);

      if (!existing) {
        byLabel.set(key, { label, quantity });
        continue;
      }

      // Prefer entries that carry explicit quantity; otherwise keep the earliest label text.
      if (!Number.isFinite(existing.quantity) && Number.isFinite(quantity)) {
        byLabel.set(key, { label: existing.label, quantity });
      }
    }
  }

  return [...byLabel.values()];
};

const applyProductReplacements = (
  requestedWithQuantity: RequestedProductQuantity[],
  replacements: Array<{ original: string; resolved: string }>,
): RequestedProductQuantity[] => {
  if (replacements.length === 0) return requestedWithQuantity;

  const replacementMap = new Map(
    replacements
      .map((item) => ({
        key: normalize(String(item.original || '')),
        resolved: String(item.resolved || '').trim(),
      }))
      .filter((item) => item.key && item.resolved)
      .map((item) => [item.key, item.resolved])
  );

  return mergeRequestedProductQuantities(
    requestedWithQuantity.map((item) => {
      const key = normalize(item.label);
      const resolved = replacementMap.get(key);
      return resolved ? { ...item, label: resolved } : item;
    }),
  );
};

const buildProductSearchQueries = (
  requestedProducts: string[],
  normalizedRequest?: string,
  latestUserMessage?: string,
): string[] => {
  const explicitProducts = requestedProducts
    .map((value) => String(value || '').trim())
    .filter(Boolean);

  // If we already extracted explicit products, avoid broad context queries that trigger expensive duplicate scans.
  const contextCandidates = explicitProducts.length === 0
    ? [String(latestUserMessage || '').trim(), String(normalizedRequest || '').trim()]
    : [];

  const candidates = [
    ...explicitProducts,
    ...contextCandidates,
  ]
    .map((value) => value.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  return [...new Set(candidates)].slice(0, PRODUCT_SEARCH_QUERY_LIMIT);
};

const fetchProductsBySearchWithPaging = async (
  query: string,
  options?: {
    shouldStop?: (candidates: Product[]) => boolean;
  },
): Promise<Product[]> => {
  const term = String(query || '').trim();
  if (!term) return [];

  const cacheKey = normalize(term);
  const now = Date.now();

  if (PRODUCT_SEARCH_CACHE_TTL_MS > 0) {
    const cached = productSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > now) {
      return cached.data;
    }
    if (cached && cached.expiresAt <= now) {
      productSearchCache.delete(cacheKey);
    }
  }

  const inFlight = productSearchInFlight.get(cacheKey);
  if (inFlight) {
    return inFlight;
  }

  const execution = (async () => {
    const pages: Product[] = [];
    let offset = 0;
    let page = 0;

    while (page < PRODUCT_SEARCH_MAX_PAGES_PER_QUERY && pages.length < PRODUCT_SEARCH_MAX_RESULTS_PER_QUERY) {
      const response = await productsAPI.getAll({
        search: term,
        limit: PRODUCT_SEARCH_LIMIT,
        offset,
      });

      if (!response.success || !Array.isArray(response.data) || response.data.length === 0) {
        break;
      }

      pages.push(...response.data.map((item) => toDomainProduct(item)).filter((item): item is Product => !!item));

      if (options?.shouldStop) {
        const currentCandidates = dedupeProducts(pages).slice(0, PRODUCT_SEARCH_MAX_RESULTS_PER_QUERY);
        if (options.shouldStop(currentCandidates)) {
          break;
        }
      }

      if (response.data.length < PRODUCT_SEARCH_LIMIT) {
        break;
      }

      offset += PRODUCT_SEARCH_LIMIT;
      page += 1;
    }

    const result = dedupeProducts(pages).slice(0, PRODUCT_SEARCH_MAX_RESULTS_PER_QUERY);

    if (PRODUCT_SEARCH_CACHE_TTL_MS > 0) {
      productSearchCache.set(cacheKey, {
        expiresAt: Date.now() + PRODUCT_SEARCH_CACHE_TTL_MS,
        data: result,
      });
    }

    return result;
  })();

  productSearchInFlight.set(cacheKey, execution);

  try {
    return await execution;
  } finally {
    productSearchInFlight.delete(cacheKey);
  }
};

const resolveCatalogProductsFromApiSearch = async (
  requestedProducts: string[],
  normalizedRequest: string | undefined,
  latestUserMessage: string | undefined,
): Promise<Product[]> => {
  const requestedLabels = requestedProducts
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .slice(0, PRODUCT_REQUESTED_LABEL_LIMIT);

  let perLabelResolved: Product[] = [];
  let unresolvedLabelsForFallback = requestedLabels;

  if (requestedLabels.length > 0) {
    const perLabelMatches = await Promise.all(
      requestedLabels.map(async (label) => ({
        label,
        product: await resolveBestProductByLabelFromApi(label),
      }))
    ).catch(() => [] as Array<{ label: string; product: Product | null }>);

    perLabelResolved = dedupeProducts(
      perLabelMatches
        .map((item) => item.product)
        .filter((item): item is Product => !!item)
    );

    unresolvedLabelsForFallback = requestedLabels.filter(
      (label) => !labelMatchesAnyProduct(label, perLabelResolved)
    );
  }

  if (unresolvedLabelsForFallback.length === 0) {
    return perLabelResolved;
  }

  const queries = buildProductSearchQueries(unresolvedLabelsForFallback, normalizedRequest, latestUserMessage);
  if (queries.length === 0) return [];

  const results = await Promise.all(queries.map((query) => fetchProductsBySearchWithPaging(query))).catch(() => [] as Product[][]);
  const flattened = dedupeProducts(results.flat());
  const exactMatches = findExactProducts(flattened, unresolvedLabelsForFallback);

  if (exactMatches.length > 0) {
    return dedupeProducts([...perLabelResolved, ...exactMatches]);
  }

  const bestForRequested = pickBestProductsForRequestedLabels(flattened, unresolvedLabelsForFallback);
  if (bestForRequested.length > 0) {
    return dedupeProducts([...perLabelResolved, ...bestForRequested]);
  }

  return perLabelResolved;
};

const labelMatchesAnyProduct = (label: string, products: Product[]): boolean => {
  if (!label || products.length === 0) return false;
  const bestScore = products.reduce((maxScore, product) => {
    const score = scoreProductForLabel(product, label);
    return score > maxScore ? score : maxScore;
  }, 0);
  return bestScore >= PRODUCT_MATCH_MIN_SCORE;
};


const executeBedrockMcpToolCall = async (
  call: BedrockMcpToolCall,
): Promise<Record<string, any>> => {
  const tool = String(call.tool || '').trim();
  const args = call.arguments || {};

  if (tool === 'search_products') {
    const query = String(args.query || '').trim();
    const requestedLimit = Number(args.limit);
    const limit = Number.isFinite(requestedLimit)
      ? Math.max(1, Math.min(PRODUCT_SEARCH_MAX_RESULTS_PER_QUERY, requestedLimit))
      : PRODUCT_SEARCH_LIMIT;

    const products = query
      ? (await fetchProductsBySearchWithPaging(query)).slice(0, limit)
      : [];

    return {
      tool,
      ok: true,
      arguments: { query, limit },
      result: products.map((item) => ({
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
    const resolved = label ? await resolveBestProductByLabelFromApi(label) : null;

    return {
      tool,
      ok: true,
      arguments: { label },
      result: resolved ? {
        id: resolved.id,
        name: resolved.name,
        sku: resolved.sku,
        category: resolved.category,
        listPrice: resolved.listPrice,
        stock: resolved.stock,
      } : null,
    };
  }

  return {
    tool,
    ok: false,
    error: `Unsupported MCP tool: ${tool}`,
  };
};

const requestBedrockMcpConversationState = async (
  transcript: string,
  latestUserMessage: string | undefined,
  previousAnalysis: QuoteConversationAnalysis | null | undefined,
  config: SystemConfiguration,
): Promise<BedrockConversationState> => {
  const instruction = String(config.aiInstructions?.quoteGenerationInstructions || '').trim();
  if (!instruction) {
    throw new Error('AI quote generation instructions are missing in configuration.');
  }

  const toolDefinitions = [
    {
      name: 'search_products',
      description: 'Search catalog products by user phrase and return real DB/API items.',
      input: {
        query: 'string',
        limit: 'number (optional)',
      },
    },
    {
      name: 'resolve_product',
      description: 'Resolve one requested product label to the best real catalog match.',
      input: {
        label: 'string',
      },
    },
  ];

  const toolTrace: Array<Record<string, any>> = [];
  const toolResultMemo = new Map<string, Record<string, any>>();
  let consecutiveNoProgress = 0;

  const buildMcpPrompt = (requireFinalNow: boolean): string => `${instruction}

You are orchestrating quote analysis using MCP-style tools.
You can either request tool calls or return final state.

Available tools:
${JSON.stringify(toolDefinitions)}

Return ONLY JSON with this shape:
{
  "status": "tool_calls" | "final",
  "toolCalls": [{ "tool": "search_products" | "resolve_product", "arguments": { ... } }],
  "final": {
    "assistantMessage": string,
    "nextQuestion": string,
    "customerName": string | null,
    "quantity": number | null,
    "productRequests": [{ "product": string, "quantity": number | null }],
    "requestedProducts": string[],
    "canGenerate": boolean,
    "userConfirmedGeneration": boolean,
    "readyToGenerate": boolean,
    "normalizedRequest": string
  }
}

Rules:
- Use tools when product existence/resolution is needed.
- Do not hallucinate products.
- If enough information already exists from transcript and prior tool outputs, return status="final".
- If latest user message is greeting/small talk/chit-chat or does not add quote details, return status="final" directly without tool calls.
- Keep assistantMessage/nextQuestion concise.
- If a requested product has no exact match, use tool results to suggest the closest product names and ask the user to confirm one.
- Do not answer "not found" without offering at least one closest suggestion when tool results include similar options.
- Use confirmedProductReplacements in final when user confirms a suggested replacement.
- NEVER return plain text explanations. ALWAYS return valid JSON only.
${requireFinalNow ? '- IMPORTANT: Return status="final" now. Do not request additional tool calls.' : ''}

Conversation transcript:
${transcript}

Latest user message:
${latestUserMessage || ''}

Previous analysis:
${JSON.stringify(previousAnalysis || null)}

Executed tool results so far:
${JSON.stringify(toolTrace)}`;

  for (let turn = 0; turn < MCP_TOOL_MAX_TURNS; turn += 1) {
    let state: BedrockMcpQuoteState | null = null;

    for (let attempt = 0; attempt < MCP_MODEL_RESPONSE_MAX_ATTEMPTS; attempt += 1) {
      const prompt = buildMcpPrompt(false);
      const response = await getBedrockService().generateText({
        prompt,
        taskType: 'quote_generation',
        maxTokens: ANALYSIS_MAX_TOKENS,
        temperature: Number.isFinite(ANALYSIS_TEMPERATURE) ? ANALYSIS_TEMPERATURE : 0.2,
      });

      if (response.error) {
        throw new Error(response.error);
      }

      try {
        state = parseBedrockJson<BedrockMcpQuoteState>(response.text);
        break;
      } catch (error) {
        toolTrace.push({
          tool: 'parser',
          ok: false,
          error: error instanceof Error ? error.message : 'Invalid JSON response',
          raw: String(response.text || '').slice(0, 800),
          attempt: attempt + 1,
          turn: turn + 1,
        });
      }
    }

    if (!state) {
      consecutiveNoProgress += 1;
      if (consecutiveNoProgress >= MCP_MAX_CONSECUTIVE_NO_PROGRESS) {
        break;
      }
      continue;
    }

    if (state.status === 'final' && state.final) {
      return state.final;
    }

    const calls = (Array.isArray(state.toolCalls) ? state.toolCalls : [])
      .slice(0, MCP_TOOL_MAX_CALLS_PER_TURN);

    if (calls.length === 0) {
      toolTrace.push({
        tool: 'orchestrator',
        ok: false,
        error: 'No tool calls provided; waiting for valid MCP step.',
        turn: turn + 1,
      });
      consecutiveNoProgress += 1;
      if (consecutiveNoProgress >= MCP_MAX_CONSECUTIVE_NO_PROGRESS) {
        break;
      }
      continue;
    }

    const toolResults = await Promise.all(
      calls.map(async (call) => {
        const toolKey = `${String(call.tool || '').trim()}::${JSON.stringify(call.arguments || {})}`;
        const cachedToolResult = toolResultMemo.get(toolKey);
        if (cachedToolResult) {
          return { ...cachedToolResult, cached: true };
        }

        const executed = await executeBedrockMcpToolCall(call).catch((error) => ({
          tool: String(call.tool || ''),
          ok: false,
          error: error instanceof Error ? error.message : 'Unknown tool execution error',
        }));
        toolResultMemo.set(toolKey, executed);
        return executed;
      })
    );

    toolTrace.push(...toolResults);

    const hasFreshToolProgress = toolResults.some((item) => item.ok && !('cached' in item && item.cached));
    const hasAnyToolSuccess = toolResults.some((item) => item.ok);
    if (hasFreshToolProgress || hasAnyToolSuccess) {
      consecutiveNoProgress = 0;
    } else {
      consecutiveNoProgress += 1;
      if (consecutiveNoProgress >= MCP_MAX_CONSECUTIVE_NO_PROGRESS) {
        break;
      }
    }
  }

  // Last model-based attempt: request immediate final state using full tool trace.
  for (let attempt = 0; attempt < MCP_FINAL_NOW_MAX_ATTEMPTS; attempt += 1) {
    const lastPrompt = buildMcpPrompt(true);
    const response = await getBedrockService().generateText({
      prompt: lastPrompt,
      taskType: 'quote_generation',
      maxTokens: ANALYSIS_MAX_TOKENS,
      temperature: Number.isFinite(ANALYSIS_TEMPERATURE) ? ANALYSIS_TEMPERATURE : 0.2,
    });

    if (response.error) {
      throw new Error(response.error);
    }

    const state = parseBedrockJson<BedrockMcpQuoteState>(response.text);
    if (state.status === 'final' && state.final) {
      return state.final;
    }
  }

  throw new Error('MCP tool orchestration did not converge to a final state.');
};


const requestBedrockSuggestionResolutionState = async (
  transcript: string,
  latestUserMessage: string | undefined,
  unresolvedProducts: string[],
  suggestedMatches: Record<string, string[]>,
  config: SystemConfiguration,
): Promise<BedrockSuggestionResolutionState> => {
  const instruction = String(config.aiInstructions?.quoteGenerationInstructions || '').trim();
  if (!instruction) {
    throw new Error('AI quote generation instructions are missing in configuration.');
  }

  const prompt = `${instruction}

Determine whether the user confirmed suggested product replacements.
Return ONLY JSON:
{
  "replacements": [{ "original": string, "resolved": string }]
}

Rules:
- Use only unresolvedProducts and suggestedMatches.
- Include a replacement only if user clearly confirmed a suggestion.
- If user message is ambiguous, return an empty replacements array.
- Never invent products outside suggestedMatches.

Conversation transcript:
${transcript}

Latest user message:
${latestUserMessage || ''}

Unresolved products:
${JSON.stringify(unresolvedProducts)}

Suggested matches:
${JSON.stringify(suggestedMatches)}`;

  const response = await getBedrockService().generateText({
    prompt,
    taskType: 'quote_generation',
    maxTokens: ANALYSIS_MAX_TOKENS,
    temperature: Number.isFinite(ANALYSIS_TEMPERATURE) ? ANALYSIS_TEMPERATURE : 0.2,
  });

  if (response.error) {
    throw new Error(response.error);
  }

  return parseBedrockJson<BedrockSuggestionResolutionState>(response.text);
};


type BedrockValidationState = {
  reasoning?: string;
  warnings?: string[];
};

type BedrockProgressState = {
  statusMessage?: string;
  buttonLabel?: string;
};

type ProgressCacheEntry = {
  expiresAt: number;
  data: BedrockProgressState;
};

const PROGRESS_COPY_CACHE_TTL_MS = getEnvNumber(import.meta.env.VITE_AI_PROGRESS_COPY_CACHE_TTL_MS, 120000, 0, 3600000);
const progressCopyCache = new Map<string, ProgressCacheEntry>();

const getProgressCacheKey = (
  transcript: string,
  latestUserMessage: string | undefined,
  retrying: boolean,
): string => {
  const normalizedTranscriptTail = String(transcript || '').slice(-500).trim();
  const normalizedMessage = String(latestUserMessage || '').trim();
  return [retrying ? 'retry' : 'normal', normalize(normalizedTranscriptTail), normalize(normalizedMessage)].join('::');
};

export const requestBedrockProgressState = async (
  transcript: string,
  latestUserMessage: string | undefined,
  retrying: boolean,
  config: SystemConfiguration,
): Promise<BedrockProgressState> => {
  const cacheKey = getProgressCacheKey(transcript, latestUserMessage, retrying);
  if (PROGRESS_COPY_CACHE_TTL_MS > 0) {
    const cached = progressCopyCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.data;
    }
    if (cached && cached.expiresAt <= Date.now()) {
      progressCopyCache.delete(cacheKey);
    }
  }

  const instruction = String(config.aiInstructions?.quoteGenerationInstructions || '').trim();
  if (!instruction) {
    throw new Error('AI quote generation instructions are missing in configuration.');
  }

  const prompt = `${instruction}

Generate a short in-progress UI status for quote assistant while processing.
Return ONLY JSON:
{
  "statusMessage": string,
  "buttonLabel": string
}

Rules:
- Keep messages short and human.
- Reflect the latest user intent from transcript/message.
- If retrying is true, acknowledge that work continues without sounding like failure.
- No markdown, no emojis, no special formatting.
- statusMessage max 80 chars.
- buttonLabel max 24 chars.

Retrying:
${JSON.stringify(retrying)}

Conversation transcript:
${transcript}

Latest user message:
${latestUserMessage || ''}`;

  const response = await getBedrockService().generateText({
    prompt,
    taskType: 'quote_generation',
    maxTokens: Math.min(ANALYSIS_MAX_TOKENS, PROGRESS_STATE_MAX_TOKENS),
    temperature: Number.isFinite(ANALYSIS_TEMPERATURE) ? ANALYSIS_TEMPERATURE : 0.2,
  });

  if (response.error) {
    throw new Error(response.error);
  }

  const parsed = parseBedrockJson<BedrockProgressState>(response.text);
  const result: BedrockProgressState = {
    statusMessage: String(parsed.statusMessage || '').trim(),
    buttonLabel: String(parsed.buttonLabel || '').trim(),
  };

  if (PROGRESS_COPY_CACHE_TTL_MS > 0) {
    progressCopyCache.set(cacheKey, {
      expiresAt: Date.now() + PROGRESS_COPY_CACHE_TTL_MS,
      data: result,
    });
  }

  return result;
};

const requestBedrockValidationState = async (
  transcript: string,
  missingFields: string[],
  unresolvedProducts: string[] | undefined,
  isGenerationAttempt: boolean,
  config: SystemConfiguration,
): Promise<BedrockValidationState> => {
  const instruction = String(config.aiInstructions?.quoteGenerationInstructions || '').trim();
  if (!instruction) {
    throw new Error('AI quote generation instructions are missing in configuration.');
  }

  const prompt = `${instruction}

You are validating quote generation requirements.
Return ONLY JSON:
{
  "reasoning": string,
  "warnings": string[]
}

Rules:
- Explain briefly what information is missing.
- Base your answer only on these missing fields and the transcript context.
- Do not invent product names, customer names, or quantities.
- If unresolvedProducts is not empty, explicitly ask the user to correct or confirm those product names.
- If isGenerationAttempt is true, be explicit that quote generation cannot proceed yet.
- If isGenerationAttempt is false, keep a conversational tone and ask only for the missing/corrected info.

Transcript:
${transcript}

Missing fields:
${JSON.stringify(missingFields)}

Unresolved products:
${JSON.stringify(unresolvedProducts || [])}

Is generation attempt:
${JSON.stringify(isGenerationAttempt)}`;

  const response = await getBedrockService().generateText({
    prompt,
    taskType: 'quote_generation',
    maxTokens: ANALYSIS_MAX_TOKENS,
    temperature: Number.isFinite(ANALYSIS_TEMPERATURE) ? ANALYSIS_TEMPERATURE : 0.2,
  });

  if (response.error) {
    throw new Error(response.error);
  }

  return parseBedrockJson<BedrockValidationState>(response.text);
};

export async function analyzeQuoteConversation(
  transcript: string,
  config: SystemConfiguration,
  previousAnalysis?: QuoteConversationAnalysis | null,
  latestUserMessage?: string,
): Promise<QuoteConversationAnalysis> {
  const text = [transcript, latestUserMessage].filter(Boolean).join(' ').trim();
  let parsed: BedrockConversationState | null = null;
  let lastMcpError: unknown;

  for (let attempt = 1; attempt <= MCP_ORCHESTRATION_MAX_ATTEMPTS; attempt += 1) {
    try {
      parsed = await requestBedrockMcpConversationState(
        transcript,
        latestUserMessage,
        previousAnalysis,
        config,
      );
      break;
    } catch (error) {
      lastMcpError = error;
      if (attempt >= MCP_ORCHESTRATION_MAX_ATTEMPTS) {
        throw error;
      }
    }
  }

  if (!parsed) {
    throw lastMcpError instanceof Error
      ? lastMcpError
      : new Error('MCP orchestration failed without a recoverable state.');
  }
  const parsedQuantity = Number(parsed.quantity);

  const customerReference = String(parsed.customerName || '').trim() || previousAnalysis?.customerReference;
  const quantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : undefined;
  const requestedWithQuantity = mergeRequestedProductQuantities(
    extractRequestedProductQuantities({
      ...parsed,
      quantity,
    })
  );
  const requestedProducts = Array.from(new Set([
    ...(Array.isArray(parsed.requestedProducts) ? parsed.requestedProducts.map((value) => String(value || '').trim()).filter(Boolean) : []),
    ...requestedWithQuantity.map((item) => item.label),
  ]));

  const initialApiResolvedProducts = await resolveCatalogProductsFromApiSearch(
    requestedProducts,
    parsed.normalizedRequest,
    latestUserMessage,
  );

  const mcpConfirmedReplacements = Array.isArray(parsed.confirmedProductReplacements)
    ? parsed.confirmedProductReplacements
      .map((item) => ({
        original: String(item?.original || '').trim(),
        resolved: String(item?.resolved || '').trim(),
      }))
      .filter((item) => item.original && item.resolved)
    : [];

  const previousReplacementPairs = (previousAnalysis?.confirmedProductReplacements || [])
    .map((item) => ({
      original: String(item.original || '').trim(),
      resolved: String(item.resolved || '').trim(),
    }))
    .filter((item) => item.original && item.resolved);

  const replacementMap = new Map<string, { original: string; resolved: string }>();
  for (const pair of [...previousReplacementPairs, ...mcpConfirmedReplacements]) {
    replacementMap.set(normalize(pair.original), pair);
  }
  const effectiveReplacements = [...replacementMap.values()];
  const replacedOriginalKeys = new Set(effectiveReplacements.map((item) => normalize(item.original)));

  const effectiveRequestedWithQuantity = applyProductReplacements(requestedWithQuantity, effectiveReplacements);
  const effectiveRequestedProducts = Array.from(new Set([
    ...requestedProducts.filter((label) => !replacedOriginalKeys.has(normalize(label))),
    ...effectiveRequestedWithQuantity.map((item) => item.label),
  ]));

  const apiResolvedProducts = areEquivalentLabelSets(requestedProducts, effectiveRequestedProducts)
    ? initialApiResolvedProducts
    : await resolveCatalogProductsFromApiSearch(
      effectiveRequestedProducts,
      parsed.normalizedRequest,
      latestUserMessage,
    );

  const matchedProducts = [...new Set(dedupeProducts(apiResolvedProducts).map((product) => String(product.name || '').trim()).filter(Boolean))];
  const unresolvedRequestedProducts = effectiveRequestedProducts.filter((label) => !labelMatchesAnyProduct(label, apiResolvedProducts));

  const hasCustomer = !!customerReference || !!previousAnalysis?.checklist.hasCustomer;
  const hasProducts = requestedProducts.length > 0
    ? unresolvedRequestedProducts.length === 0 && matchedProducts.length > 0
    : !!previousAnalysis?.checklist.hasProducts;
  const hasItemQuantity = effectiveRequestedWithQuantity.some((item) => Number.isFinite(item.quantity));
  const hasQuantity = Number.isFinite(quantity) || hasItemQuantity || !!previousAnalysis?.checklist.hasQuantity;

  const missingFields: string[] = [];
  if (!hasCustomer) missingFields.push('customer');
  if (!hasProducts) missingFields.push('products');
  if (!hasQuantity) missingFields.push('quantity');

  const checklistCanGenerate = hasCustomer && hasProducts && hasQuantity;
  const bedrockCanGenerate = !!parsed.canGenerate;
  const userConfirmedGeneration = !!parsed.userConfirmedGeneration;
  const hadGenerationReadyStateBeforeTurn = !!previousAnalysis?.canGenerate;
  const shouldGenerateNow =
    !!parsed.readyToGenerate &&
    checklistCanGenerate &&
    bedrockCanGenerate &&
    userConfirmedGeneration &&
    hadGenerationReadyStateBeforeTurn;
  const assistantMessage = String(
    parsed.assistantMessage ||
    ''
  ).trim();
  const nextQuestion = shouldGenerateNow
    ? ''
    : String(parsed.nextQuestion || '').trim();

  return {
    checklist: {
      hasCatalog: true,
      hasCustomer,
      hasCustomerName: hasCustomer,
      hasProducts,
      hasQuantity,
      hasTier: true,
    },
    matchedProducts,
    customerReference,
    applicableRules: [],
    missingFields,
    assistantMessage,
    nextQuestion,
    canGenerate: checklistCanGenerate,
    readyToGenerate: shouldGenerateNow,
    normalizedRequest: String(parsed.normalizedRequest || '').trim() || text,
    confirmedProductReplacements: effectiveReplacements,
  };
}

export async function parseVoiceCommand(transcript: string, config?: SystemConfiguration): Promise<VoiceCommand> {
  const localConfig = config;
  if (!localConfig) {
    throw new Error('System configuration is required for Bedrock parsing.');
  }

  const parsed = await requestBedrockMcpConversationState(
    transcript,
    transcript,
    null,
    localConfig,
  );

  const parsedQuantity = Number(parsed.quantity);
  const quantity = Number.isFinite(parsedQuantity) && parsedQuantity > 0 ? parsedQuantity : undefined;

  const requestedWithQuantity = mergeRequestedProductQuantities(
    extractRequestedProductQuantities({
      ...parsed,
      quantity,
    })
  );
  const requestedProducts = Array.from(new Set([
    ...(Array.isArray(parsed.requestedProducts)
      ? parsed.requestedProducts.map((value) => String(value || '').trim()).filter(Boolean)
      : []),
    ...requestedWithQuantity.map((item) => item.label),
  ]));

  const initialApiResolvedProducts = await resolveCatalogProductsFromApiSearch(
    requestedProducts,
    parsed.normalizedRequest,
    transcript,
  );

  const initialUnresolvedRequestedProducts = requestedProducts.filter((label) => !labelMatchesAnyProduct(label, initialApiResolvedProducts));
  const unresolvedProductSuggestions = initialUnresolvedRequestedProducts.length > 0
    ? await buildUnresolvedProductSuggestions(initialUnresolvedRequestedProducts)
    : {};

  const suggestionResolution = initialUnresolvedRequestedProducts.length > 0
    ? await requestBedrockSuggestionResolutionState(
      transcript,
      transcript,
      initialUnresolvedRequestedProducts,
      unresolvedProductSuggestions,
      localConfig,
    ).catch(() => ({} as BedrockSuggestionResolutionState))
    : ({} as BedrockSuggestionResolutionState);

  const confirmedReplacements = Array.isArray(suggestionResolution.replacements)
    ? suggestionResolution.replacements
      .map((item) => ({
        original: String(item?.original || '').trim(),
        resolved: String(item?.resolved || '').trim(),
      }))
      .filter((item) => item.original && item.resolved)
    : [];

  const effectiveRequestedWithQuantity = applyProductReplacements(requestedWithQuantity, confirmedReplacements);
  const replacedOriginalKeys = new Set(confirmedReplacements.map((item) => normalize(item.original)));
  const effectiveRequestedProducts = Array.from(new Set([
    ...requestedProducts.filter((label) => !replacedOriginalKeys.has(normalize(label))),
    ...effectiveRequestedWithQuantity.map((item) => item.label),
  ]));

  const apiResolvedProducts = areEquivalentLabelSets(requestedProducts, effectiveRequestedProducts)
    ? initialApiResolvedProducts
    : await resolveCatalogProductsFromApiSearch(
      effectiveRequestedProducts,
      parsed.normalizedRequest,
      transcript,
    );

  const matched = dedupeProducts(apiResolvedProducts);
  const customerName = String(parsed.customerName || '').trim();

  const matchedByKey = new Map<string, Product>();
  for (const product of matched) {
    matchedByKey.set(normalize(product.name), product);
    matchedByKey.set(normalize(product.sku), product);
  }

  const lineItemQuantityByProductId = new Map<string, { product: Product; quantity: number }>();
  for (const request of effectiveRequestedWithQuantity) {
    const direct = matchedByKey.get(normalize(request.label));
    const best = direct || (() => {
      let bestProduct: Product | null = null;
      let bestScore = 0;
      for (const product of matched) {
        const score = scoreProductForLabel(product, request.label);
        if (score > bestScore) {
          bestScore = score;
          bestProduct = product;
        }
      }
      return bestScore >= PRODUCT_MATCH_MIN_SCORE ? bestProduct : null;
    })();

    if (!best) continue;

    const lineQuantity = Number.isFinite(request.quantity) && (request.quantity as number) > 0
      ? request.quantity as number
      : quantity;
    if (!Number.isFinite(lineQuantity) || !lineQuantity || lineQuantity <= 0) continue;

    const existing = lineItemQuantityByProductId.get(best.id);
    lineItemQuantityByProductId.set(best.id, {
      product: best,
      quantity: (existing?.quantity || 0) + lineQuantity,
    });
  }

  const lineItems = [...lineItemQuantityByProductId.values()].map(({ product, quantity: itemQuantity }) => ({
    product: product.name,
    productId: product.id,
    quantity: itemQuantity,
  }));

  const entityQuantity = lineItems.length > 0
    ? (new Set(lineItems.map((item) => item.quantity)).size === 1 ? lineItems[0].quantity : undefined)
    : quantity;

  return {
    transcript,
    intent: 'create_quote',
    confidence: 0.8,
    entities: {
      customerName: customerName || undefined,
      quantity: entityQuantity,
      products: matched.map((product) => product.name),
      productIds: matched.map((product) => product.id),
      lineItems,
      unknownProducts: [],
      customerTier: DEFAULT_CUSTOMER_TIER,
      customerEmail: undefined,
      company: undefined,
      specialInstructions: undefined,
    },
  };
}

const calculateTotals = (items: QuoteItem[]): Pick<Quote, 'subtotal' | 'discount' | 'discountTotal' | 'discountPercentage' | 'tax' | 'taxTotal' | 'feesTotal' | 'total' | 'margin' | 'marginPercentage'> => {
  const subtotal = items.reduce((sum, item) => sum + item.total, 0);
  return {
    subtotal,
    discount: 0,
    discountTotal: 0,
    discountPercentage: 0,
    tax: 0,
    taxTotal: 0,
    feesTotal: 0,
    total: subtotal,
    margin: null,
    marginPercentage: null,
  };
};

export async function generateQuoteFromVoice(
  voiceCommand: VoiceCommand,
  config: SystemConfiguration,
  currentUser: { name: string; email: string },
): Promise<AIQuoteResponse> {
  const productNames = Array.isArray(voiceCommand.entities?.products) ? voiceCommand.entities.products : [];
  const productIds = Array.isArray(voiceCommand.entities?.productIds) ? voiceCommand.entities.productIds : [];
  const rawQuantity = Number(voiceCommand.entities?.quantity);
  const quantity = Number.isFinite(rawQuantity) && rawQuantity > 0 ? rawQuantity : undefined;
  const requestedLineItems = Array.isArray(voiceCommand.entities?.lineItems)
    ? voiceCommand.entities.lineItems
      .reduce<Array<{ quantity: number; productId?: string; productName?: string }>>((acc, item: any) => {
        const requestedQuantity = Number(item?.quantity);
        const requestedProductId = String(item?.productId || '').trim();
        const requestedProductName = String(item?.product || item?.productName || '').trim();
        if (!Number.isFinite(requestedQuantity) || requestedQuantity <= 0) return acc;
        if (!requestedProductId && !requestedProductName) return acc;
        acc.push({
          quantity: requestedQuantity,
          productId: requestedProductId || undefined,
          productName: requestedProductName || undefined,
        });
        return acc;
      }, [])
    : [];
  const customerName = String(voiceCommand.entities?.customerName || '').trim();
  const customerTier = DEFAULT_CUSTOMER_TIER;

  const productsByIdFromApi = await Promise.all(
    productIds.map(async (id: string) => getProductByIdFromApiCached(id))
  ).catch(() => [] as Array<Product | null>);

  const productsByNameFromApi = productNames.length > 0
    ? await resolveCatalogProductsFromApiSearch(productNames, voiceCommand.transcript, voiceCommand.transcript)
    : [];

  const fallbackProducts = dedupeProducts([
    ...productsByIdFromApi.filter((product): product is Product => !!product),
    ...productsByNameFromApi,
  ]);

  const itemsByProductId = new Map<string, { product: Product; quantity: number }>();

  if (requestedLineItems.length > 0) {
    const resolvedFromLineItems = await Promise.all(
      requestedLineItems.map(async (line) => {
        let product: Product | null = null;

        if (line.productId) {
          product = await getProductByIdFromApiCached(line.productId);
        }

        if (!product && line.productName) {
          product = await resolveBestProductByLabelFromApi(line.productName);
        }

        if (!product) return null;
        return { product, quantity: line.quantity };
      })
    ).catch(() => [] as Array<{ product: Product; quantity: number } | null>);

    for (const resolved of resolvedFromLineItems) {
      if (!resolved) continue;
      const existing = itemsByProductId.get(resolved.product.id);
      itemsByProductId.set(resolved.product.id, {
        product: resolved.product,
        quantity: (existing?.quantity || 0) + resolved.quantity,
      });
    }

    const unresolvedLineItems = resolvedFromLineItems.filter((item) => !item).length;
    if (unresolvedLineItems > 0) {
      const missingFields: string[] = [];
      if (!customerName) missingFields.push('customer_name');
      missingFields.push('products');
      const validation = await requestBedrockValidationState(
        voiceCommand.transcript,
        missingFields,
        undefined,
        true,
        config,
      );

      return {
        quotes: [],
        reasoning: String(validation.reasoning || '').trim(),
        suggestions: [],
        warnings: Array.isArray(validation.warnings) ? validation.warnings.map((item) => String(item)).filter(Boolean) : [],
        needsApproval: false,
      };
    }
  }

  if (itemsByProductId.size === 0 && quantity) {
    for (const product of fallbackProducts) {
      const existing = itemsByProductId.get(product.id);
      itemsByProductId.set(product.id, {
        product,
        quantity: (existing?.quantity || 0) + quantity,
      });
    }
  }

  const resolvedItems = [...itemsByProductId.values()];

  const missingFields: string[] = [];
  if (!customerName) missingFields.push('customer_name');
  if (resolvedItems.length === 0) {
    if (!quantity && requestedLineItems.length === 0) missingFields.push('quantity');
    missingFields.push('products');
  }

  if (missingFields.length > 0) {
    const validation = await requestBedrockValidationState(
      voiceCommand.transcript,
      missingFields,
      undefined,
      true,
      config,
    );

    return {
      quotes: [],
      reasoning: String(validation.reasoning || '').trim(),
      suggestions: [],
      warnings: Array.isArray(validation.warnings) ? validation.warnings.map((item) => String(item)).filter(Boolean) : [],
      needsApproval: false,
    };
  }

  const items: QuoteItem[] = resolvedItems.map(({ product, quantity: itemQuantity }) => ({
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    productId: product.id,
    productName: product.name,
    productSku: product.sku,
    quantity: itemQuantity,
    unitPrice: Number(product.listPrice || 0),
    discount: 0,
    total: Number(product.listPrice || 0) * itemQuantity,
  }));

  const quote: Quote = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    quoteNumber: generateQuoteNumber(),
    customerName,
    customerId: `${customerName}-${Date.now()}`,
    customerTier,
    items,
    status: 'draft',
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: currentUser.email,
    version: 1,
    isEditable: true,
    syncStatus: 'not_synced',
    ...calculateTotals(items),
  } as Quote;

  const option: QuoteOption = {
    id: '1',
    name: 'Quote',
    quote,
    reasoning: `Built from ${items.length} item(s).`,
  };

  return {
    quotes: [option],
    reasoning: `Matched ${resolvedItems.map(({ product }) => product.name).join(', ')}.`,
    suggestions: [],
    warnings: [],
    needsApproval: false,
  };
}

export async function generateQuoteFromEmail(): Promise<AIQuoteResponse> {
  return {
    quotes: [],
    reasoning: 'Email quote generation is not available in this simplified version.',
    suggestions: [],
    warnings: ['Email quote generation is disabled.'],
    needsApproval: false,
  };
}
