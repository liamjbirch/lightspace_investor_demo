import type { Quote, EmailIntegration } from '../types';

export interface EmailMessage {
  id: string;
  from: string;
  to: string;
  subject: string;
  body: string;
  timestamp: Date;
  threadId?: string;
  quoteId?: string;
  attachments?: Array<{
    name: string;
    url: string;
    type: string;
  }>;
  sentiment?: 'positive' | 'neutral' | 'negative' | 'urgent';
  intent?: 'inquiry' | 'followup' | 'objection' | 'ready_to_buy' | 'needs_info';
  customerName?: string;
}

export interface EmailThread {
  id: string;
  subject: string;
  customerEmail: string;
  customerName?: string;
  messages: EmailMessage[];
  quoteId?: string;
  lastActivity: Date;
  status: 'active' | 'waiting_response' | 'closed' | 'needs_attention';
  sentiment: 'positive' | 'neutral' | 'negative';
  nextAction?: {
    type: 'send_quote' | 'schedule_call' | 'follow_up' | 'provide_info';
    description: string;
    dueDate?: Date;
  };
}

export interface AIEmailSuggestion {
  type: 'reply' | 'follow_up' | 'quote' | 'meeting';
  priority: 'high' | 'medium' | 'low';
  subject: string;
  body: string;
  reasoning: string;
  timing?: string;
  attachQuote?: boolean;
}

export interface CustomerJourneyStage {
  stage: 'awareness' | 'consideration' | 'decision' | 'retention';
  confidence: number;
  signals: string[];
  recommendations: string[];
}

class EmailService {
  private threads: Map<string, EmailThread> = new Map();
  private integration: EmailIntegration | null = null;

  constructor() {
    this.loadFromStorage();
  }

  // ===== Storage Management =====
  private loadFromStorage(): void {
    const stored = localStorage.getItem('docuscout_email_threads');
    if (stored) {
      const data = JSON.parse(stored);
      this.threads = new Map(
        data.map((thread: EmailThread) => [thread.id, {
          ...thread,
          lastActivity: new Date(thread.lastActivity),
          messages: thread.messages.map(msg => ({
            ...msg,
            timestamp: new Date(msg.timestamp)
          }))
        }])
      );
    }
  }

  private saveToStorage(): void {
    const data = Array.from(this.threads.values());
    localStorage.setItem('docuscout_email_threads', JSON.stringify(data));
  }

  // ===== AI-Powered Analysis =====
  analyzeEmailSentiment(emailBody: string): 'positive' | 'neutral' | 'negative' | 'urgent' {
    const text = emailBody.toLowerCase();

    // Urgent indicators
    if (text.includes('urgent') || text.includes('asap') || text.includes('immediately') ||
        text.includes('emergency') || text.includes('critical')) {
      return 'urgent';
    }

    // Positive indicators
    const positiveWords = ['thank', 'great', 'excellent', 'perfect', 'love', 'appreciate',
                          'wonderful', 'fantastic', 'impressed', 'excited', 'interested'];
    const positiveCount = positiveWords.filter(word => text.includes(word)).length;

    // Negative indicators
    const negativeWords = ['disappointed', 'unhappy', 'problem', 'issue', 'concern',
                          'complaint', 'frustrated', 'angry', 'confused', 'worried'];
    const negativeCount = negativeWords.filter(word => text.includes(word)).length;

    if (negativeCount > positiveCount && negativeCount > 0) return 'negative';
    if (positiveCount > negativeCount && positiveCount > 0) return 'positive';
    return 'neutral';
  }

  detectEmailIntent(emailBody: string, subject: string): EmailMessage['intent'] {
    const text = (emailBody + ' ' + subject).toLowerCase();

    if (text.includes('quote') && (text.includes('when') || text.includes('how much') || text.includes('price'))) {
      return 'inquiry';
    }
    if (text.includes('follow') || text.includes('checking in') || text.includes('status')) {
      return 'followup';
    }
    if (text.includes('ready') || text.includes('proceed') || text.includes('accept') ||
        text.includes('approved') || text.includes('go ahead')) {
      return 'ready_to_buy';
    }
    if (text.includes('but') || text.includes('however') || text.includes('concern') ||
        text.includes('expensive') || text.includes('too high')) {
      return 'objection';
    }
    if (text.includes('question') || text.includes('clarify') || text.includes('explain') ||
        text.includes('more info')) {
      return 'needs_info';
    }

    return 'inquiry';
  }

  analyzeCustomerJourney(thread: EmailThread): CustomerJourneyStage {
    const messages = thread.messages;
    const signals: string[] = [];
    let stage: CustomerJourneyStage['stage'] = 'awareness';
    let confidence = 0.5;

    // Analyze message patterns
    const hasQuoteRequest = messages.some(m => m.intent === 'inquiry');
    const hasFollowUp = messages.some(m => m.intent === 'followup');
    const hasObjection = messages.some(m => m.intent === 'objection');
    const isReadyToBuy = messages.some(m => m.intent === 'ready_to_buy');
    const messageCount = messages.length;

    // Stage determination
    if (isReadyToBuy) {
      stage = 'decision';
      confidence = 0.9;
      signals.push('Customer expressed readiness to proceed');
    } else if (hasObjection || messageCount > 3) {
      stage = 'consideration';
      confidence = 0.75;
      if (hasObjection) signals.push('Customer raised pricing or feature concerns');
      if (messageCount > 3) signals.push('Multiple email exchanges indicate active evaluation');
    } else if (hasQuoteRequest || hasFollowUp) {
      stage = 'consideration';
      confidence = 0.6;
      signals.push('Customer requested quote or follow-up information');
    } else {
      stage = 'awareness';
      confidence = 0.5;
      signals.push('Initial contact phase');
    }

    // Generate recommendations
    const recommendations: string[] = [];
    if (stage === 'awareness') {
      recommendations.push('Send educational content about your products/services');
      recommendations.push('Offer a free consultation or demo');
    } else if (stage === 'consideration') {
      recommendations.push('Address specific pain points mentioned in emails');
      recommendations.push('Share case studies or testimonials');
      if (hasObjection) recommendations.push('Schedule a call to discuss concerns');
    } else if (stage === 'decision') {
      recommendations.push('Send quote immediately if not already sent');
      recommendations.push('Offer limited-time incentive to close');
      recommendations.push('Schedule implementation call');
    }

    return { stage, confidence, signals, recommendations };
  }

  // ===== AI Suggestions =====
  generateEmailSuggestions(thread: EmailThread, quote?: Quote): AIEmailSuggestion[] {
    const suggestions: AIEmailSuggestion[] = [];
    const lastMessage = thread.messages[thread.messages.length - 1];
    const journey = this.analyzeCustomerJourney(thread);

    // Reply suggestion based on intent
    if (lastMessage.intent === 'inquiry') {
      suggestions.push({
        type: 'quote',
        priority: 'high',
        subject: `Re: ${thread.subject}`,
        body: `Hi ${thread.customerName || 'there'},\n\nThank you for your interest! Based on your inquiry, I'd like to provide you with a detailed quote.\n\n${quote ? this.formatQuoteForEmail(quote) : 'I\'ll prepare a customized quote for you shortly.'}\n\nWould you like to schedule a quick call to discuss your specific needs?\n\nBest regards,\nYour Sales Team`,
        reasoning: 'Customer inquired about pricing - provide quote immediately',
        attachQuote: true
      });
    }

    if (lastMessage.intent === 'objection') {
      suggestions.push({
        type: 'reply',
        priority: 'high',
        subject: `Re: ${thread.subject}`,
        body: `Hi ${thread.customerName || 'there'},\n\nI completely understand your concerns. Let me address them:\n\n• We can explore flexible pricing options that fit your budget\n• Our solution typically pays for itself within 6 months through efficiency gains\n• I can provide references from similar companies who faced the same concerns\n\nWould you have 15 minutes for a call this week to discuss how we can make this work for you?\n\nBest regards,\nYour Sales Team`,
        reasoning: 'Customer raised objections - address concerns and offer call',
        timing: 'Send within 2 hours'
      });
    }

    if (lastMessage.intent === 'ready_to_buy') {
      suggestions.push({
        type: 'reply',
        priority: 'high',
        subject: `Re: ${thread.subject} - Let's Get Started!`,
        body: `Hi ${thread.customerName || 'there'},\n\nFantastic! I'm excited to help you get started.\n\nHere's what happens next:\n1. Final quote confirmation (attached)\n2. Contract signing (I'll send via DocuSign)\n3. Onboarding kickoff call (let's schedule!)\n\nCan we schedule a brief call tomorrow to finalize everything?\n\nBest regards,\nYour Sales Team`,
        reasoning: 'Customer is ready to proceed - move quickly to close',
        timing: 'Send immediately',
        attachQuote: true
      });
    }

    // Follow-up suggestions based on timing
    const hoursSinceLastMessage = (Date.now() - lastMessage.timestamp.getTime()) / (1000 * 60 * 60);

    if (hoursSinceLastMessage > 48 && thread.status === 'waiting_response') {
      suggestions.push({
        type: 'follow_up',
        priority: 'medium',
        subject: `Following up: ${thread.subject}`,
        body: `Hi ${thread.customerName || 'there'},\n\nI wanted to follow up on my previous email. I know you're busy, so I'll keep this brief.\n\nI'm here to answer any questions you might have about the quote or our services.\n\nIs there anything specific I can help clarify?\n\nBest regards,\nYour Sales Team`,
        reasoning: 'No response in 48+ hours - gentle follow-up needed',
        timing: 'Send now'
      });
    }

    // Meeting suggestion based on journey stage
    if (journey.stage === 'consideration' && thread.messages.length >= 2) {
      suggestions.push({
        type: 'meeting',
        priority: 'medium',
        subject: `Let's schedule a quick call - ${thread.subject}`,
        body: `Hi ${thread.customerName || 'there'},\n\nI think a quick 15-minute call could help address your questions more efficiently than email.\n\nI'm available:\n• Tomorrow 10am-12pm\n• Wednesday 2pm-4pm\n• Thursday morning\n\nWhat works best for you? I'll send a calendar invite.\n\nBest regards,\nYour Sales Team`,
        reasoning: 'Multiple email exchanges - call would be more efficient',
        timing: 'Send within 24 hours'
      });
    }

    return suggestions;
  }

  private formatQuoteForEmail(quote: Quote): string {
    const total = (quote.items || []).reduce((sum, item) => sum + item.total, 0);
    return `
Quote Summary:
${(quote.items || []).map(item => `• ${item.productName} (${item.quantity}) - $${item.total.toLocaleString()}`).join('\n')}

Total: $${total.toLocaleString()}
Valid Until: ${quote.validUntil ? new Date(quote.validUntil).toLocaleDateString() : 'TBD'}

${quote.notes || ''}
    `.trim();
  }

  // ===== Thread Management =====
  createThread(message: EmailMessage): EmailThread {
    const sentiment = message.sentiment === 'urgent' ? 'neutral' : (message.sentiment || 'neutral');
    const thread: EmailThread = {
      id: this.generateId(),
      subject: message.subject,
      customerEmail: message.from,
      customerName: message.customerName,
      messages: [message],
      lastActivity: message.timestamp,
      status: 'active',
      sentiment
    };

    this.threads.set(thread.id, thread);
    this.saveToStorage();
    return thread;
  }

  addMessageToThread(threadId: string, message: EmailMessage): void {
    const thread = this.threads.get(threadId);
    if (!thread) return;

    message.threadId = threadId;
    thread.messages.push(message);
    thread.lastActivity = message.timestamp;

    // Update thread sentiment based on latest message
    if (message.sentiment && message.sentiment !== 'urgent') {
      thread.sentiment = message.sentiment;
    }

    // Update thread status
    if (message.from === thread.customerEmail) {
      thread.status = 'needs_attention';
    } else {
      thread.status = 'waiting_response';
    }

    this.saveToStorage();
  }

  getThread(threadId: string): EmailThread | undefined {
    return this.threads.get(threadId);
  }

  getAllThreads(): EmailThread[] {
    return Array.from(this.threads.values())
      .sort((a, b) => b.lastActivity.getTime() - a.lastActivity.getTime());
  }

  getThreadsByStatus(status: EmailThread['status']): EmailThread[] {
    return this.getAllThreads().filter(t => t.status === status);
  }

  linkQuoteToThread(threadId: string, quoteId: string): void {
    const thread = this.threads.get(threadId);
    if (thread) {
      thread.quoteId = quoteId;
      this.saveToStorage();
    }
  }

  // ===== Email Sending (Mock Implementation) =====
  async sendEmail(to: string, subject: string, body: string, attachments?: EmailMessage['attachments']): Promise<EmailMessage> {
    // In production, this would integrate with SendGrid, Mailgun, etc.
    const message: EmailMessage = {
      id: this.generateId(),
      from: this.integration?.fromEmail || 'sales@docuscout.com',
      to,
      subject,
      body,
      timestamp: new Date(),
      attachments,
      sentiment: 'neutral'
    };

    // Simulate API call
    await new Promise(resolve => setTimeout(resolve, 500));

    return message;
  }

  async sendQuote(quote: Quote, customerEmail: string): Promise<void> {
    const subject = `Quote #${quote.id.slice(0, 8)} - ${quote.customerName}`;
    const body = this.formatQuoteForEmail(quote);

    const message = await this.sendEmail(customerEmail, subject, body);

    // Find or create thread
    let thread = Array.from(this.threads.values())
      .find(t => t.customerEmail === customerEmail);

    if (thread) {
      this.addMessageToThread(thread.id, message);
      this.linkQuoteToThread(thread.id, quote.id);
    } else {
      thread = this.createThread(message);
      this.linkQuoteToThread(thread.id, quote.id);
    }
  }

  // ===== Utilities =====
  private generateId(): string {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
  }

  setIntegration(integration: EmailIntegration): void {
    this.integration = integration;
  }
}

export const emailService = new EmailService();
