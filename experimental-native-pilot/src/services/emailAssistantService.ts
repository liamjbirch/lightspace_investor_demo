export interface EmailThread {
  id: string;
  subject: string;
  preview: string;
  sender: {
    name: string;
    email: string;
    avatar?: string;
  };
  timestamp: Date;
  priority: 'urgent' | 'high' | 'normal' | 'low';
  status: 'needs_reply' | 'replied' | 'done' | 'snoozed';
  labels: string[];
  hasAttachments: boolean;
  isUnread: boolean;
  messages: EmailMessage[];
  linkedQuoteId?: string;
  extractedData?: ExtractedEmailData;
}

export interface EmailMessage {
  id: string;
  from: {
    name: string;
    email: string;
  };
  to: string[];
  cc?: string[];
  timestamp: Date;
  body: string;
  attachments?: EmailAttachment[];
}

export interface EmailAttachment {
  id: string;
  name: string;
  size: number;
  type: string;
  url: string;
}

export interface ExtractedEmailData {
  customerName?: string;
  company?: string;
  products?: string[];
  quantities?: number[];
  deadline?: Date;
  budget?: number;
  tasks?: string[];
  intent: 'quote_request' | 'question' | 'follow_up' | 'general';
  confidence: number;
}

export interface AIEmailSummary {
  summary: string;
  keyPoints: string[];
  suggestedReply: string;
  suggestedActions: EmailAction[];
  sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
}

export interface EmailAction {
  id: string;
  type: 'create_quote' | 'view_quote' | 'mark_done' | 'schedule_call' | 'save_task';
  label: string;
  icon: string;
  primary?: boolean;
}

const mockEmails: EmailThread[] = [];

// Generate AI summary for an email thread
export function generateEmailSummary(thread: EmailThread): AIEmailSummary {
  const extractedData = thread.extractedData;

  let summary = '';
  let keyPoints: string[] = [];
  let suggestedReply = '';
  let suggestedActions: EmailAction[] = [];
  let sentiment: AIEmailSummary['sentiment'] = 'neutral';

  if (extractedData?.intent === 'quote_request') {
    summary = `${extractedData.customerName} from ${extractedData.company} is requesting a quote for ${extractedData.products?.join(', ')}.`;

    keyPoints = [
      `Customer: ${extractedData.company}`,
      `Products: ${extractedData.products?.join(', ')}`,
      `Quantity: ${extractedData.quantities?.join(', ')} units`,
    ];

    if (extractedData.deadline) {
      keyPoints.push(`Deadline: ${extractedData.deadline.toLocaleDateString()}`);
    }

    if (extractedData.budget) {
      keyPoints.push(`Budget: $${extractedData.budget.toLocaleString()}`);
    }

    suggestedReply = `Hi ${extractedData.customerName},

Thank you for reaching out! I'd be happy to prepare a quote for ${extractedData.products?.[0]}.

I'll have detailed pricing to you within the next few hours. In the meantime, would you like to schedule a brief call to discuss your specific requirements?

Best regards,
Sales Team`;

    suggestedActions = [
      {
        id: 'create-quote',
        type: 'create_quote',
        label: 'Create Quote',
        icon: 'FileText',
        primary: true,
      },
      {
        id: 'schedule-call',
        type: 'schedule_call',
        label: 'Schedule Call',
        icon: 'Calendar',
      },
    ];

    sentiment = thread.priority === 'urgent' ? 'urgent' : 'positive';
  } else if (extractedData?.intent === 'question') {
    summary = `${extractedData.customerName} has technical questions about product compatibility.`;

    keyPoints = [
      `Customer: ${extractedData.company}`,
      'Asking about integrations',
      'Demo scheduled next week',
    ];

    suggestedReply = `Hi ${extractedData.customerName},

Great questions! Here are the answers:

1. Yes, we integrate seamlessly with Salesforce
2. We support SAP CPQ with full bi-directional sync
3. NetSuite data can be imported easily

I'll send you detailed integration guides before your demo next week.

Best regards,
Sales Team`;

    suggestedActions = [
      {
        id: 'send-docs',
        type: 'save_task',
        label: 'Send Integration Docs',
        icon: 'FileText',
        primary: true,
      },
      {
        id: 'prepare-demo',
        type: 'save_task',
        label: 'Prepare Demo',
        icon: 'Monitor',
      },
    ];

    sentiment = 'neutral';
  } else if (extractedData?.intent === 'follow_up' && thread.linkedQuoteId) {
    summary = `${extractedData.customerName} is ready to proceed with the quote. Create the order now.`;

    keyPoints = [
      `Customer: ${extractedData.company}`,
      'Ready to purchase',
      `Quote ID: ${thread.linkedQuoteId}`,
    ];

    suggestedReply = `Hi ${extractedData.customerName},

Excellent! I'll prepare the final quote and send the contract over today.

Would you like to schedule a kickoff call for next week?

Best regards,
Sales Team`;

    suggestedActions = [
      {
        id: 'view-quote',
        type: 'view_quote',
        label: 'View Quote',
        icon: 'FileText',
        primary: true,
      },
      {
        id: 'send-contract',
        type: 'save_task',
        label: 'Send Contract',
        icon: 'FileCheck',
      },
    ];

    sentiment = 'positive';
  } else {
    summary = `${extractedData?.customerName} sent a message regarding general inquiries.`;

    keyPoints = [
      `From: ${extractedData?.customerName}`,
      `Company: ${extractedData?.company}`,
    ];

    suggestedReply = `Hi ${extractedData?.customerName},

Thank you for your message! I appreciate your feedback.

Please let me know if there's anything else I can help you with.

Best regards,
Sales Team`;

    suggestedActions = [
      {
        id: 'mark-done',
        type: 'mark_done',
        label: 'Mark as Done',
        icon: 'CheckCircle',
      },
    ];

    sentiment = 'positive';
  }

  return {
    summary,
    keyPoints,
    suggestedReply,
    suggestedActions,
    sentiment,
  };
}

// Get all email threads
export function getEmailThreads(): EmailThread[] {
  return mockEmails;
}

// Get email thread by ID
export function getEmailThread(id: string): EmailThread | undefined {
  return mockEmails.find(email => email.id === id);
}

// Filter emails by label
export function getEmailsByLabel(label: string): EmailThread[] {
  if (label === 'all') {
    return mockEmails;
  }
  if (label === 'unread') {
    return mockEmails.filter(email => email.isUnread);
  }
  if (label === 'urgent') {
    return mockEmails.filter(email => email.priority === 'urgent');
  }
  return mockEmails.filter(email => email.labels.includes(label));
}

// Search emails
export function searchEmails(query: string): EmailThread[] {
  const lowerQuery = query.toLowerCase();
  return mockEmails.filter(email =>
    email.subject.toLowerCase().includes(lowerQuery) ||
    email.sender.name.toLowerCase().includes(lowerQuery) ||
    email.sender.email.toLowerCase().includes(lowerQuery) ||
    email.preview.toLowerCase().includes(lowerQuery)
  );
}

// Mark email as read
export function markAsRead(emailId: string): void {
  const email = mockEmails.find(e => e.id === emailId);
  if (email) {
    email.isUnread = false;
  }
}

// Mark email status
export function updateEmailStatus(emailId: string, status: EmailThread['status']): void {
  const email = mockEmails.find(e => e.id === emailId);
  if (email) {
    email.status = status;
  }
}
