// Voice Navigation Service - Natural language commands for navigation

export interface VoiceNavigationCommand {
  intent: 'navigate' | 'action' | 'query' | 'help' | 'reply_to_email' | 'search_quote' | 'create_quote_for' |
          'approve_quote' | 'reject_quote' | 'send_quote' | 'create_quote_from_email' |
          'save_draft' | 'select_option' | 'refresh' | 'filter' | 'close_modal' |
          'open_email_from' | 'show_email_from' | 'filter_emails_by' | 'search_email' |
          'compose_email' | 'generate_quote_from_email' | 'show_unread' | 'show_quotes_emails' |
          'show_reply_needed' | 'next_email' | 'previous_email' | 'mark_read' | 'mark_unread' |
          'connect_email' | 'add_account' | 'connect_gmail' | 'connect_outlook' | 'draft_reply_to' |
          'send_reply' | 'send_email' | 'rewrite_professional' | 'make_professional' |
          'rewrite_shorter' | 'make_shorter' | 'rewrite_friendlier' | 'make_friendlier' |
          'rewrite_detailed' | 'add_details' | 'rewrite_custom' | 'cancel_reply' | 'close_reply';
  target?: string; // route to navigate to
  action?: string; // action to perform
  entity?: string; // extracted entity (person name, company name, etc.)
  params?: Record<string, any>; // additional parameters
  confidence: number;
  transcript: string;
  requiresConfirmation?: boolean;
  contextRequired?: string; // which page/context is required for this command
}

export interface NavigationRoute {
  path: string;
  keywords: string[];
  aliases: string[];
  description: string;
}

const navigationRoutes: NavigationRoute[] = [
  {
    path: '/dashboard',
    keywords: ['dashboard', 'home', 'overview', 'command center', 'main'],
    aliases: ['go home', 'show dashboard', 'take me home', 'main screen'],
    description: 'Your command center with all quotes and analytics'
  },
  {
    path: '/new',
    keywords: ['new quote', 'create quote', 'quote', 'new', 'create'],
    aliases: ['make a quote', 'start quoting', 'new quotation', 'create new quote'],
    description: 'Create a new quote with AI assistance'
  },
  {
    path: '/email',
    keywords: ['email', 'inbox', 'mail', 'messages', 'correspondence'],
    aliases: ['show emails', 'check email', 'email assistant', 'open inbox', 'my emails'],
    description: 'AI-powered email assistant'
  },
  {
    path: '/channels',
    keywords: ['channels', 'assistant', 'ai', 'integrations', 'connections'],
    aliases: ['ai assistant', 'show channels', 'integrations', 'connect'],
    description: 'AI assistant and channel integrations'
  },
  {
    path: '/settings',
    keywords: ['settings', 'catalog', 'products', 'configuration', 'config'],
    aliases: ['show settings', 'open settings', 'product catalog', 'configure'],
    description: 'Settings and product catalog'
  },
  {
    path: '/analytics',
    keywords: ['analytics', 'insights', 'reports', 'statistics', 'metrics', 'performance'],
    aliases: ['show analytics', 'view insights', 'show reports', 'my metrics'],
    description: 'Analytics and performance insights'
  },
  {
    path: '/data-explorer',
    keywords: ['data explorer', 'explorer', 'data', 'explore', 'query', 'search data'],
    aliases: ['open data explorer', 'explore data', 'query data', 'show data explorer', 'data insights'],
    description: 'Natural language data exploration and insights'
  }
];

const actionCommands = [
  {
    action: 'help',
    keywords: ['help', 'what can you do', 'commands', 'guide', 'instructions', 'assist me'],
    description: 'Show available voice commands'
  },
  {
    action: 'search',
    keywords: ['search', 'find', 'look for', 'locate'],
    description: 'Search across emails, quotes, and products'
  }
];

/**
 * Extract person name from command like "Reply to Sarah Chen" or "Open email from John"
 */
function extractPersonName(transcript: string): string | null {
  const patterns = [
    // Reply patterns
    /reply\s+to\s+([a-z\s.'-]+?)(?:\s+about|\s+regarding|\s+email|$)/i,
    /respond\s+to\s+([a-z\s.'-]+?)(?:\s+about|\s+regarding|\s+email|$)/i,

    // Email/message patterns
    /email\s+(?:from\s+)?([a-z\s.'-]+?)(?:\s+about|\s+regarding|\s+email|$)/i,
    /message\s+(?:from\s+)?([a-z\s.'-]+?)(?:\s+about|\s+regarding|\s+email|$)/i,

    // Open/show patterns
    /open\s+(?:email\s+)?(?:from\s+)?([a-z\s.'-]+?)(?:\s+email|$)/i,
    /show\s+(?:email\s+)?(?:from\s+)?([a-z\s.'-]+?)(?:\s+email|\s+emails|$)/i,
    /show\s+(?:me\s+)?(?:email\s+)?(?:from\s+)?([a-z\s.'-]+?)(?:\s+email|\s+emails|$)/i,

    // Filter patterns
    /filter\s+(?:by\s+)?(?:emails?\s+)?(?:from\s+)?([a-z\s.'-]+?)(?:\s+email|\s+emails|$)/i,
    /emails?\s+from\s+([a-z\s.'-]+?)(?:\s+about|\s+only|$)/i,

    // Search patterns
    /search\s+(?:for\s+)?(?:emails?\s+)?(?:from\s+)?([a-z\s.'-]+?)(?:\s+email|\s+emails|$)/i,
    /find\s+(?:emails?\s+)?(?:from\s+)?([a-z\s.'-]+?)(?:\s+email|\s+emails|$)/i
  ];

  for (const pattern of patterns) {
    const match = transcript.match(pattern);
    if (match && match[1]) {
      const name = match[1].trim();
      // Filter out common words that might be captured
      const stopWords = ['me', 'my', 'the', 'all', 'any', 'email', 'emails'];
      if (!stopWords.includes(name.toLowerCase()) && name.length > 1) {
        return name;
      }
    }
  }

  return null;
}

/**
 * Fuzzy match name against a list of names (for email sender matching)
 */
export function fuzzyMatchName(input: string, names: string[]): string | null {
  const inputLower = input.toLowerCase().trim();

  // Exact match first
  for (const name of names) {
    if (name.toLowerCase() === inputLower) {
      return name;
    }
  }

  // Partial match - check if input is contained in name
  for (const name of names) {
    if (name.toLowerCase().includes(inputLower)) {
      return name;
    }
  }

  // Check if all words in input appear in name
  const inputWords = inputLower.split(/\s+/);
  for (const name of names) {
    const nameLower = name.toLowerCase();
    if (inputWords.every(word => nameLower.includes(word))) {
      return name;
    }
  }

  // Reverse check - name words in input
  for (const name of names) {
    const nameWords = name.toLowerCase().split(/\s+/);
    if (nameWords.some(word => word.length > 2 && inputLower.includes(word))) {
      return name;
    }
  }

  return null;
}

/**
 * Extract company/quote name from command like "Find quote for ACME Corp"
 */
function extractCompanyName(transcript: string): string | null {
  const patterns = [
    /find\s+(?:quote\s+)?for\s+([a-z0-9\s&.,'-]+?)(?:\s+please|\s+company|$)/i,
    /search\s+(?:for\s+)?(?:quote\s+)?(?:for\s+)?([a-z0-9\s&.,'-]+?)(?:\s+quote|\s+company|$)/i,
    /show\s+(?:me\s+)?(?:quote\s+)?(?:for\s+)?([a-z0-9\s&.,'-]+?)(?:\s+quote|\s+company|$)/i,
    /locate\s+(?:quote\s+)?(?:for\s+)?([a-z0-9\s&.,'-]+?)(?:\s+quote|\s+company|$)/i,
    /create\s+quote\s+for\s+([a-z0-9\s&.,'-]+?)(?:\s+company|$)/i
  ];

  for (const pattern of patterns) {
    const match = transcript.match(pattern);
    if (match && match[1]) {
      return match[1].trim();
    }
  }

  return null;
}

/**
 * Parse voice command and extract navigation intent with context-aware actions
 */
export function parseVoiceNavigation(transcript: string, currentPath?: string): VoiceNavigationCommand {
  const lowerTranscript = transcript.toLowerCase().trim();

  // Context-aware Quote Actions (Dashboard/Quote Detail Modal)
  if (currentPath?.includes('dashboard') || currentPath === '/') {
    // Approve quote command
    if (lowerTranscript.match(/approve|accept|confirm|yes to.*quote/i)) {
      return {
        intent: 'approve_quote',
        action: 'approve',
        confidence: 0.9,
        transcript,
        requiresConfirmation: true,
        contextRequired: 'quote_detail'
      };
    }

    // Reject quote command
    if (lowerTranscript.match(/reject|decline|deny|no to.*quote/i)) {
      return {
        intent: 'reject_quote',
        action: 'reject',
        confidence: 0.9,
        transcript,
        requiresConfirmation: true,
        contextRequired: 'quote_detail'
      };
    }

    // Send quote command
    if (lowerTranscript.match(/send|submit|deliver.*quote|send to (sap|cpq|system)/i)) {
      return {
        intent: 'send_quote',
        action: 'send',
        confidence: 0.9,
        transcript,
        requiresConfirmation: true,
        contextRequired: 'quote_detail'
      };
    }
  }

  // Context-aware Email Actions
  if (currentPath?.includes('email')) {
    // Show unread emails
    if (lowerTranscript.match(/^(show|filter|display)\s+(unread|new)\s+(emails?|messages?)/i)) {
      return {
        intent: 'show_unread',
        action: 'filter',
        params: { filter: 'unread' },
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Show quote emails
    if (lowerTranscript.match(/^(show|filter|display)\s+(quote|quotes)\s+(emails?|messages?)/i)) {
      return {
        intent: 'show_quotes_emails',
        action: 'filter',
        params: { filter: 'quotes' },
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Show reply needed emails
    if (lowerTranscript.match(/^(show|filter|display).*(reply needed|need reply|needs? reply)/i)) {
      return {
        intent: 'show_reply_needed',
        action: 'filter',
        params: { filter: 'reply_needed' },
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Filter emails by person (check this first - more specific)
    const personNameForFilter = extractPersonName(transcript);
    if (personNameForFilter && lowerTranscript.match(/filter|show.*emails?.*from|display.*emails?.*from|emails?.*from/i)) {
      return {
        intent: 'filter_emails_by',
        action: 'filter',
        entity: personNameForFilter,
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Open/Show single email from specific person
    const personNameForOpen = extractPersonName(transcript);
    if (personNameForOpen && lowerTranscript.match(/^(open|show|display|find)\s+(email|message)\s+from/i)) {
      return {
        intent: 'open_email_from',
        action: 'open',
        entity: personNameForOpen,
        confidence: 0.9,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Search email
    const searchMatch = lowerTranscript.match(/search\s+(?:for\s+)?(.+)/i);
    if (searchMatch && searchMatch[1]) {
      return {
        intent: 'search_email',
        action: 'search',
        params: { query: searchMatch[1].trim() },
        confidence: 0.85,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Compose new email
    if (lowerTranscript.match(/^(compose|write|new|create)\s+(email|message)/i)) {
      return {
        intent: 'compose_email',
        action: 'compose',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Next/Previous email navigation
    if (lowerTranscript.match(/^(next|go to next)\s+(email|message)/i)) {
      return {
        intent: 'next_email',
        action: 'navigate',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    if (lowerTranscript.match(/^(previous|prev|go to previous|back)\s+(email|message)/i)) {
      return {
        intent: 'previous_email',
        action: 'navigate',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Mark as read/unread
    if (lowerTranscript.match(/^mark\s+(as\s+)?read/i)) {
      return {
        intent: 'mark_read',
        action: 'mark',
        confidence: 0.9,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    if (lowerTranscript.match(/^mark\s+(as\s+)?unread/i)) {
      return {
        intent: 'mark_unread',
        action: 'mark',
        confidence: 0.9,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Connect email account
    if (lowerTranscript.match(/^(connect|link|add)\s+(email|gmail|account)/i)) {
      return {
        intent: 'connect_email',
        action: 'connect',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Add another email account
    if (lowerTranscript.match(/^(add|connect)\s+(another|new)\s+(email|gmail|account)/i)) {
      return {
        intent: 'add_account',
        action: 'add',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Connect Gmail specifically
    if (lowerTranscript.match(/^(connect|link|add|use)\s+gmail/i)) {
      return {
        intent: 'connect_gmail',
        action: 'connect_provider',
        params: { provider: 'gmail' },
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Connect Outlook specifically
    if (lowerTranscript.match(/^(connect|link|add|use)\s+(outlook|microsoft)/i)) {
      return {
        intent: 'connect_outlook',
        action: 'connect_provider',
        params: { provider: 'outlook' },
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Reply/Draft a reply to specific person
    const personNameForReply = extractPersonName(transcript);
    if (personNameForReply && lowerTranscript.match(/(draft|write|compose|reply)\s+(a\s+)?(reply\s+)?to/i)) {
      return {
        intent: 'draft_reply_to',
        action: 'reply',
        entity: personNameForReply,
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email'
      };
    }

    // Send reply
    if (lowerTranscript.match(/^(send|submit)\s+(reply|email|message)/i)) {
      return {
        intent: 'send_reply',
        action: 'send',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_reply'
      };
    }

    // Rewrite with different tones
    if (lowerTranscript.match(/(rewrite|make it|change to).*(professional|formal|business)/i)) {
      return {
        intent: 'rewrite_professional',
        action: 'rewrite',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_reply'
      };
    }

    if (lowerTranscript.match(/(rewrite|make it|change to).*(shorter|concise|brief)/i)) {
      return {
        intent: 'rewrite_shorter',
        action: 'rewrite',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_reply'
      };
    }

    if (lowerTranscript.match(/(rewrite|make it|change to).*(friendlier|friendly|warm|casual)/i)) {
      return {
        intent: 'rewrite_friendlier',
        action: 'rewrite',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_reply'
      };
    }

    if (lowerTranscript.match(/(rewrite|make it|change to|add).*(detail|elaborate|more info)/i)) {
      return {
        intent: 'rewrite_detailed',
        action: 'rewrite',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_reply'
      };
    }

    // Custom rewrite instruction
    const rewriteMatch = lowerTranscript.match(/^rewrite\s+(?:draft|email|it|this)\s+(.+)/i);
    if (rewriteMatch && rewriteMatch[1]) {
      return {
        intent: 'rewrite_custom',
        action: 'rewrite',
        params: { instruction: rewriteMatch[1].trim() },
        confidence: 0.9,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_reply'
      };
    }

    // Cancel/close reply
    if (lowerTranscript.match(/^(cancel|close|discard)\s+(reply|draft|email)/i)) {
      return {
        intent: 'cancel_reply',
        action: 'cancel',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_reply'
      };
    }

    // Create quote from email (existing)
    if (lowerTranscript.match(/create quote|generate quote|make quote|quote this|one.?click quote/i)) {
      return {
        intent: 'create_quote_from_email',
        action: 'create_quote',
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'email_selected'
      };
    }
  }

  // Context-aware New Quote Actions
  if (currentPath?.includes('new')) {
    // Save as draft
    if (lowerTranscript.match(/save|save draft|keep this/i)) {
      return {
        intent: 'save_draft',
        action: 'save',
        confidence: 0.9,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'quote_options'
      };
    }

    // Select quote option
    const optionMatch = lowerTranscript.match(/select (first|second|third|option \d+|number \d+)/i);
    if (optionMatch) {
      const optionText = optionMatch[1].toLowerCase();
      let optionNumber = 1;

      if (optionText.includes('second')) optionNumber = 2;
      else if (optionText.includes('third')) optionNumber = 3;
      else if (optionText.match(/\d+/)) {
        optionNumber = parseInt(optionText.match(/\d+/)![0]);
      }

      return {
        intent: 'select_option',
        action: 'select',
        params: { optionNumber },
        confidence: 0.95,
        transcript,
        requiresConfirmation: false,
        contextRequired: 'quote_options'
      };
    }
  }

  // Universal Actions (work everywhere)
  // Close/Cancel/Back
  if (lowerTranscript.match(/^(close|cancel|go back|never mind|escape|exit|dismiss)/i)) {
    return {
      intent: 'close_modal',
      action: 'close',
      confidence: 0.85,
      transcript,
      requiresConfirmation: false
    };
  }

  // Refresh/Reload
  if (lowerTranscript.match(/^(refresh|reload|update|sync)/i)) {
    return {
      intent: 'refresh',
      action: 'refresh',
      confidence: 0.9,
      transcript,
      requiresConfirmation: false
    };
  }

  // Universal Email Commands (navigate to email page with action)
  // "Open email from John" or "Show emails from Sarah"
  if (!currentPath?.includes('email')) {
    const personNameUniversal = extractPersonName(transcript);
    if (personNameUniversal && lowerTranscript.match(/^(open|show|display|find)\s+(email|message)/i)) {
      return {
        intent: 'open_email_from',
        action: 'navigate_and_open',
        entity: personNameUniversal,
        target: '/email',
        confidence: 0.9,
        transcript,
        requiresConfirmation: false
      };
    }
  }

  // Check for reply/email commands (highest priority - specific actions)
  if (lowerTranscript.includes('reply to') || lowerTranscript.includes('respond to') ||
      lowerTranscript.includes('email') || lowerTranscript.includes('message')) {
    const personName = extractPersonName(transcript);
    if (personName) {
      return {
        intent: 'reply_to_email',
        action: 'reply',
        entity: personName,
        confidence: 0.9,
        transcript,
        requiresConfirmation: false // Direct action - no confirmation needed
      };
    }
  }

  // Check for quote search/creation commands
  if (lowerTranscript.includes('find') || lowerTranscript.includes('search') ||
      lowerTranscript.includes('show') || lowerTranscript.includes('locate')) {
    if (lowerTranscript.includes('quote')) {
      const companyName = extractCompanyName(transcript);
      if (companyName) {
        return {
          intent: 'search_quote',
          action: 'search',
          entity: companyName,
          confidence: 0.85,
          transcript,
          requiresConfirmation: true
        };
      }
    }
  }

  // Check for "create quote for" commands
  if (lowerTranscript.includes('create quote for')) {
    const companyName = extractCompanyName(transcript);
    if (companyName) {
      return {
        intent: 'create_quote_for',
        action: 'create_quote',
        entity: companyName,
        confidence: 0.9,
        transcript,
        requiresConfirmation: true
      };
    }
  }

  // Check for help commands
  const helpMatch = actionCommands.find(cmd =>
    cmd.action === 'help' && cmd.keywords.some(kw => lowerTranscript.includes(kw))
  );

  if (helpMatch) {
    return {
      intent: 'help',
      action: 'help',
      confidence: 0.95,
      transcript
    };
  }

  // Check for navigation commands
  for (const route of navigationRoutes) {
    // Check direct keywords
    const keywordMatch = route.keywords.some(keyword =>
      lowerTranscript.includes(keyword)
    );

    // Check aliases (exact or partial matches)
    const aliasMatch = route.aliases.some(alias =>
      lowerTranscript.includes(alias) ||
      alias.split(' ').every(word => lowerTranscript.includes(word))
    );

    if (keywordMatch || aliasMatch) {
      // Calculate confidence based on match quality
      let confidence = 0.7;

      if (aliasMatch) confidence = 0.9;
      if (lowerTranscript.startsWith('go to') || lowerTranscript.startsWith('show') ||
          lowerTranscript.startsWith('open') || lowerTranscript.startsWith('navigate to')) {
        confidence = Math.min(confidence + 0.1, 1.0);
      }

      return {
        intent: 'navigate',
        target: route.path,
        confidence,
        transcript
      };
    }
  }

  // No match found
  return {
    intent: 'query',
    confidence: 0.3,
    transcript
  };
}

/**
 * Get suggestions for voice commands
 */
export function getVoiceCommandSuggestions(_currentPath: string): string[] {
  return [
    'Try saying "Go to email" to view your inbox',
    'Say "Create new quote" to start quoting',
    'Say "Show dashboard" to see your overview',
    'Say "Open analytics" for insights',
    'Say "Help" to see all commands'
  ];
}

/**
 * Get contextual voice hints based on current location
 */
export function getContextualHints(currentPath: string): string[] {
  const hints: Record<string, string[]> = {
    '/dashboard': [
      'Say "Create new quote" to get started',
      'Say "Show email" to check your inbox',
      'Say "Approve quote" when viewing a quote',
      'Say "Send quote" to send to SAP/CPQ'
    ],
    '/new': [
      'Speak naturally to create your quote',
      'Say "Select first option" to choose a quote',
      'Say "Save draft" to save your quote',
      'Say "Go to dashboard" when done'
    ],
    '/email': [
      'Say "Connect email" to link your account',
      'Say "Connect Gmail" or "Connect Outlook" for specific provider',
      'Say "Add account" to connect another email',
      'Say "Filter for [name]\'s emails" or "Show emails from [name]" to filter',
      'Say "Open email from [name]" to find sender',
      'Say "Reply to [name]" or "Draft a reply to [name]" to compose reply',
      'Say "Send reply" to send the current draft',
      'Say "Make it professional" or "Rewrite it friendlier" to adjust tone',
      'Say "Make it shorter" or "Add more details" to adjust length',
      'Say "Rewrite draft with [instruction]" for custom changes',
      'Say "Cancel reply" to discard draft',
      'Say "Show unread emails" to filter unread',
      'Say "Show quote emails" to see quote requests',
      'Say "Create quote" or "1-Click Quote" for selected email',
      'Say "Next email" or "Previous email" to navigate',
      'Say "Refresh" to sync new emails'
    ],
    '/config': [
      'Say "Go to dashboard" to return home',
      'Say "Show products" to view catalog',
      'Say "New quote" to start quoting'
    ],
    '/settings': [
      'Say "Go to dashboard" to return home',
      'Say "Show products" to view catalog',
      'Say "New quote" to start quoting'
    ],
    '/analytics': [
      'Say "Go to dashboard" for overview',
      'Say "Create quote" to start quoting',
      'Say "Show email" to check inbox'
    ]
  };

  return hints[currentPath] || [
    'Say "Help" to see all voice commands',
    'Say "Go to..." followed by any section name',
    'Say "Close" to close modals',
    'Say "Refresh" to reload data'
  ];
}

/**
 * Format help text with all available commands
 */
export function getVoiceCommandsHelp(): string {
  const sections = [
    {
      title: 'Navigation Commands',
      commands: navigationRoutes.map(route => ({
        example: `"Go to ${route.keywords[0]}"`,
        description: route.description
      }))
    },
    {
      title: 'Quick Actions',
      commands: [
        { example: '"Create new quote"', description: 'Start creating a quote with AI' },
        { example: '"Show my emails"', description: 'Open email assistant' },
        { example: '"Help"', description: 'Show this help message' }
      ]
    }
  ];

  let helpText = '🎤 Voice Commands:\n\n';

  sections.forEach(section => {
    helpText += `${section.title}:\n`;
    section.commands.forEach(cmd => {
      helpText += `  • ${cmd.example} - ${cmd.description}\n`;
    });
    helpText += '\n';
  });

  return helpText;
}
