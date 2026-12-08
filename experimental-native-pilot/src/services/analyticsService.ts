import type { Quote, QuoteAnalytics } from '../types';

class AnalyticsService {
  private averageMargin(quotes: Quote[]): number | null {
    if (!quotes.length || quotes.some(quote => quote.marginPercentage === null || !Number.isFinite(quote.marginPercentage))) return null;
    return quotes.reduce((sum, quote) => sum + quote.marginPercentage!, 0) / quotes.length;
  }

  /**
   * Calculate comprehensive analytics for a given quote array
   */
  calculateAnalytics(quotes: Quote[], periodStart?: Date, periodEnd?: Date): QuoteAnalytics {
    // Filter quotes by period if specified
    let filteredQuotes = quotes;
    if (periodStart || periodEnd) {
      filteredQuotes = quotes.filter(q => {
        const quoteDate = new Date(q.createdAt);
        if (periodStart && quoteDate < periodStart) return false;
        if (periodEnd && quoteDate > periodEnd) return false;
        return true;
      });
    }

    const now = new Date();
    const defaultPeriodStart = new Date(now.getFullYear(), now.getMonth(), 1); // Start of month
    const defaultPeriodEnd = now;

    // Time metrics
    const timeMetrics = this.calculateTimeMetrics(filteredQuotes);

    // Conversion metrics
    const conversionMetrics = this.calculateConversionMetrics(filteredQuotes);

    // Financial metrics
    const financialMetrics = this.calculateFinancialMetrics(filteredQuotes);

    // Productivity metrics
    const productivityMetrics = this.calculateProductivityMetrics(filteredQuotes, periodStart || defaultPeriodStart, periodEnd || defaultPeriodEnd);

    return {
      ...timeMetrics,
      ...conversionMetrics,
      ...financialMetrics,
      ...productivityMetrics,
      periodStart: periodStart || defaultPeriodStart,
      periodEnd: periodEnd || defaultPeriodEnd
    };
  }

  /**
   * Calculate time-based metrics
   */
  private calculateTimeMetrics(quotes: Quote[]) {
    const quotesWithTimes = quotes.filter(q => q.createdAt && q.updatedAt);

    // Time to create quote (difference between created and updated for first version)
    const timesToQuote = quotesWithTimes.map(q => {
      const created = new Date(q.createdAt).getTime();
      const updated = new Date(q.updatedAt).getTime();
      return (updated - created) / (1000 * 60); // minutes
    });

    // Time to approval (for approved quotes)
    const approvedQuotes = quotes.filter(q => q.status === 'approved' && q.createdAt);
    const timesToApproval = approvedQuotes.map(q => {
      const created = new Date(q.createdAt).getTime();
      const updated = new Date(q.updatedAt).getTime();
      return (updated - created) / (1000 * 60 * 60); // hours
    });

    // Time to close (sent quotes)
    const sentQuotes = quotes.filter(q => q.status === 'sent' && q.createdAt);
    const timesToClose = sentQuotes.map(q => {
      const created = new Date(q.createdAt).getTime();
      const updated = new Date(q.updatedAt).getTime();
      return (updated - created) / (1000 * 60 * 60 * 24); // days
    });

    return {
      avgTimeToQuote: timesToQuote.length > 0
        ? timesToQuote.reduce((sum, t) => sum + t, 0) / timesToQuote.length
        : 0,
      avgApprovalTime: timesToApproval.length > 0
        ? timesToApproval.reduce((sum, t) => sum + t, 0) / timesToApproval.length
        : 0,
      avgTimeToClose: timesToClose.length > 0
        ? timesToClose.reduce((sum, t) => sum + t, 0) / timesToClose.length
        : 0
    };
  }

  /**
   * Calculate conversion/win rate metrics
   */
  private calculateConversionMetrics(quotes: Quote[]) {
    const totalQuotes = quotes.length;
    const quotesApproved = quotes.filter(q => q.status === 'approved').length;
    const quotesSent = quotes.filter(q => q.status === 'sent').length;
    const quotesExpired = quotes.filter(q => q.status === 'expired').length;

    // Win rate = (sent / total) * 100
    // Sent quotes are assumed to be won deals
    const winRate = totalQuotes > 0 ? (quotesSent / totalQuotes) * 100 : 0;

    return {
      totalQuotes,
      quotesApproved,
      quotesSent,
      quotesExpired,
      winRate
    };
  }

  /**
   * Calculate financial metrics
   */
  private calculateFinancialMetrics(quotes: Quote[]) {
    const totalQuoteValue = quotes.reduce((sum, q) => sum + q.total, 0);
    const avgQuoteValue = quotes.length > 0 ? totalQuoteValue / quotes.length : 0;

    const totalDiscount = quotes.reduce((sum, q) => sum + q.discount, 0);
    const avgDiscount = quotes.length > 0
      ? quotes.reduce((sum, q) => sum + q.discountPercentage, 0) / quotes.length
      : 0;

    const avgMargin = this.averageMargin(quotes);

    return {
      totalQuoteValue,
      avgQuoteValue,
      totalDiscount,
      avgDiscount,
      avgMargin
    };
  }

  /**
   * Calculate productivity metrics
   */
  private calculateProductivityMetrics(quotes: Quote[], periodStart: Date, periodEnd: Date) {
    // Quotes per rep
    const quotesPerRep: Record<string, number> = {};
    quotes.forEach(q => {
      const rep = q.createdBy || 'Unknown';
      quotesPerRep[rep] = (quotesPerRep[rep] || 0) + 1;
    });

    // Quotes per day
    const periodDays = Math.max(1, Math.ceil((periodEnd.getTime() - periodStart.getTime()) / (1000 * 60 * 60 * 24)));
    const quotesPerDay = quotes.length / periodDays;

    return {
      quotesPerRep,
      quotesPerDay
    };
  }

  /**
   * Get trend data for time series charting
   */
  getTrendData(quotes: Quote[], periodDays: number = 30) {
    const now = new Date();
    const startDate = new Date(now.getTime() - periodDays * 24 * 60 * 60 * 1000);

    // Group quotes by day
    const dailyData: Record<string, {
      date: string;
      quotes: number;
      value: number;
      avgMargin: number | null;
    }> = {};

    // Initialize all days with zeros
    for (let i = 0; i < periodDays; i++) {
      const date = new Date(startDate.getTime() + i * 24 * 60 * 60 * 1000);
      const dateKey = date.toISOString().split('T')[0];
      dailyData[dateKey] = {
        date: dateKey,
        quotes: 0,
        value: 0,
        avgMargin: null
      };
    }

    // Fill in actual data
    quotes.forEach(quote => {
      const date = new Date(quote.createdAt);
      if (date >= startDate && date <= now) {
        const dateKey = date.toISOString().split('T')[0];
        if (dailyData[dateKey]) {
          dailyData[dateKey].quotes++;
          dailyData[dateKey].value += quote.total;
        }
      }
    });

    // Calculate average margins
    Object.keys(dailyData).forEach(dateKey => {
      const dayQuotes = quotes.filter(q => {
        const date = new Date(q.createdAt).toISOString().split('T')[0];
        return date === dateKey;
      });

      if (dayQuotes.length > 0) {
        dailyData[dateKey].avgMargin =
          this.averageMargin(dayQuotes);
      }
    });

    return Object.values(dailyData).sort((a, b) => a.date.localeCompare(b.date));
  }

  /**
   * Get top performers (reps with best metrics)
   */
  getTopPerformers(quotes: Quote[], limit: number = 5) {
    const repMetrics: Record<string, {
      rep: string;
      quotesCreated: number;
      totalValue: number;
      avgValue: number;
      winRate: number;
      avgMargin: number | null;
    }> = {};

    quotes.forEach(quote => {
      const rep = quote.createdBy || 'Unknown';

      if (!repMetrics[rep]) {
        repMetrics[rep] = {
          rep,
          quotesCreated: 0,
          totalValue: 0,
          avgValue: 0,
          winRate: 0,
          avgMargin: null
        };
      }

      repMetrics[rep].quotesCreated++;
      repMetrics[rep].totalValue += quote.total;
    });

    // Calculate averages
    Object.values(repMetrics).forEach(metrics => {
      const repQuotes = quotes.filter(q => (q.createdBy || 'Unknown') === metrics.rep);
      metrics.avgValue = metrics.totalValue / metrics.quotesCreated;
      metrics.winRate = (repQuotes.filter(q => q.status === 'sent').length / repQuotes.length) * 100;
      metrics.avgMargin = this.averageMargin(repQuotes);
    });

    return Object.values(repMetrics)
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, limit);
  }

  /**
   * Get expiring quotes (quotes that will expire soon)
   */
  getExpiringQuotes(quotes: Quote[], daysThreshold: number = 7): Quote[] {
    const now = new Date();
    const thresholdDate = new Date(now.getTime() + daysThreshold * 24 * 60 * 60 * 1000);

    return quotes.filter(q => {
      if (!q.validUntil || q.status === 'sent' || q.status === 'expired') {
        return false;
      }

      const validUntil = new Date(q.validUntil);
      return validUntil >= now && validUntil <= thresholdDate;
    });
  }

  /**
   * Get expired quotes that need attention
   */
  getExpiredQuotes(quotes: Quote[]): Quote[] {
    const now = new Date();

    return quotes.filter(q => {
      if (!q.validUntil || q.status === 'sent' || q.status === 'expired') {
        return false;
      }

      const validUntil = new Date(q.validUntil);
      return validUntil < now;
    });
  }

  /**
   * Calculate health score for the quoting process (0-100)
   */
  calculateHealthScore(quotes: Quote[]): number {
    if (quotes.length === 0) return 50; // Neutral score

    let score = 50; // Start at neutral

    // Factor 1: Win rate (30 points max)
    const winRate = (quotes.filter(q => q.status === 'sent').length / quotes.length) * 100;
    if (winRate > 40) score += 30;
    else if (winRate > 30) score += 20;
    else if (winRate > 20) score += 10;

    // Factor 2: Average margin (25 points max)
    const avgMargin = this.averageMargin(quotes);
    if (avgMargin !== null && avgMargin > 30) score += 25;
    else if (avgMargin !== null && avgMargin > 25) score += 20;
    else if (avgMargin !== null && avgMargin > 20) score += 15;
    else if (avgMargin !== null && avgMargin > 15) score += 10;

    // Factor 3: Expired quote rate (penalty)
    const expiredRate = (quotes.filter(q => q.status === 'expired').length / quotes.length) * 100;
    if (expiredRate > 20) score -= 20;
    else if (expiredRate > 10) score -= 10;

    // Factor 4: Approval efficiency (15 points max)
    const approvalRate = (quotes.filter(q => q.status === 'approved' || q.status === 'sent').length / quotes.length) * 100;
    if (approvalRate > 70) score += 15;
    else if (approvalRate > 50) score += 10;
    else if (approvalRate > 30) score += 5;

    // Clamp to 0-100
    return Math.max(0, Math.min(100, score));
  }

  /**
   * Calculate week-over-week change for a metric
   */
  calculateWeekOverWeekChange(quotes: Quote[]): {
    thisWeekCount: number;
    lastWeekCount: number;
    change: number;
    changePercentage: number;
  } {
    const now = new Date();
    
    // Get the start of this week (Monday)
    const dayOfWeek = now.getDay();
    const daysToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1;
    const thisWeekStart = new Date(now);
    thisWeekStart.setDate(now.getDate() - daysToMonday);
    thisWeekStart.setHours(0, 0, 0, 0);

    // Get the start of last week
    const lastWeekEnd = new Date(thisWeekStart);
    lastWeekEnd.setDate(thisWeekStart.getDate() - 1);
    const lastWeekStart = new Date(lastWeekEnd);
    lastWeekStart.setDate(lastWeekEnd.getDate() - 6);
    lastWeekStart.setHours(0, 0, 0, 0);

    // Count quotes in this week
    const thisWeekCount = quotes.filter(q => {
      const date = new Date(q.createdAt);
      return date >= thisWeekStart && date <= now;
    }).length;

    // Count quotes in last week
    const lastWeekCount = quotes.filter(q => {
      const date = new Date(q.createdAt);
      return date >= lastWeekStart && date <= lastWeekEnd;
    }).length;

    const change = thisWeekCount - lastWeekCount;
    const changePercentage = lastWeekCount > 0 
      ? ((thisWeekCount - lastWeekCount) / lastWeekCount) * 100
      : (thisWeekCount > 0 ? 100 : 0);

    return {
      thisWeekCount,
      lastWeekCount,
      change,
      changePercentage
    };
  }
}

export const analyticsService = new AnalyticsService();
