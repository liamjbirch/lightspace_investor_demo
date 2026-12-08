// Gmail API Service for fetching and managing emails

export interface QuoteDetectionResult {
  isQuote: boolean;
  matchedKeywords: string[];
  detectionMethod: 'strong' | 'custom' | 'medium' | 'price' | 'question' | 'inquiry' | 'none';
  reason: string;
}

export interface GmailMessage {
  id: string;
  threadId: string;
  from: string;
  to: string;
  subject: string;
  snippet: string;
  body: string;
  date: Date;
  labelIds: string[];
  hasAttachments: boolean;
  attachments?: Array<{
    id: string;
    messageId: string;
    filename: string;
    mimeType: string;
    size: number;
    attachmentId: string;
  }>;
  isUnread: boolean;
  needsReply?: boolean;
  quoteDetection?: QuoteDetectionResult;
}

export interface GmailThread {
  id: string;
  messages: GmailMessage[];
  subject: string;
  participants: string[];
  lastMessageDate: Date;
  messageCount: number;
  hasUnread: boolean;
}

export interface FetchMessagesOptions {
  maxResults?: number;
  pageToken?: string;
  startDate?: Date;
  endDate?: Date;
  query?: string;
}

export interface FetchMessagesResult {
  messages: GmailMessage[];
  nextPageToken?: string;
  hasMore: boolean;
}

class GmailService {
  private readonly GMAIL_API_BASE = 'https://www.googleapis.com/gmail/v1/users/me';
  private tokenRefreshPromises: Map<string, Promise<string | null>> = new Map();

  // Get access token for a connected account with automatic refresh
  private async getAccessToken(email: string): Promise<string | null> {
    const token = localStorage.getItem(`gmail_token_${email}`);
    const expiry = localStorage.getItem(`gmail_token_expiry_${email}`);

    if (!token || !expiry) {
      console.warn('❌ No Gmail token found for', email);
      return null;
    }

    const expiryTime = parseInt(expiry);
    const now = Date.now();

    // Refresh token if it expires in less than 5 minutes (proactive refresh)
    const fiveMinutes = 5 * 60 * 1000;
    if (now + fiveMinutes > expiryTime) {
      console.log('🔄 Token expiring soon, attempting refresh for', email);
      return await this.refreshAccessToken(email);
    }

    return token;
  }

  // Refresh access token using stored credentials
  private async refreshAccessToken(email: string): Promise<string | null> {
    // Prevent multiple simultaneous refresh requests
    if (this.tokenRefreshPromises.has(email)) {
      console.log('⏳ Token refresh already in progress, waiting...');
      return this.tokenRefreshPromises.get(email)!;
    }

    const refreshPromise = (async () => {
      try {
        console.log('🔄 Refreshing token for', email);

        // Check if we have a refresh token stored
        const refreshToken = localStorage.getItem(`gmail_refresh_token_${email}`);
        if (!refreshToken) {
          console.warn('⚠️ No refresh token available. User needs to reconnect.');
          // Dispatch event to notify UI that reconnection is needed
          window.dispatchEvent(new CustomEvent('gmail-token-expired', { detail: { email } }));
          return null;
        }

        // Get OAuth client ID from environment
        const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID;
        const clientSecret = import.meta.env.VITE_GOOGLE_CLIENT_SECRET;

        if (!clientId) {
          console.error('❌ Google Client ID not configured');
          return null;
        }

        // Request new access token using refresh token
        const response = await fetch('https://oauth2.googleapis.com/token', {
          method: 'POST',
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
          body: new URLSearchParams({
            client_id: clientId,
            client_secret: clientSecret || '',
            refresh_token: refreshToken,
            grant_type: 'refresh_token'
          })
        });

        if (!response.ok) {
          const error = await response.text();
          console.error('❌ Token refresh failed:', response.status, error);

          // If refresh token is invalid, notify user to reconnect
          if (response.status === 400 || response.status === 401) {
            localStorage.removeItem(`gmail_refresh_token_${email}`);
            window.dispatchEvent(new CustomEvent('gmail-token-expired', { detail: { email } }));
          }
          return null;
        }

        const data = await response.json();

        // Store new access token
        localStorage.setItem(`gmail_token_${email}`, data.access_token);
        const expiryTime = Date.now() + (data.expires_in || 3600) * 1000;
        localStorage.setItem(`gmail_token_expiry_${email}`, expiryTime.toString());

        // If a new refresh token is provided, update it
        if (data.refresh_token) {
          localStorage.setItem(`gmail_refresh_token_${email}`, data.refresh_token);
        }

        console.log('✅ Token refreshed successfully for', email);
        return data.access_token;

      } catch (error) {
        console.error('❌ Error refreshing token:', error);
        return null;
      } finally {
        // Clean up the promise
        this.tokenRefreshPromises.delete(email);
      }
    })();

    this.tokenRefreshPromises.set(email, refreshPromise);
    return refreshPromise;
  }

  // Build Gmail search query from date range
  private buildDateQuery(startDate?: Date, endDate?: Date, additionalQuery?: string): string {
    const queries: string[] = [];

    if (startDate) {
      const afterDate = this.formatGmailDate(startDate);
      queries.push(`after:${afterDate}`);
    }

    if (endDate) {
      const beforeDate = this.formatGmailDate(endDate);
      queries.push(`before:${beforeDate}`);
    }

    if (additionalQuery) {
      queries.push(additionalQuery);
    }

    return queries.join(' ');
  }

  // Format date for Gmail query (YYYY/MM/DD)
  private formatGmailDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}/${month}/${day}`;
  }

  // Fetch messages from Gmail with pagination support
  async fetchMessagesWithPagination(email: string, options: FetchMessagesOptions = {}): Promise<FetchMessagesResult> {
    const { maxResults = 50, pageToken, startDate, endDate, query } = options;
    console.log(`📬 Fetching Gmail messages for: ${email}`, options);

    const token = await this.getAccessToken(email);
    if (!token) {
      console.error('❌ No valid Gmail token found');
      throw new Error('No valid Gmail token found. Please reconnect your account.');
    }

    console.log('✅ Token found, fetching message list...');

    try {
      // Build query parameters
      const params = new URLSearchParams({ maxResults: maxResults.toString() });

      if (pageToken) {
        params.append('pageToken', pageToken);
      }

      const dateQuery = this.buildDateQuery(startDate, endDate, query);
      if (dateQuery) {
        params.append('q', dateQuery);
        console.log('🔍 Using query:', dateQuery);
      }

      // Get message list
      const listResponse = await fetch(
        `${this.GMAIL_API_BASE}/messages?${params.toString()}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      console.log('📨 Gmail API response status:', listResponse.status);

      if (!listResponse.ok) {
        const errorText = await listResponse.text();
        console.error('❌ Gmail API error:', errorText);
        throw new Error(`Failed to fetch messages: ${listResponse.status} - ${errorText}`);
      }

      const listData = await listResponse.json();
      const messages: GmailMessage[] = [];

      console.log(`📋 Found ${listData.messages?.length || 0} messages`);

      // Fetch details for each message
      if (listData.messages && listData.messages.length > 0) {
        console.log('🔄 Fetching details for each message...');
        const messagePromises = listData.messages.map(async (msg: { id: string }) => {
          return this.fetchMessageDetails(email, msg.id);
        });

        const messageDetails = await Promise.all(messagePromises);
        messages.push(...messageDetails.filter(m => m !== null) as GmailMessage[]);
        console.log(`✅ Successfully fetched ${messages.length} messages`);
      }

      return {
        messages,
        nextPageToken: listData.nextPageToken,
        hasMore: !!listData.nextPageToken,
      };
    } catch (error) {
      console.error('Error fetching Gmail messages:', error);
      throw error;
    }
  }

  // Fetch messages from Gmail (legacy method for backward compatibility)
  async fetchMessages(email: string, maxResults: number = 100): Promise<GmailMessage[]> {
    console.log(`📬 Fetching Gmail messages for: ${email}`);

    const token = await this.getAccessToken(email);
    if (!token) {
      console.error('❌ No valid Gmail token found');
      throw new Error('No valid Gmail token found. Please reconnect your account.');
    }

    console.log('✅ Token found, fetching message list...');

    try {
      // Get message list - NO QUERY RESTRICTIONS to get ALL emails (read, unread, all folders)
      const listResponse = await fetch(
        `${this.GMAIL_API_BASE}/messages?maxResults=${maxResults}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      console.log('📨 Gmail API response status:', listResponse.status);

      if (!listResponse.ok) {
        const errorText = await listResponse.text();
        console.error('❌ Gmail API error:', errorText);
        throw new Error(`Failed to fetch messages: ${listResponse.status} - ${errorText}`);
      }

      const listData = await listResponse.json();
      const messages: GmailMessage[] = [];

      console.log(`📋 Found ${listData.messages?.length || 0} messages`);

      // Fetch details for each message
      if (listData.messages && listData.messages.length > 0) {
        console.log('🔄 Fetching details for each message...');
        const messagePromises = listData.messages.map(async (msg: { id: string }) => {
          return this.fetchMessageDetails(email, msg.id);
        });

        const messageDetails = await Promise.all(messagePromises);
        messages.push(...messageDetails.filter(m => m !== null) as GmailMessage[]);
        console.log(`✅ Successfully fetched ${messages.length} messages`);
      }

      // Store in localStorage for offline access
      localStorage.setItem(`gmail_messages_${email}`, JSON.stringify(messages));
      console.log('💾 Messages cached to localStorage');

      return messages;
    } catch (error) {
      console.error('Error fetching Gmail messages:', error);

      // Try to return cached messages
      const cached = localStorage.getItem(`gmail_messages_${email}`);
      if (cached) {
        return JSON.parse(cached);
      }

      throw error;
    }
  }

  // Fetch details for a single message
  private async fetchMessageDetails(email: string, messageId: string): Promise<GmailMessage | null> {
    const token = await this.getAccessToken(email);
    if (!token) return null;

    try {
      const response = await fetch(
        `${this.GMAIL_API_BASE}/messages/${messageId}?format=full`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!response.ok) return null;

      const data = await response.json();

      // Parse message headers
      const headers = data.payload.headers;
      const getHeader = (name: string) => {
        const header = headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase());
        return header ? header.value : '';
      };

      // Extract body - prefer HTML to show images, fallback to plain text
      let body = '';
      let htmlBody = '';

      if (data.payload.body.data) {
        body = this.decodeBase64(data.payload.body.data);
      } else if (data.payload.parts) {
        // Multi-part message - check for both HTML and plain text
        for (const part of data.payload.parts) {
          if (part.mimeType === 'text/html' && part.body.data) {
            htmlBody = this.decodeBase64(part.body.data);
          }
          if (part.mimeType === 'text/plain' && part.body.data) {
            body = this.decodeBase64(part.body.data);
          }
        }

        // Recursively check nested parts (for complex multipart messages)
        const extractFromNestedParts = (parts: any[]) => {
          for (const part of parts) {
            if (part.mimeType === 'text/html' && part.body.data && !htmlBody) {
              htmlBody = this.decodeBase64(part.body.data);
            }
            if (part.mimeType === 'text/plain' && part.body.data && !body) {
              body = this.decodeBase64(part.body.data);
            }
            if (part.parts) {
              extractFromNestedParts(part.parts);
            }
          }
        };
        extractFromNestedParts(data.payload.parts);

        // Prefer HTML content to preserve images and formatting
        if (htmlBody) {
          body = htmlBody;
        }
      }

      // Extract attachments
      const hasAttachments = data.payload.parts?.some((p: any) => p.filename && p.filename.length > 0) || false;
      let attachments: any[] = [];

      if (hasAttachments && data.payload.parts) {
        attachments = this.extractAttachments(data.id, data.payload.parts);
      }

      const message: GmailMessage = {
        id: data.id,
        threadId: data.threadId,
        from: getHeader('From'),
        to: getHeader('To'),
        subject: getHeader('Subject'),
        snippet: data.snippet || '',
        body: body || data.snippet || '',
        date: new Date(parseInt(data.internalDate)),
        labelIds: data.labelIds || [],
        hasAttachments,
        attachments: attachments.length > 0 ? attachments : undefined,
        isUnread: data.labelIds?.includes('UNREAD') || false,
      };

      // Run quote detection and attach results to message
      message.quoteDetection = this.detectQuoteRequest(message);

      return message;
    } catch (error) {
      console.error(`Error fetching message ${messageId}:`, error);
      return null;
    }
  }

  // Extract attachments from message parts
  private extractAttachments(messageId: string, parts: any[]): any[] {
    const attachments: any[] = [];

    const processParts = (parts: any[]) => {
      for (const part of parts) {
        if (part.filename && part.filename.length > 0 && part.body.attachmentId) {
          attachments.push({
            id: `${messageId}_${part.body.attachmentId}`,
            messageId: messageId,
            filename: part.filename,
            mimeType: part.mimeType || 'application/octet-stream',
            size: part.body.size || 0,
            attachmentId: part.body.attachmentId,
          });
        }

        // Recursively process nested parts
        if (part.parts && part.parts.length > 0) {
          processParts(part.parts);
        }
      }
    };

    processParts(parts);
    return attachments;
  }

  // Decode base64url encoded strings
  private decodeBase64(str: string): string {
    try {
      // Replace URL-safe characters
      str = str.replace(/-/g, '+').replace(/_/g, '/');

      // Decode base64 using modern approach
      const binaryString = atob(str);
      const bytes = new Uint8Array(binaryString.length);

      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      const decoder = new TextDecoder('utf-8');
      return decoder.decode(bytes);
    } catch (error) {
      console.error('Error decoding base64:', error);
      return '';
    }
  }

  // Encode message to base64url format using modern TextEncoder
  private encodeBase64(message: string): string {
    try {
      const encoder = new TextEncoder();
      const uint8Array = encoder.encode(message);
      const binaryString = Array.from(uint8Array, byte =>
        String.fromCharCode(byte)
      ).join('');

      return btoa(binaryString)
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
    } catch (error) {
      console.error('Error encoding base64:', error);
      throw error;
    }
  }


  // Get cached messages (for offline use)
  getCachedMessages(email: string): GmailMessage[] {
    const cached = localStorage.getItem(`gmail_messages_${email}`);
    if (!cached) return [];
    try {
      const messages = JSON.parse(cached);
      // Convert date strings back to Date objects
      return messages.map((m: any) => ({
        ...m,
        date: new Date(m.date),
      }));
    } catch {
      return [];
    }
  }

  // Check if account has valid token
  async isAccountConnected(email: string): Promise<boolean> {
    return (await this.getAccessToken(email)) !== null;
  }

  // Get all connected accounts
  async getConnectedAccounts(): Promise<string[]> {
    const accounts: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key?.startsWith('gmail_token_') && !key.endsWith('_expiry') && !key.endsWith('_refresh_token')) {
        const email = key.replace('gmail_token_', '');
        if (await this.isAccountConnected(email)) {
          accounts.push(email);
        }
      }
    }
    return accounts;
  }

  // Search messages
  searchMessages(messages: GmailMessage[], query: string): GmailMessage[] {
    const q = query.toLowerCase();
    return messages.filter(
      m =>
        m.subject.toLowerCase().includes(q) ||
        m.body.toLowerCase().includes(q) ||
        m.from.toLowerCase().includes(q) ||
        m.snippet.toLowerCase().includes(q)
    );
  }

  // Filter messages by label
  filterByLabel(messages: GmailMessage[], label: string): GmailMessage[] {
    return messages.filter(m => m.labelIds.includes(label));
  }

  // Get unread messages only
  getUnreadMessages(messages: GmailMessage[]): GmailMessage[] {
    return messages.filter(m => m.isUnread);
  }

  // Detect if message is likely a quote request with improved logic
  // Get custom quote detection rules from localStorage
  getQuoteDetectionRules(): string[] {
    const stored = localStorage.getItem('quote_detection_rules');
    return stored ? JSON.parse(stored) : [];
  }

  // Save custom quote detection rules to localStorage
  saveQuoteDetectionRules(rules: string[]): void {
    localStorage.setItem('quote_detection_rules', JSON.stringify(rules));
  }

  // Detect quote request and return detailed information including matched keywords
  detectQuoteRequest(message: GmailMessage): QuoteDetectionResult {
    const subject = message.subject.toLowerCase();
    const body = message.body.toLowerCase();
    const snippet = message.snippet.toLowerCase();
    const fullText = `${subject} ${body} ${snippet}`;
    const from = message.from.toLowerCase();

    // SPAM & MARKETING FILTER - Reject if matches spam/marketing patterns
    const spamIndicators = [
      'unsubscribe',
      'opt out',
      'opt-out',
      'click here',
      'limited time offer',
      'act now',
      'free trial',
      'subscribe now',
      'newsletter',
      'promotional',
      'special offer',
      'discount code',
      'coupon',
      'deal of the day',
      'flash sale',
      'exclusive access',
      'marketing@',
      'noreply@',
      'no-reply@',
      'newsletter@',
      'notifications@',
      'automated',
      'auto-reply',
      'autoreply',
      'this is an automated',
      'do not reply',
      'you are receiving this',
      'manage your subscription',
      'view this email in your browser',
      'update your preferences',
      'privacy policy',
      'terms and conditions',
      'copyright ©',
      // Jira and project management notifications
      'jira.atlassian.com',
      '[jira]',
      'issue updated',
      'issue created',
      'issue commented',
      'assignee changed',
      'comment added',
      'status changed',
      'issue-notification@',
      'jira@',
      'atlassian.net',
      'view in jira',
      'jira notification',
    ];

    // Check if email is spam/marketing
    const matchedSpam = spamIndicators.find(indicator => fullText.includes(indicator) || from.includes(indicator));

    if (matchedSpam) {
      console.log(`📧 [SPAM FILTER] Rejected email: "${message.subject}" (matched spam/marketing pattern: ${matchedSpam})`);
      return {
        isQuote: false,
        matchedKeywords: [matchedSpam],
        detectionMethod: 'none',
        reason: 'Spam/marketing email'
      };
    }

    // Auto-reply detection - reject vacation/OOO responses
    const autoReplyPatterns = [
      'out of office',
      'out of the office',
      'away from the office',
      'on vacation',
      'automatic reply',
      'away message',
      'vacation responder',
      'i will be out',
      'i am out',
      'currently unavailable',
      'limited access to email',
    ];

    const matchedAutoReply = autoReplyPatterns.find(pattern => fullText.includes(pattern));
    if (matchedAutoReply) {
      console.log(`📧 [AUTO-REPLY FILTER] Rejected email: "${message.subject}" (auto-reply detected: ${matchedAutoReply})`);
      return {
        isQuote: false,
        matchedKeywords: [matchedAutoReply],
        detectionMethod: 'none',
        reason: 'Auto-reply/out of office'
      };
    }

    // High-priority keywords (strong indicators) - these are definitive quote requests
    const strongKeywords = [
      'rfq',
      'r.f.q',
      'request for quote',
      'request for quotation',
      'price quote',
      'pricing quote',
      'quote request',
      'quotation request',
      'need a quote',
      'get a quote',
      'send quote',
      'provide quote',
      'submit quote',
      'proposal request',
      'rfp',
      'request for proposal',
      'purchase order',
      'po request',
      'po number',
      'want to buy',
      'need to purchase',
      'looking to order',
      'interested in purchasing',
      'wish to purchase',
      'would like to buy',
      'seeking quotation',
      'require quotation',
    ];

    // Check for strong indicators first
    const matchedStrong = strongKeywords.filter(keyword => fullText.includes(keyword));
    if (matchedStrong.length > 0) {
      console.log(`📧 [STRONG MATCH] Quote detected: "${message.subject}" (matched: ${matchedStrong.join(', ')})`);
      return {
        isQuote: true,
        matchedKeywords: matchedStrong,
        detectionMethod: 'strong',
        reason: `Strong quote indicators: ${matchedStrong.join(', ')}`
      };
    }

    // Check custom rules from user
    const customRules = this.getQuoteDetectionRules();
    if (customRules.length > 0) {
      const matchedCustom = customRules.filter(rule => fullText.includes(rule.toLowerCase()));
      if (matchedCustom.length > 0) {
        console.log(`📧 [CUSTOM RULE] Quote detected: "${message.subject}" (matched: ${matchedCustom.join(', ')})`);
        return {
          isQuote: true,
          matchedKeywords: matchedCustom,
          detectionMethod: 'custom',
          reason: `Custom rules: ${matchedCustom.join(', ')}`
        };
      }
    }

    // Check for natural language instructions from localStorage
    const naturalLanguageInstructions = localStorage.getItem('quoteDetectionNaturalLanguage');
    if (naturalLanguageInstructions && naturalLanguageInstructions.trim()) {
      // This would be enhanced with AI detection in production
      console.log(`📧 [NATURAL LANGUAGE] Using instructions: ${naturalLanguageInstructions}`);
    }

    // Medium-priority keywords (need context) - these need additional signals
    const mediumKeywords = ['quote', 'quotation', 'proposal', 'estimate', 'pricing', 'price list', 'buy', 'purchase', 'order'];
    const contextKeywords = [
      'need', 'want', 'require', 'request', 'looking for', 'interested in',
      'can you', 'could you', 'would you', 'please provide', 'please send',
      'please give', 'how much', 'what would', 'inquiring about',
      'inquiry about', 'enquiry', 'asking for'
    ];

    // Check for medium keywords with context
    const matchedMedium = mediumKeywords.filter(keyword => fullText.includes(keyword));
    const matchedContext = contextKeywords.filter(keyword => fullText.includes(keyword));

    if (matchedMedium.length > 0 && matchedContext.length > 0) {
      const allMatched = [...matchedMedium, ...matchedContext];
      console.log(`📧 [MEDIUM MATCH] Quote detected: "${message.subject}" (keyword + context: ${allMatched.join(', ')})`);
      return {
        isQuote: true,
        matchedKeywords: allMatched,
        detectionMethod: 'medium',
        reason: `Keywords with context: ${allMatched.join(', ')}`
      };
    }

    // Price-related patterns with buying intent
    const priceKeywords = ['price', 'prices', 'cost', 'costs', 'how much', 'pricing', 'budget', 'rate', 'rates', 'fee', 'fees'];
    const buyingIntent = [
      'buy', 'purchase', 'order', 'need', 'want', 'require',
      'interested', 'looking to', 'planning to', 'considering',
      'thinking about', 'would like'
    ];

    const matchedPrice = priceKeywords.filter(keyword => fullText.includes(keyword));
    const matchedIntent = buyingIntent.filter(keyword => fullText.includes(keyword));

    if (matchedPrice.length > 0 && matchedIntent.length > 0) {
      const allMatched = [...matchedPrice, ...matchedIntent];
      console.log(`📧 [PRICE + INTENT] Quote detected: "${message.subject}" (price keyword + buying intent: ${allMatched.join(', ')})`);
      return {
        isQuote: true,
        matchedKeywords: allMatched,
        detectionMethod: 'price',
        reason: `Price keywords with buying intent: ${allMatched.join(', ')}`
      };
    }

    // Question patterns about pricing or availability
    const hasQuestionMark = fullText.includes('?');
    const businessQuestions = [
      'how much',
      'what is the price',
      'what is the cost',
      'what would it cost',
      'what is your rate',
      'what are your rates',
      'do you offer',
      'can you provide',
      'are you able to',
      'would you be able to',
      'what is your pricing',
      'what are your prices',
      'how much do you charge',
      'what do you charge',
      'availability',
      'are you available',
      'do you have',
      'can you supply',
    ];

    const matchedQuestions = businessQuestions.filter(q => fullText.includes(q));
    if (hasQuestionMark && matchedQuestions.length > 0) {
      console.log(`📧 [QUESTION PATTERN] Quote detected: "${message.subject}" (business question: ${matchedQuestions.join(', ')})`);
      return {
        isQuote: true,
        matchedKeywords: matchedQuestions,
        detectionMethod: 'question',
        reason: `Business questions: ${matchedQuestions.join(', ')}`
      };
    }

    // Product/service inquiry patterns
    const inquiryPatterns = [
      'information about',
      'details about',
      'more information on',
      'looking for information',
      'inquiry regarding',
      'enquiry regarding',
      'questions about',
    ];

    const productServiceKeywords = [
      'product', 'service', 'solution', 'offering', 'package',
      'system', 'software', 'hardware', 'equipment', 'item', 'model'
    ];

    const matchedInquiry = inquiryPatterns.filter(pattern => fullText.includes(pattern));
    const matchedProducts = productServiceKeywords.filter(keyword => fullText.includes(keyword));

    if (matchedInquiry.length > 0 && matchedProducts.length > 0) {
      const allMatched = [...matchedInquiry, ...matchedProducts];
      console.log(`📧 [INQUIRY PATTERN] Quote detected: "${message.subject}" (product/service inquiry: ${allMatched.join(', ')})`);
      return {
        isQuote: true,
        matchedKeywords: allMatched,
        detectionMethod: 'inquiry',
        reason: `Product/service inquiry: ${allMatched.join(', ')}`
      };
    }

    console.log(`📧 [NO MATCH] Not a quote: "${message.subject}"`);
    return {
      isQuote: false,
      matchedKeywords: [],
      detectionMethod: 'none',
      reason: 'No quote indicators found'
    };
  }

  // Backward compatibility wrapper - returns just boolean
  isQuoteRequest(message: GmailMessage): boolean {
    return this.detectQuoteRequest(message).isQuote;
  }

  // Get quote request messages
  getQuoteRequests(messages: GmailMessage[]): GmailMessage[] {
    return messages.filter(m => this.isQuoteRequest(m));
  }

  // Download attachment from Gmail
  async downloadAttachment(
    email: string,
    messageId: string,
    attachmentId: string,
    filename: string,
    mimeType: string
  ): Promise<void> {
    const token = await this.getAccessToken(email);
    if (!token) {
      throw new Error('No valid Gmail token found');
    }

    try {
      console.log(`📎 Downloading attachment: ${filename}`);

      const response = await fetch(
        `${this.GMAIL_API_BASE}/messages/${messageId}/attachments/${attachmentId}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );

      if (!response.ok) {
        throw new Error(`Failed to download attachment: ${response.status}`);
      }

      const data = await response.json();

      // Decode base64url to base64
      const base64 = data.data.replace(/-/g, '+').replace(/_/g, '/');

      // Convert base64 to binary
      const binaryString = atob(base64);
      const bytes = new Uint8Array(binaryString.length);
      for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
      }

      // Create blob and download
      const blob = new Blob([bytes], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      console.log(`✅ Downloaded: ${filename}`);
    } catch (error) {
      console.error('Error downloading attachment:', error);
      throw error;
    }
  }

  // Send email via Gmail API
  async sendEmail(
    email: string,
    to: string,
    subject: string,
    body: string,
    inReplyTo?: string,
    references?: string
  ): Promise<void> {
    console.log(`📤 Sending email from: ${email} to: ${to}`);

    const token = await this.getAccessToken(email);
    if (!token) {
      throw new Error('No valid Gmail token found. Please reconnect your account.');
    }

    try {
      // Create RFC 2822 formatted email
      const messageParts = [
        `From: ${email}`,
        `To: ${to}`,
        `Subject: ${subject}`,
        'MIME-Version: 1.0',
        'Content-Type: text/plain; charset=utf-8',
      ];

      // Add In-Reply-To and References for threading
      if (inReplyTo) {
        messageParts.push(`In-Reply-To: ${inReplyTo}`);
      }
      if (references) {
        messageParts.push(`References: ${references}`);
      }

      messageParts.push('');
      messageParts.push(body);

      const message = messageParts.join('\r\n');

      // Encode message in base64url format using modern TextEncoder
      const encodedMessage = this.encodeBase64(message);

      // Send via Gmail API
      const response = await fetch(`${this.GMAIL_API_BASE}/messages/send`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          raw: encodedMessage,
        }),
      });

      if (!response.ok) {
        const errorText = await response.text();
        console.error('❌ Gmail send API error:', errorText);
        throw new Error(`Failed to send email: ${response.status} - ${errorText}`);
      }

      const result = await response.json();
      console.log('✅ Email sent successfully:', result.id);
    } catch (error) {
      console.error('Error sending email:', error);
      throw error;
    }
  }

  // Send reply to a specific message
  async sendReply(
    email: string,
    originalMessage: GmailMessage,
    replyBody: string
  ): Promise<void> {
    const to = originalMessage.from;
    const subject = originalMessage.subject.startsWith('Re:')
      ? originalMessage.subject
      : `Re: ${originalMessage.subject}`;

    return this.sendEmail(
      email,
      to,
      subject,
      replyBody,
      originalMessage.id,
      originalMessage.id
    );
  }

  // Intelligent reply detection - determines if an email needs a reply
  needsReply(message: GmailMessage): boolean {
    const subject = message.subject.toLowerCase();
    const body = message.body.toLowerCase();
    const snippet = message.snippet.toLowerCase();
    const fullText = `${subject} ${body} ${snippet}`;
    const from = message.from.toLowerCase();

    // 1. FILTER OUT: No-reply addresses and automated systems
    const noReplyIndicators = [
      'noreply@',
      'no-reply@',
      'donotreply@',
      'do-not-reply@',
      'notifications@',
      'newsletter@',
      'marketing@',
      'automated@',
      'auto-reply@',
      'mailer-daemon@',
      'postmaster@',
    ];

    if (noReplyIndicators.some(indicator => from.includes(indicator))) {
      console.log(`📧 [NO REPLY NEEDED] No-reply address: "${message.subject}"`);
      return false;
    }

    // 2. FILTER OUT: Automated messages and notifications
    const automatedPatterns = [
      'unsubscribe',
      'this is an automated',
      'do not reply to this',
      'please do not reply',
      'automatic notification',
      'auto-generated',
      'system notification',
      'delivery status notification',
      'out of office',
      'away message',
      'vacation responder',
      'automatic reply',
      'automated response',
    ];

    if (automatedPatterns.some(pattern => fullText.includes(pattern))) {
      console.log(`📧 [NO REPLY NEEDED] Automated message: "${message.subject}"`);
      return false;
    }

    // 3. FILTER OUT: Marketing and newsletters
    const marketingPatterns = [
      'view this email in your browser',
      'manage your subscription',
      'update your preferences',
      'click here to unsubscribe',
      'you are receiving this because',
      'newsletter',
      'promotional',
      'special offer',
      'limited time',
      'exclusive deal',
    ];

    if (marketingPatterns.some(pattern => fullText.includes(pattern))) {
      console.log(`📧 [NO REPLY NEEDED] Marketing/newsletter: "${message.subject}"`);
      return false;
    }

    // 4. FILTER OUT: Confirmations that don't need replies
    const confirmationOnlyPatterns = [
      'thank you for your order',
      'order confirmation',
      'payment received',
      'receipt for your',
      'subscription confirmed',
      'successfully registered',
      'password reset',
      'verify your email',
      'confirmation code',
    ];

    // Only filter if it's JUST a confirmation with no questions
    const hasQuestion = fullText.includes('?');
    if (!hasQuestion && confirmationOnlyPatterns.some(pattern => fullText.includes(pattern))) {
      console.log(`📧 [NO REPLY NEEDED] Confirmation only: "${message.subject}"`);
      return false;
    }

    // 5. CHECK CUSTOM INSTRUCTIONS: User-defined patterns
    const customInstructions = localStorage.getItem('replyDetectionInstructions');
    if (customInstructions && customInstructions.trim()) {
      const instructionText = customInstructions.toLowerCase();

      // Extract meaningful keywords from each line of instructions
      const instructionLines = instructionText.split('\n')
        .filter(line => line.trim().length > 0)
        .map(line => line.trim().toLowerCase());

      // Check if email matches any custom instruction patterns
      for (const line of instructionLines) {
        // Remove bullet points and extract meaningful words (length > 3 to avoid noise)
        const keywords = line
          .replace(/[•\-\*]/g, '')
          .split(/\s+/)
          .filter(word => word.length > 3 && !['with', 'from', 'about', 'should', 'always', 'need', 'needs', 'reply', 'replies', 'response', 'email', 'emails', 'marked'].includes(word));

        // Check if any keywords appear in the email
        const matchesKeywords = keywords.some(keyword =>
          fullText.includes(keyword) || from.includes(keyword)
        );

        if (matchesKeywords && keywords.length > 0) {
          console.log(`📧 [REPLY NEEDED] Custom instruction match: "${message.subject}" - matched "${keywords.join(', ')}"`);
          return true;
        }
      }
    }

    // 6. REQUIRES REPLY: Direct questions
    const questionIndicators = [
      'can you',
      'could you',
      'would you',
      'will you',
      'are you able',
      'do you have',
      'when can',
      'what is your',
      'how much',
      'how many',
      'please advise',
      'please confirm',
      'please let me know',
      'need to know',
      'wondering if',
      'would like to know',
      'quick question',
      'question about',
      'question regarding',
    ];

    if (hasQuestion && questionIndicators.some(indicator => fullText.includes(indicator))) {
      console.log(`📧 [REPLY NEEDED] Direct question: "${message.subject}"`);
      return true;
    }

    // 7. REQUIRES REPLY: Action requests
    const actionRequests = [
      'please send',
      'please provide',
      'please share',
      'need you to',
      'can you send',
      'could you send',
      'send me',
      'forward me',
      'get back to me',
      'let me know',
      'waiting for',
      'need clarification',
      'need confirmation',
      'need approval',
      'awaiting your',
      'pending your',
    ];

    if (actionRequests.some(request => fullText.includes(request))) {
      console.log(`📧 [REPLY NEEDED] Action requested: "${message.subject}"`);
      return true;
    }

    // 8. REQUIRES REPLY: Business inquiries and quote requests
    const businessInquiries = [
      'inquiry',
      'enquiry',
      'interested in',
      'would like to discuss',
      'looking for',
      'seeking',
      'need a quote',
      'request for quote',
      'rfq',
      'proposal',
      'quotation',
      'pricing information',
      'availability',
      'partnership',
      'collaboration',
      'meeting request',
      'schedule a call',
    ];

    if (businessInquiries.some(inquiry => fullText.includes(inquiry))) {
      console.log(`📧 [REPLY NEEDED] Business inquiry: "${message.subject}"`);
      return true;
    }

    // 9. REQUIRES REPLY: Urgent or time-sensitive
    const urgentIndicators = [
      'urgent',
      'asap',
      'as soon as possible',
      'time sensitive',
      'deadline',
      'by end of day',
      'eod',
      'immediate',
      'priority',
      'important',
    ];

    if (urgentIndicators.some(indicator => fullText.includes(indicator))) {
      console.log(`📧 [REPLY NEEDED] Urgent/time-sensitive: "${message.subject}"`);
      return true;
    }

    // 10. REQUIRES REPLY: Follow-ups and reminders
    const followUpPatterns = [
      'following up',
      'follow up',
      'just checking',
      'checking in',
      'any update',
      'status update',
      'reminder',
      'haven\'t heard',
      'did you receive',
      'circling back',
    ];

    if (followUpPatterns.some(pattern => fullText.includes(pattern))) {
      console.log(`📧 [REPLY NEEDED] Follow-up: "${message.subject}"`);
      return true;
    }

    // 11. REQUIRES REPLY: Customer issues and complaints
    const issuePatterns = [
      'problem',
      'issue',
      'not working',
      'doesn\'t work',
      'error',
      'failed',
      'disappointed',
      'unhappy',
      'complaint',
      'concern',
      'worried',
    ];

    if (issuePatterns.some(pattern => fullText.includes(pattern))) {
      console.log(`📧 [REPLY NEEDED] Issue/complaint: "${message.subject}"`);
      return true;
    }

    // 12. DEFAULT: Personal emails from real people (not automated)
    // If it's from a real person and not automated, it likely needs a reply
    const seemsPersonal = !from.includes('automated') &&
                          !fullText.includes('©') &&
                          !fullText.includes('copyright') &&
                          hasQuestion;

    if (seemsPersonal) {
      console.log(`📧 [REPLY NEEDED] Personal email: "${message.subject}"`);
      return true;
    }

    console.log(`📧 [NO REPLY NEEDED] Default: "${message.subject}"`);
    return false;
  }
}

export const gmailService = new GmailService();
