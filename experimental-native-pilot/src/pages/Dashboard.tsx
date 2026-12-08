import { formatMargin, formatGrossProfit } from '../utils/quoteProfitability';
import { useState, useMemo, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Search,
  Sparkles,
  Clock,
  CheckCircle2,
  XCircle,
  Zap,
  Filter,
  AlertCircle,
  TrendingUp,
  X,
  ThumbsUp,
  ThumbsDown,
  Send,
  Package,
  RotateCcw,
  History,
  BarChart3,
  Mail,
  Calendar,
  ChevronDown,
  Check,
} from 'lucide-react';
import { format } from 'date-fns';
import { useApp } from '../context/AppContext';
import type { Quote, AuditLog } from '../types';
import Analytics from './Analytics';
import Channels from './Channels';
import { interactionLogger } from '../services/interactionLogger';
import { InteractionType } from '../types/interactions';
import { quotesAPI } from '../services/apiService';

type DashboardTab = 'quotes' | 'analytics' | 'channels';
type TimeFilter = 'all' | 'today' | 'week' | 'month' | 'custom';

export default function Dashboard() {
  
  const { quotes, approveQuote, rejectQuote, sendQuote, reopenQuote, getQuoteAuditLogs, loadQuotes } = useApp();
  
  const [, setSearchParams] = useSearchParams();
  const initialTab = 'analytics' as DashboardTab;
  const [activeTab, setActiveTab] = useState<DashboardTab>(initialTab);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<Quote['status'] | 'all'>('all');
  const [selectedQuote, setSelectedQuote] = useState<Quote | null>(null);

  // Date filtering state
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('today');
  const [showTimeDropdown, setShowTimeDropdown] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Email response modal state
  const [showEmailResponse, setShowEmailResponse] = useState(false);
  const [emailAction, setEmailAction] = useState<'approve' | 'reject' | null>(null);
  const [emailTo, setEmailTo] = useState('');
  const [emailSubject, setEmailSubject] = useState('');
  const [emailBody, setEmailBody] = useState('');
  const [isSendingEmail, setIsSendingEmail] = useState(false);

  const handleTabChange = async (tab: DashboardTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });

    // Log tab change
    await interactionLogger.logPageView(`/dashboard?tab=${tab}`, `Dashboard - ${tab}`);
  };

  // Get date range based on time filter
  const getDateRange = (): { startDate?: Date; endDate?: Date } => {
    const now = new Date();

    switch (timeFilter) {
      case 'today':
        const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        return { startDate: startOfToday };

      case 'week':
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - 7);
        return { startDate: startOfWeek };

      case 'month':
        const startOfMonth = new Date(now);
        startOfMonth.setDate(now.getDate() - 30);
        return { startDate: startOfMonth };

      case 'custom':
        if (customStartDate || customEndDate) {
          return {
            startDate: customStartDate ? new Date(customStartDate) : undefined,
            endDate: customEndDate ? new Date(customEndDate) : undefined,
          };
        }
        return {};

      default:
        return {};
    }
  };

  // Handle time filter change
  const handleTimeFilterChange = async (filter: TimeFilter) => {
    setTimeFilter(filter);
    setShowTimeDropdown(false);
    if (filter !== 'custom') {
      setShowDatePicker(false);
      setCustomStartDate('');
      setCustomEndDate('');
    } else {
      setShowDatePicker(true);
    }

    // Log filter change
    await interactionLogger.log(InteractionType.PAGE_VIEWED, {
      pagePath: '/dashboard',
      filterType: 'time',
      filterValue: filter,
    });
  };

  // Apply custom date range
  const applyCustomDateRange = () => {
    if (customStartDate || customEndDate) {
      setShowDatePicker(false);
    }
  };

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (showTimeDropdown && !target.closest('.time-filter-dropdown')) {
        setShowTimeDropdown(false);
      }
    };

    if (showTimeDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showTimeDropdown]);

  // Load quotes when switching to quotes tab
  useEffect(() => {
    if (activeTab === 'quotes') {
      
      loadQuotes();
    }
  }, [activeTab]); // Solo depender de activeTab, no de loadQuotes

  // Filter quotes with date range
  const filteredQuotes = useMemo(() => {
    try {
      const dateRange = getDateRange();

      return quotes.filter(quote => {
        try {
          const matchesSearch = searchTerm === '' ||
            quote.customerName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
            quote.quoteNumber?.toLowerCase().includes(searchTerm.toLowerCase());

          const matchesStatus = statusFilter === 'all' || quote.status === statusFilter;

          // Date filter
          let matchesDate = true;
          if (timeFilter !== 'all' && quote.createdAt) {
            const quoteDate = quote.createdAt instanceof Date ? quote.createdAt : new Date(quote.createdAt);

            // Validate date
            if (isNaN(quoteDate.getTime())) {
              console.warn('Invalid quote date:', quote.createdAt);
              return matchesSearch && matchesStatus; // Skip date filtering for invalid dates
            }

            if (dateRange.startDate) {
              matchesDate = matchesDate && quoteDate >= dateRange.startDate;
            }

            if (dateRange.endDate) {
              const endOfDay = new Date(dateRange.endDate);
              endOfDay.setHours(23, 59, 59, 999);
              matchesDate = matchesDate && quoteDate <= endOfDay;
            }
          }

          return matchesSearch && matchesStatus && matchesDate;
        } catch (error) {
          console.error('Error filtering quote:', quote.id, error);
          return false; // Exclude quotes that cause errors
        }
      });
    } catch (error) {
      console.error('Error in filteredQuotes:', error);
      return quotes; // Return all quotes if filtering fails completely
    }
  }, [quotes, searchTerm, statusFilter, timeFilter, customStartDate, customEndDate]);

  // Activity stats based on selected date range
  const todayStats = useMemo(() => {
    try {
      // Filter quotes by date range
      const dateFilteredQuotes = quotes.filter(q => {
        try {
          if (timeFilter === 'all') return true;
          if (!q.createdAt) return false;

          const quoteDate = q.createdAt instanceof Date ? q.createdAt : new Date(q.createdAt);

          // Validate date
          if (isNaN(quoteDate.getTime())) {
            console.warn('Invalid quote date in stats:', q.createdAt);
            return false;
          }

          const now = new Date();

          // Handle each time filter case
          if (timeFilter === 'today') {
            const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
            return quoteDate >= startOfToday;
          }

          if (timeFilter === 'week') {
            const startOfWeek = new Date(now);
            startOfWeek.setDate(now.getDate() - 7);
            return quoteDate >= startOfWeek;
          }

          if (timeFilter === 'month') {
            const startOfMonth = new Date(now);
            startOfMonth.setDate(now.getDate() - 30);
            return quoteDate >= startOfMonth;
          }

          if (timeFilter === 'custom') {
            let matchesDate = true;

            if (customStartDate) {
              const startDate = new Date(customStartDate);
              matchesDate = matchesDate && quoteDate >= startDate;
            }

            if (customEndDate) {
              const endDate = new Date(customEndDate);
              endDate.setHours(23, 59, 59, 999);
              matchesDate = matchesDate && quoteDate <= endDate;
            }

            return matchesDate;
          }

          return true;
        } catch (error) {
          console.error('Error filtering quote in stats:', q.id, error);
          return false;
        }
      });

      const pending = dateFilteredQuotes.filter(q => q.status === 'pending_approval').length;
      const needsAttention = dateFilteredQuotes.filter(q =>
        q.status === 'draft' || q.status === 'pending_approval'
      ).length;
      const recentWins = dateFilteredQuotes.filter(q =>
        q.status === 'approved' || q.status === 'sent'
      ).length;

      return {
        created: dateFilteredQuotes.length,
        pending,
        needsAttention,
        recentWins,
      };
    } catch (error) {
      console.error('Error calculating stats:', error);
      return {
        created: 0,
        pending: 0,
        needsAttention: 0,
        recentWins: 0,
      };
    }
  }, [quotes, timeFilter, customStartDate, customEndDate]);

  // Recent quotes (last 8)
  const recentQuotes = useMemo(() => {
    return [...filteredQuotes]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 8);
  }, [filteredQuotes]);

  const handleApprove = async (quote: Quote) => {
    // First approve the quote
    approveQuote(quote.id);

    // Log quote approval
    await interactionLogger.log(InteractionType.QUOTE_APPROVED, {
      quoteId: quote.id,
      quoteTotal: quote.total,
      quoteItemCount: quote.items?.length || 0,
      customerName: quote.customerName,
    });

    // Open email response modal with pre-filled content
    setEmailAction('approve');
    setEmailTo(quote.customerEmail || '');
    setEmailSubject(`Quote Approved - ${quote.quoteNumber}`);
    setEmailBody(`Dear ${quote.customerName},

Great news! Your quote ${quote.quoteNumber} has been approved.

Quote Details:
- Total: $${quote.total.toLocaleString()}
- Items: ${quote.items?.length || 0}

We're excited to move forward with your order. Please let us know if you have any questions.

Best regards,
Your Team`);
    setShowEmailResponse(true);
    setSelectedQuote(null);
  };

  const handleReject = async (quote: Quote, reason?: string) => {
    // First reject the quote
    rejectQuote(quote.id, reason);

    // Log quote rejection
    await interactionLogger.log(InteractionType.QUOTE_DELETED, {
      quoteId: quote.id,
      quoteTotal: quote.total,
      reason: reason || 'No reason provided',
      customerName: quote.customerName,
    });

    // Open email response modal with pre-filled content
    setEmailAction('reject');
    setEmailTo(quote.customerEmail || '');
    setEmailSubject(`Quote Update - ${quote.quoteNumber}`);
    setEmailBody(`Dear ${quote.customerName},

Thank you for your interest in ${quote.quoteNumber}.

${reason ? `Unfortunately, we are unable to proceed with this quote at this time. Reason: ${reason}` : 'We are currently unable to proceed with this quote.'}

We appreciate your understanding and hope to work with you in the future.

Best regards,
Your Team`);
    setShowEmailResponse(true);
    setSelectedQuote(null);
  };

  const handleSendEmail = async () => {
    if (!emailTo || !emailSubject || !emailBody) {
      alert('Please fill in all email fields');
      return;
    }

    setIsSendingEmail(true);

    // Log email sending
    await interactionLogger.log(InteractionType.EMAIL_SENT, {
      emailTo,
      emailSubject,
      emailAction: emailAction || 'general',
    });

    // Simulate sending email (in production, this would call an API)
    setTimeout(() => {
      setIsSendingEmail(false);
      setShowEmailResponse(false);

      // Reset email fields
      setEmailAction(null);
      setEmailTo('');
      setEmailSubject('');
      setEmailBody('');

      alert(`Email ${emailAction === 'approve' ? 'approval' : 'rejection'} notification sent successfully!`);
    }, 1000);
  };

  const handleSendToSAP = async (quote: Quote, system?: string) => {
    sendQuote(quote.id, system);

    // Log quote sending
    await interactionLogger.log(InteractionType.QUOTE_SENT, {
      quoteId: quote.id,
      quoteTotal: quote.total,
      system: system || 'default',
      customerName: quote.customerName,
    });

    setSelectedQuote(null);
  };

  const handleReopen = async (quote: Quote, reason: string) => {
    reopenQuote(quote.id, reason);

    // Log quote reopening
    await interactionLogger.log(InteractionType.QUOTE_EDITED, {
      quoteId: quote.id,
      action: 'reopened',
      reason,
      customerName: quote.customerName,
    });

    // Refresh the selected quote to show updated state
    const updatedQuote = quotes.find(q => q.id === quote.id);
    if (updatedQuote) {
      setSelectedQuote(updatedQuote);
    }
  };

  // Voice command listener
  useEffect(() => {
    const handleVoiceCommand = (event: any) => {
      const command = event.detail;

      // Only process if we have a selected quote
      if (!selectedQuote) {
        return;
      }

      switch (command.intent) {
        case 'approve_quote':
          if (selectedQuote.status === 'draft' || selectedQuote.status === 'pending_approval') {
            handleApprove(selectedQuote);
          }
          break;

        case 'reject_quote':
          if (selectedQuote.status === 'draft' || selectedQuote.status === 'pending_approval') {
            handleReject(selectedQuote);
          }
          break;

        case 'send_quote':
          if (selectedQuote.status === 'approved') {
            handleSendToSAP(selectedQuote);
          }
          break;

        case 'close_modal':
          setSelectedQuote(null);
          break;
      }
    };

    window.addEventListener('voiceCommand', handleVoiceCommand);
    return () => window.removeEventListener('voiceCommand', handleVoiceCommand);
  }, [selectedQuote]);

  return (
    <div className="relative">
      {/* Quote Detail Modal */}
      {selectedQuote && (
        <QuoteDetailModal
          quote={selectedQuote}
          onClose={() => setSelectedQuote(null)}
          onApprove={handleApprove}
          onReject={handleReject}
          onSendToSAP={handleSendToSAP}
          onReopen={handleReopen}
          auditLogs={getQuoteAuditLogs(selectedQuote.id)}
        />
      )}

      {/* Email Response Modal */}
      {showEmailResponse && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl border border-gray-200 max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <div className="flex items-center gap-3">
                <div className={`w-10 h-10 rounded-full flex items-center justify-center ${emailAction === 'approve' ? 'bg-green-100' : 'bg-red-100'}`}>
                  <Mail className={`w-5 h-5 ${emailAction === 'approve' ? 'text-green-600' : 'text-red-600'}`} strokeWidth={2} />
                </div>
                <div>
                  <h3 className="text-[24px] font-semibold text-gray-900">
                    {emailAction === 'approve' ? 'Send Approval Email' : 'Send Rejection Email'}
                  </h3>
                  <p className="text-[13px] text-gray-600">Review and send customer notification</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setShowEmailResponse(false);
                  setEmailAction(null);
                  setEmailTo('');
                  setEmailSubject('');
                  setEmailBody('');
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            {/* Email Form */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* To Field */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">To</label>
                <input
                  type="email"
                  value={emailTo}
                  onChange={(e) => setEmailTo(e.target.value)}
                  placeholder="customer@example.com"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
                />
              </div>

              {/* Subject Field */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Subject</label>
                <input
                  type="text"
                  value={emailSubject}
                  onChange={(e) => setEmailSubject(e.target.value)}
                  placeholder="Email subject"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
                />
              </div>

              {/* Body Field */}
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Message</label>
                <textarea
                  value={emailBody}
                  onChange={(e) => setEmailBody(e.target.value)}
                  placeholder="Write your message..."
                  rows={12}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all resize-none"
                />
              </div>
            </div>

            {/* Actions */}
            <div className="p-6 border-t border-gray-200 flex items-center gap-3">
              <button
                onClick={() => {
                  setShowEmailResponse(false);
                  setEmailAction(null);
                  setEmailTo('');
                  setEmailSubject('');
                  setEmailBody('');
                }}
                className="flex-1 px-6 py-3 bg-gray-50 border border-gray-200 text-gray-900 text-[15px] font-semibold rounded-full hover:bg-white transition-all"
              >
                Skip Email
              </button>
              <button
                onClick={handleSendEmail}
                disabled={isSendingEmail || !emailTo || !emailSubject || !emailBody}
                className={`flex-1 px-6 py-3 text-white text-[15px] font-semibold rounded-full transition-all duration-300 flex items-center justify-center gap-2 ${
                  emailAction === 'approve'
                    ? 'bg-green-600 hover:bg-green-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                } disabled:opacity-50 disabled:cursor-not-allowed`}
              >
                {isSendingEmail ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" strokeWidth={2.5} />
                    Send Email
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section - Enhanced Apple 2025 Design */}
      <section className="mb-10 sm:mb-12 lg:mb-14">
        {/* Dashboard Tabs */}
        <div className="flex items-center justify-between gap-4 mb-6">
          {/* Dashboard Tabs */}
          <div className="flex items-center gap-2 overflow-x-auto">
            <button
              onClick={() => handleTabChange('analytics')}
              className={`
                group relative flex items-center gap-2.5 px-4 sm:px-5 py-2.5 sm:py-3 rounded-full text-[13px] sm:text-[14px] font-semibold tracking-tight transition-all duration-500 ease-out tap-target gpu-accelerated whitespace-nowrap
                ${activeTab === 'analytics'
                  ? 'text-white'
                  : 'text-gray-600 hover:text-gray-900'
                }
              `}
            >
              {/* Active Background */}
              {activeTab === 'analytics' && (
                <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full gpu-accelerated" />
              )}

              {/* Hover Background */}
              {activeTab !== 'analytics' && (
                <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300 gpu-accelerated" />
              )}

              {/* Icon */}
              <BarChart3
                className={`w-4 h-4 sm:w-4.5 sm:h-4.5 relative z-10 transition-all duration-300 ${activeTab === 'analytics' ? 'scale-100' : 'group-hover:scale-110'}`}
                strokeWidth={2.5}
              />

              {/* Label */}
              <span className="relative z-10">Analytics</span>
            </button>
          </div>
        </div>
      </section>

      {/* Tab Content */}
      {activeTab === 'quotes' && (
        <>
        {/* Today's Activity Section - Enhanced */}
        <section className="mb-8 sm:mb-10 lg:mb-12">
        <div className="relative bg-gradient-to-br from-gray-50 to-white rounded-2xl border border-gray-200 p-6 sm:p-8 lg:p-10 shadow-sm">
          <div className="flex flex-col gap-8">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div>
                <p className="text-sm text-gray-600 mb-3 uppercase tracking-wider font-semibold">
                  {timeFilter === 'all' && 'All Time Activity'}
                  {timeFilter === 'today' && "Today's Activity"}
                  {timeFilter === 'week' && 'Last 7 Days Activity'}
                  {timeFilter === 'month' && 'Last 30 Days Activity'}
                  {timeFilter === 'custom' && 'Custom Range Activity'}
                </p>
                <h2 className="text-[24px] sm:text-[28px] font-bold text-gray-900 tracking-tight">
                  {todayStats.created} {todayStats.created === 1 ? 'Quote' : 'Quotes'} Created
                </h2>
              </div>

              {/* Time Filter Dropdown */}
              <div className="relative time-filter-dropdown">
                <button
                  onClick={() => setShowTimeDropdown(!showTimeDropdown)}
                  className="flex items-center justify-between gap-3 px-6 py-4 bg-white border border-gray-300 rounded-2xl text-base font-medium text-gray-700 hover:bg-gray-50 transition-all duration-300 min-w-[200px] shadow-sm"
                >
                  <div className="flex items-center gap-3">
                    <Calendar className="w-5 h-5" strokeWidth={2.5} />
                    <span>
                      {timeFilter === 'all' && 'All Time'}
                      {timeFilter === 'today' && 'Today'}
                      {timeFilter === 'week' && 'Last 7 Days'}
                      {timeFilter === 'month' && 'Last 30 Days'}
                      {timeFilter === 'custom' && 'Custom Range'}
                    </span>
                  </div>
                  <ChevronDown className="w-5 h-5" strokeWidth={2.5} />
                </button>

                {showTimeDropdown && (
                  <div className="absolute top-full right-0 mt-2 bg-white rounded-2xl border border-gray-200/80 shadow-2xl z-50 overflow-hidden min-w-[240px]">
                    <div className="p-2">
                      {(['all', 'today', 'week', 'month', 'custom'] as TimeFilter[]).map((filter) => (
                        <button
                          key={filter}
                          onClick={() => handleTimeFilterChange(filter)}
                          className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm transition-all ${
                            timeFilter === filter
                              ? 'bg-blue-50 text-blue-900 font-semibold'
                              : 'text-gray-700 hover:bg-gray-50'
                          }`}
                        >
                          <Clock className="w-4 h-4" strokeWidth={2.5} />
                          <span className="flex-1 text-left">
                            {filter === 'all' && 'All Time'}
                            {filter === 'today' && 'Today'}
                            {filter === 'week' && 'Last 7 Days'}
                            {filter === 'month' && 'Last 30 Days'}
                            {filter === 'custom' && 'Custom Range...'}
                          </span>
                          {timeFilter === filter && (
                            <Check className="w-4 h-4" strokeWidth={2.5} />
                          )}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Custom Date Picker */}
            {showDatePicker && timeFilter === 'custom' && (
              <div className="p-5 bg-white border border-gray-200 rounded-2xl space-y-4 shadow-sm">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">Start Date</label>
                    <input
                      type="date"
                      value={customStartDate}
                      onChange={(e) => setCustomStartDate(e.target.value)}
                      className="w-full px-4 py-3 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-gray-700 mb-2">End Date</label>
                    <input
                      type="date"
                      value={customEndDate}
                      onChange={(e) => setCustomEndDate(e.target.value)}
                      className="w-full px-4 py-3 text-sm border border-gray-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                </div>
                <button
                  onClick={applyCustomDateRange}
                  disabled={!customStartDate && !customEndDate}
                  className="w-full px-5 py-3 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed shadow-md hover:shadow-lg"
                >
                  Apply Date Range
                </button>
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {todayStats.needsAttention > 0 && (
                <div className="flex items-center gap-4 px-6 py-5 bg-gradient-to-br from-orange-50 to-orange-100/50 rounded-2xl border border-orange-200/50 shadow-sm">
                  <div className="w-12 h-12 bg-orange-500 rounded-xl flex items-center justify-center flex-shrink-0">
                    <AlertCircle className="w-6 h-6 text-white" strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-3xl font-bold text-orange-900 leading-none mb-1">
                      {todayStats.needsAttention}
                    </p>
                    <p className="text-sm font-medium text-orange-700">
                      Need Attention
                    </p>
                  </div>
                </div>
              )}

              {todayStats.recentWins > 0 && (
                <div className="flex items-center gap-4 px-6 py-5 bg-gradient-to-br from-green-50 to-green-100/50 rounded-2xl border border-green-200/50 shadow-sm">
                  <div className="w-12 h-12 bg-green-500 rounded-xl flex items-center justify-center flex-shrink-0">
                    <TrendingUp className="w-6 h-6 text-white" strokeWidth={2.5} />
                  </div>
                  <div>
                    <p className="text-3xl font-bold text-green-900 leading-none mb-1">
                      {todayStats.recentWins}
                    </p>
                    <p className="text-sm font-medium text-green-700">
                      {timeFilter === 'all' && 'Total Wins'}
                      {timeFilter === 'today' && 'Wins Today'}
                      {timeFilter === 'week' && 'Wins This Week'}
                      {timeFilter === 'month' && 'Wins This Month'}
                      {timeFilter === 'custom' && 'Wins in Range'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Search & Filters - Enhanced */}
      <section className="mb-6 sm:mb-8">
        <div className="relative bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 shadow-sm">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-4">
            {/* Search */}
            <div className="flex-1 relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4.5 h-4.5 text-gray-400" strokeWidth={2.5} />
              <input
                type="text"
                placeholder="Search customers or quote numbers..."
                value={searchTerm}
                onChange={async (e) => {
                  setSearchTerm(e.target.value);
                  // Log search if user types more than 2 characters
                  if (e.target.value.length > 2) {
                    await interactionLogger.log(InteractionType.PAGE_VIEWED, {
                      pagePath: '/dashboard',
                      searchTerm: e.target.value,
                      filterType: 'search',
                    });
                  }
                }}
                className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-[15px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all"
              />
            </div>

            {/* Status Filter */}
            <div className="relative">
              <select
                value={statusFilter}
                onChange={async (e) => {
                  setStatusFilter(e.target.value as any);
                  // Log status filter change
                  await interactionLogger.log(InteractionType.PAGE_VIEWED, {
                    pagePath: '/dashboard',
                    filterType: 'status',
                    filterValue: e.target.value,
                  });
                }}
                className="w-full sm:w-auto pl-4 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-xl text-[14px] text-gray-900 font-medium focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all appearance-none cursor-pointer"
              >
                <option value="all">All Status</option>
                <option value="draft">Draft</option>
                <option value="pending_approval">Pending</option>
                <option value="approved">Approved</option>
                <option value="sent">Sent</option>
                <option value="rejected">Rejected</option>
              </select>
              <Filter className="absolute right-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" strokeWidth={2.5} />
            </div>
          </div>
        </div>
      </section>

      {/* Recent Activity */}
      <section>
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-3xl font-bold tracking-tight text-gray-900">
            Recent Activity
          </h2>
          <span className="px-4 py-2 bg-gray-100 text-gray-700 rounded-full text-[13px] font-semibold">
            {filteredQuotes.length} {filteredQuotes.length === 1 ? 'quote' : 'quotes'}
          </span>
        </div>

        {recentQuotes.length === 0 ? (
          <div className="relative bg-gradient-to-br from-gray-50 to-white rounded-2xl border border-gray-200 p-16 text-center shadow-sm">
            <h3 className="text-3xl font-bold text-gray-900 mb-4">
              No quotes yet
            </h3>
            <p className="text-lg text-gray-600 mb-10 max-w-md mx-auto">
              Start creating quotes with voice commands or the visual builder
            </p>
            <Link
              to="/new"
              className="inline-flex items-center gap-3 px-8 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white text-base font-semibold rounded-2xl hover:from-blue-700 hover:to-blue-800 hover:scale-[1.02] active:scale-[0.98] transition-all duration-300 shadow-lg hover:shadow-xl"
            >
              <Zap className="w-5 h-5" strokeWidth={2.5} />
              Create Your First Quote
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {recentQuotes.map((quote) => (
              <QuoteRow
                key={quote.id}
                quote={quote}
                onClick={async () => {
                  setSelectedQuote(quote);
                  const detailResult = await quotesAPI.getById(quote.id);
                  if (detailResult.success && detailResult.data) {
                    setSelectedQuote(detailResult.data);
                  }
                  // Log quote viewing
                  await interactionLogger.logQuoteViewed(quote.id);
                }}
              />
            ))}
          </div>
        )}
      </section>
        </>
      )}

      {/* Analytics Tab */}
      {activeTab === 'analytics' && <Analytics />}

      {/* Channels Tab */}
      {activeTab === 'channels' && <Channels />}
    </div>
  );
}

// Components

function QuoteRow({ quote, onClick }: { quote: Quote; onClick: () => void }) {
  const statusConfig: Record<Quote['status'], {
    icon: any;
    label: string;
    color: string;
  }> = {
    draft: {
      icon: Clock,
      label: 'Draft',
      color: 'bg-gray-100 text-gray-700',
    },
    pending_approval: {
      icon: Clock,
      label: 'Pending',
      color: 'bg-orange-100 text-orange-700',
    },
    approved: {
      icon: CheckCircle2,
      label: 'Approved',
      color: 'bg-green-100 text-green-700',
    },
    rejected: {
      icon: XCircle,
      label: 'Rejected',
      color: 'bg-red-100 text-red-700',
    },
    sent: {
      icon: CheckCircle2,
      label: 'Sent',
      color: 'bg-blue-100 text-blue-700',
    },
    expired: {
      icon: XCircle,
      label: 'Expired',
      color: 'bg-gray-100 text-gray-700',
    },
  };

  const status = statusConfig[quote.status];
  const StatusIcon = status.icon;
  const itemCount = quote.itemCount || quote.items?.reduce((sum, item) => sum + (item.quantity || 0), 0) || 0;

  return (
    <button
      onClick={onClick}
      className="group w-full text-left relative bg-white rounded-2xl border border-gray-200 p-5 sm:p-6 lg:p-7 hover:border-gray-300 hover:shadow-lg transition-all cursor-pointer"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-6">
        {/* Customer Info */}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-2">
            <h3 className="text-lg sm:text-xl font-bold text-gray-900 truncate">
              {quote.customerName}
            </h3>
            {quote.customerTier && (
              <span className="px-3 py-1 bg-gray-100 text-gray-700 text-xs font-bold rounded-full uppercase flex-shrink-0">
                {quote.customerTier.replace('_', ' ')}
              </span>
            )}
          </div>
          <p className="text-sm text-gray-600 font-mono">
            {quote.quoteNumber}
          </p>
        </div>

        {/* Stats */}
        <div className="flex items-center gap-6 lg:gap-8 overflow-x-auto">
          <div className="text-center flex-shrink-0">
            <p className="text-xs text-gray-500 mb-1 font-semibold uppercase tracking-wide">Items</p>
            <p className="text-xl font-bold text-gray-900">
              {itemCount}
            </p>
          </div>

          <div className="text-center flex-shrink-0">
            <p className="text-xs text-gray-500 mb-1 font-semibold uppercase tracking-wide">Value</p>
            <p className="text-xl font-bold text-gray-900">
              ${((quote.total || 0) / 1000).toFixed(1)}K
            </p>
          </div>

          <div className="text-center flex-shrink-0">
            <p className="text-xs text-gray-500 mb-1 font-semibold uppercase tracking-wide">Margin</p>
            <p className={`text-xl font-bold ${(quote.marginPercentage ?? 0) >= 25 ? 'text-green-600' : 'text-orange-600'}`}>
              {formatMargin(quote.marginPercentage, 0)}
            </p>
          </div>
        </div>

        {/* Status & Date */}
        <div className="flex items-center justify-between sm:justify-start gap-4">
          <div className="text-left sm:text-right">
            <p className="text-sm text-gray-600 mb-1 font-semibold">
              {format(new Date(quote.createdAt), 'MMM d')}
            </p>
            <p className="text-xs text-gray-500">
              {format(new Date(quote.createdAt), 'h:mm a')}
            </p>
          </div>

          <div className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold ${status.color} flex-shrink-0`}>
            <StatusIcon className="w-4 h-4" strokeWidth={2.5} />
            {status.label}
          </div>
        </div>
      </div>

      {/* Voice Prompt */}
      {quote.voicePrompt && (
        <div className="mt-5 pt-5 border-t border-gray-200/50">
          <div className="flex items-start gap-3">
            <Sparkles className="w-5 h-5 text-blue-500 mt-0.5 flex-shrink-0" strokeWidth={2.5} />
            <p className="text-sm text-gray-600 italic line-clamp-2">
              "{quote.voicePrompt}"
            </p>
          </div>
        </div>
      )}
    </button>
  );
}

// Quote Detail Modal Component
function QuoteDetailModal({
  quote,
  onClose,
  onApprove,
  onReject,
  onSendToSAP,
  onReopen,
  auditLogs
}: {
  quote: Quote;
  onClose: () => void;
  onApprove: (quote: Quote) => void;
  onReject: (quote: Quote, reason?: string) => void;
  onSendToSAP: (quote: Quote, system?: string) => void;
  onReopen: (quote: Quote, reason: string) => void;
  auditLogs: AuditLog[];
}) {
  const [showReopenModal, setShowReopenModal] = useState(false);
  const [reopenReason, setReopenReason] = useState('');
  const [showActivityTimeline, setShowActivityTimeline] = useState(false);
  const statusConfig: Record<Quote['status'], {
    icon: any;
    label: string;
    color: string;
    bgColor: string;
  }> = {
    draft: {
      icon: Clock,
      label: 'Draft',
      color: 'text-gray-700',
      bgColor: 'bg-gray-100'
    },
    pending_approval: {
      icon: Clock,
      label: 'Pending Approval',
      color: 'text-orange-700',
      bgColor: 'bg-orange-100'
    },
    approved: {
      icon: CheckCircle2,
      label: 'Approved',
      color: 'text-green-700',
      bgColor: 'bg-green-100'
    },
    rejected: {
      icon: XCircle,
      label: 'Rejected',
      color: 'text-red-700',
      bgColor: 'bg-red-100'
    },
    sent: {
      icon: Send,
      label: 'Sent to SAP',
      color: 'text-blue-700',
      bgColor: 'bg-blue-100'
    },
    expired: {
      icon: XCircle,
      label: 'Expired',
      color: 'text-gray-700',
      bgColor: 'bg-gray-100'
    },
  };

  const status = statusConfig[quote.status];
  const StatusIcon = status.icon;
  const canApprove = quote.status === 'draft' || quote.status === 'pending_approval';
  const canSendToSAP = quote.status === 'approved';
  const canReopen = ['approved', 'rejected', 'sent'].includes(quote.status);
  const lineItems = quote.items || [];
  const aiReasoning = typeof quote.metadata?.aiReasoning === 'string' ? quote.metadata.aiReasoning : '';
  const appliedRuleNames = Array.isArray(quote.metadata?.appliedRuleNames) ? quote.metadata.appliedRuleNames : [];

  const handleReopenSubmit = () => {
    if (reopenReason.trim()) {
      onReopen(quote, reopenReason);
      setShowReopenModal(false);
      setReopenReason('');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6 bg-gray-900/50">
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto bg-white rounded-3xl border border-gray-200 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 bg-white border-b border-gray-200 px-10 py-6">
          <div className="flex items-start justify-between">
            <div className="flex-1">
              <div className="flex items-center gap-3 mb-3">
                <h2 className="text-[32px] font-semibold tracking-tight text-gray-900">
                  {quote.customerName}
                </h2>
                {quote.customerTier && (
                  <span className="px-3 py-1 bg-gray-100 text-gray-700 text-[11px] font-semibold rounded-full uppercase">
                    {quote.customerTier.replace('_', ' ')}
                  </span>
                )}
              </div>
              <p className="text-[15px] text-gray-600 font-mono mb-4">
                {quote.quoteNumber}
              </p>
              <div className={`inline-flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold ${status.bgColor} ${status.color}`}>
                <StatusIcon className="w-4 h-4" strokeWidth={2.5} />
                {status.label}
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2 rounded-full hover:bg-gray-100 transition-colors"
            >
              <X className="w-6 h-6 text-gray-600" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="px-10 py-8">
          {/* Voice Prompt */}
          {quote.voicePrompt && (
            <div className="mb-8 p-6 bg-gradient-to-br from-blue-50 to-purple-50 rounded-[24px] border border-blue-200/50">
              <div className="flex items-start gap-3 mb-3">
                <Sparkles className="w-5 h-5 text-blue-600 mt-0.5" strokeWidth={2} />
                <h3 className="text-[17px] font-semibold text-gray-900">AI-Generated Request</h3>
              </div>
              <p className="text-[15px] text-gray-700 italic">
                "{quote.voicePrompt}"
              </p>
            </div>
          )}

          {(aiReasoning || appliedRuleNames.length > 0) && (
            <div className="mb-8 p-6 bg-blue-50 rounded-[24px] border border-blue-200/60">
              <h3 className="text-[17px] font-semibold text-gray-900 mb-3">AI Quote Summary</h3>
              {aiReasoning && (
                <p className="text-[15px] text-gray-700 leading-relaxed whitespace-pre-line mb-4">
                  {aiReasoning}
                </p>
              )}
              {appliedRuleNames.length > 0 && (
                <p className="text-[14px] text-blue-700">
                  Applied business rules: {appliedRuleNames.join(', ')}
                </p>
              )}
            </div>
          )}

          {/* Key Metrics */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mb-6 sm:mb-8">
            <div className="p-4 sm:p-6 bg-gray-50 rounded-xl sm:rounded-2xl border border-gray-200">
              <p className="text-[10px] sm:text-[11px] text-gray-600 mb-1 sm:mb-2 uppercase tracking-wide font-semibold">Total Value</p>
              <p className="text-[20px] sm:text-[26px] md:text-[32px] font-semibold text-gray-900 tracking-tight">
                ${quote.total.toLocaleString()}
              </p>
            </div>
            <div className="p-4 sm:p-6 bg-gray-50 rounded-xl sm:rounded-2xl border border-gray-200">
              <p className="text-[10px] sm:text-[11px] text-gray-600 mb-1 sm:mb-2 uppercase tracking-wide font-semibold">Margin</p>
              <p className={`text-[20px] sm:text-[26px] md:text-[32px] font-semibold tracking-tight ${(quote.marginPercentage ?? 0) >= 25 ? 'text-green-600' : 'text-orange-600'}`}>
                {formatMargin(quote.marginPercentage)}
              </p>
              <p className="text-xs text-gray-500 mt-2">Gross profit: {formatGrossProfit(quote.margin)}</p>
            </div>
            <div className="p-6 bg-gray-50 rounded-2xl border border-gray-200">
              <p className="text-[11px] text-gray-600 mb-2 uppercase tracking-wide font-semibold">Items</p>
              <p className="text-[32px] font-semibold text-gray-900 tracking-tight">
                {lineItems.length}
              </p>
            </div>
            <div className="p-6 bg-gray-50 rounded-2xl border border-gray-200">
              <p className="text-[11px] text-gray-600 mb-2 uppercase tracking-wide font-semibold">Created</p>
              <p className="text-[17px] font-semibold text-gray-900 tracking-tight">
                {format(new Date(quote.createdAt), 'MMM d, yyyy')}
              </p>
              <p className="text-[13px] text-gray-600">
                {format(new Date(quote.createdAt), 'h:mm a')}
              </p>
            </div>
          </div>

          {/* Line Items */}
          <div className="mb-8">
            <h3 className="text-[24px] font-semibold tracking-tight text-gray-900 mb-6">
              Line Items
            </h3>
            <div className="space-y-3">
              {lineItems.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-6 p-6 bg-gray-50 rounded-2xl border border-gray-200"
                >
                  <div className="flex items-center justify-center w-12 h-12 rounded-[14px] bg-gradient-to-br from-gray-100 to-gray-200">
                    <Package className="w-6 h-6 text-gray-700" strokeWidth={2} />
                  </div>
                  <div className="flex-1">
                    <h4 className="text-[17px] font-semibold text-gray-900 mb-1">
                      {item.productName}
                    </h4>
                    <p className="text-[13px] text-gray-600">
                      Quantity: {item.quantity} × ${item.unitPrice.toLocaleString()}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-[11px] text-gray-600 mb-1">Total</p>
                    <p className="text-[21px] font-semibold text-gray-900 tracking-tight">
                      ${item.total.toLocaleString()}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Summary */}
          <div className="p-6 bg-gray-50 rounded-[20px] border border-gray-200/50">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[15px] text-gray-600">Subtotal</span>
                <span className="text-[17px] font-semibold text-gray-900">
                  ${quote.subtotal.toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[15px] text-gray-600">Discount</span>
                <span className="text-[17px] font-semibold text-orange-600">
                  -${(quote.discountTotal || quote.discount || 0).toLocaleString()}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-[15px] text-gray-600">Tax</span>
                <span className="text-[17px] font-semibold text-gray-900">
                  ${(quote.taxTotal || quote.tax || 0).toLocaleString()}
                </span>
              </div>
              <div className="pt-3 border-t border-gray-300 flex items-center justify-between">
                <span className="text-[19px] font-semibold text-gray-900">Total</span>
                <span className="text-[32px] font-semibold text-gray-900 tracking-tight">
                  ${quote.total.toLocaleString()}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Actions */}
        <div className="sticky bottom-0 bg-white border-t border-gray-200 px-10 py-6">
          <div className="flex items-center gap-4">
            {/* Activity Timeline Button */}
            <button
              onClick={() => setShowActivityTimeline(!showActivityTimeline)}
              className="px-4 py-4 bg-gray-50 border border-gray-200 text-gray-900 text-[15px] font-semibold rounded-full hover:bg-white transition-all flex items-center gap-2"
              title="View Activity Timeline"
            >
              <History className="w-5 h-5" strokeWidth={2} />
              {showActivityTimeline ? 'Hide' : 'Activity'} ({auditLogs.length})
            </button>

            {canApprove && (
              <>
                <button
                  onClick={() => onApprove(quote)}
                  className="flex-1 group flex items-center justify-center gap-2 px-6 py-4 bg-green-600 text-white text-[15px] font-semibold rounded-full hover:bg-green-700 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]-600/20"
                >
                  <ThumbsUp className="w-5 h-5" strokeWidth={2.5} />
                  Approve Quote
                </button>
                <button
                  onClick={() => onReject(quote)}
                  className="flex-1 group flex items-center justify-center gap-2 px-6 py-4 bg-red-600 text-white text-[15px] font-semibold rounded-full hover:bg-red-700 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]-600/20"
                >
                  <ThumbsDown className="w-5 h-5" strokeWidth={2.5} />
                  Reject Quote
                </button>
              </>
            )}
            {canSendToSAP && (
              <button
                onClick={() => onSendToSAP(quote)}
                className="flex-1 group flex items-center justify-center gap-2 px-6 py-4 bg-blue-600 text-white text-[15px] font-semibold rounded-full hover:bg-blue-700 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]-600/20"
              >
                <Send className="w-5 h-5" strokeWidth={2.5} />
                Send to SAP
              </button>
            )}
            {canReopen && (
              <button
                onClick={() => setShowReopenModal(true)}
                className="flex-1 group flex items-center justify-center gap-2 px-6 py-4 bg-orange-600 text-white text-[15px] font-semibold rounded-full hover:bg-orange-700 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98]-600/20"
              >
                <RotateCcw className="w-5 h-5" strokeWidth={2.5} />
                Reopen for Editing
              </button>
            )}
            <button
              onClick={onClose}
              className="px-6 py-4 bg-gray-50 border border-gray-200 text-gray-900 text-[15px] font-semibold rounded-full hover:bg-white transition-all"
            >
              Close
            </button>
          </div>
        </div>

        {/* Activity Timeline - Collapsible */}
        {showActivityTimeline && auditLogs.length > 0 && (
          <div className="border-t border-gray-200/50 px-10 py-6 bg-gray-50/50">
            <h3 className="text-[19px] font-semibold text-gray-900 mb-4 flex items-center gap-2">
              <History className="w-5 h-5" strokeWidth={2} />
              Activity Timeline
            </h3>
            <div className="space-y-3 max-h-[300px] overflow-y-auto">
              {auditLogs.map((log) => (
                <div key={log.id} className="flex gap-3 p-4 bg-white rounded-2xl border border-gray-200/50">
                  <div className="flex-1">
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[13px] font-semibold text-gray-900">{log.userName}</span>
                      <span className="px-2 py-0.5 bg-gray-100 text-gray-700 text-[11px] font-medium rounded-full">
                        {log.action}
                      </span>
                    </div>
                    <p className="text-[13px] text-gray-600">
                      {format(new Date(log.timestamp), 'MMM d, yyyy h:mm a')}
                    </p>
                    {log.reason && (
                      <p className="text-[13px] text-gray-700 mt-2 italic">Reason: {log.reason}</p>
                    )}
                    {log.changes && log.changes.length > 0 && (
                      <div className="mt-2 text-[12px] text-gray-600">
                        <span className="font-medium">{log.changes.length} field(s) changed</span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Reopen Modal */}
        {showReopenModal && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-gray-900/60 rounded-3xl">
            <div className="w-full max-w-md mx-6 bg-white rounded-2xl border border-gray-200 shadow-xl p-8">
              <div className="flex items-center gap-3 mb-6">
                <div className="w-12 h-12 rounded-full bg-orange-100 flex items-center justify-center">
                  <RotateCcw className="w-6 h-6 text-orange-600" strokeWidth={2} />
                </div>
                <div>
                  <h3 className="text-[21px] font-semibold text-gray-900">Reopen Quote</h3>
                  <p className="text-[13px] text-gray-600">Provide a reason for reopening</p>
                </div>
              </div>

              <textarea
                value={reopenReason}
                onChange={(e) => setReopenReason(e.target.value)}
                placeholder="e.g., Customer requested changes to line items..."
                className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-2xl text-[15px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all resize-none"
                rows={4}
              />

              <div className="flex items-center gap-3 mt-6">
                <button
                  onClick={handleReopenSubmit}
                  disabled={!reopenReason.trim()}
                  className="flex-1 px-6 py-3 bg-orange-600 text-white text-[15px] font-semibold rounded-full hover:bg-orange-700 transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Reopen Quote
                </button>
                <button
                  onClick={() => {
                    setShowReopenModal(false);
                    setReopenReason('');
                  }}
                  className="flex-1 px-6 py-3 bg-gray-50 border border-gray-200 text-gray-900 text-[15px] font-semibold rounded-full hover:bg-white transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
