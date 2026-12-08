// Interaction tracking types for comprehensive logging

export const InteractionType = {
  // Authentication
  USER_LOGIN: 'user_login',
  USER_LOGOUT: 'user_logout',

  // Email interactions
  EMAIL_VIEWED: 'email_viewed',
  EMAIL_COMPOSED: 'email_composed',
  EMAIL_SENT: 'email_sent',
  EMAIL_REPLIED: 'email_replied',
  EMAIL_DELETED: 'email_deleted',
  EMAIL_LABELED: 'email_labeled',

  // Quote interactions
  QUOTE_CREATED: 'quote_created',
  QUOTE_VIEWED: 'quote_viewed',
  QUOTE_EDITED: 'quote_edited',
  QUOTE_DELETED: 'quote_deleted',
  QUOTE_APPROVED: 'quote_approved',
  QUOTE_SENT: 'quote_sent',

  // Voice interactions
  VOICE_COMMAND_ISSUED: 'voice_command_issued',
  VOICE_COMMAND_EXECUTED: 'voice_command_executed',
  VOICE_COMMAND_FAILED: 'voice_command_failed',

  // Navigation
  PAGE_VIEWED: 'page_viewed',

  // Configuration
  CONFIG_UPDATED: 'config_updated',
  LABEL_CREATED: 'label_created',
  LABEL_DELETED: 'label_deleted',

  // Customer interactions
  CUSTOMER_CREATED: 'customer_created',
  CUSTOMER_VIEWED: 'customer_viewed',
  CUSTOMER_UPDATED: 'customer_updated',

  // Product interactions
  PRODUCT_VIEWED: 'product_viewed',
  PRODUCT_SELECTED: 'product_selected',
} as const;

export type InteractionType = typeof InteractionType[keyof typeof InteractionType];

export interface InteractionMetadata {
  // Email-specific
  emailId?: string;
  emailSubject?: string;
  emailFrom?: string;
  emailTo?: string;

  // Quote-specific
  quoteId?: string;
  quoteTotal?: number;
  quoteItemCount?: number;

  // Voice-specific
  voiceCommand?: string;
  voiceEntity?: string;
  voiceTranscript?: string;

  // Navigation
  pagePath?: string;
  pageTitle?: string;
  previousPath?: string;

  // Customer-specific
  customerId?: string;
  customerName?: string;

  // Product-specific
  productId?: string;
  productName?: string;

  // Configuration
  configKey?: string;
  configValue?: string;

  // General
  duration?: number; // Duration in milliseconds
  success?: boolean;
  errorMessage?: string;
  userAgent?: string;
  screenSize?: string;

  // Additional context
  [key: string]: any;
}

export interface Interaction {
  interactionId: string;
  userId: string;
  timestamp: number; // Unix timestamp in milliseconds
  interactionType: InteractionType;
  metadata: InteractionMetadata;
  sessionId?: string;

  // DynamoDB sort key (composite)
  sk?: string; // Format: timestamp#interactionId
}

export interface InteractionLogRequest {
  interactionType: InteractionType;
  metadata?: InteractionMetadata;
}
