// Interaction logging service for tracking all user actions

import { InteractionType, type InteractionMetadata, type Interaction } from '../types/interactions';

class InteractionLogger {
  private userId: string | null = null;
  private sessionId: string;
  private apiEndpoint: string;
  private queue: Interaction[] = [];
  private batchSize = 10;
  private flushInterval = 5000; // 5 seconds
  private flushTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.sessionId = this.generateSessionId();
    // Use environment variable or default to localhost for development
    this.apiEndpoint = import.meta.env.VITE_INTERACTION_API_ENDPOINT || 'http://localhost:3001/interactions';

    // Start flush timer
    this.startFlushTimer();

    // Flush on page unload
    if (typeof window !== 'undefined') {
      window.addEventListener('beforeunload', () => this.flush());
    }
  }

  setUserId(userId: string) {
    this.userId = userId;
  }

  getUserId(): string | null {
    return this.userId;
  }

  private generateSessionId(): string {
    return `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private generateInteractionId(): string {
    return `int_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  private startFlushTimer() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    this.flushTimer = setInterval(() => {
      if (this.queue.length > 0) {
        this.flush();
      }
    }, this.flushInterval);
  }

  /**
   * Log an interaction
   */
  async log(interactionType: InteractionType, metadata?: InteractionMetadata): Promise<void> {
    if (!this.userId) {
      console.warn('InteractionLogger: No userId set, skipping log');
      return;
    }

    const timestamp = Date.now();
    const interactionId = this.generateInteractionId();

    const interaction: Interaction = {
      interactionId,
      userId: this.userId,
      timestamp,
      interactionType,
      metadata: {
        ...metadata,
        userAgent: navigator.userAgent,
        screenSize: `${window.innerWidth}x${window.innerHeight}`,
      },
      sessionId: this.sessionId,
      sk: `${timestamp}#${interactionId}`, // Composite sort key
    };

    // Add to queue
    this.queue.push(interaction);

    // Flush if batch size reached
    if (this.queue.length >= this.batchSize) {
      await this.flush();
    }
  }

  /**
   * Flush the queue to the backend
   */
  async flush(): Promise<void> {
    if (this.queue.length === 0) return;

    const batch = [...this.queue];
    this.queue = [];

    try {
      const response = await fetch(this.apiEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ interactions: batch }),
      });

      if (!response.ok) {
        console.error('Failed to log interactions:', response.statusText);
        // Put failed items back in queue for retry
        this.queue.unshift(...batch);
      }
    } catch (error) {
      console.error('Error logging interactions:', error);
      // Put failed items back in queue for retry
      this.queue.unshift(...batch);
    }
  }

  /**
   * Convenience methods for common interactions
   */

  async logPageView(pagePath: string, pageTitle?: string, previousPath?: string) {
    return this.log(InteractionType.PAGE_VIEWED, {
      pagePath,
      pageTitle,
      previousPath,
    });
  }

  async logEmailViewed(emailId: string, emailSubject?: string, emailFrom?: string) {
    return this.log(InteractionType.EMAIL_VIEWED, {
      emailId,
      emailSubject,
      emailFrom,
    });
  }

  async logEmailSent(emailId: string, emailTo: string, emailSubject?: string) {
    return this.log(InteractionType.EMAIL_SENT, {
      emailId,
      emailTo,
      emailSubject,
    });
  }

  async logQuoteCreated(quoteId: string, quoteTotal: number, quoteItemCount: number) {
    return this.log(InteractionType.QUOTE_CREATED, {
      quoteId,
      quoteTotal,
      quoteItemCount,
    });
  }

  async logQuoteViewed(quoteId: string) {
    return this.log(InteractionType.QUOTE_VIEWED, {
      quoteId,
    });
  }

  async logVoiceCommand(command: string, entity?: string, transcript?: string, success?: boolean, errorMessage?: string) {
    const type = success === false
      ? InteractionType.VOICE_COMMAND_FAILED
      : InteractionType.VOICE_COMMAND_EXECUTED;

    return this.log(type, {
      voiceCommand: command,
      voiceEntity: entity,
      voiceTranscript: transcript,
      success,
      errorMessage,
    });
  }

  async logCustomerViewed(customerId: string, customerName?: string) {
    return this.log(InteractionType.CUSTOMER_VIEWED, {
      customerId,
      customerName,
    });
  }

  async logConfigUpdate(configKey: string, configValue: string) {
    return this.log(InteractionType.CONFIG_UPDATED, {
      configKey,
      configValue,
    });
  }

  async logLabelCreated(labelName: string, labelColor: string, labelInstructions: string) {
    return this.log(InteractionType.LABEL_CREATED, {
      configKey: labelName,
      configValue: JSON.stringify({ color: labelColor, instructions: labelInstructions }),
    });
  }

  /**
   * Cleanup
   */
  destroy() {
    if (this.flushTimer) {
      clearInterval(this.flushTimer);
    }
    this.flush();
  }
}

// Export singleton instance
export const interactionLogger = new InteractionLogger();
