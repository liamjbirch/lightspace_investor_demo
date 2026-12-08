/**
 * Multi-Channel Communication Service
 * Integrates with AWS SNS, Pinpoint, and third-party APIs
 */

import { getApiBaseUrl } from '../utils/env';

// Configuration - these should come from environment variables
const CONFIG = {
  apiGatewayUrl: getApiBaseUrl(),
  awsRegion: import.meta.env.VITE_AWS_REGION || 'us-east-1',
  pinpointAppId: import.meta.env.VITE_PINPOINT_APP_ID || '',
};

function getAuthHeaders(contentType = false): Record<string, string> {
  const headers: Record<string, string> = {};

  if (contentType) {
    headers['Content-Type'] = 'application/json';
  }

  const accessToken = localStorage.getItem('accessToken');
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }

  return headers;
}

export interface ChannelConfig {
  id: string;
  name: string;
  type: 'sms' | 'email' | 'voice' | 'whatsapp' | 'slack' | 'teams' | 'web';
  status: 'connected' | 'disconnected' | 'error';
  settings: {
    autoRespond?: boolean;
    sendFollowUps?: boolean;
    notifyOnQuote?: boolean;
    businessHours?: {
      enabled: boolean;
      schedule: {
        [key: string]: { start: string; end: string } | null;
      };
    };
    [key: string]: any;
  };
  setup?: {
    slashCommandUrl?: string;
    eventsUrl?: string;
    actionsUrl?: string;
  };
  credentials?: {
    [key: string]: string;
  };
  stats?: {
    today: number;
    thisWeek: number;
    successRate: number;
  };
}

export interface Message {
  id: string;
  channelType: string;
  recipient: string;
  content: string;
  timestamp: Date;
  status: 'sent' | 'delivered' | 'failed' | 'pending';
  quoteId?: string;
  metadata?: Record<string, any>;
}

export interface SendMessageRequest {
  channelType: 'sms' | 'email' | 'whatsapp' | 'voice';
  recipient: string;
  subject?: string;
  message: string;
  quoteData?: {
    quoteNumber: string;
    total: number;
    id: string;
    [key: string]: any;
  };
  mediaUrl?: string;
}

class ChannelService {
  private baseUrl: string;

  constructor() {
    this.baseUrl = CONFIG.apiGatewayUrl;
  }

  /**
   * Send SMS via Amazon SNS
   */
  async sendSMS(phoneNumber: string, message: string, quoteId?: string): Promise<Message> {
    try {
      const response = await fetch(`${this.baseUrl}/sms`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phoneNumber,
          message,
          quoteId,
        }),
      });

      if (!response.ok) {
        throw new Error(`SMS failed: ${response.statusText}`);
      }

      const result = await response.json();

      return {
        id: result.messageId,
        channelType: 'sms',
        recipient: phoneNumber,
        content: message,
        timestamp: new Date(),
        status: 'sent',
        quoteId,
      };
    } catch (error) {
      console.error('SMS Error:', error);
      throw error;
    }
  }

  /**
   * Send Email via Amazon Pinpoint
   */
  async sendEmail(
    email: string,
    subject: string,
    message: string,
    quoteData?: any
  ): Promise<Message> {
    try {
      const response = await fetch(`${this.baseUrl}/email`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          email,
          subject,
          message,
          quoteData,
        }),
      });

      if (!response.ok) {
        throw new Error(`Email failed: ${response.statusText}`);
      }

      const result = await response.json();

      return {
        id: result.messageId,
        channelType: 'email',
        recipient: email,
        content: message,
        timestamp: new Date(),
        status: 'sent',
        quoteId: quoteData?.id,
        metadata: { subject },
      };
    } catch (error) {
      console.error('Email Error:', error);
      throw error;
    }
  }

  /**
   * Send WhatsApp message via Twilio
   */
  async sendWhatsApp(
    phoneNumber: string,
    message: string,
    mediaUrl?: string
  ): Promise<Message> {
    try {
      const response = await fetch(`${this.baseUrl}/whatsapp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          phoneNumber,
          message,
          mediaUrl,
        }),
      });

      if (!response.ok) {
        throw new Error(`WhatsApp failed: ${response.statusText}`);
      }

      const result = await response.json();

      return {
        id: result.sid,
        channelType: 'whatsapp',
        recipient: phoneNumber,
        content: message,
        timestamp: new Date(),
        status: 'sent',
        metadata: { mediaUrl },
      };
    } catch (error) {
      console.error('WhatsApp Error:', error);
      throw error;
    }
  }

  /**
   * Send message through any channel
   */
  async sendMessage(request: SendMessageRequest): Promise<Message> {
    switch (request.channelType) {
      case 'sms':
        return this.sendSMS(request.recipient, request.message, request.quoteData?.id);

      case 'email':
        return this.sendEmail(
          request.recipient,
          request.subject || 'Quote Update',
          request.message,
          request.quoteData
        );

      case 'whatsapp':
        return this.sendWhatsApp(request.recipient, request.message, request.mediaUrl);

      default:
        throw new Error(`Unsupported channel type: ${request.channelType}`);
    }
  }

  /**
   * Get channel configuration
   */
  async getChannelConfig(channelId: string): Promise<ChannelConfig | null> {
    try {
      const response = await fetch(`${this.baseUrl}/channels/${channelId}`, {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });

      if (!response.ok) {
        return null;
      }

      return await response.json();
    } catch (error) {
      console.error('Get Channel Config Error:', error);
      return null;
    }
  }

  /**
   * Update channel configuration
   */
  async updateChannelConfig(channelId: string, config: Partial<ChannelConfig>): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/channels/${channelId}`, {
        method: 'PUT',
        headers: getAuthHeaders(true),
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify(config),
      });

      if (!response.ok) {
        throw new Error(`Update failed: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Update Channel Config Error:', error);
      throw error;
    }
  }

  /**
   * Connect a new channel
   */
  async connectChannel(
    channelType: string,
    credentials: Record<string, string>
  ): Promise<ChannelConfig> {
    try {
      const response = await fetch(`${this.baseUrl}/channels/connect`, {
        method: 'POST',
        headers: getAuthHeaders(true),
        credentials: 'include',
        cache: 'no-store',
        body: JSON.stringify({
          channelType,
          credentials,
        }),
      });

      if (!response.ok) {
        throw new Error(`Connection failed: ${response.statusText}`);
      }

      const data = await response.json();
      return data.config || data;
    } catch (error) {
      console.error('Connect Channel Error:', error);
      throw error;
    }
  }

  /**
   * Disconnect a channel
   */
  async disconnectChannel(channelId: string): Promise<void> {
    try {
      const response = await fetch(`${this.baseUrl}/channels/${channelId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });

      if (!response.ok) {
        throw new Error(`Disconnection failed: ${response.statusText}`);
      }
    } catch (error) {
      console.error('Disconnect Channel Error:', error);
      throw error;
    }
  }

  /**
   * Test a channel connection
   */
  async testChannel(channelId: string): Promise<{ ok: boolean; [key: string]: any }> {
    try {
      const response = await fetch(`${this.baseUrl}/channels/${channelId}/test`, {
        method: 'POST',
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });

      const data = await response.json().catch(() => ({}));
      return { ok: response.ok, ...data };
    } catch (error) {
      console.error('Test Channel Error:', error);
      return { ok: false, error: error instanceof Error ? error.message : 'Unknown error' };
    }
  }

  /**
   * Get message history for a channel
   */
  async getMessageHistory(channelId: string, limit: number = 50): Promise<Message[]> {
    try {
      const response = await fetch(
        `${this.baseUrl}/channels/${channelId}/messages?limit=${limit}`,
        {
          headers: getAuthHeaders(),
          credentials: 'include',
        }
      );

      if (!response.ok) {
        return [];
      }

      return await response.json();
    } catch (error) {
      console.error('Get Message History Error:', error);
      return [];
    }
  }

  /**
   * Get channel statistics
   */
  async getChannelStats(channelId: string): Promise<ChannelConfig['stats'] | undefined> {
    try {
      const response = await fetch(`${this.baseUrl}/channels/${channelId}/stats`, {
        headers: getAuthHeaders(),
        credentials: 'include',
        cache: 'no-store',
      });

      if (!response.ok) {
        return undefined;
      }

      const data = await response.json();
      if (
        !data ||
        data.available === false ||
        typeof data.today !== 'number' ||
        typeof data.thisWeek !== 'number' ||
        typeof data.successRate !== 'number'
      ) {
        return undefined;
      }

      return {
        today: data.today,
        thisWeek: data.thisWeek,
        successRate: data.successRate,
      };
    } catch (error) {
      console.error('Get Channel Stats Error:', error);
      return undefined;
    }
  }

  /**
   * Send quote notification through preferred channel
   */
  async sendQuoteNotification(
    customerContact: string,
    channelType: 'sms' | 'email' | 'whatsapp',
    quote: {
      quoteNumber: string;
      customerName: string;
      total: number;
      status: string;
      id: string;
    }
  ): Promise<Message> {
    const message = this.formatQuoteMessage(quote);

    return this.sendMessage({
      channelType,
      recipient: customerContact,
      subject: `Quote ${quote.quoteNumber} - ${quote.status}`,
      message,
      quoteData: quote,
    });
  }

  /**
   * Format quote data into a readable message
   */
  private formatQuoteMessage(quote: any): string {
    return `
Hello ${quote.customerName},

Your quote ${quote.quoteNumber} has been ${quote.status}.

Total Amount: $${quote.total.toLocaleString()}

View your quote: https://mydocuscout.com/quotes/${quote.id}

Thank you for your business!
DocuScout Team
    `.trim();
  }
}

// Export singleton instance
export const channelService = new ChannelService();
