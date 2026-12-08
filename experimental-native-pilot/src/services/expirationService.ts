import type { Quote } from '../types';

interface ExpirationAlert {
  id: string;
  quoteId: string;
  quoteNumber: string;
  customerName: string;
  validUntil: Date;
  daysRemaining: number;
  urgency: 'critical' | 'high' | 'medium' | 'low';
  message: string;
  actionRequired: string;
  createdAt: Date;
  acknowledged: boolean;
}

interface ExpirationStats {
  totalExpired: number;
  expiringToday: number;
  expiringThisWeek: number;
  expiringThisMonth: number;
  avgDaysToExpiry: number;
  expirationRate: number; // Percentage of quotes that expire
}

interface ExpirationSettings {
  alertThresholds: {
    critical: number; // Days (e.g., 1 day)
    high: number;     // Days (e.g., 3 days)
    medium: number;   // Days (e.g., 7 days)
    low: number;      // Days (e.g., 14 days)
  };
  autoFlagExpired: boolean;
  emailReminders: boolean;
  reminderDays: number[]; // Days before expiry to send reminders
}

class ExpirationService {
  private alerts: Map<string, ExpirationAlert> = new Map();
  private readonly STORAGE_KEY = 'docuscout_expiration_alerts';
  private readonly SETTINGS_KEY = 'docuscout_expiration_settings';
  private settings: ExpirationSettings;
  private checkInterval: number | null = null;

  constructor() {
    this.settings = this.loadSettings();
    this.loadAlerts();
    this.startAutoCheck();
  }

  // ===== Storage Management =====
  private loadAlerts(): void {
    const stored = localStorage.getItem(this.STORAGE_KEY);
    if (stored) {
      const data = JSON.parse(stored);
      this.alerts = new Map(
        data.map((alert: ExpirationAlert) => [alert.id, {
          ...alert,
          validUntil: new Date(alert.validUntil),
          createdAt: new Date(alert.createdAt)
        }])
      );
    }
  }

  private saveAlerts(): void {
    const data = Array.from(this.alerts.values());
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data));
  }

  private loadSettings(): ExpirationSettings {
    const stored = localStorage.getItem(this.SETTINGS_KEY);
    if (stored) {
      return JSON.parse(stored);
    }

    // Default settings
    return {
      alertThresholds: {
        critical: 1,
        high: 3,
        medium: 7,
        low: 14
      },
      autoFlagExpired: true,
      emailReminders: false,
      reminderDays: [7, 3, 1]
    };
  }

  private saveSettings(): void {
    localStorage.setItem(this.SETTINGS_KEY, JSON.stringify(this.settings));
  }

  // ===== Core Expiration Logic =====

  /**
   * Check all quotes and create/update alerts
   */
  checkQuotesForExpiration(quotes: Quote[]): ExpirationAlert[] {
    const now = new Date();
    const newAlerts: ExpirationAlert[] = [];

    // Clear old alerts for quotes that are no longer expiring
    this.alerts.clear();

    quotes.forEach(quote => {
      // Skip if already expired or sent
      if (quote.status === 'expired' || quote.status === 'sent') {
        return;
      }

      if (!quote.validUntil) {
        return;
      }

      const validUntil = new Date(quote.validUntil);
      const daysRemaining = Math.ceil((validUntil.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      // Create alert if within threshold
      if (daysRemaining <= this.settings.alertThresholds.low) {
        const alert = this.createAlert(quote, daysRemaining);
        this.alerts.set(alert.id, alert);
        newAlerts.push(alert);
      }
    });

    this.saveAlerts();
    return newAlerts;
  }

  /**
   * Auto-flag expired quotes
   */
  flagExpiredQuotes(quotes: Quote[]): Quote[] {
    if (!this.settings.autoFlagExpired) {
      return [];
    }

    const now = new Date();
    const flaggedQuotes: Quote[] = [];

    quotes.forEach(quote => {
      if (quote.status === 'expired') {
        return; // Already flagged
      }

      if (!quote.validUntil) {
        return;
      }

      const validUntil = new Date(quote.validUntil);

      if (validUntil < now && quote.status !== 'sent') {
        // Mark as expired
        quote.status = 'expired';
        flaggedQuotes.push(quote);
      }
    });

    return flaggedQuotes;
  }

  /**
   * Get all active alerts
   */
  getActiveAlerts(includeAcknowledged: boolean = false): ExpirationAlert[] {
    const alerts = Array.from(this.alerts.values());

    if (!includeAcknowledged) {
      return alerts.filter(a => !a.acknowledged);
    }

    return alerts;
  }

  /**
   * Get alerts by urgency level
   */
  getAlertsByUrgency(urgency: ExpirationAlert['urgency']): ExpirationAlert[] {
    return Array.from(this.alerts.values()).filter(a => a.urgency === urgency);
  }

  /**
   * Get alert for specific quote
   */
  getAlertForQuote(quoteId: string): ExpirationAlert | undefined {
    return Array.from(this.alerts.values()).find(a => a.quoteId === quoteId);
  }

  /**
   * Acknowledge an alert
   */
  acknowledgeAlert(alertId: string): boolean {
    const alert = this.alerts.get(alertId);
    if (alert) {
      alert.acknowledged = true;
      this.saveAlerts();
      return true;
    }
    return false;
  }

  /**
   * Dismiss an alert
   */
  dismissAlert(alertId: string): boolean {
    const deleted = this.alerts.delete(alertId);
    if (deleted) {
      this.saveAlerts();
    }
    return deleted;
  }

  /**
   * Calculate expiration statistics
   */
  calculateExpirationStats(quotes: Quote[]): ExpirationStats {
    const now = new Date();
    const oneDay = 24 * 60 * 60 * 1000;

    const expired = quotes.filter(q => {
      if (!q.validUntil) return false;
      return new Date(q.validUntil) < now && q.status !== 'sent';
    });

    const expiringToday = quotes.filter(q => {
      if (!q.validUntil || q.status === 'expired' || q.status === 'sent') return false;
      const validUntil = new Date(q.validUntil);
      const daysRemaining = Math.ceil((validUntil.getTime() - now.getTime()) / oneDay);
      return daysRemaining === 0;
    });

    const expiringThisWeek = quotes.filter(q => {
      if (!q.validUntil || q.status === 'expired' || q.status === 'sent') return false;
      const validUntil = new Date(q.validUntil);
      const daysRemaining = Math.ceil((validUntil.getTime() - now.getTime()) / oneDay);
      return daysRemaining > 0 && daysRemaining <= 7;
    });

    const expiringThisMonth = quotes.filter(q => {
      if (!q.validUntil || q.status === 'expired' || q.status === 'sent') return false;
      const validUntil = new Date(q.validUntil);
      const daysRemaining = Math.ceil((validUntil.getTime() - now.getTime()) / oneDay);
      return daysRemaining > 7 && daysRemaining <= 30;
    });

    // Average days to expiry for active quotes
    const activeQuotes = quotes.filter(q =>
      q.validUntil && q.status !== 'expired' && q.status !== 'sent'
    );

    const avgDaysToExpiry = activeQuotes.length > 0
      ? activeQuotes.reduce((sum, q) => {
          const daysRemaining = Math.ceil((new Date(q.validUntil!).getTime() - now.getTime()) / oneDay);
          return sum + Math.max(0, daysRemaining);
        }, 0) / activeQuotes.length
      : 0;

    // Expiration rate
    const totalWithValidUntil = quotes.filter(q => q.validUntil).length;
    const expirationRate = totalWithValidUntil > 0
      ? (expired.length / totalWithValidUntil) * 100
      : 0;

    return {
      totalExpired: expired.length,
      expiringToday: expiringToday.length,
      expiringThisWeek: expiringThisWeek.length,
      expiringThisMonth: expiringThisMonth.length,
      avgDaysToExpiry,
      expirationRate
    };
  }

  /**
   * Get quotes that need renewal (expired but customer is still interested)
   */
  getQuotesNeedingRenewal(quotes: Quote[]): Quote[] {
    return quotes.filter(q => {
      if (!q.validUntil) return false;
      const now = new Date();
      const validUntil = new Date(q.validUntil);
      const daysExpired = Math.ceil((now.getTime() - validUntil.getTime()) / (1000 * 60 * 60 * 24));

      // Expired within last 30 days and not rejected
      return daysExpired > 0 && daysExpired <= 30 && q.status !== 'rejected';
    });
  }

  // ===== Settings Management =====

  getSettings(): ExpirationSettings {
    return { ...this.settings };
  }

  updateSettings(updates: Partial<ExpirationSettings>): void {
    this.settings = {
      ...this.settings,
      ...updates
    };
    this.saveSettings();
  }

  // ===== Auto-Check System =====

  private startAutoCheck(): void {
    // Check every hour
    this.checkInterval = window.setInterval(() => {
      // This will be called by the app with current quotes
      console.log('Expiration service: Hourly check');
    }, 60 * 60 * 1000);
  }

  stopAutoCheck(): void {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
      this.checkInterval = null;
    }
  }

  // ===== Private Helper Methods =====

  private createAlert(quote: Quote, daysRemaining: number): ExpirationAlert {
    const urgency = this.calculateUrgency(daysRemaining);
    const message = this.generateAlertMessage(quote.customerName, daysRemaining);
    const actionRequired = this.generateActionRequired(daysRemaining);

    return {
      id: `alert_${quote.id}_${Date.now()}`,
      quoteId: quote.id,
      quoteNumber: quote.quoteNumber,
      customerName: quote.customerName,
      validUntil: new Date(quote.validUntil!),
      daysRemaining,
      urgency,
      message,
      actionRequired,
      createdAt: new Date(),
      acknowledged: false
    };
  }

  private calculateUrgency(daysRemaining: number): ExpirationAlert['urgency'] {
    if (daysRemaining <= this.settings.alertThresholds.critical) return 'critical';
    if (daysRemaining <= this.settings.alertThresholds.high) return 'high';
    if (daysRemaining <= this.settings.alertThresholds.medium) return 'medium';
    return 'low';
  }

  private generateAlertMessage(customerName: string, daysRemaining: number): string {
    if (daysRemaining <= 0) {
      return `Quote for ${customerName} has expired. Consider follow-up or renewal.`;
    } else if (daysRemaining === 1) {
      return `Quote for ${customerName} expires tomorrow. Urgent follow-up needed.`;
    } else if (daysRemaining <= 3) {
      return `Quote for ${customerName} expires in ${daysRemaining} days. Follow up soon.`;
    } else if (daysRemaining <= 7) {
      return `Quote for ${customerName} expires in ${daysRemaining} days. Schedule follow-up.`;
    } else {
      return `Quote for ${customerName} expires in ${daysRemaining} days.`;
    }
  }

  private generateActionRequired(daysRemaining: number): string {
    if (daysRemaining <= 0) {
      return 'Contact customer immediately to discuss renewal or extension';
    } else if (daysRemaining === 1) {
      return 'Call customer today to finalize decision';
    } else if (daysRemaining <= 3) {
      return 'Send reminder email and schedule call';
    } else if (daysRemaining <= 7) {
      return 'Send check-in email to customer';
    } else {
      return 'Monitor and prepare for follow-up';
    }
  }

  // ===== Utilities =====

  /**
   * Extend quote validity
   */
  extendQuoteValidity(quote: Quote, additionalDays: number): Quote {
    if (!quote.validUntil) {
      // Set validity if not present
      quote.validUntil = new Date(Date.now() + additionalDays * 24 * 60 * 60 * 1000);
    } else {
      const currentValidUntil = new Date(quote.validUntil);
      currentValidUntil.setDate(currentValidUntil.getDate() + additionalDays);
      quote.validUntil = currentValidUntil;
    }

    // Remove expired status if present
    if (quote.status === 'expired') {
      quote.status = 'pending_approval';
    }

    return quote;
  }

  /**
   * Bulk extend validity for multiple quotes
   */
  bulkExtendValidity(quotes: Quote[], additionalDays: number): Quote[] {
    return quotes.map(quote => this.extendQuoteValidity({ ...quote }, additionalDays));
  }
}

export const expirationService = new ExpirationService();
