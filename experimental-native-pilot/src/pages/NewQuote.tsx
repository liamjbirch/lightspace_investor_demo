import { formatMargin, formatGrossProfit } from '../utils/quoteProfitability';
/**
 * Unified New Quote Page
 *
 * Combines AI-powered quote generation with manual product selection
 * Allows toggling between voice/text input and manual product picker
 */

import { useState, useEffect, useRef, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import {
  AlertCircle,
  CheckCircle,
  Clock3,
  FileText,
  Mail,
  ShoppingCart,
  ThumbsDown,
  ThumbsUp,
  User,
  Save,
  ChevronDown,
  ChevronUp,
  X,
  Zap,
  Package
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import VoiceInput from '../components/VoiceInput';
import LineItemBuilder from '../components/LineItemBuilder';
import SavedQuoteCustomerCopy from '../components/SavedQuoteCustomerCopy';
import { useApp } from '../context/AppContext';
import {
  parseVoiceCommand,
  generateQuoteFromVoice,
  analyzeQuoteConversation,
  requestBedrockProgressState,
  type QuoteConversationAnalysis,
} from '../services/aiService';
import { getRules } from '../services/rulesApiService';
import { evaluateBusinessRulesWithAI } from '../services/aiBusinessRulesApi';
import { fetchSalesforceCustomers, listIntegrationConnections } from '../services/integrationsService';
import type { AIQuoteResponse, Quote, QuoteItem } from '../types';
import { interactionLogger } from '../services/interactionLogger';
import { quotesAPI, userProfileAPI, type PrivateQuotePilot } from '../services/apiService';
import {
  getCustomerTiers,
  type CustomerTier,
} from '../services/customerTiersApiService';

type QuoteMode = 'ai' | 'manual';
type QuotesTab = 'create' | 'activity';
type ActivityTimeFilter = 'all' | 'today' | 'week' | 'month';

type AssistantMessage = {
  id: string;
  role: 'assistant' | 'user';
  content: string;
};

type RetryContext = {
  type: 'assistant-send' | 'generate-quote';
  transcript: string;
  latestUserMessage?: string;
};

// Generic customer type supporting multiple integration providers
type IntegrationCustomerOption = {
  id: string;
  externalId: string;
  source: 'salesforce' | 'hubspot' | 'dynamics' | string;
  type?: 'account' | 'contact' | 'company' | 'person' | string;
  name: string;
  email?: string;
  phone?: string;
  company?: string;
  title?: string;
  [key: string]: unknown;
};

// Backward compatibility alias
type SalesforceCustomerOption = IntegrationCustomerOption & { source: 'salesforce' };

type AIIntegrationCustomerMatch = {
  provider: 'salesforce' | 'hubspot' | 'dynamics' | string;
  matchedValue: string;
  matchType: 'email' | 'exact-name' | 'company' | 'partial-name';
  score: number;
  customer: IntegrationCustomerOption;
};

type AssistantConversationAnalysis = QuoteConversationAnalysis & {
  matchedCustomer?: AIIntegrationCustomerMatch;
};

type CustomerSource = 'manual' | 'salesforce' | 'hubspot' | 'dynamics' | string;

type CustomerValidationErrors = {
  customerName?: string;
  customerEmail?: string;
  salesforce?: string;
};

const INITIAL_ASSISTANT_CHAT_MESSAGE = 'I can help you build this quote step by step. Tell me what your customer needs.';
const ASSISTANT_THINKING_FALLBACK_MESSAGE = String(import.meta.env.VITE_AI_THINKING_FALLBACK_MESSAGE || "I'm thinking more deeply about your request...").trim();
const ASSISTANT_RETRYING_FALLBACK_MESSAGE = String(import.meta.env.VITE_AI_RETRYING_FALLBACK_MESSAGE || "I'm thinking more deeply about your request...").trim();
const ASSISTANT_THINKING_FALLBACK_BUTTON = String(import.meta.env.VITE_AI_THINKING_FALLBACK_BUTTON || 'Thinking...').trim();
const ASSISTANT_RETRYING_FALLBACK_BUTTON = String(import.meta.env.VITE_AI_RETRYING_FALLBACK_BUTTON || 'Thinking deeper...').trim();
const GENERIC_AI_RETRYING_MESSAGE = "I'm still working on your request. Retrying now.";
const GENERIC_AI_UNAVAILABLE_MESSAGE = 'I could not complete that request right now. Please try again in a moment.';

const QUOTE_CUSTOMER_TIERS = ['standard', 'distributor', 'enterprise', 'vip'] as const;
type QuoteCustomerTier = (typeof QUOTE_CUSTOMER_TIERS)[number];

const toQuoteCustomerTier = (value: string | undefined | null): QuoteCustomerTier | undefined => {
  const normalized = String(value || '').trim().toLowerCase();
  return (QUOTE_CUSTOMER_TIERS as readonly string[]).includes(normalized)
    ? (normalized as QuoteCustomerTier)
    : undefined;
};

const normalizeCustomerLookupValue = (value: string): string => String(value || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/[^a-z0-9@.]+/g, ' ')
  .trim()
  .replace(/\s+/g, ' ');

const tokenizeCustomerLookupValue = (value: string): string[] => normalizeCustomerLookupValue(value)
  .split(' ')
  .map((token) => token.trim())
  .filter((token) => token.length >= 3);

const uniqueCustomerCandidates = (values: Array<string | undefined | null>): string[] => values
  .map((value) => String(value || '').trim())
  .filter(Boolean)
  .filter((value, index, arr) => arr.findIndex((candidate) => normalizeCustomerLookupValue(candidate) === normalizeCustomerLookupValue(value)) === index);

const normalizeName = (value: string) =>
  value.replace(/\s+/g, ' ').trim();

const normalizeEmail = (value: string) =>
  value.trim().toLowerCase();

const isValidEmail = (value: string) =>
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

const getCustomerValidationErrors = (
  customerName: string,
  customerEmail: string,
  customerSource: CustomerSource,
  selectedSalesforceCustomerId: string
): CustomerValidationErrors => {
  const errors: CustomerValidationErrors = {};

  const cleanName = normalizeName(customerName);
  const cleanEmail = normalizeEmail(customerEmail);

  if (!cleanName) {
    errors.customerName = 'Customer name is required.';
  } else if (cleanName.length < 2) {
    errors.customerName = 'Customer name must be at least 2 characters.';
  }

  if (!cleanEmail) {
    errors.customerEmail = 'Customer email is required.';
  } else if (!isValidEmail(cleanEmail)) {
    errors.customerEmail = 'Enter a valid email address.';
  }

  if (customerSource === 'salesforce' && !selectedSalesforceCustomerId) {
    errors.salesforce = 'Please select a Salesforce customer.';
  }

  return errors;
};

// Generic matching function supporting any integration provider
const findBestIntegrationCustomerMatch = (
  values: Array<string | undefined | null>,
  customers: IntegrationCustomerOption[],
  provider: string = 'salesforce'
): AIIntegrationCustomerMatch | undefined => {
  if (!customers.length) return undefined;

  const candidates = uniqueCustomerCandidates(values);
  let bestMatch: AIIntegrationCustomerMatch | undefined;

  for (const candidate of candidates) {
    const normalizedCandidate = normalizeCustomerLookupValue(candidate);
    const candidateTokens = tokenizeCustomerLookupValue(candidate);
    if (!normalizedCandidate) continue;

    for (const customer of customers) {
      const normalizedName = normalizeCustomerLookupValue(customer.name);
      const normalizedEmail = normalizeCustomerLookupValue(customer.email || '');
      const normalizedCompany = normalizeCustomerLookupValue(customer.company || '');
      const nameTokens = tokenizeCustomerLookupValue(customer.name);
      const overlapCount = candidateTokens.filter((token) => nameTokens.includes(token)).length;

      let nextMatch: AIIntegrationCustomerMatch | undefined;

      if (normalizedEmail && normalizedCandidate === normalizedEmail) {
        nextMatch = {
          provider,
          matchedValue: candidate,
          matchType: 'email',
          score: 1,
          customer,
        };
      } else if (normalizedName && normalizedCandidate === normalizedName) {
        nextMatch = {
          provider,
          matchedValue: candidate,
          matchType: 'exact-name',
          score: 0.98,
          customer,
        };
      } else if (normalizedCompany && normalizedCandidate === normalizedCompany) {
        nextMatch = {
          provider,
          matchedValue: candidate,
          matchType: 'company',
          score: 0.95,
          customer,
        };
      } else if (
        normalizedName &&
        normalizedCandidate.length >= 6 &&
        (normalizedName.includes(normalizedCandidate) || normalizedCandidate.includes(normalizedName))
      ) {
        nextMatch = {
          provider,
          matchedValue: candidate,
          matchType: 'partial-name',
          score: 0.89,
          customer,
        };
      } else if (candidateTokens.length >= 2 && overlapCount >= Math.min(candidateTokens.length, 2)) {
        nextMatch = {
          provider,
          matchedValue: candidate,
          matchType: 'partial-name',
          score: 0.84,
          customer,
        };
      }

      if (!nextMatch) continue;
      if (!bestMatch || nextMatch.score > bestMatch.score) {
        bestMatch = nextMatch;
      }
    }
  }

  return bestMatch;
};

// Backward compatibility wrapper
const findBestSalesforceCustomerMatch = (
  values: Array<string | undefined | null>,
  customers: IntegrationCustomerOption[]
): AIIntegrationCustomerMatch | undefined => findBestIntegrationCustomerMatch(values, customers, 'salesforce');

const buildIntegrationCustomerNote = (match: AIIntegrationCustomerMatch): string => {
  const providerName = match.provider.charAt(0).toUpperCase() + match.provider.slice(1);
  const typeLabel = (match.customer.type || 'record').toLowerCase();
  const companySuffix = match.customer.company && match.customer.company !== match.customer.name
    ? ` from ${match.customer.company}`
    : '';

  return `I found ${match.customer.name} in ${providerName} as a ${typeLabel}${companySuffix}, so I'll use that customer record.`;
};

// Backward compatibility wrapper
const buildSalesforceCustomerNote = (match: AIIntegrationCustomerMatch): string => buildIntegrationCustomerNote(match);

const isTransientAiError = (message: string): boolean => {
  const normalized = message.toLowerCase();
  return (
    normalized.includes('500') ||
    normalized.includes('502') ||
    normalized.includes('503') ||
    normalized.includes('internal server error') ||
    normalized.includes('service unavailable') ||
    normalized.includes('ai service error') ||
    normalized.includes('bedrock') ||
    normalized.includes('429') ||
    normalized.includes('rate limit') ||
    normalized.includes('too many requests') ||
    normalized.includes('mcp tool orchestration') ||
    normalized.includes('did not converge') ||
    normalized.includes('without a final state') ||
    normalized.includes('504') ||
    normalized.includes('timeout') ||
    normalized.includes('timed out') ||
    normalized.includes('network error') ||
    normalized.includes('failed to fetch')
  );
};

const waitMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const getTransientRetryDelayMs = (attempt: number, message: string): number => {
  const normalized = String(message || '').toLowerCase();
  if (normalized.includes('rate limit') || normalized.includes('429') || normalized.includes('too many requests')) {
    return 1200 * attempt;
  }
  return 500 * attempt;
};

const getErrorMessage = (err: unknown): string => {
  if (err instanceof Error) return err.message;
  return String(err || 'Unknown error');
};

const getSafeUserFacingError = (err: unknown): string => {
  const message = getErrorMessage(err);
  if (isTransientAiError(message)) {
    return GENERIC_AI_RETRYING_MESSAGE;
  }

  const normalized = message.toLowerCase();
  if (
    normalized.includes('ai service error') ||
    normalized.includes('internal server error') ||
    normalized.includes('bedrock')
  ) {
    return GENERIC_AI_UNAVAILABLE_MESSAGE;
  }

  return message;
};

const normalizeAssistantSegment = (value: string): string => value
  .toLowerCase()
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .replace(/[^a-z0-9\s]/g, ' ')
  .replace(/\s+/g, ' ')
  .trim();

const renderChatMessageContent = (content: string): React.ReactNode => {
  const lines = String(content || '').split('\n');

  return lines.map((line, lineIndex) => {
    const segments = line.split(/(\*\*[^*]+\*\*)/g);

    return (
      <span key={`line-${lineIndex}`}>
        {segments.map((segment, segmentIndex) => {
          const boldMatch = segment.match(/^\*\*(.+)\*\*$/);
          if (boldMatch) {
            return <strong key={`seg-${lineIndex}-${segmentIndex}`}>{boldMatch[1]}</strong>;
          }
          return <span key={`seg-${lineIndex}-${segmentIndex}`}>{segment}</span>;
        })}
        {lineIndex < lines.length - 1 ? <br /> : null}
      </span>
    );
  });
};

const hasStrongIntentOverlap = (left: string, right: string): boolean => {
  const leftTokens = new Set(normalizeAssistantSegment(left).split(' ').filter((token) => token.length >= 4));
  const rightTokens = new Set(normalizeAssistantSegment(right).split(' ').filter((token) => token.length >= 4));
  if (!leftTokens.size || !rightTokens.size) return false;

  let overlap = 0;
  leftTokens.forEach((token) => {
    if (rightTokens.has(token)) overlap += 1;
  });

  const minSize = Math.min(leftTokens.size, rightTokens.size);
  return minSize > 0 && overlap / minSize >= 0.7;
};

const buildAssistantChatMessage = (
  analysis: AssistantConversationAnalysis
): string => {
  const assistantText = analysis.assistantMessage?.trim() || '';
  const rawNextQuestionText = analysis.nextQuestion?.trim() || '';
  const salesforceText = '';

  const shouldAppendNextQuestion = (() => {
    if (!rawNextQuestionText) return false;
    if (!assistantText) return true;

    const normalizedAssistant = normalizeAssistantSegment(assistantText);
    const normalizedNextQuestion = normalizeAssistantSegment(rawNextQuestionText);
    if (!normalizedNextQuestion) return false;

    // Avoid repeating essentially the same prompt twice.
    if (
      normalizedAssistant.includes(normalizedNextQuestion) ||
      normalizedNextQuestion.includes(normalizedAssistant) ||
      hasStrongIntentOverlap(assistantText, rawNextQuestionText)
    ) {
      return false;
    }

    return true;
  })();

  const segments = [assistantText, salesforceText, shouldAppendNextQuestion ? rawNextQuestionText : ''].filter(Boolean);

  if (segments.length === 0) return '';
  if (segments.length === 1) return segments[0];

  return segments.join('\n\n');
};

const buildBedrockConversationTranscript = (
  messages: AssistantMessage[],
  fallbackTranscript: string,
  latestUserMessage?: string,
): string => {
  const conversationLines = messages
    .map((message) => {
      const content = String(message.content || '').trim();
      if (!content) return '';
      const roleLabel = message.role === 'assistant' ? 'Assistant' : 'User';
      return `${roleLabel}: ${content}`;
    })
    .filter(Boolean);

  const normalizedLatest = String(latestUserMessage || '').trim();
  const lastLine = conversationLines[conversationLines.length - 1] || '';
  const latestAlreadyIncluded = normalizedLatest
    ? normalizeAssistantSegment(lastLine).includes(normalizeAssistantSegment(normalizedLatest))
    : true;

  if (normalizedLatest && !latestAlreadyIncluded) {
    conversationLines.push(`User: ${normalizedLatest}`);
  }

  if (conversationLines.length > 0) {
    return conversationLines.join('\n');
  }

  return [fallbackTranscript, normalizedLatest].filter(Boolean).join('\n');
};

export default function NewQuote() {
  const { t, i18n } = useTranslation();
  const { configuration, addQuote, currentUser, quotes, loadQuotes, approveQuote, rejectQuote } = useApp();
  const [activeQuotesTab, setActiveQuotesTab] = useState<QuotesTab>('create');

  // Mode selection
  const [mode, setMode] = useState<QuoteMode>('ai');

  // AI Mode state
  const [transcript, setTranscript] = useState('');
  const [, setIsProcessing] = useState(false);
  const [error, setError] = useState('');
  const [aiResponse, setAiResponse] = useState<AIQuoteResponse | null>(null);
  const [aiBusinessRules, setAiBusinessRules] = useState<any>(null); // { updatedQuote, appliedRules, ... }
  const [selectedOption, setSelectedOption] = useState<string | null>(null);
  const [emailContext, setEmailContext] = useState<any>(null);
  const [assistantInput, setAssistantInput] = useState('');
  const [activeRules, setActiveRules] = useState<any[]>([]);
  const [isAssistantThinking, setIsAssistantThinking] = useState(false);
  const [assistantThinkingMessage, setAssistantThinkingMessage] = useState('');
  const [assistantThinkingButtonLabel, setAssistantThinkingButtonLabel] = useState('');
  const [retryContext, setRetryContext] = useState<RetryContext | null>(null);
  const assistantAnalysisRef = useRef<AssistantConversationAnalysis | null>(null);
  const announcedSalesforceCustomerRef = useRef('');
  const analysisRequestSeqRef = useRef(0);
  const thinkingCopyRequestSeqRef = useRef(0);
  const messagesContainerRef = useRef<HTMLDivElement | null>(null);
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([
    {
      id: crypto.randomUUID(),
      role: 'assistant',
      content: INITIAL_ASSISTANT_CHAT_MESSAGE,
    },
  ]);

  // Manual Mode state
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [privatePilot, setPrivatePilot] = useState<PrivateQuotePilot | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [profileError, setProfileError] = useState('');
  useEffect(() => {
    let current = true;
    void userProfileAPI.get().then(result => {
      if (!current) return;
      if (!result.success || !result.data) { setProfileError('Could not verify this quote workspace. Reload and try again.'); return; }
      const pilot = result.data.privatePilot;
      if (pilot?.viewerRole === 'provider') {
        setPrivatePilot(pilot);
        setCustomerName(pilot.customerName);
        setMode('manual');
      } else if (pilot?.viewerRole === 'buyer') {
        setProfileError('Your assigned provider prepares the quote. Open your private orders to review it.');
        return;
      }
      setProfileReady(true);
    });
    return () => { current = false; };
  }, []);
const [customerTier, setCustomerTier] = useState<Quote['customerTier']>(undefined);
const [customerTiers, setCustomerTiers] = useState<CustomerTier[]>([]);
const [isLoadingCustomerTiers, setIsLoadingCustomerTiers] = useState(false);
const [customerTiersError, setCustomerTiersError] = useState('');
  const [notes, setNotes] = useState('');
  const [customerSource, setCustomerSource] = useState<CustomerSource>('manual');
  const [hasSalesforceConnection, setHasSalesforceConnection] = useState(false);
  const [salesforceCustomers, setSalesforceCustomers] = useState<SalesforceCustomerOption[]>([]);
  const [selectedSalesforceCustomerId, setSelectedSalesforceCustomerId] = useState('');
  const [isLoadingSalesforceCustomers, setIsLoadingSalesforceCustomers] = useState(false);
  const [salesforceCustomersError, setSalesforceCustomersError] = useState('');
  const [customerErrors, setCustomerErrors] = useState<CustomerValidationErrors>({});
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [quoteItems, setQuoteItems] = useState<QuoteItem[]>([]);
  const [quoteSummary, setQuoteSummary] = useState<any>(null);

  // Expandable sections
  const [showCustomerInfo, setShowCustomerInfo] = useState(true);
  const [showProductSelection, setShowProductSelection] = useState(true);
  const [activityTimeFilter, setActivityTimeFilter] = useState<ActivityTimeFilter>('today');
  const [activityStatusFilter, setActivityStatusFilter] = useState<Quote['status'] | 'all'>('all');
  const [selectedActivityQuote, setSelectedActivityQuote] = useState<Quote | null>(null);
  const [showCustomerCopy, setShowCustomerCopy] = useState(false);
  const customerCopyButton = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    loadQuotes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const getQuoteDate = (value: Date | string | undefined): Date => {
    if (value instanceof Date) return value;
    return new Date(value || '');
  };

  const filteredActivityQuotes = useMemo(() => {
    const now = new Date();
    let startDate: Date | undefined;

    if (activityTimeFilter === 'today') {
      startDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }

    if (activityTimeFilter === 'week') {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 7);
    }

    if (activityTimeFilter === 'month') {
      startDate = new Date(now);
      startDate.setDate(now.getDate() - 30);
    }

    return quotes.filter((quote) => {
      const quoteDate = getQuoteDate(quote.createdAt);
      if (Number.isNaN(quoteDate.getTime())) return false;

      const matchesStatus = activityStatusFilter === 'all' || quote.status === activityStatusFilter;
      const matchesDate = !startDate || quoteDate >= startDate;
      return matchesStatus && matchesDate;
    });
  }, [quotes, activityTimeFilter, activityStatusFilter]);

  const activityStats = useMemo(() => {
    const pending = filteredActivityQuotes.filter((quote) => quote.status === 'pending_approval').length;
    const needsAttention = filteredActivityQuotes.filter(
      (quote) => quote.status === 'draft' || quote.status === 'pending_approval'
    ).length;
    const approvedOrSent = filteredActivityQuotes.filter((quote) => quote.status === 'approved' || quote.status === 'sent').length;

    return {
      created: filteredActivityQuotes.length,
      pending,
      needsAttention,
      wins: approvedOrSent,
    };
  }, [filteredActivityQuotes]);

  const recentQuotes = useMemo(
    () => [...filteredActivityQuotes]
      .sort((a, b) => getQuoteDate(b.createdAt).getTime() - getQuoteDate(a.createdAt).getTime())
      .slice(0, 8),
    [filteredActivityQuotes]
  );

  

  const shouldShowCustomerTier = useMemo(() => {
  return activeRules.some((rule: any) => {
    const searchableText = [
      rule.name,
      rule.description,
      rule.trigger_type,
      rule.triggerType,
      rule.condition_field,
      rule.conditionField,
      rule.field,
      rule.conditions,
      rule.action,
    ]
      .map((value) =>
        typeof value === "string" ? value : JSON.stringify(value || "")
      )
      .join(" ")
      .toLowerCase();

    return (
      searchableText.includes("customer tier") ||
      searchableText.includes("customer_tier") ||
      searchableText.includes("customertier")
    );
  });
}, [activeRules]);

useEffect(() => {
  let cancelled = false;

  const loadCustomerTiers = async () => {
    setIsLoadingCustomerTiers(true);
    setCustomerTiersError('');

    try {
      const res = await getCustomerTiers();

      if (cancelled) return;

      if (res?.success && Array.isArray(res.data)) {
        const activeTiers = res.data.filter((tier: CustomerTier) => tier.active !== false);

        setCustomerTiers(activeTiers);

        if (!customerTier && activeTiers.length > 0) {
          setCustomerTier(toQuoteCustomerTier(activeTiers[0].name));
        }

        return;
      }

      setCustomerTiers([]);
      setCustomerTiersError(res?.error || 'Could not load customer tiers.');
    } catch (error) {
      if (cancelled) return;

      console.error('Could not load customer tiers:', error);
      setCustomerTiers([]);
      setCustomerTiersError('Could not load customer tiers.');
    } finally {
      if (!cancelled) {
        setIsLoadingCustomerTiers(false);
      }
    }
  };

  if (shouldShowCustomerTier) {
    void loadCustomerTiers();
  }

  return () => {
    cancelled = true;
  };
}, [shouldShowCustomerTier]);

  const openActivityQuoteModal = async (quote: Quote) => {
    setShowCustomerCopy(false);
    setSelectedActivityQuote(quote);
    const detailResult = await quotesAPI.getById(quote.id);
    if (detailResult.success && detailResult.data) {
      setSelectedActivityQuote(current => current?.id === quote.id ? detailResult.data! : current);
    }
  };

  const loadSalesforceCustomers = async (forceRefresh = false): Promise<SalesforceCustomerOption[]> => {
    if (!hasSalesforceConnection) return [];
    if (!forceRefresh && salesforceCustomers.length > 0) {
      return salesforceCustomers;
    }

    setIsLoadingSalesforceCustomers(true);
    setSalesforceCustomersError('');

    try {
      const userIdentifier = currentUser.email || currentUser.id;
      const response = await fetchSalesforceCustomers({ type: 'both', limit: 100 }, userIdentifier);
      if (!response.ok) {
        setSalesforceCustomersError(response.error || 'Could not load Salesforce customers.');
        return [];
      }

      const customers = Array.isArray(response.customers) ? response.customers : [];
      setSalesforceCustomers(customers);
      return customers;
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : String(loadError);
      setSalesforceCustomersError(message || 'Could not load Salesforce customers.');
      return [];
    } finally {
      setIsLoadingSalesforceCustomers(false);
    }
  };

  const enrichAnalysisWithSalesforceMatch = async (
    analysis: QuoteConversationAnalysis,
    additionalValues: Array<string | undefined | null> = []
  ): Promise<AssistantConversationAnalysis> => {
    if (!hasSalesforceConnection) {
      return analysis;
    }

    const customers = salesforceCustomers.length > 0 ? salesforceCustomers : await loadSalesforceCustomers();
    if (!customers.length) {
      return analysis;
    }

    const matchedCustomer = findBestSalesforceCustomerMatch(
      [analysis.customerReference, ...additionalValues],
      customers
    );

    return matchedCustomer ? { ...analysis, matchedCustomer } : analysis;
  };

  const applySalesforceCustomerToAiResponse = (
    response: AIQuoteResponse,
    matchedCustomer?: AIIntegrationCustomerMatch
  ): AIQuoteResponse => {
    if (!matchedCustomer) {
      return response;
    }

    const customerNote = buildSalesforceCustomerNote(matchedCustomer);

    return {
      ...response,
      reasoning: `${response.reasoning}\n${customerNote}`.trim(),
      quotes: response.quotes.map((option) => ({
        ...option,
        quote: {
          ...option.quote,
          customerId: matchedCustomer.customer.externalId,
          customerName: matchedCustomer.customer.name || option.quote.customerName,
          customerEmail: matchedCustomer.customer.email || option.quote.customerEmail,
          metadata: {
            ...(option.quote.metadata || {}),
            customerMatch: {
              provider: 'salesforce',
              matchType: matchedCustomer.matchType,
              matchedValue: matchedCustomer.matchedValue,
              score: matchedCustomer.score,
              externalId: matchedCustomer.customer.externalId,
              id: matchedCustomer.customer.id,
              type: matchedCustomer.customer.type,
              name: matchedCustomer.customer.name,
              company: matchedCustomer.customer.company,
              email: matchedCustomer.customer.email,
              title: matchedCustomer.customer.title,
            },
          },
        },
        reasoning: `${option.reasoning}\nMatched customer: ${matchedCustomer.customer.name} from Salesforce.`.trim(),
      })),
    };
  };

  const runAssistantAnalysis = async (text: string, latestUserMessage?: string, conversationTranscript?: string) => {
    if (!text.trim()) {
      return null;
    }

    const requestSeq = ++analysisRequestSeqRef.current;

    try {
      const analysis = await analyzeQuoteConversation(
        String(conversationTranscript || text || '').trim(),
        configuration,
        assistantAnalysisRef.current,
        latestUserMessage
      );
      const enrichedAnalysis = await enrichAnalysisWithSalesforceMatch(analysis, [latestUserMessage]);

      // Ignore stale async responses to preserve full latest conversation context
      if (requestSeq !== analysisRequestSeqRef.current) {
        return null;
      }

      assistantAnalysisRef.current = enrichedAnalysis;
      return enrichedAnalysis;
    } catch (analysisError: any) {
      if (requestSeq !== analysisRequestSeqRef.current) {
        return null;
      }
      const message = analysisError?.message || 'AI assistant is currently unavailable.';
      if (!isTransientAiError(message)) {
        setError(getSafeUserFacingError(analysisError));
      }
      throw analysisError;
    }
  };

  const runAssistantAnalysisWithRetry = async (text: string, latestUserMessage?: string, conversationTranscript?: string) => {
    let attempt = 0;

    while (true) {
      attempt += 1;
      try {
        return await runAssistantAnalysis(text, latestUserMessage, conversationTranscript);
      } catch (err) {
        const message = getErrorMessage(err);
        const isTransient = isTransientAiError(message);

        if (!isTransient) {
          throw err;
        }

        setAssistantThinkingMessage(ASSISTANT_RETRYING_FALLBACK_MESSAGE);
        setAssistantThinkingButtonLabel(ASSISTANT_RETRYING_FALLBACK_BUTTON);
        void refreshThinkingCopyFromBedrock(latestUserMessage || text, true, conversationTranscript || text);
        await waitMs(getTransientRetryDelayMs(attempt, message));
      }
    }
  };

  const withSingleRetry = async <T,>(fn: () => Promise<T>): Promise<T> => {
    let attempt = 0;

    while (true) {
      attempt += 1;
      try {
        return await fn();
      } catch (err) {
        const message = getErrorMessage(err);
        const isTransient = isTransientAiError(message);

        if (!isTransient) {
          throw err;
        }

        setAssistantThinkingMessage(ASSISTANT_RETRYING_FALLBACK_MESSAGE);
        setAssistantThinkingButtonLabel(ASSISTANT_RETRYING_FALLBACK_BUTTON);
        void refreshThinkingCopyFromBedrock(undefined, true);
        await waitMs(getTransientRetryDelayMs(attempt, message));
      }
    }
  };

  const refreshThinkingCopyFromBedrock = async (
    latestUserMessage: string | undefined,
    retrying: boolean,
    conversationTranscript?: string,
  ): Promise<void> => {
    const requestSeq = ++thinkingCopyRequestSeqRef.current;
    try {
      const progress = await requestBedrockProgressState(
        String(conversationTranscript || transcript || '').trim(),
        latestUserMessage,
        retrying,
        configuration,
      );

      if (requestSeq !== thinkingCopyRequestSeqRef.current) {
        return;
      }

      const nextMessage = String(progress.statusMessage || '').trim();
      const nextButton = String(progress.buttonLabel || '').trim();

      if (nextMessage) {
        setAssistantThinkingMessage(nextMessage);
      } else if (retrying ? ASSISTANT_RETRYING_FALLBACK_MESSAGE : ASSISTANT_THINKING_FALLBACK_MESSAGE) {
        setAssistantThinkingMessage(retrying ? ASSISTANT_RETRYING_FALLBACK_MESSAGE : ASSISTANT_THINKING_FALLBACK_MESSAGE);
      }

      if (nextButton) {
        setAssistantThinkingButtonLabel(nextButton);
      } else if (retrying ? ASSISTANT_RETRYING_FALLBACK_BUTTON : ASSISTANT_THINKING_FALLBACK_BUTTON) {
        setAssistantThinkingButtonLabel(retrying ? ASSISTANT_RETRYING_FALLBACK_BUTTON : ASSISTANT_THINKING_FALLBACK_BUTTON);
      }
    } catch {
      if (requestSeq !== thinkingCopyRequestSeqRef.current) {
        return;
      }
      // Keep the last successful Bedrock copy. Do not synthesize new local copy on failure.
    }
  };

  useEffect(() => {
    if (!messagesContainerRef.current) return;
    messagesContainerRef.current.scrollTop = messagesContainerRef.current.scrollHeight;
  }, [assistantMessages, isAssistantThinking]);

  useEffect(() => {
    let cancelled = false;
    const loadActiveRules = async () => {
      try {
        const identifiers = [currentUser.id, currentUser.email]
          .filter((value, index, arr) => !!value && arr.indexOf(value) === index);

        let aggregatedRules: any[] = [];
        for (const identifier of identifiers) {
          const rulesResult = await getRules(identifier);
          if (rulesResult?.success && Array.isArray(rulesResult.data) && rulesResult.data.length > 0) {
            aggregatedRules = [...aggregatedRules, ...rulesResult.data];
          }
        }

        if (!cancelled && aggregatedRules.length > 0) {
          const deduped = aggregatedRules.filter((rule: any, index: number, arr: any[]) =>
            arr.findIndex((candidate: any) => candidate.id === rule.id) === index
          );
          setActiveRules(deduped.filter((rule: any) => rule.enabled !== false));
        }
      } catch (err) {
        console.warn('Could not load active business rules for AI conversation', err);
      }
    };
    loadActiveRules();
    return () => {
      cancelled = true;
    };
  }, [currentUser.email, currentUser.id]);

  useEffect(() => {
    const loadConnections = async () => {
      try {
        const userIdentifier = currentUser.email || currentUser.id;
        const response = await listIntegrationConnections(userIdentifier);
        if (!response.ok || !Array.isArray(response.data)) {
          setHasSalesforceConnection(false);
          if (customerSource === 'salesforce') {
            setCustomerSource('manual');
          }
          return;
        }

        const connected = response.data.some((item: any) =>
          item.provider_name === 'Salesforce' ||
          item.name === 'Salesforce' ||
          item.salesforceInstanceUrl ||
          item.settings?.salesforceInstanceUrl
        );

        setHasSalesforceConnection(connected);
        if (!connected && customerSource === 'salesforce') {
          setCustomerSource('manual');
        }
      } catch {
        setHasSalesforceConnection(false);
        if (customerSource === 'salesforce') {
          setCustomerSource('manual');
        }
      }
    };

    void loadConnections();
  }, [currentUser.email, currentUser.id, customerSource]);

  useEffect(() => {
    if (!hasSalesforceConnection || salesforceCustomers.length > 0 || isLoadingSalesforceCustomers) return;
    void loadSalesforceCustomers();
  }, [hasSalesforceConnection, isLoadingSalesforceCustomers, salesforceCustomers.length]);

  // Check if we're creating a quote from an email
  useEffect(() => {
    const emailData = localStorage.getItem('quoteFromEmail');
    if (emailData) {
      try {
        const email = JSON.parse(emailData);
        setEmailContext(email);
        setMode('ai');

        // Pre-fill transcript with email context
        const initialTranscript = `Create quote for email from ${email.from}\nSubject: ${email.subject}\n\nEmail content:\n${email.body.substring(0, 500)}`;
        setTranscript(initialTranscript);

        // Clear the stored email data
        localStorage.removeItem('quoteFromEmail');

        // Auto-process after a short delay
        setTimeout(() => {
          handleGenerateQuote();
        }, 1000);
      } catch (err) {
        console.error('Error loading email context:', err);
      }
    }
  }, []);

  // AI Mode handlers
  const handleAssistantSend = async () => {
    const text = assistantInput.trim();
    if (!text || isAssistantThinking) return;

    const newTranscript = transcript ? `${transcript}\n${text}` : text;
    const bedrockConversationTranscript = buildBedrockConversationTranscript(
      [...assistantMessages, { id: 'pending-user-message', role: 'user', content: text }],
      newTranscript,
      text,
    );

    setAssistantMessages((prev) => [
      ...prev,
      { id: crypto.randomUUID(), role: 'user', content: text },
    ]);

    setTranscript(newTranscript);
    setAssistantInput('');
    setAssistantThinkingMessage('');
    setAssistantThinkingButtonLabel('');
    setIsAssistantThinking(true);
    void refreshThinkingCopyFromBedrock(text, false, bedrockConversationTranscript);
    setRetryContext({
      type: 'assistant-send',
      transcript: bedrockConversationTranscript,
      latestUserMessage: text,
    });

    try {
      const analysis = await runAssistantAnalysisWithRetry(newTranscript, text, bedrockConversationTranscript);
      if (!analysis) return;

      const shouldAnnounceSalesforceMatch = !!analysis.matchedCustomer
        && announcedSalesforceCustomerRef.current !== analysis.matchedCustomer.customer.externalId;

      if (shouldAnnounceSalesforceMatch && analysis.matchedCustomer) {
        announcedSalesforceCustomerRef.current = analysis.matchedCustomer.customer.externalId;
      }

      if (analysis.readyToGenerate) {
        setAssistantMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: buildAssistantChatMessage(analysis),
          }
        ]);
        await handleGenerateQuote(newTranscript, analysis);
        return;
      }

      setAssistantMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: buildAssistantChatMessage(analysis),
        },
      ]);
    } catch {
      // Error is surfaced via setError in runAssistantAnalysis
    } finally {
      setIsAssistantThinking(false);
    }
  };

  const handleTranscript = (text: string) => {
    setTranscript(text);
  };

  const handleGenerateQuote = async (
    sourceTranscript?: string,
    precomputedAnalysis?: AssistantConversationAnalysis | null,
  ) => {
    setIsAssistantThinking(true);
    const transcriptToUse = sourceTranscript ?? transcript;
    const bedrockConversationTranscript = buildBedrockConversationTranscript(
      assistantMessages,
      transcriptToUse,
    );
    setAssistantThinkingMessage('');
    setAssistantThinkingButtonLabel('');
    void refreshThinkingCopyFromBedrock(undefined, false, bedrockConversationTranscript);

    setRetryContext({
      type: 'generate-quote',
      transcript: transcriptToUse,
    });

    if (!transcriptToUse.trim()) {
      setError(t('newQuote.voicePlaceholder'));
      return;
    }

    const analysis = precomputedAnalysis || await runAssistantAnalysisWithRetry(
      transcriptToUse,
      undefined,
      bedrockConversationTranscript,
    );
    if (!analysis) {
      setError('Please provide quote details first.');
      return;
    }
    if (!analysis.canGenerate) {
      setError(analysis.nextQuestion);
      setAssistantMessages((prev) => [
        ...prev,
        { id: crypto.randomUUID(), role: 'assistant', content: buildAssistantChatMessage(analysis) },
      ]);
      return;
    }

    setIsProcessing(true);
    setError('');
    setAiBusinessRules(null);

    try {
      const parseInput = [transcriptToUse, analysis.normalizedRequest]
        .map((value) => String(value || '').trim())
        .filter(Boolean)
        .join('\n');
      if (!parseInput) {
        throw new Error('AI did not return a normalized request. Please restate the quote request.');
      }
      const voiceCommand = await withSingleRetry(() =>
        parseVoiceCommand(parseInput, configuration)
      );
      const confirmedProducts = Array.from(new Set([
        ...(analysis.matchedProducts || []),
        ...(assistantAnalysisRef.current?.matchedProducts || []),
        ...(voiceCommand.entities?.products || []),
      ].map((value) => String(value || '').trim()).filter(Boolean)));
      const confirmedProductIds = Array.from(new Set(
        (configuration.productCatalog || [])
          .filter((product) => confirmedProducts.some((name) => String(product.name || '').trim().toLowerCase() === name.toLowerCase()))
          .map((product) => String(product.id || '').trim())
          .filter(Boolean)
      ));
      if (confirmedProductIds.length > 0) {
        const existingEntityIds = Array.isArray(voiceCommand.entities?.productIds)
          ? voiceCommand.entities.productIds.map((id: any) => String(id || '').trim()).filter(Boolean)
          : [];

        voiceCommand.entities = {
          ...(voiceCommand.entities || {}),
          productIds: Array.from(new Set([...existingEntityIds, ...confirmedProductIds])),
        };
      }
      const matchedCustomer = assistantAnalysisRef.current?.matchedCustomer || findBestSalesforceCustomerMatch(
        [
          assistantAnalysisRef.current?.customerReference,
          voiceCommand.entities?.customerName,
          voiceCommand.entities?.customerEmail,
          voiceCommand.entities?.company,
        ],
        salesforceCustomers
      );
      const rawResponse = await withSingleRetry(() =>
        generateQuoteFromVoice(
          voiceCommand,
          configuration,
          currentUser
        )
      );
      const response = applySalesforceCustomerToAiResponse(rawResponse, matchedCustomer);
      setAiResponse(response);
      if (response.quotes.length > 0) {
        setSelectedOption(response.quotes[0].id);
        // Call AI business rules endpoint with the generated quote
        const aiRulesResult = await evaluateBusinessRulesWithAI(response.quotes[0].quote);
        setAiBusinessRules(aiRulesResult);
      }
    } catch (err: unknown) {
      setError(getSafeUserFacingError(err) || GENERIC_AI_UNAVAILABLE_MESSAGE);
      console.error(err);
    } finally {
      setIsProcessing(false);
      setIsAssistantThinking(false);
    }
  };

  const handleRetryLastAction = async () => {
    if (!retryContext || isAssistantThinking) return;

    setError('');

    if (retryContext.type === 'generate-quote') {
      setAssistantThinkingMessage('');
      setAssistantThinkingButtonLabel('');
      void refreshThinkingCopyFromBedrock(undefined, false, retryContext.transcript);
      await handleGenerateQuote(retryContext.transcript);
      return;
    }

    setIsAssistantThinking(true);
    setAssistantThinkingMessage('');
    setAssistantThinkingButtonLabel('');
    void refreshThinkingCopyFromBedrock(retryContext.latestUserMessage, false, retryContext.transcript);
    try {
      const analysis = await runAssistantAnalysis(
        retryContext.transcript,
        retryContext.latestUserMessage,
        retryContext.transcript,
      );
      if (!analysis) {
        setError('Could not retry the last message. Please try again.');
        return;
      }

      const shouldAnnounceSalesforceMatch = !!analysis.matchedCustomer
        && announcedSalesforceCustomerRef.current !== analysis.matchedCustomer.customer.externalId;

      if (shouldAnnounceSalesforceMatch && analysis.matchedCustomer) {
        announcedSalesforceCustomerRef.current = analysis.matchedCustomer.customer.externalId;
      }

      if (analysis.readyToGenerate) {
        setAssistantMessages((prev) => [
          ...prev,
          {
            id: crypto.randomUUID(),
            role: 'assistant',
            content: buildAssistantChatMessage(analysis),
          }
        ]);
        await handleGenerateQuote(retryContext.transcript, analysis);
        return;
      }

      setAssistantMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: buildAssistantChatMessage(analysis),
        },
      ]);
    } catch {
      // Error surfaced by runAssistantAnalysis
    } finally {
      setIsAssistantThinking(false);
    }
  };

  const handleSaveAIQuote = async () => {
    if (!aiBusinessRules || !aiBusinessRules.updatedQuote) return;
    const selectedQuoteOption = aiResponse?.quotes.find((option) => option.id === selectedOption) || aiResponse?.quotes[0];
    const quote = {
      ...aiBusinessRules.updatedQuote,
      customerId: selectedQuoteOption?.quote.customerId || aiBusinessRules.updatedQuote.customerId,
      customerName: selectedQuoteOption?.quote.customerName || aiBusinessRules.updatedQuote.customerName,
      customerEmail: selectedQuoteOption?.quote.customerEmail || aiBusinessRules.updatedQuote.customerEmail,
      voicePrompt: transcript,
      metadata: {
        ...(selectedQuoteOption?.quote.metadata || {}),
        ...(aiBusinessRules.updatedQuote.metadata || {}),
        aiReasoning: selectedQuoteOption?.reasoning,
        appliedRuleNames: selectedQuoteOption?.appliedRuleNames || [],
        aiOptionName: selectedQuoteOption?.name,
      },
    };
    try {
      await addQuote(quote);
      interactionLogger.logQuoteCreated(
        quote.id,
        quote.total,
        quote.items?.length || 0
      );
      await loadQuotes();

      assistantAnalysisRef.current = null;
      announcedSalesforceCustomerRef.current = '';
      setTranscript('');
      setAssistantInput('');
      setRetryContext(null);
      setError('');
      setAiBusinessRules(null);
      setAiResponse(null);
      setSelectedOption(null);
      setAssistantMessages([
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: INITIAL_ASSISTANT_CHAT_MESSAGE,
        },
      ]);
      setActiveQuotesTab('activity');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error saving AI quote:', message);
      alert(`Failed to save quote: ${message}`);
    }
  };

  // Manual Mode handlers
  const handleProductsComplete = (items: QuoteItem[], summary: any) => {
    setQuoteItems(items);
    setQuoteSummary(summary);
    setShowProductPicker(false);
  };

  const [isSaving, setIsSaving] = useState(false);

  const handleSaveManualQuote = async () => {
    if (!profileReady) return;
    if (privatePilot && quoteItems.length > privatePilot.maxQuoteLines) {
      alert(`This pilot allows at most ${privatePilot.maxQuoteLines} quote lines.`);
      return;
    }
    const selectedSalesforceCustomer = salesforceCustomers.find(
      (customer) => customer.id === selectedSalesforceCustomerId
    );

    const cleanName = normalizeName(customerName);
    const cleanEmail = normalizeEmail(customerEmail);

    const errors = getCustomerValidationErrors(
      cleanName,
      cleanEmail,
      customerSource,
      selectedSalesforceCustomerId
    );

    if (Object.keys(errors).length > 0) {
      setCustomerErrors(errors);
      return;
    }

    if (quoteItems.length === 0) {
      alert('Please add at least one item to the quote');
      return;
    }

    if (!quoteSummary) {
      alert('Quote summary is missing');
      return;
    }

    setCustomerErrors({});
    setIsSaving(true);

    const quote: Quote = {
      id: crypto.randomUUID(),
      quoteNumber: `Q-${Date.now()}`,
      customerName: cleanName,
      customerEmail: cleanEmail,
      customerId: privatePilot?.customerId || selectedSalesforceCustomer?.externalId || crypto.randomUUID(),
      currency: privatePilot?.currency || 'USD',
      customerTier,
      items: quoteItems,
      subtotal: quoteSummary.subtotal,
      discount: quoteSummary.totalDiscount,
      discountTotal: quoteSummary.totalDiscount,
      discountPercentage: quoteSummary.subtotal
        ? (quoteSummary.totalDiscount / quoteSummary.subtotal) * 100
        : 0,
      tax: 0,
      taxTotal: 0,
      feesTotal: 0,
      total: quoteSummary.total,
      margin: null,
      marginPercentage: null,
      status: 'draft',
      createdAt: new Date(),
      updatedAt: new Date(),
      createdBy: currentUser.id,
      notes: notes.trim() || undefined,
      version: 1,
      isEditable: true,
      syncStatus: 'not_synced',
      lineItems: quoteItems.map(item => ({
        id: item.id || crypto.randomUUID(),
        productId: item.productId,
        name: item.productName,
        productName: item.productName,
        description: item.productName,
        sku: item.productSku,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        costBasis: item.costBasis ?? null,
        discount: item.discount || 0,
        lineDiscountTotal: item.discount || 0,
        lineTaxTotal: 0,
        lineTotal: item.total,
        total: item.total
      }))
    };

    try {
      let finalQuote = quote;
      try {
        const aiRulesResult = privatePilot ? null : await evaluateBusinessRulesWithAI(quote);
        if (aiRulesResult && aiRulesResult.updatedQuote) {
          finalQuote = aiRulesResult.updatedQuote;
        }
      } catch (err) {
        console.warn('Could not apply AI business rules:', err);
      }

      await addQuote(finalQuote);
      interactionLogger.logQuoteCreated(
        finalQuote.id,
        finalQuote.total,
        finalQuote.items?.length || finalQuote.lineItems?.length || 0
      );
      await loadQuotes();
      setActivityTimeFilter('today');
      setActivityStatusFilter('all');
      setActiveQuotesTab('activity');
    } catch (error: unknown) {
      const message = error instanceof Error ? error.message : String(error);
      console.error('Error saving quote:', message);
      alert(`Failed to save quote: ${message}`);
    } finally {
      setIsSaving(false);
    }
  };

  // Voice command listener
  useEffect(() => {
    const handleVoiceCommand = (event: any) => {
      const command = event.detail;

      switch (command.intent) {
        case 'select_option':
          if (aiResponse && command.params?.optionNumber) {
            const optionIndex = command.params.optionNumber - 1;
            if (optionIndex >= 0 && optionIndex < aiResponse.quotes.length) {
              setSelectedOption(aiResponse.quotes[optionIndex].id);
            }
          }
          break;

        case 'save_draft':
          if (mode === 'ai' && aiResponse && selectedOption) {
            handleSaveAIQuote();
          } else if (mode === 'manual') {
            handleSaveManualQuote();
          }
          break;
      }
    };

    window.addEventListener('voiceCommand', handleVoiceCommand);
    return () => window.removeEventListener('voiceCommand', handleVoiceCommand);
  }, [aiResponse, selectedOption, mode, quoteItems, customerName]);

  return (
    <div className="min-h-screen bg-[#fbfbfd]">
      {selectedActivityQuote && showCustomerCopy && <SavedQuoteCustomerCopy
        key={selectedActivityQuote.id} quoteId={selectedActivityQuote.id} onClose={() => {
          setShowCustomerCopy(false);
          requestAnimationFrame(() => customerCopyButton.current?.focus());
        }}
      />}
      {selectedActivityQuote && !showCustomerCopy && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-gray-900/50">
          <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-3xl border border-gray-200 shadow-2xl">
            <div className="sticky top-0 z-10 bg-white border-b border-gray-200 px-8 py-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-4xl font-semibold tracking-tight text-gray-900 leading-none">
                    {selectedActivityQuote.customerName}
                  </h3>
                  <p className="text-xl text-gray-500 font-mono mt-4">{selectedActivityQuote.quoteNumber}</p>
                  <div className="mt-5 inline-flex items-center gap-2 px-4 py-2 rounded-full bg-gray-100 text-gray-700 text-sm font-semibold capitalize">
                    <Clock3 className="w-4 h-4" strokeWidth={2.5} />
                    {selectedActivityQuote.status.replace('_', ' ')}
                  </div>
                </div>
                <button
                  onClick={() => setSelectedActivityQuote(null)}
                  className="p-2 rounded-full hover:bg-gray-100 transition-colors"
                  aria-label="Close quote modal"
                >
                  <X className="w-6 h-6 text-gray-500" strokeWidth={2.5} />
                </button>
              </div>
            </div>

            <div className="px-8 py-7 pb-28">
              {(selectedActivityQuote.metadata?.aiReasoning || Array.isArray(selectedActivityQuote.metadata?.appliedRuleNames)) && (
                <div className="mb-8 p-6 bg-blue-50 rounded-3xl border border-blue-100">
                  <h4 className="text-2xl font-semibold text-gray-900 mb-4">AI Quote Summary</h4>
                  <p className="text-base text-gray-700 leading-relaxed whitespace-pre-line">
                    {typeof selectedActivityQuote.metadata?.aiReasoning === 'string'
                      ? selectedActivityQuote.metadata.aiReasoning
                      : `Customer: ${selectedActivityQuote.customerName}\nItems: ${(selectedActivityQuote.items || []).length}`}
                  </p>
                  {Array.isArray(selectedActivityQuote.metadata?.appliedRuleNames) && selectedActivityQuote.metadata.appliedRuleNames.length > 0 && (
                    <p className="text-sm text-blue-700 mt-4">
                      Applied business rules: {selectedActivityQuote.metadata.appliedRuleNames.join(', ')}
                    </p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-9">
                <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200">
                  <p className="text-xs text-gray-500 mb-2 uppercase tracking-wide font-semibold">Total Value</p>
                  <p className="text-2xl sm:text-3xl whitespace-nowrap font-semibold text-gray-900 tracking-tight">${(selectedActivityQuote.total || 0).toFixed(2)}</p>
                </div>
                <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200">
                  <p className="text-xs text-gray-500 mb-2 uppercase tracking-wide font-semibold">Margin</p>
                  <p className={`text-3xl font-semibold tracking-tight ${(selectedActivityQuote.marginPercentage || 0) >= 25 ? 'text-green-600' : 'text-orange-600'}`}>
                    {formatMargin(selectedActivityQuote.marginPercentage)}
                  </p>
                  <p className="text-xs text-gray-500 mt-2">Gross profit: {formatGrossProfit(selectedActivityQuote.margin)}</p>
                </div>
                <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200">
                  <p className="text-xs text-gray-500 mb-2 uppercase tracking-wide font-semibold">Items</p>
                  <p className="text-3xl font-semibold text-gray-900 tracking-tight">{(selectedActivityQuote.items || []).length}</p>
                </div>
                <div className="p-5 bg-gray-50 rounded-2xl border border-gray-200">
                  <p className="text-xs text-gray-500 mb-2 uppercase tracking-wide font-semibold">Created</p>
                  <p className="text-2xl font-semibold text-gray-900 tracking-tight">
                    {getQuoteDate(selectedActivityQuote.createdAt).toLocaleDateString(i18n.language || 'en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                  <p className="text-base text-gray-600 mt-1">
                    {getQuoteDate(selectedActivityQuote.createdAt).toLocaleTimeString(i18n.language || 'en-US', { hour: 'numeric', minute: '2-digit' })}
                  </p>
                </div>
              </div>

              <div className="mb-8">
                <h4 className="text-3xl font-semibold tracking-tight text-gray-900 mb-5">Line Items</h4>
                {(selectedActivityQuote.items || []).length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-gray-200 p-5 text-base text-gray-500">No line items available.</div>
                ) : (
                  <div className="space-y-3">
                    {(selectedActivityQuote.items || []).map((item) => (
                      <div key={item.id} className="flex items-center justify-between p-5 bg-gray-50 rounded-2xl border border-gray-200">
                        <div>
                          <p className="text-xl font-semibold text-gray-900">{item.productName}</p>
                          <p className="text-sm text-gray-600 mt-1">{item.quantity} x ${item.unitPrice.toFixed(2)}</p>
                        </div>
                        <p className="text-xl font-semibold text-gray-900">${(item.total || 0).toFixed(2)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="p-6 bg-gray-50 rounded-[20px] border border-gray-200/60">
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] text-gray-600">Subtotal</span>
                    <span className="text-[17px] font-semibold text-gray-900">
                      ${(selectedActivityQuote.subtotal || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] text-gray-600">Discount</span>
                    <span className="text-[17px] font-semibold text-orange-600">
                      -${(selectedActivityQuote.discountTotal || selectedActivityQuote.discount || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-[15px] text-gray-600">Tax</span>
                    <span className="text-[17px] font-semibold text-gray-900">
                      ${(selectedActivityQuote.taxTotal || selectedActivityQuote.tax || 0).toFixed(2)}
                    </span>
                  </div>
                  <div className="pt-4 border-t border-gray-300 flex items-center justify-between">
                    <span className="text-[19px] font-semibold text-gray-900">Total</span>
                    <span className="text-[26px] font-semibold text-gray-900 tracking-tight">
                      ${(selectedActivityQuote.total || 0).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            <div className="sticky bottom-0 bg-white border-t border-gray-200 px-6 py-4">
              <div className="flex flex-wrap items-center gap-3">
                <button ref={customerCopyButton} type="button" onClick={() => setShowCustomerCopy(true)}
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-blue-600 text-white text-base font-semibold rounded-full hover:bg-blue-700">
                  <FileText className="w-4 h-4" /> Customer copy
                </button>
                <button
                  type="button"
                  className="px-5 py-3 bg-gray-50 border border-gray-200 text-gray-900 text-base font-semibold rounded-full hover:bg-white transition-all"
                >
                  Activity (0)
                </button>
                {(selectedActivityQuote.status === 'draft' || selectedActivityQuote.status === 'pending_approval') && (
                  <>
                    <button
                      onClick={() => {
                        approveQuote(selectedActivityQuote.id);
                        setSelectedActivityQuote(null);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-green-600 text-white text-base font-semibold hover:bg-green-700"
                    >
                      <ThumbsUp className="w-4 h-4" />
                      Approve Quote
                    </button>
                    <button
                      onClick={() => {
                        rejectQuote(selectedActivityQuote.id);
                        setSelectedActivityQuote(null);
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-red-600 text-white text-base font-semibold hover:bg-red-700"
                    >
                      <ThumbsDown className="w-4 h-4" />
                      Reject Quote
                    </button>
                  </>
                )}
                <button
                  onClick={() => setSelectedActivityQuote(null)}
                  className="px-6 py-3 bg-gray-50 border border-gray-200 text-gray-900 text-base font-semibold rounded-full hover:bg-white transition-all"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="max-w-5xl mx-auto relative pb-32 px-6 sm:px-8 pt-12">
        {profileError && <p role="alert" className="mb-6 rounded-xl bg-red-50 p-4 text-base text-red-800">{profileError}</p>}
        {privatePilot && <p role="status" className="mb-6 rounded-xl bg-blue-50 p-4 text-base text-blue-900">
          Private pilot for {privatePilot.customerName}. Up to {privatePilot.maxCatalogSkus} catalog SKUs and {privatePilot.maxQuoteLines} quote lines in {privatePilot.currency}.
        </p>}
        {/* Quotes Tabs */}
        <div className="mb-8 sm:mb-10 lg:mb-12 overflow-x-auto -mx-4 sm:mx-0">
          <nav className="flex gap-2 sm:gap-3 px-4 sm:px-0 min-w-max sm:min-w-0">
            {[
              { id: 'create' as QuotesTab, name: 'Create Quote', icon: Zap },
              { id: 'activity' as QuotesTab, name: 'Quote Activity', icon: Clock3 },
            ].map((tab) => {
              const Icon = tab.icon;
              const isActive = activeQuotesTab === tab.id;

              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveQuotesTab(tab.id)}
                  className={`
                    group relative flex items-center gap-2.5 px-4 sm:px-5 py-2.5 sm:py-3 rounded-full text-[13px] sm:text-[14px] font-semibold tracking-tight transition-all duration-500 ease-out whitespace-nowrap
                    ${isActive ? 'text-white' : 'text-gray-600 hover:text-gray-900'}
                  `}
                >
                  {isActive && (
                    <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full" />
                  )}

                  {!isActive && (
                    <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300" />
                  )}

                  <Icon
                    className={`w-4 h-4 relative z-10 transition-all duration-300 ${isActive ? 'scale-100' : 'group-hover:scale-110'}`}
                    strokeWidth={2.5}
                  />
                  <span className="relative z-10">{tab.name}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {activeQuotesTab === 'create' && (
          <>
            {/* Mode Selector */}
            <div className="mb-12 bg-white/80 backdrop-blur-xl rounded-3xl shadow-sm border border-gray-200/60 p-2 flex gap-2">
              <button
                onClick={() => setMode('ai')}
                disabled={!!privatePilot || !profileReady}
                className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 rounded-2xl font-semibold transition-all ${
                  mode === 'ai'
                    ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-lg'
                    : 'text-gray-700 hover:bg-gray-50/50'
                }`}
              >
                <Zap className="w-5 h-5" />
                <span className="text-[17px]">AI Quote</span>
              </button>
              <button
                onClick={() => setMode('manual')}
                className={`flex-1 flex items-center justify-center gap-2 px-6 py-4 rounded-2xl font-semibold transition-all ${
                  mode === 'manual'
                    ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-lg'
                    : 'text-gray-700 hover:bg-gray-50/50'
                }`}
              >
                <ShoppingCart className="w-5 h-5" />
                <span className="text-[17px]">Manual Quote</span>
              </button>
            </div>

            {/* Email Context Badge */}
            {emailContext && mode === 'ai' && (
              <div className="flex justify-center mb-8 animate-slide-up">
                <div className="inline-flex items-center gap-3 px-5 py-3 bg-white/80 backdrop-blur-xl rounded-full shadow-sm border border-gray-100">
                  <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center">
                    <Mail className="w-4 h-4 text-white" strokeWidth={2.5} />
                  </div>
                  <div className="text-sm">
                    <span className="text-gray-600">Creating quote from email:</span>
                    <span className="text-gray-900 font-semibold ml-2">{emailContext.subject}</span>
                  </div>
                </div>
              </div>
            )}
          </>
        )}

        {activeQuotesTab === 'activity' && (
          <div className="space-y-6 animate-slide-up">
            <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-gray-200/60 shadow-sm p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <h2 className="text-xl font-semibold text-gray-900">Quote Activity</h2>
                <div className="flex flex-wrap items-center gap-2">
                  {(['today', 'week', 'month', 'all'] as ActivityTimeFilter[]).map((timeKey) => (
                    <button
                      key={timeKey}
                      onClick={() => setActivityTimeFilter(timeKey)}
                      className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                        activityTimeFilter === timeKey
                          ? 'bg-blue-600 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {timeKey === 'today' ? 'Today' : timeKey === 'week' ? 'Last 7 days' : timeKey === 'month' ? 'Last 30 days' : 'All'}
                    </button>
                  ))}

                  <select
                    value={activityStatusFilter}
                    onChange={(e) => setActivityStatusFilter(e.target.value as Quote['status'] | 'all')}
                    className="px-3 py-1.5 rounded-xl border border-gray-200 bg-white text-xs font-semibold text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  >
                    <option value="all">All status</option>
                    <option value="draft">Draft</option>
                    <option value="pending_approval">Pending approval</option>
                    <option value="approved">Approved</option>
                    <option value="rejected">Rejected</option>
                    <option value="sent">Sent</option>
                    <option value="expired">Expired</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-gray-200/60 shadow-sm p-5">
                <p className="text-xs font-medium text-blue-700 uppercase tracking-wide">Quotes Created</p>
                <p className="text-3xl font-semibold text-gray-900 mt-1">{activityStats.created}</p>
              </div>
              <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-gray-200/60 shadow-sm p-5">
                <p className="text-xs font-medium text-amber-700 uppercase tracking-wide">Pending Approval</p>
                <p className="text-3xl font-semibold text-gray-900 mt-1">{activityStats.pending}</p>
              </div>
              <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-gray-200/60 shadow-sm p-5">
                <p className="text-xs font-medium text-orange-700 uppercase tracking-wide">Need Attention</p>
                <p className="text-3xl font-semibold text-gray-900 mt-1">{activityStats.needsAttention}</p>
              </div>
              <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-gray-200/60 shadow-sm p-5">
                <p className="text-xs font-medium text-emerald-700 uppercase tracking-wide">Approved / Sent</p>
                <p className="text-3xl font-semibold text-gray-900 mt-1">{activityStats.wins}</p>
              </div>
            </div>

            <div className="bg-white/85 backdrop-blur-xl rounded-3xl border border-gray-200/60 shadow-sm p-6">
              <div className="flex items-center gap-2 mb-4">
                <Clock3 className="w-4 h-4 text-gray-500" />
                <h3 className="text-[15px] font-semibold text-gray-900">Recent Activity</h3>
              </div>

              {recentQuotes.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-gray-200 p-6 text-center">
                  <FileText className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                  <p className="text-sm font-medium text-gray-700">No recent quotes yet</p>
                  <p className="text-xs text-gray-500 mt-1">Your latest quotes will appear here once you save them.</p>
                </div>
              ) : (
                <div className="space-y-2">
                  {recentQuotes.map((quote) => {
                    const createdAt = getQuoteDate(quote.createdAt);

                    return (
                      <button
                        key={quote.id}
                        onClick={() => openActivityQuoteModal(quote)}
                        className="w-full text-left rounded-2xl border border-gray-100 px-4 py-3 hover:bg-gray-50/70 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900 truncate">
                              {quote.quoteNumber} • {quote.customerName || 'Unknown customer'}
                            </p>
                            <p className="text-xs text-gray-500 mt-0.5">
                              {Number.isNaN(createdAt.getTime())
                                ? 'Unknown date'
                                : createdAt.toLocaleString(i18n.language || 'en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                    hour: 'numeric',
                                    minute: '2-digit',
                                  })}
                            </p>
                          </div>
                          <div className="text-right ml-4">
                            <p className="text-sm font-semibold text-gray-900">${(quote.total || 0).toFixed(2)}</p>
                            <p className="text-xs text-gray-500 capitalize">{quote.status.replace('_', ' ')}</p>
                          </div>
                        </div>

                        {(quote.status === 'draft' || quote.status === 'pending_approval') && (
                          <div className="mt-3 flex items-center gap-2">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                approveQuote(quote.id);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-green-600 text-white text-xs font-semibold hover:bg-green-700 transition-colors"
                            >
                              <ThumbsUp className="w-3.5 h-3.5" />
                              Approve
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                rejectQuote(quote.id);
                              }}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-semibold hover:bg-red-700 transition-colors"
                            >
                              <ThumbsDown className="w-3.5 h-3.5" />
                              Reject
                            </button>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}

        {/* AI Mode Content */}
        {activeQuotesTab === 'create' && mode === 'ai' && (
          <div className="space-y-6 animate-slide-up">
            {/* Error Display */}
            {error && (
              <div className="flex items-center gap-3 p-4 bg-red-50/80 backdrop-blur-xl border border-red-100 rounded-2xl animate-slide-up">
                <AlertCircle className="w-5 h-5 text-red-600 flex-shrink-0" strokeWidth={2} />
                <p className="text-sm text-red-700 flex-1">{error}</p>
                {retryContext && isTransientAiError(error) && (
                  <button
                    onClick={handleRetryLastAction}
                    disabled={isAssistantThinking}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-red-600 text-white hover:bg-red-700 disabled:opacity-50"
                  >
                    Reintentar
                  </button>
                )}
              </div>
            )}

            {/* Chat Only */}
            {!aiResponse && (
              <div className="flex flex-col items-center gap-4 pt-2">
                <div className="w-full bg-white/80 backdrop-blur-xl border border-gray-200/60 rounded-3xl p-5 shadow-sm">
                  <h3 className="text-[16px] font-semibold text-gray-900 mb-3">Chat with AI</h3>

                  <div ref={messagesContainerRef} className="max-h-64 overflow-y-auto space-y-3 mb-4 pr-1">
                    {assistantMessages.map((msg) => (
                      <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                        <div
                          className={`max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed ${
                            msg.role === 'user'
                              ? 'bg-blue-600 text-white'
                              : 'bg-gray-100 text-gray-900'
                          }`}
                        >
                          {renderChatMessageContent(msg.content)}
                        </div>
                      </div>
                    ))}
                    {isAssistantThinking && (
                      <div className="flex justify-start">
                        <div className="max-w-[85%] px-4 py-3 rounded-2xl text-sm leading-relaxed bg-gray-100 text-gray-900 inline-flex items-center gap-2">
                          <Loader2 className="w-4 h-4 animate-spin" />
                          {assistantThinkingMessage}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <input
                      value={assistantInput}
                      onChange={(e) => setAssistantInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && !isAssistantThinking) {
                          e.preventDefault();
                          handleAssistantSend();
                        }
                      }}
                      placeholder="Ex: For alex@company.com, 3 Widget Pro"
                      className="flex-1 px-4 py-3 border border-gray-200 rounded-2xl text-sm text-gray-900 bg-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30"
                    />
                    <button
                      onClick={handleAssistantSend}
                      disabled={!assistantInput.trim() || isAssistantThinking}
                      className="px-4 py-3 bg-gray-900 text-white rounded-2xl text-sm font-semibold disabled:opacity-50"
                    >
                      {isAssistantThinking ? (assistantThinkingButtonLabel || ASSISTANT_THINKING_FALLBACK_BUTTON) : 'Send'}
                    </button>
                  </div>
                </div>

                <VoiceInput
                  onTranscript={handleTranscript}
                  startLabel="Start speaking"
                  stopLabel="Stop recording"
                />
              </div>
            )}

            {/* AI Results */}
            {aiResponse && (
              <div className="bg-white dark:bg-gray-900 rounded-2xl shadow-sm border border-gray-200 dark:border-gray-700 p-8">
                <div className="flex items-center gap-3 mb-6">
                  {aiResponse.quotes && aiResponse.quotes.length > 0 ? (
                    <CheckCircle className="w-6 h-6 text-green-600" />
                  ) : (
                    <AlertCircle className="w-6 h-6 text-red-600" />
                  )}

                  <h2 className="text-xl font-semibold text-gray-900 dark:text-white">
                    {aiResponse.quotes && aiResponse.quotes.length > 0
                      ? 'Quote Generated'
                      : 'Could not generate quote'}
                  </h2>
                </div>

                {/* If no quotes were generated, show warnings/details and allow editing */}
                {aiResponse.quotes && aiResponse.quotes.length === 0 && (
                  <div className="mb-6">
                    {(aiResponse.warnings || aiResponse.approvalReasons) && (
                      <div className="mb-4 text-sm text-red-700">
                        {(aiResponse.warnings || aiResponse.approvalReasons).map((w: any, idx: number) => (
                          <div key={idx}>• {w}</div>
                        ))}
                      </div>
                    )}

                    <button
                      onClick={() => setAiResponse(null)}
                      className="w-full mt-4 px-6 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl font-semibold hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2"
                    >
                      Edit request
                    </button>
                  </div>
                )}

                {aiResponse.quotes.map((option) => (
                  <div
                    key={option.id}
                    onClick={() => setSelectedOption(option.id)}
                    className={`p-6 border-2 rounded-xl cursor-pointer transition-all mb-4 ${
                      selectedOption === option.id
                        ? 'border-blue-600 bg-blue-50 dark:bg-blue-600/20 dark:border-blue-400'
                        : 'border-gray-200 hover:border-blue-300 dark:border-gray-600 dark:hover:border-blue-500 dark:bg-gray-800/50'
                    }`}
                  >
                    <h3 className="font-semibold text-lg mb-2 text-gray-900 dark:text-white">
                      {option.name}
                    </h3>
                    <p className="text-gray-700 dark:text-gray-100 mb-4 leading-relaxed whitespace-pre-line">
                      {option.reasoning}
                    </p>

                    {Array.isArray(option.appliedRuleNames) && option.appliedRuleNames.length > 0 && (
                      <div className="mb-4 text-sm text-blue-700 dark:text-blue-300">
                        Applied business rules: {option.appliedRuleNames.join(', ')}
                      </div>
                    )}

                    {option.quote.metadata?.customerMatch?.provider === 'salesforce' && (
                      <div className="mb-4 text-sm text-emerald-700 dark:text-emerald-300">
                        Customer matched from Salesforce: {option.quote.metadata.customerMatch.name}
                        {option.quote.metadata.customerMatch.company ? ` (${option.quote.metadata.customerMatch.company})` : ''}
                      </div>
                    )}

                    <div className="mb-4 space-y-1.5">
                      {(option.quote.items || []).map((item: any, idx: number) => (
                        <div key={`${option.id}-item-${idx}`} className="flex items-center justify-between text-sm text-gray-700 dark:text-gray-100">
                          <span>{item.quantity} x {item.productName}</span>
                          <span>${(item.total || 0).toFixed(2)}</span>
                        </div>
                      ))}
                    </div>

                    <div className="mb-4 pt-3 border-t border-gray-200 dark:border-gray-500 space-y-1.5 text-sm">
                      <div className="flex items-center justify-between text-gray-600 dark:text-gray-100">
                        <span>Subtotal</span>
                        <span>${(option.quote.subtotal || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between text-gray-600 dark:text-gray-100">
                        <span>Discount</span>
                        <span>-${(option.quote.discountTotal || option.quote.discount || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between text-gray-600 dark:text-gray-100">
                        <span>Tax</span>
                        <span>${(option.quote.taxTotal || option.quote.tax || 0).toFixed(2)}</span>
                      </div>
                      <div className="flex items-center justify-between text-gray-600 dark:text-gray-100">
                        <span>Margin</span>
                        <span>{formatGrossProfit(option.quote.margin)} ({formatMargin(option.quote.marginPercentage)})</span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-sm text-gray-600 dark:text-gray-100">
                          Total:
                        </span>
                        <span className="text-2xl font-bold ml-1 text-gray-900 dark:text-white">
                          ${(option.quote.total || 0).toFixed(2)}
                        </span>
                      </div>
                      <div className="text-sm text-gray-600 dark:text-gray-100">
                        {option.quote.items?.reduce((sum: number, item: any) => sum + (item.quantity || 1), 0) || 0} items
                      </div>
                    </div>
                  </div>
                ))}

                <button
                  onClick={handleSaveAIQuote}
                  disabled={!selectedOption}
                  className="w-full mt-4 px-6 py-4 bg-gradient-to-r from-green-600 to-green-700 text-white rounded-xl font-semibold hover:from-green-700 hover:to-green-800 transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  <Save className="w-5 h-5" />
                  Save Quote
                </button>
              </div>
            )}
          </div>
        )}

        {/* Manual Mode Content */}
        {activeQuotesTab === 'create' && mode === 'manual' && (
          <div className="space-y-6 animate-slide-up">
            {/* Hero Section */}
            <div className="text-center mb-8">
              <h1 className="text-4xl sm:text-5xl font-semibold tracking-tight text-gray-900 mb-3">
                Build your quote
              </h1>
              <p className="text-lg text-gray-600">
                Select products from your catalog and configure pricing
              </p>
            </div>

            {/* Customer Information Section */}
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-sm border border-gray-200/60 overflow-hidden">
              <button
                onClick={() => setShowCustomerInfo(!showCustomerInfo)}
                className="w-full flex items-center justify-between p-6 hover:bg-gray-50/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                    <User className="w-5 h-5 text-blue-600" />
                  </div>
                  <h2 className="text-xl font-semibold text-gray-900">Customer Information</h2>
                </div>
                {showCustomerInfo ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </button>

              {showCustomerInfo && (
                <div className="p-6 pt-0 border-t border-gray-100">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Search Customer From
                      </label>
                      <select
                        value={customerSource}
                        onChange={(e) => {
                          const nextSource = e.target.value as CustomerSource;
                          setCustomerSource(nextSource);
                          setCustomerErrors({});

                          if (nextSource !== 'salesforce') {
                            setSelectedSalesforceCustomerId('');
                          }
                        }}
                        className="w-full px-4 py-3 border border-gray-200 rounded-2xl text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30 transition-all bg-white"
                      >
                        <option value="manual">Manual Entry</option>
                        {hasSalesforceConnection && <option value="salesforce">Salesforce</option>}
                      </select>
                      <p className="text-xs text-gray-500 mt-2">
                        {hasSalesforceConnection
                          ? 'Use Manual Entry or pull an existing Account/Contact from Salesforce.'
                          : 'Salesforce will appear here when a Salesforce integration is connected.'}
                      </p>
                    </div>

                    {customerSource === 'salesforce' && hasSalesforceConnection && (
                      <div>
                        <div className="flex items-center justify-between mb-2">
                          <label className="block text-sm font-semibold text-gray-700">
                            Select Salesforce Customer
                          </label>
                          <button
                            type="button"
                            onClick={async () => {
                              await loadSalesforceCustomers(true);
                            }}
                            className="text-xs font-semibold text-blue-600 hover:text-blue-700 disabled:opacity-50"
                            disabled={isLoadingSalesforceCustomers}
                          >
                            {isLoadingSalesforceCustomers ? 'Loading...' : 'Refresh'}
                          </button>
                        </div>
                        <select
                          value={selectedSalesforceCustomerId}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            setSelectedSalesforceCustomerId(selectedId);

                            setCustomerErrors((prev) => ({
                              ...prev,
                              salesforce: undefined,
                              customerName: undefined,
                              customerEmail: undefined,
                            }));

                            const selectedCustomer = salesforceCustomers.find((customer) => customer.id === selectedId);

                            if (!selectedCustomer) {
                              setCustomerName('');
                              setCustomerEmail('');
                              return;
                            }

                            setCustomerName(selectedCustomer.name || '');
                            setCustomerEmail(selectedCustomer.email || '');
                          }}
                          className={`w-full px-4 py-3 border rounded-2xl text-[15px] focus:outline-none focus:ring-2 transition-all bg-white ${
                            customerErrors.salesforce
                              ? 'border-red-300 focus:ring-red-500/20 focus:border-red-500/30'
                              : 'border-gray-200 focus:ring-blue-500/20 focus:border-blue-500/30'
                          }`}
                        >
                          <option value="">Select from Salesforce</option>
                          {salesforceCustomers.map((customer) => (
                            <option key={customer.id} value={customer.id}>
                              {customer.name}{customer.company ? ` - ${customer.company}` : ''}{customer.type === 'account' ? ' (Account)' : ' (Contact)'}
                            </option>
                          ))}
                        </select>
                        {customerErrors.salesforce ? (
                          <p className="text-xs text-red-600 mt-2">{customerErrors.salesforce}</p>
                        ) : salesforceCustomersError ? (
                          <p className="text-xs text-red-600 mt-2">{salesforceCustomersError}</p>
                        ) : (
                          <p className="text-xs text-gray-500 mt-2">
                            Choose an Account or Contact from Salesforce to prefill customer details.
                          </p>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Customer Name *
                      </label>
                      <input
                        type="text"
                        value={customerName}
                        readOnly={!!privatePilot}
                        onChange={(e) => {
                          setCustomerName(e.target.value);
                          setCustomerErrors((prev) => ({
                            ...prev,
                            customerName: undefined,
                          }));
                        }}
                        onBlur={() => {
                          const cleanName = normalizeName(customerName);

                          if (!cleanName) {
                            setCustomerErrors((prev) => ({
                              ...prev,
                              customerName: 'Customer name is required.',
                            }));
                          } else if (cleanName.length < 2) {
                            setCustomerErrors((prev) => ({
                              ...prev,
                              customerName: 'Customer name must be at least 2 characters.',
                            }));
                          }
                        }}
                        placeholder="Enter customer name"
                        className={`w-full px-4 py-3 border rounded-2xl text-[15px] focus:outline-none focus:ring-2 transition-all ${
                          customerErrors.customerName
                            ? 'border-red-300 focus:ring-red-500/20 focus:border-red-500/30'
                            : 'border-gray-200 focus:ring-blue-500/20 focus:border-blue-500/30'
                        }`}
                        required
                      />
                      {customerErrors.customerName && (
                        <p className="text-xs text-red-600 mt-2">{customerErrors.customerName}</p>
                      )}
                    </div>

                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Customer Email *
                      </label>
                      <input
                        type="email"
                        value={customerEmail}
                        onChange={(e) => {
                          setCustomerEmail(e.target.value);
                          setCustomerErrors((prev) => ({
                            ...prev,
                            customerEmail: undefined,
                          }));
                        }}
                        onBlur={() => {
                          const cleanEmail = normalizeEmail(customerEmail);

                          if (!cleanEmail) {
                            setCustomerErrors((prev) => ({
                              ...prev,
                              customerEmail: 'Customer email is required.',
                            }));
                          } else if (!isValidEmail(cleanEmail)) {
                            setCustomerErrors((prev) => ({
                              ...prev,
                              customerEmail: 'Enter a valid email address.',
                            }));
                          }
                        }}
                        placeholder="customer@email.com"
                        className={`w-full px-4 py-3 border rounded-2xl text-[15px] focus:outline-none focus:ring-2 transition-all ${
                          customerErrors.customerEmail
                            ? 'border-red-300 focus:ring-red-500/20 focus:border-red-500/30'
                            : 'border-gray-200 focus:ring-blue-500/20 focus:border-blue-500/30'
                        }`}
                        required
                      />
                      {customerErrors.customerEmail && (
                        <p className="text-xs text-red-600 mt-2">{customerErrors.customerEmail}</p>
                      )}
                    </div>
                    {shouldShowCustomerTier && (
  <div>
    <label className="block text-sm font-semibold text-gray-700 mb-2">
      Customer Tier
    </label>

    <select
  value={customerTier ?? ''}
  onChange={(e) => setCustomerTier(toQuoteCustomerTier(e.target.value))}
  disabled={isLoadingCustomerTiers}
  className="w-full px-4 py-3 border border-gray-200 rounded-2xl text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30 transition-all bg-white disabled:bg-gray-50 disabled:text-gray-400"
>
  {isLoadingCustomerTiers ? (
    <option value="">Loading customer tiers...</option>
  ) : (
    <>
      <option value="">No customer tier</option>

      {customerTiers.map((tier) => (
        <option key={tier.id} value={tier.name}>
          {tier.name}
          {tier.discountPercent ? ` - ${tier.discountPercent}%` : ''}
        </option>
      ))}
    </>
  )}
</select>

    {customerTiersError ? (
      <p className="text-xs text-red-600 mt-2">{customerTiersError}</p>
    ) : (
      <p className="text-xs text-gray-500 mt-2">
        Tier affects pricing rules and discounts
      </p>
    )}
  </div>
)}
                    <div>
                      <label className="block text-sm font-semibold text-gray-700 mb-2">
                        Notes (Optional)
                      </label>
                      <textarea
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="Add any notes..."
                        rows={1}
                        className="w-full px-4 py-3 border border-gray-200 rounded-2xl text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30 transition-all resize-none"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Product Selection Section */}
            <div className="bg-white/80 backdrop-blur-xl rounded-3xl shadow-sm border border-gray-200/60 overflow-hidden">
              <button
                onClick={() => setShowProductSelection(!showProductSelection)}
                className="w-full flex items-center justify-between p-6 hover:bg-gray-50/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center">
                    <Package className="w-5 h-5 text-blue-600" />
                  </div>
                  <div>
                    <h2 className="text-xl font-semibold text-gray-900">
                      Products
                    </h2>
                    {quoteItems.length > 0 && (
                      <p className="text-sm text-gray-500">{quoteItems.length} items selected</p>
                    )}
                  </div>
                </div>
                {showProductSelection ? (
                  <ChevronUp className="w-5 h-5 text-gray-400" />
                ) : (
                  <ChevronDown className="w-5 h-5 text-gray-400" />
                )}
              </button>

              {showProductSelection && (
                <div className="p-6 pt-0 border-t border-gray-100">
                  {quoteItems.length === 0 ? (
                    <div className="text-center py-16 border-2 border-dashed border-gray-200 rounded-2xl bg-gray-50/30">
                      <div className="w-20 h-20 rounded-full bg-blue-100 flex items-center justify-center mx-auto mb-4">
                        <ShoppingCart className="w-10 h-10 text-blue-600" />
                      </div>
                      <p className="text-gray-900 font-semibold mb-2 text-lg">No products selected</p>
                      <p className="text-sm text-gray-500 mb-6">
                        Browse your catalog and add products to this quote
                      </p>
                      <button
                        onClick={() => setShowProductPicker(true)}
                        className="px-8 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-2xl text-[15px] font-semibold hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg hover:shadow-xl"
                      >
                        Select Products
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-3 mb-4">
                        {quoteItems.map((item) => (
                          <div key={item.id} className="flex items-center justify-between p-5 bg-white border border-gray-200 rounded-2xl hover:border-gray-300 transition-colors">
                            <div className="flex-1">
                              <h3 className="font-semibold text-gray-900 text-[15px]">{item.productName}</h3>
                              <p className="text-xs text-gray-500 mt-1">SKU: {item.productSku}</p>
                            </div>
                            <div className="text-right">
                              <div className="text-xs text-gray-600">
                                {item.quantity} × ${(item.unitPrice || 0).toFixed(2)}
                              </div>
                              {item.discount > 0 && (
                                <div className="text-xs text-green-600 font-medium">
                                  -${(item.discount || 0).toFixed(2)}
                                </div>
                              )}
                              <div className="text-lg font-semibold text-gray-900 mt-1">
                                ${(item.total || 0).toFixed(2)}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Summary with applied business rules */}
                      {aiBusinessRules && aiBusinessRules.updatedQuote && (
                        <div className="mt-6 pt-6 border-t border-gray-200 space-y-3 bg-gray-50/50 -mx-6 px-6 py-4 rounded-b-2xl">
                          <div className="flex items-center justify-between text-gray-700 text-[15px]">
                            <span className="font-medium">Subtotal</span>
                            <span className="font-semibold">${(aiBusinessRules.updatedQuote.subtotal || 0).toFixed(2)}</span>
                          </div>
                          {aiBusinessRules.updatedQuote.discountTotal !== 0 && (
                            <div className="flex items-center justify-between text-green-600 text-[15px]">
                              <span className="font-medium">Total Adjustment</span>
                              <span className="font-semibold">{aiBusinessRules.updatedQuote.discountTotal > 0 ? '+' : '-'}${Math.abs(aiBusinessRules.updatedQuote.discountTotal).toFixed(2)}</span>
                            </div>
                          )}
                          <div className="flex items-center justify-between text-2xl font-bold text-gray-900 pt-3 border-t border-gray-200">
                            <span>Total</span>
                            <span>${(aiBusinessRules.updatedQuote.total || 0).toFixed(2)}</span>
                          </div>
                          {/* Show applied rules */}
                          {aiBusinessRules.appliedRules && aiBusinessRules.appliedRules.length > 0 && (
                            <div className="mt-2 text-sm text-blue-700">
                              <b>Applied Business Rules:</b>
                              <ul className="list-disc ml-6">
                                {aiBusinessRules.appliedRules.map((rule: any, idx: number) => (
                                  <li key={rule.id || idx}>{rule.name} {rule.reason ? `- ${rule.reason}` : ''}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        onClick={() => setShowProductPicker(true)}
                        className="mt-4 w-full px-4 py-3 border-2 border-blue-600 text-blue-600 rounded-2xl text-[15px] font-semibold hover:bg-blue-50 transition-colors"
                      >
                        Edit Products
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Save Button */}
            {quoteItems.length > 0 && (
              <div className="flex gap-4 pt-4">
                <button
                  onClick={handleSaveManualQuote}
                  disabled={quoteItems.length === 0 || isSaving || !profileReady}
                  className="flex-1 px-8 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-2xl text-[17px] font-semibold hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                  {isSaving ? 'Saving...' : 'Save Quote'}
                </button>
              </div>
            )}
          </div>
        )}

        {/* Product Picker Modal */}
        {showProductPicker && (
          <LineItemBuilder
            initialItems={quoteItems}
            customerTier={customerTier}
            onComplete={handleProductsComplete}
            onCancel={() => setShowProductPicker(false)}
          />
        )}
      </div>
    </div>
  );
}
