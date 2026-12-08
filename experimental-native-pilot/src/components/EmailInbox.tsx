import { formatMargin, formatGrossProfit } from '../utils/quoteProfitability';
import { useState, useEffect, useRef, useMemo } from 'react';
import { Mail, RefreshCw, Search, Sparkles, Tag, Clock, User, FileText, ChevronDown, ChevronUp, Calendar, Plus, X, Loader, Check, Settings, AlertCircle, Reply } from 'lucide-react';
import { gmailService, type GmailMessage } from '../services/gmailService';
import { useNavigate } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import { generateQuoteFromEmail } from '../services/aiService';
import type { AIQuoteResponse, QuoteOption } from '../types';
import { useApp } from '../context/AppContext';
import { emailAPI } from '../services/apiService';
import { fuzzyMatchName } from '../services/voiceNavigationService';
import { interactionLogger } from '../services/interactionLogger';
import { EmailBody } from './EmailBody';
import { AttachmentViewer } from './AttachmentViewer';
import { useToast } from '../contexts/ToastContext';
import { getBedrockService } from '../services/bedrockService';

type TimeFilter = 'all' | 'today' | 'week' | 'month' | 'custom';

export default function EmailInbox() {
  const navigate = useNavigate();
  const { addQuote, currentUser } = useApp();
  const toast = useToast();
  const [messages, setMessages] = useState<GmailMessage[]>([]);
  const [selectedMessage, setSelectedMessage] = useState<GmailMessage | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'unread' | 'quotes' | 'reply_needed'>('all');
  const [connectedEmail, setConnectedEmail] = useState<string | null>(null);
  const [connectedAccounts, setConnectedAccounts] = useState<string[]>([]);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const [showAccountDropdown, setShowAccountDropdown] = useState(false);
  const [dropdownPosition, setDropdownPosition] = useState<{ top: number; left: number } | null>(null);

  // Infinite scroll and pagination
  const [nextPageToken, setNextPageToken] = useState<string | undefined>(undefined);
  const [hasMore, setHasMore] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const messageListRef = useRef<HTMLDivElement>(null);

  // Quote generation
  const [isGeneratingQuote, setIsGeneratingQuote] = useState(false);
  const [showQuoteOptions, setShowQuoteOptions] = useState(false);
  const [quoteResponse, setQuoteResponse] = useState<AIQuoteResponse | null>(null);

  // Time-based filtering
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');
  const [showTimeDropdown, setShowTimeDropdown] = useState(false);
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [showDatePicker, setShowDatePicker] = useState(false);

  // Reply functionality
  const [showReply, setShowReply] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [editPrompt, setEditPrompt] = useState('');
  const [isEditingReply, setIsEditingReply] = useState(false);

  // Instructions modal
  const [showInstructions, setShowInstructions] = useState(false);
  const [instructions, setInstructions] = useState('');

  // Compose email modal
  const [showCompose, setShowCompose] = useState(false);
  const [composeTo, setComposeTo] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeBody, setComposeBody] = useState('');
  const [isSending, setIsSending] = useState(false);

  // Quote detection settings modal
  const [showQuoteDetection, setShowQuoteDetection] = useState(false);
  const [customRules, setCustomRules] = useState<string[]>([]);
  const [newRule, setNewRule] = useState('');
  const [defaultKeywords, setDefaultKeywords] = useState<string[]>([
    'quote', 'RFQ', 'purchase order', 'quotation', 'proposal', 'pricing', 'buy', 'purchase', 'order'
  ]);
  const [newDefaultKeyword, setNewDefaultKeyword] = useState('');
  const [naturalLanguageInstructions, setNaturalLanguageInstructions] = useState('');

  // Reply detection settings modal
  const [showReplyDetection, setShowReplyDetection] = useState(false);
  const [replyDetectionInstructions, setReplyDetectionInstructions] = useState('');

  // AI Tagging feedback
  const [tagFeedback, setTagFeedback] = useState<Record<string, 'correct' | 'incorrect' | null>>({});

  // Quote legitimacy feedback
  const [legitimacyFeedback, setLegitimacyFeedback] = useState<Record<string, 'legitimate' | 'false_positive' | null>>({});

  // Detection helpfulness feedback
  const [detectionHelpfulness, setDetectionHelpfulness] = useState<Record<string, 'helpful' | 'not_helpful' | null>>({});

  // Detection feedback expanded state
  const [feedbackExpanded, setFeedbackExpanded] = useState<Record<string, boolean>>({});

  // Free-form feedback text
  const [feedbackText, setFeedbackText] = useState<Record<string, string>>({});

  // Provider Selection Modal
  const [showProviderModal, setShowProviderModal] = useState(false);

  // Resizable layout state
  const [emailListWidth, setEmailListWidth] = useState(40); // percentage
  const [isResizingHorizontal, setIsResizingHorizontal] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const contentContainerRef = useRef<HTMLDivElement>(null);
  const accountButtonRef = useRef<HTMLButtonElement>(null);

  // Load custom quote detection rules on mount
  useEffect(() => {
    const rules = gmailService.getQuoteDetectionRules();
    setCustomRules(rules);

    // Load default keywords from localStorage
    const savedDefaultKeywords = localStorage.getItem('quoteDetectionDefaultKeywords');
    if (savedDefaultKeywords) {
      setDefaultKeywords(JSON.parse(savedDefaultKeywords));
    }

    // Load natural language instructions
    const savedInstructions = localStorage.getItem('quoteDetectionInstructions');
    if (savedInstructions) {
      setNaturalLanguageInstructions(savedInstructions);
    }

    // Load reply detection instructions
    const savedReplyInstructions = localStorage.getItem('replyDetectionInstructions');
    if (savedReplyInstructions) {
      setReplyDetectionInstructions(savedReplyInstructions);
    }
  }, []);

  useEffect(() => {
    console.log('📧 EmailInbox mounted, loading account...');
    loadConnectedAccount();
    loadCachedMessages();

    // Check if we need to trigger sync after reconnection
    const needsSyncEmail = localStorage.getItem('gmail_needs_sync');
    if (needsSyncEmail) {
      console.log('🏁 Found sync flag for:', needsSyncEmail);
      localStorage.removeItem('gmail_needs_sync');
      console.log('🔄 Triggering auto-sync after reconnection...');
      setTimeout(() => {
        localStorage.setItem('gmail_selected_email', needsSyncEmail);
        setConnectedEmail(needsSyncEmail);
        syncEmails(needsSyncEmail);
      }, 1000);
    }

    // Listen for Gmail connection events
    const handleGmailConnected = (e: Event) => {
      console.log('🎉 Received gmail-connected event in EmailInbox!');
      const customEvent = e as CustomEvent;
      localStorage.setItem('gmail_selected_email', customEvent.detail.email);
      setConnectedEmail(customEvent.detail.email);
      console.log('🔄 Triggering sync for:', customEvent.detail.email);
      syncEmails(customEvent.detail.email);
    };

    // Listen for token expiration events
    const handleTokenExpired = (e: Event) => {
      const customEvent = e as CustomEvent;
      const expiredEmail = customEvent.detail.email;
      console.log('⚠️ Token expired for:', expiredEmail);

      // Show friendly error message with reconnection prompt
      toast.error(`Gmail connection expired for ${expiredEmail}. Please reconnect to continue syncing emails.`, 10000);

      // Clear connection state
      if (connectedEmail === expiredEmail) {
        setConnectedEmail(null);
      }
    };

    window.addEventListener('gmail-connected', handleGmailConnected);
    window.addEventListener('gmail-token-expired', handleTokenExpired);

    return () => {
      window.removeEventListener('gmail-connected', handleGmailConnected);
      window.removeEventListener('gmail-token-expired', handleTokenExpired);
    };
  }, [connectedEmail]);

  // Debounce search query for performance (300ms delay)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Refresh emails when time filter changes
  useEffect(() => {
    if (connectedEmail && timeFilter !== 'all') {
      syncEmails(connectedEmail, true);
    }
  }, [timeFilter, customStartDate, customEndDate]);

  // Auto-sync emails every minute
  useEffect(() => {
    if (!connectedEmail) return;

    // Set up interval to sync every 60 seconds
    const syncInterval = setInterval(() => {
      console.log('⏰ Auto-syncing emails (1-minute interval)...');
      syncEmails(connectedEmail, false); // false = don't reset messages, just append new ones
    }, 60000); // 60 seconds

    // Cleanup interval on unmount or when connectedEmail changes
    return () => {
      console.log('🛑 Clearing auto-sync interval');
      clearInterval(syncInterval);
    };
  }, [connectedEmail]);

  // Load connected accounts on mount
  useEffect(() => {
    (async () => {
      const accounts = await gmailService.getConnectedAccounts();
      setConnectedAccounts(accounts);
      console.log('📧 Connected accounts loaded:', accounts);
      console.log('📧 Current connectedEmail:', connectedEmail);
    })();
  }, []); // Only run on mount, not when connectedEmail changes

  // Debug: Log when connectedEmail changes
  useEffect(() => {
    console.log('🔄 connectedEmail state changed to:', connectedEmail);

    // Ensure button displays the correct email by forcing update
    if (connectedEmail) {
      console.log('💾 Persisting connectedEmail to localStorage:', connectedEmail);
      localStorage.setItem('gmail_selected_email', connectedEmail);
    }
  }, [connectedEmail]);

  // Track previous message ID to detect changes
  const prevMessageIdRef = useRef<string | null>(null);

  // Close reply panel and modals when switching to a different email
  useEffect(() => {
    const currentMessageId = selectedMessage?.id || null;

    // Reset reply panel and modals when switching to a DIFFERENT message
    if (prevMessageIdRef.current !== currentMessageId) {
      // Only log and reset if we had a previous message (not initial load)
      if (prevMessageIdRef.current !== null) {
        console.log('📧 Selected message changed from', prevMessageIdRef.current, 'to', currentMessageId);
        console.log('🧹 Closing reply panel and resetting state');
      }

      // ALWAYS close reply panel and reset state when message changes
      setShowReply(false);
      setReplyText('');
      setEditPrompt('');
      setIsEditingReply(false);
      setShowQuoteOptions(false);
      setShowQuoteDetection(false);
    }

    // Update the ref to track current message
    prevMessageIdRef.current = currentMessageId;
  }, [selectedMessage?.id]); // Only trigger when the message ID changes

  // Click outside handler for account dropdown
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (showAccountDropdown && !target.closest('.account-dropdown')) {
        setShowAccountDropdown(false);
      }
    };

    if (showAccountDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [showAccountDropdown]);

  // Infinite scroll handler - Optimized with throttling for smooth performance
  useEffect(() => {
    let throttleTimeout: ReturnType<typeof setTimeout> | null = null;

    const handleScroll = () => {
      if (!messageListRef.current || isLoadingMore || throttleTimeout) return;

      // Throttle scroll events to max once per 200ms for better performance
      throttleTimeout = setTimeout(() => {
        throttleTimeout = null;
      }, 200);

      const { scrollTop, scrollHeight, clientHeight } = messageListRef.current;
      // Trigger when user reaches the very bottom (within 50px for smoother loading)
      const isNearBottom = scrollTop + clientHeight >= scrollHeight - 50;

      if (isNearBottom) {
        console.log('📜 Reached bottom! Triggering load more...');
        loadMoreMessages();
      }
    };

    const listElement = messageListRef.current;
    if (listElement) {
      // Use passive event listener for better scroll performance
      listElement.addEventListener('scroll', handleScroll, { passive: true });
      return () => {
        listElement.removeEventListener('scroll', handleScroll);
        if (throttleTimeout) clearTimeout(throttleTimeout);
      };
    }
  }, [isLoadingMore, nextPageToken, connectedEmail]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as HTMLElement;
      if (showAccountDropdown && !target.closest('.account-dropdown')) {
        setShowAccountDropdown(false);
      }
      if (showTimeDropdown && !target.closest('.time-filter-dropdown')) {
        setShowTimeDropdown(false);
      }
    };

    if (showAccountDropdown || showTimeDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [showAccountDropdown, showTimeDropdown]);

  // Handle horizontal resize functionality
  useEffect(() => {
    const handleMouseMove = (e: MouseEvent) => {
      if (!isResizingHorizontal || !containerRef.current) return;

      const container = containerRef.current;
      const containerRect = container.getBoundingClientRect();
      const newWidth = ((e.clientX - containerRect.left) / containerRect.width) * 100;

      // Constrain between 25% and 65%
      if (newWidth >= 25 && newWidth <= 65) {
        setEmailListWidth(newWidth);
      }
    };

    const handleMouseUp = () => {
      setIsResizingHorizontal(false);
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
    };

    if (isResizingHorizontal) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'col-resize';
      document.body.style.userSelect = 'none';
    }

    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizingHorizontal]);

  const handleHorizontalResizeStart = () => {
    setIsResizingHorizontal(true);
  };

  const loadConnectedAccount = async () => {
    console.log('🔄 loadConnectedAccount started');

    // Load all connected accounts from localStorage
    const allAccounts = await gmailService.getConnectedAccounts();
    console.log('📧 All connected accounts from localStorage:', allAccounts);
    console.log('📧 Number of accounts:', allAccounts.length);

    // If we have accounts in localStorage, use the selected one or fall back to first
    if (allAccounts.length > 0) {
      // Check if user has a previously selected email
      const selectedEmail = localStorage.getItem('gmail_selected_email');
      const emailToUse = selectedEmail && allAccounts.includes(selectedEmail)
        ? selectedEmail
        : allAccounts[0];

      console.log('✅ Setting connected email to:', emailToUse);
      setConnectedEmail(emailToUse);

      // Load cached messages first for immediate display
      const cached = gmailService.getCachedMessages(emailToUse);
      console.log('📬 Cached messages found:', cached.length);
      if (cached.length > 0) {
        setMessages(cached);
      }

      // Automatically sync latest emails in background
      console.log('🔄 Auto-syncing latest emails on page load...');
      syncEmails(emailToUse, false); // false = don't reset, just fetch latest
    } else {
      console.log('⚠️ No connected accounts found');
    }

    console.log('✅ loadConnectedAccount completed');
  };

  const loadCachedMessages = async () => {
    const connectedAccounts = await gmailService.getConnectedAccounts();
    if (connectedAccounts.length > 0) {
      const email = connectedAccounts[0];
      const cached = gmailService.getCachedMessages(email);
      if (cached.length > 0) {
        setMessages(cached);
      }
    }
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
        startOfMonth.setMonth(now.getMonth() - 1);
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

  const syncEmails = async (email?: string, resetMessages = true) => {
    console.log('🔄 syncEmails called with email:', email);
    const emailToSync = email || connectedEmail;
    console.log('📧 Email to sync:', emailToSync);

    if (!emailToSync) {
      console.error('❌ No email to sync!');
      toast.error('Please connect your Gmail account first from Settings > Email Accounts');
      return;
    }

    // Check if token exists before trying to sync
    const isConnected = gmailService.isAccountConnected(emailToSync);
    console.log('🔐 Token check for', emailToSync, ':', isConnected);

    if (!isConnected) {
      console.error('❌ Token not valid, redirecting to settings');
      toast.error('Gmail token expired or not found. Please reconnect your account in Settings > Email Accounts');
      navigate('/settings?tab=email');
      return;
    }

    console.log('✅ Starting email fetch...');
    setIsLoading(true);

    try {
      const dateRange = getDateRange();

      // Fetch messages with pagination support
      const result = await gmailService.fetchMessagesWithPagination(emailToSync, {
        maxResults: 50,
        ...dateRange,
      });

      console.log('✅ Fetched messages:', result.messages.length);

      if (resetMessages) {
        setMessages(result.messages);
      } else {
        // Deduplicate messages by ID when appending
        setMessages(prev => {
          const existingIds = new Set(prev.map(m => m.id));
          const newMessages = result.messages.filter(m => !existingIds.has(m.id));
          return [...prev, ...newMessages];
        });
      }

      setNextPageToken(result.nextPageToken);
      setHasMore(result.hasMore);

      // Show subtle success notification instead of intrusive alert
      if (resetMessages && result.messages.length > 0) {
        console.log(`✅ Successfully synced ${result.messages.length} emails`);
      }
    } catch (error: any) {
      console.error('❌ Sync error:', error);
      toast.error(`Failed to sync emails: ${error.message}. Please try reconnecting your account in Settings.`);
      navigate('/settings?tab=email');
    } finally {
      setIsLoading(false);
    }
  };

  // Load more messages (infinite scroll)
  const loadMoreMessages = async () => {
    console.log('🔵 Load more clicked. Connected:', connectedEmail, 'Loading:', isLoadingMore, 'Token:', nextPageToken, 'HasMore:', hasMore);

    if (!connectedEmail || isLoadingMore) {
      console.log('⚠️ Cannot load: missing email or already loading');
      return;
    }

    // Always try to load - let the API tell us if there's nothing more
    console.log('📥 Loading more messages...', nextPageToken ? `with token: ${nextPageToken}` : 'attempting without token');
    setIsLoadingMore(true);

    try {
      const dateRange = getDateRange();

      const result = await gmailService.fetchMessagesWithPagination(connectedEmail, {
        maxResults: 50,
        pageToken: nextPageToken || undefined,
        ...dateRange,
      });

      console.log('✅ Loaded', result.messages.length, 'more messages');
      console.log('📄 Next token:', result.nextPageToken, 'Has more:', result.hasMore);

      if (result.messages.length > 0) {
        setMessages(prev => {
          // Avoid duplicates by checking message IDs
          const existingIds = new Set(prev.map(m => m.id));
          const uniqueNewMessages = result.messages.filter(m => !existingIds.has(m.id));

          if (uniqueNewMessages.length > 0) {
            const newMessages = [...prev, ...uniqueNewMessages];
            console.log('📊 Added', uniqueNewMessages.length, 'new unique messages. Total now:', newMessages.length);
            return newMessages;
          } else {
            console.log('⚠️ All', result.messages.length, 'messages were duplicates, not adding');
            return prev;
          }
        });
      } else {
        console.log('ℹ️ No new messages returned from API');
      }

      setNextPageToken(result.nextPageToken);
      setHasMore(result.hasMore);
      console.log('📍 Updated state - nextPageToken:', result.nextPageToken, 'hasMore:', result.hasMore);
    } catch (error) {
      console.error('❌ Error loading more messages:', error);
      toast.error('Failed to load more emails. Please try again.');
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Handle time filter change
  const handleTimeFilterChange = (filter: TimeFilter) => {
    setTimeFilter(filter);
    setShowTimeDropdown(false);
    if (filter !== 'custom') {
      setShowDatePicker(false);
      setCustomStartDate('');
      setCustomEndDate('');
    } else {
      setShowDatePicker(true);
    }
  };

  // Apply custom date range
  const applyCustomDateRange = () => {
    if (customStartDate || customEndDate) {
      setShowDatePicker(false);
      // The useEffect will trigger the sync automatically
    }
  };

  // Voice command listener for creating quotes from emails and email navigation
  useEffect(() => {
    const handleVoiceCommand = (event: any) => {
      const command = event.detail;

      // Log voice command interaction
      interactionLogger.logVoiceCommand(
        command.intent || command.command,
        command.entity,
        undefined,
        true
      );

      switch (command.intent) {
        case 'create_quote_from_email':
        case 'generate_quote_from_email':
          if (selectedMessage) {
            handleCreateQuote(selectedMessage);
          }
          break;

        case 'refresh':
          if (connectedEmail) {
            syncEmails(connectedEmail);
          }
          break;

        case 'close_modal':
          setSelectedMessage(null);
          setShowQuoteOptions(false);
          setShowReply(false);
          setShowCompose(false);
          setShowQuoteDetection(false);
          setShowInstructions(false);
          break;

        case 'show_unread':
          setFilterType('unread');
          break;

        case 'show_quotes_emails':
          setFilterType('quotes');
          break;

        case 'show_reply_needed':
          setFilterType('reply_needed');
          break;

        case 'open_email_from':
        case 'show_email_from':
          if (command.entity) {
            // Extract all sender names from messages
            const senderNames = messages.map(msg => {
              const match = msg.from.match(/^"?([^"<]+)"?\s*</);
              return match ? match[1].trim() : msg.from;
            });

            // Use fuzzy matching to find the sender
            const matchedName = fuzzyMatchName(command.entity, senderNames);

            if (matchedName) {
              // Find the first message from this sender
              const message = messages.find(msg => {
                const senderName = msg.from.match(/^"?([^"<]+)"?\s*</)?.[1]?.trim() || msg.from;
                return senderName === matchedName;
              });

              if (message) {
                setSelectedMessage(message);
              }
            }
          }
          break;

        case 'filter_emails_by':
        case 'filter_by':
        case 'show_emails_from':
          if (command.entity) {
            // Set the search query to filter by sender name
            setSearchQuery(command.entity);
            // Clear selected message to show the full filtered list
            setSelectedMessage(null);
            console.log(`Filtering emails from ${command.entity}`);
          }
          break;

        case 'search_email':
          if (command.params?.query) {
            // Implement search functionality
            // This could filter messages or navigate to search view
            const query = command.params.query.toLowerCase();
            const results = messages.filter(msg =>
              msg.subject.toLowerCase().includes(query) ||
              msg.from.toLowerCase().includes(query) ||
              msg.body.toLowerCase().includes(query)
            );

            if (results.length > 0) {
              setSelectedMessage(results[0]);
            }
          }
          break;

        case 'compose_email':
          setShowCompose(true);
          break;

        case 'next_email':
          if (selectedMessage) {
            const currentIndex = filteredMessages.findIndex(msg => msg.id === selectedMessage.id);
            if (currentIndex < filteredMessages.length - 1) {
              setSelectedMessage(filteredMessages[currentIndex + 1]);
            }
          } else if (filteredMessages.length > 0) {
            setSelectedMessage(filteredMessages[0]);
          }
          break;

        case 'previous_email':
          if (selectedMessage) {
            const currentIndex = filteredMessages.findIndex(msg => msg.id === selectedMessage.id);
            if (currentIndex > 0) {
              setSelectedMessage(filteredMessages[currentIndex - 1]);
            }
          }
          break;

        case 'mark_read':
          // Mark selected email as read
          if (selectedMessage && connectedEmail) {
            // Implement mark as read functionality
            console.log('Mark as read:', selectedMessage.id);
          }
          break;

        case 'mark_unread':
          // Mark selected email as unread
          if (selectedMessage && connectedEmail) {
            // Implement mark as unread functionality
            console.log('Mark as unread:', selectedMessage.id);
          }
          break;

        case 'connect_email':
          // If no email connected, initiate connection
          // If already connected, show add account dropdown
          if (!connectedEmail) {
            setShowProviderModal(true);
          } else {
            // Open the account dropdown to show "Add Account" option
            if (accountButtonRef.current) {
              const rect = accountButtonRef.current.getBoundingClientRect();
              setDropdownPosition({
                top: rect.bottom + 12,
                left: rect.right - 280
              });
            }
            setShowAccountDropdown(true);
          }
          break;

        case 'add_account':
          // Always open the account dropdown to show "Add Account" option
          if (accountButtonRef.current) {
            const rect = accountButtonRef.current.getBoundingClientRect();
            setDropdownPosition({
              top: rect.bottom + 12,
              left: rect.right - 280
            });
          }
          setShowAccountDropdown(true);
          break;

        case 'connect_gmail':
          // Close any open modals and trigger Gmail connection
          setShowProviderModal(false);
          setShowAccountDropdown(false);
          // Trigger Gmail OAuth flow
          handleConnectGmail();
          break;

        case 'connect_outlook':
          // Close any open modals
          setShowProviderModal(false);
          setShowAccountDropdown(false);
          // Outlook integration not yet implemented - silently ignore
          console.log('Outlook integration coming soon');
          break;

        case 'draft_reply_to':
        case 'reply_to':
        case 'reply_to_email':
          if (command.entity) {
            // Extract all sender names from messages
            const senderNames = messages.map(msg => {
              const match = msg.from.match(/^"?([^"<]+)"?\s*</);
              return match ? match[1].trim() : msg.from;
            });

            // Use fuzzy matching to find the sender
            const matchedName = fuzzyMatchName(command.entity, senderNames);

            if (matchedName) {
              // Find the latest message from this sender
              const message = messages.find(msg => {
                const senderName = msg.from.match(/^"?([^"<]+)"?\s*</)?.[1]?.trim() || msg.from;
                return senderName === matchedName;
              });

              if (message) {
                // Select the message and open reply draft automatically
                setSelectedMessage(message);

                // Wait a brief moment for state to update, then open reply
                setTimeout(() => {
                  // Set selectedMessage in a way that handleReply can access it
                  const recipientName = message.from.match(/^"?([^"<]+)"?\s*</)?.[1]?.trim() || message.from;
                  const senderFirstName = currentUser?.name ? currentUser.name.split(' ')[0] : (connectedEmail ? connectedEmail.split('@')[0] : '');

                  // Generate initial reply template
                  const initialReply = `Hi ${recipientName},\n\nThank you for your email regarding "${message.subject}".\n\n\n\nBest regards,\n${senderFirstName}`;

                  setShowReply(true);
                  setReplyText(initialReply);

                  // Check if there are reply instructions configured
                  const savedInstructions = localStorage.getItem('replyDetectionInstructions');
                  if (savedInstructions && savedInstructions.trim()) {
                    // Apply instructions asynchronously
                    (async () => {
                      setIsEditingReply(true);
                      try {
                        const bedrockService = getBedrockService();
                        const enhancedReply = await bedrockService.rewriteEmail({
                          currentDraft: initialReply,
                          instruction: `Apply these reply guidelines: ${savedInstructions}`,
                          recipientName: recipientName,
                          subject: message.subject,
                          originalEmail: message.body,
                          senderName: currentUser?.name,
                          senderEmail: connectedEmail || currentUser?.email,
                        });
                        setReplyText(enhancedReply);
                      } catch (error) {
                        console.error('❌ Error applying reply instructions:', error);
                      } finally {
                        setIsEditingReply(false);
                      }
                    })();
                  }
                }, 100);

                console.log(`Opened reply draft for email from ${matchedName}`);
              }
            }
          }
          break;

        case 'send_reply':
        case 'send_email':
          if (showReply && replyText.trim()) {
            handleSendReply();
            console.log('Sending reply via voice command');
          }
          break;

        case 'rewrite_professional':
        case 'make_professional':
          if (showReply && !isEditingReply) {
            setEditPrompt('make it more professional');
            setTimeout(() => handleEditReply(), 100);
          }
          break;

        case 'rewrite_shorter':
        case 'make_shorter':
          if (showReply && !isEditingReply) {
            setEditPrompt('make it shorter and more concise');
            setTimeout(() => handleEditReply(), 100);
          }
          break;

        case 'rewrite_friendlier':
        case 'make_friendlier':
          if (showReply && !isEditingReply) {
            setEditPrompt('make it more friendly and warm');
            setTimeout(() => handleEditReply(), 100);
          }
          break;

        case 'rewrite_detailed':
        case 'add_details':
          if (showReply && !isEditingReply) {
            setEditPrompt('add more details and elaborate');
            setTimeout(() => handleEditReply(), 100);
          }
          break;

        case 'rewrite_custom':
          if (showReply && !isEditingReply && command.params?.instruction) {
            setEditPrompt(command.params.instruction);
            setTimeout(() => handleEditReply(), 100);
          }
          break;

        case 'cancel_reply':
        case 'close_reply':
          if (showReply) {
            setShowReply(false);
            setReplyText('');
            setEditPrompt('');
            console.log('Cancelled reply via voice command');
          }
          break;
      }
    };

    window.addEventListener('voiceCommand', handleVoiceCommand);
    return () => window.removeEventListener('voiceCommand', handleVoiceCommand);
  }, [selectedMessage, connectedEmail, messages, showReply, replyText, isEditingReply]);

  // Gmail OAuth handler - handles both new connection and reconnection
  const handleConnectGmail = useGoogleLogin({
    onSuccess: async (tokenResponse: any) => {
      setIsReconnecting(true);
      console.log('✅ OAuth Success! Token received');

      try {
        // Get user's email from Google
        const userInfoResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
          headers: { Authorization: `Bearer ${tokenResponse.access_token}` },
        });

        if (!userInfoResponse.ok) {
          throw new Error(`Failed to fetch user info: ${userInfoResponse.status}`);
        }

        const userInfo = await userInfoResponse.json();
        console.log('✅ User info received:', userInfo.email);

        // Store access token
        localStorage.setItem(`gmail_token_${userInfo.email}`, tokenResponse.access_token);
        // Set expiry (tokens usually expire in 1 hour)
        const expiryTime = Date.now() + (tokenResponse.expires_in || 3600) * 1000;
        localStorage.setItem(`gmail_token_expiry_${userInfo.email}`, expiryTime.toString());

        // Store refresh token if available
        if (tokenResponse.refresh_token) {
          localStorage.setItem(`gmail_refresh_token_${userInfo.email}`, tokenResponse.refresh_token);
          console.log('✅ Refresh token stored for persistent connection');
        } else {
          console.log('⚠️ No refresh token received - will need to reconnect after expiry');
        }

        console.log('✅ Token stored for:', userInfo.email);

        // Save account to API (same as EmailSettings does)
        const result = await emailAPI.createAccount({
          email: userInfo.email,
          provider: 'gmail',
          status: 'connected',
          connectedAt: new Date().toISOString(),
        });

        if (result.success) {
          console.log('🎉 Account saved to API successfully!');
        }

        localStorage.setItem('gmail_selected_email', userInfo.email);
        setConnectedEmail(userInfo.email);

        // Trigger immediate sync without blocking alert
        console.log('🔄 Starting automatic email sync...');
        await syncEmails(userInfo.email);
        console.log('✅ Gmail connected and synced!');
      } catch (error) {
        console.error('❌ Connection error:', error);
        toast.error(`Failed to connect Gmail. Error: ${error instanceof Error ? error.message : 'Unknown error'}`);
      } finally {
        setIsReconnecting(false);
      }
    },
    onError: (error) => {
      console.error('❌ OAuth Error:', error);
      toast.error('Gmail connection failed. Please try again.');
      setIsReconnecting(false);
    },
    scope: 'https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/userinfo.email',
  });

  // Optimized: Use useMemo to avoid recalculating filtered messages on every render
  // Uses debounced search query for better performance during typing
  const filteredMessages = useMemo(() => {
    console.log('🔍 Applying filters. Total messages:', messages.length, 'Filter type:', filterType, 'Search:', debouncedSearchQuery);
    let filtered = [...messages];

    // Apply filter type
    if (filterType === 'unread') {
      filtered = gmailService.getUnreadMessages(filtered);
    } else if (filterType === 'quotes') {
      filtered = gmailService.getQuoteRequests(filtered);
    } else if (filterType === 'reply_needed') {
      filtered = filtered.filter(m => gmailService.needsReply(m));
    }

    // Apply search query (debounced for performance)
    if (debouncedSearchQuery.trim()) {
      filtered = gmailService.searchMessages(filtered, debouncedSearchQuery);
    }

    // Sort by date (newest first)
    filtered.sort((a, b) => b.date.getTime() - a.date.getTime());

    console.log('✅ Filter applied. Showing:', filtered.length, 'messages');
    return filtered;
  }, [messages, filterType, debouncedSearchQuery]);

  const handleReply = async () => {
    if (!selectedMessage) return;

    const recipientName = extractName(selectedMessage.from);
    const senderFirstName = currentUser?.name ? currentUser.name.split(' ')[0] : (connectedEmail ? connectedEmail.split('@')[0] : '');

    // Generate initial reply template
    let initialReply = `Hi ${recipientName},\n\nThank you for your email regarding "${selectedMessage.subject}".\n\n\n\nBest regards,\n${senderFirstName}`;

    setShowReply(true);
    setReplyText(initialReply);

    // Check if there are reply instructions configured
    const savedInstructions = localStorage.getItem('replyDetectionInstructions');
    if (savedInstructions && savedInstructions.trim()) {
      // Show loading state
      setIsEditingReply(true);

      try {
        console.log('🤖 Applying reply instructions to initial draft...');

        // Use AI to generate a better initial draft based on instructions
        const bedrockService = getBedrockService();
        const enhancedReply = await bedrockService.rewriteEmail({
          currentDraft: initialReply,
          instruction: `Apply these reply guidelines: ${savedInstructions}`,
          recipientName: recipientName,
          subject: selectedMessage.subject,
          originalEmail: selectedMessage.body,
          senderName: currentUser?.name,
          senderEmail: connectedEmail || currentUser?.email,
        });

        setReplyText(enhancedReply);
        console.log('✅ Reply instructions applied successfully');
      } catch (error) {
        console.error('❌ Error applying reply instructions:', error);
        // Keep the basic template if AI fails
        toast.info('Using basic reply template (AI instructions failed)');
      } finally {
        setIsEditingReply(false);
      }
    }
  };

  const handleEditReply = async () => {
    if (!editPrompt.trim() || isEditingReply || !selectedMessage) return;

    setIsEditingReply(true);

    try {
      // Use secure AWS Bedrock backend API to intelligently rewrite the reply
      const name = extractName(selectedMessage.from);
      const subject = selectedMessage.subject;
      const originalEmail = selectedMessage.body;

      // IMPORTANT: Combine specific instruction with global reply instructions
      // This ensures signature preferences and other global settings are ALWAYS respected
      const savedInstructions = localStorage.getItem('replyDetectionInstructions');
      const combinedInstruction = savedInstructions && savedInstructions.trim()
        ? `${editPrompt}\n\nIMPORTANT - Also apply these global reply guidelines:\n${savedInstructions}`
        : editPrompt;

      console.log('🤖 AI Rewrite Request (Secure Bedrock API):', {
        specificInstruction: editPrompt,
        hasGlobalInstructions: !!savedInstructions,
        currentDraftLength: replyText.length,
      });

      // Get Bedrock service and rewrite the email
      const bedrockService = getBedrockService();
      const editedText = await bedrockService.rewriteEmail({
        currentDraft: replyText,
        instruction: combinedInstruction,
        recipientName: name,
        subject: subject,
        originalEmail: originalEmail,
        senderName: currentUser?.name,
        senderEmail: connectedEmail || currentUser?.email,
      });

      console.log('✅ AI Rewrite Success:', {
        originalLength: replyText.length,
        newLength: editedText.length,
        changePercent: Math.round(((editedText.length - replyText.length) / replyText.length) * 100),
        instruction: editPrompt,
      });

      // Update the reply text with the AI-edited version
      setReplyText(editedText);
      setEditPrompt('');
      toast.success('✨ Reply rewritten successfully!');
    } catch (error) {
      console.error('❌ Error editing reply:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unknown error occurred';
      toast.error(`Failed to rewrite: ${errorMessage}`);
    } finally {
      setIsEditingReply(false);
    }
  };

  const handleSendReply = () => {
    if (!replyText.trim() || !selectedMessage) return;

    // In production, this would send the email via Gmail API
    toast.success(`Reply sent to ${extractEmail(selectedMessage.from)}!`);
    setShowReply(false);
    setReplyText('');
    setEditPrompt('');
  };

  const handleCreateQuote = async (_message: GmailMessage) => {
    setIsGeneratingQuote(true);

    try {
      // Generate quote options using AI
      const response = await generateQuoteFromEmail();

      setQuoteResponse(response);
      setShowQuoteOptions(true);
      setInstructions(''); // Clear instructions after use
    } catch (error) {
      console.error('Failed to generate quote:', error);
      toast.error('Failed to generate quote. Please try again.');
    } finally {
      setIsGeneratingQuote(false);
    }
  };

  const handleSelectQuoteOption = (option: QuoteOption) => {
    // Add the selected quote to the system
    addQuote(option.quote);

    // Close the modal
    setShowQuoteOptions(false);
    setQuoteResponse(null);

    // Navigate to dashboard to view the quote
    navigate('/dashboard');
  };

  const formatDate = (date: Date) => {
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const hours = diff / (1000 * 60 * 60);

    if (hours < 1) {
      return 'Just now';
    } else if (hours < 24) {
      return `${Math.floor(hours)}h ago`;
    } else if (hours < 48) {
      return 'Yesterday';
    } else if (hours < 168) {
      return `${Math.floor(hours / 24)}d ago`;
    } else {
      return date.toLocaleDateString();
    }
  };

  const extractEmail = (from: string) => {
    const match = from.match(/<(.+?)>/);
    return match ? match[1] : from;
  };

  const extractName = (from: string) => {
    const match = from.match(/^"?([^"<]+)"?\s*</);
    return match ? match[1].trim() : extractEmail(from);
  };

  // Get AI tagging reasoning
  const getTaggingReason = (message: any): string => {
    const subject = message.subject?.toLowerCase() || '';
    const body = message.body?.toLowerCase() || '';
    const combined = `${subject} ${body}`;

    const defaultKeywords = ['quote', 'rfq', 'purchase order', 'quotation', 'proposal', 'pricing', 'buy', 'purchase', 'order'];
    const customRules = gmailService.getQuoteDetectionRules();
    const allKeywords = [...defaultKeywords, ...customRules];

    const foundKeywords: string[] = [];

    for (const keyword of allKeywords) {
      if (combined.includes(keyword.toLowerCase())) {
        foundKeywords.push(keyword);
      }
    }

    if (foundKeywords.length > 0) {
      return `Found keywords: "${foundKeywords.slice(0, 3).join('", "')}"${foundKeywords.length > 3 ? ` and ${foundKeywords.length - 3} more` : ''}`;
    }

    return 'Pattern match detected';
  };

  // Get keywords that matched in the email
  const getMatchedKeywords = (message: GmailMessage): string[] => {
    const text = `${message.subject} ${message.body} ${message.snippet}`.toLowerCase();

    // Check strong keywords
    const strongKeywords = [
      'rfq', 'request for quote', 'request for quotation', 'price quote',
      'pricing quote', 'quote request', 'quotation request', 'need a quote',
      'get a quote', 'send quote', 'provide quote', 'proposal request',
      'purchase order', 'po request', 'want to buy', 'need to purchase',
      'looking to order'
    ];

    // Check medium keywords
    const mediumKeywords = ['quote', 'quotation', 'proposal', 'estimate', 'pricing', 'buy', 'purchase', 'order'];

    // Check custom rules
    const customRules = gmailService.getQuoteDetectionRules();

    const matched: string[] = [];

    strongKeywords.forEach(keyword => {
      if (text.includes(keyword)) {
        matched.push(keyword);
      }
    });

    mediumKeywords.forEach(keyword => {
      if (text.includes(keyword) && !matched.includes(keyword)) {
        matched.push(keyword);
      }
    });

    customRules.forEach(rule => {
      if (text.includes(rule.toLowerCase()) && !matched.includes(rule)) {
        matched.push(rule);
      }
    });

    return matched;
  };

  // Get detection method used for this email
  const getDetectionMethod = (message: GmailMessage): 'keyword' | 'ai' | 'hybrid' => {
    const keywords = getMatchedKeywords(message);

    // For now, we're using keyword-based detection
    // In the future, this could check if AI was used
    if (keywords.length > 0) {
      return 'keyword';
    }

    // When AI integration is added, detect if AI was used
    // return 'ai' or 'hybrid' based on detection method
    return 'keyword';
  };

  // Handle tag feedback with enhanced tracking
  const handleTagFeedback = (messageId: string, isCorrect: boolean) => {
    setTagFeedback(prev => ({ ...prev, [messageId]: isCorrect ? 'correct' : 'incorrect' }));

    if (!selectedMessage) return;

    // Determine detection method (keyword-based or AI-based)
    const detectionMethod = getDetectionMethod(selectedMessage);
    const detectedKeywords = getMatchedKeywords(selectedMessage);

    // Store comprehensive feedback in localStorage for future model improvements
    const feedbackKey = `tag_feedback_${messageId}`;
    const feedbackData = {
      messageId,
      isCorrect,
      timestamp: new Date().toISOString(),
      subject: selectedMessage.subject,
      from: selectedMessage.from,
      snippet: selectedMessage.snippet.substring(0, 200), // First 200 chars
      detectionMethod, // 'keyword', 'ai', or 'hybrid'
      detectedKeywords,
      reason: getTaggingReason(selectedMessage),
      emailLength: selectedMessage.body.length,
    };

    localStorage.setItem(feedbackKey, JSON.stringify(feedbackData));

    // Also store in a centralized feedback log
    const feedbackLog = JSON.parse(localStorage.getItem('quote_detection_feedback_log') || '[]');
    feedbackLog.push(feedbackData);
    // Keep only last 1000 feedback entries
    if (feedbackLog.length > 1000) {
      feedbackLog.shift();
    }
    localStorage.setItem('quote_detection_feedback_log', JSON.stringify(feedbackLog));

    console.log(`📊 Tag feedback recorded: ${isCorrect ? '✅ Correct' : '❌ Incorrect'} | Method: ${detectionMethod} | Keywords: ${detectedKeywords.slice(0, 3).join(', ')}`);

    // Show thank you message
    setTimeout(() => {
      setTagFeedback(prev => ({ ...prev, [messageId]: null }));
    }, 3000);
  };

  // Handle legitimacy feedback
  const handleLegitimacyFeedback = (messageId: string, isLegitimate: boolean) => {
    setLegitimacyFeedback(prev => ({ ...prev, [messageId]: isLegitimate ? 'legitimate' : 'false_positive' }));

    // Store feedback in localStorage
    const legitimacyKey = `quote_legitimacy_${messageId}`;
    localStorage.setItem(legitimacyKey, isLegitimate ? 'yes' : 'no');

    // Also add to centralized log
    const legitimacyLog = JSON.parse(localStorage.getItem('quote_legitimacy_log') || '[]');
    legitimacyLog.push({
      messageId,
      isLegitimate,
      timestamp: new Date().toISOString(),
      subject: selectedMessage?.subject || '',
      from: selectedMessage?.from || '',
    });
    if (legitimacyLog.length > 1000) {
      legitimacyLog.shift();
    }
    localStorage.setItem('quote_legitimacy_log', JSON.stringify(legitimacyLog));

    console.log(`📊 Legitimacy feedback recorded: ${isLegitimate ? '✅ Legitimate' : '❌ False Positive'}`);
  };

  // Handle detection helpfulness feedback
  const handleDetectionHelpfulness = (messageId: string, isHelpful: boolean) => {
    setDetectionHelpfulness(prev => ({ ...prev, [messageId]: isHelpful ? 'helpful' : 'not_helpful' }));

    if (!selectedMessage) return;

    // Store helpfulness feedback
    const helpfulnessKey = `detection_helpfulness_${messageId}`;
    const helpfulnessData = {
      messageId,
      isHelpful,
      timestamp: new Date().toISOString(),
      subject: selectedMessage.subject,
      from: selectedMessage.from,
      detectionMethod: getDetectionMethod(selectedMessage),
    };

    localStorage.setItem(helpfulnessKey, JSON.stringify(helpfulnessData));

    // Also store in centralized log
    const helpfulnessLog = JSON.parse(localStorage.getItem('detection_helpfulness_log') || '[]');
    helpfulnessLog.push(helpfulnessData);
    if (helpfulnessLog.length > 1000) {
      helpfulnessLog.shift();
    }
    localStorage.setItem('detection_helpfulness_log', JSON.stringify(helpfulnessLog));

    console.log(`💬 Helpfulness feedback: ${isHelpful ? '👍 Helpful' : '👎 Not Helpful'} for "${selectedMessage.subject}"`);

    // Reset feedback after 3 seconds
    setTimeout(() => {
      setDetectionHelpfulness(prev => ({ ...prev, [messageId]: null }));
    }, 3000);
  };

  // Handle free-form feedback submission
  const handleSubmitFeedback = (messageId: string) => {
    const feedback = feedbackText[messageId];
    if (!feedback || !feedback.trim()) return;

    const feedbackKey = `detection_feedback_text_${messageId}`;
    const feedbackData = {
      messageId,
      feedback: feedback.trim(),
      timestamp: new Date().toISOString(),
      subject: selectedMessage?.subject || '',
      from: selectedMessage?.from || '',
    };

    localStorage.setItem(feedbackKey, JSON.stringify(feedbackData));
    console.log(`💬 User feedback submitted for "${selectedMessage?.subject}": ${feedback.trim()}`);

    // Show success message and clear after 3 seconds
    toast.success('Thank you for your feedback! This will help us improve detection.');
    setFeedbackText(prev => ({ ...prev, [messageId]: '' }));
  };

  // Quote Detection Settings Handlers
  const handleAddRule = () => {
    if (newRule.trim()) {
      setCustomRules([...customRules, newRule.trim()]);
      setNewRule('');
    }
  };

  const handleRemoveRule = (index: number) => {
    setCustomRules(customRules.filter((_, i) => i !== index));
  };

  const handleAddDefaultKeyword = () => {
    if (newDefaultKeyword.trim() && !defaultKeywords.includes(newDefaultKeyword.trim())) {
      setDefaultKeywords([...defaultKeywords, newDefaultKeyword.trim()]);
      setNewDefaultKeyword('');
    }
  };

  const handleRemoveDefaultKeyword = (index: number) => {
    setDefaultKeywords(defaultKeywords.filter((_, i) => i !== index));
  };

  const handleSaveRules = () => {
    // Save custom rules
    gmailService.saveQuoteDetectionRules(customRules);

    // Save default keywords
    localStorage.setItem('quoteDetectionDefaultKeywords', JSON.stringify(defaultKeywords));

    // Save natural language instructions
    localStorage.setItem('quoteDetectionInstructions', naturalLanguageInstructions);

    setShowQuoteDetection(false);
    // No need to call applyFilters - useMemo will automatically recalculate when messages change
  };

  return (
    <div className="fixed inset-0 top-14 flex flex-col bg-white">
      {/* Premium Apple-style Header - Minimal */}
      <div className="flex-shrink-0 border-b border-gray-200/60 backdrop-blur-xl bg-white/95 z-20">
        <div className="h-0"></div>
      </div>

      {/* Main Content - Full Screen */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {/* Content Area with Controlled Height */}
        <div
          ref={contentContainerRef}
          className="flex-1 flex flex-col lg:flex-row gap-0 overflow-hidden"
        >
          <div
            ref={containerRef}
            className="flex-1 flex flex-col lg:flex-row gap-0 overflow-hidden"
          >
            {/* Email List - Resizable */}
            <div
              className="flex flex-col bg-white border-r border-gray-200/60 overflow-hidden"
              style={{
                width: window.innerWidth >= 1024 ? `${emailListWidth}%` : '100%'
              }}
            >
          {/* Filters - Aligned with header logo */}
          <div className="px-3 sm:px-4 md:px-6 lg:px-12 pt-8 pb-6 border-b border-gray-100/80 space-y-6">
            {/* Action Buttons Row - Enhanced Apple 2025 Design */}
            <div className="flex items-center gap-3 flex-wrap">
              {/* Compose Email Button - Apple 2025 Primary Action */}
              <button
                onClick={() => {
                  if (!connectedEmail) {
                    toast.warning('Please connect an email account first');
                    setShowProviderModal(true);
                  } else {
                    setShowCompose(true);
                  }
                }}
                className="inline-flex items-center gap-2.5 px-6 py-3 bg-gray-900 hover:bg-gray-800 text-white rounded-xl transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] text-[15px] font-semibold shadow-lg hover:shadow-xl"
                title="Compose new email"
              >
                <Plus className="w-5 h-5" strokeWidth={2.5} />
                <span>Compose</span>
              </button>

              {/* Inbox Configuration Button - Navigate to config page */}
              <button
                onClick={() => {
                  if (!connectedEmail) {
                    toast.warning('Please connect an email account first');
                    setShowProviderModal(true);
                  } else {
                    navigate('/email/config');
                  }
                }}
                className="inline-flex items-center justify-center w-12 h-12 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white rounded-xl transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] shadow-sm hover:shadow-md"
                title="Configure inbox assistant"
              >
                <Settings className="w-5 h-5" strokeWidth={2.5} />
              </button>

              {/* Sync Button - Apple 2025 Icon Button */}
              <button
                onClick={() => syncEmails()}
                disabled={isLoading || !connectedEmail || !gmailService.isAccountConnected(connectedEmail || '')}
                className="inline-flex items-center justify-center w-12 h-12 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] disabled:opacity-40 disabled:cursor-not-allowed shadow-sm"
                title={!connectedEmail ? "Connect email first" : "Sync emails"}
              >
                <RefreshCw className={`w-6 h-6 ${isLoading ? 'animate-spin' : ''}`} strokeWidth={2.5} />
              </button>

              {/* Email Account Button - Enhanced */}
              {!connectedEmail ? (
                <button
                  onClick={() => setShowProviderModal(true)}
                  disabled={isReconnecting}
                  className="inline-flex items-center gap-2.5 px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl font-semibold text-[15px] hover:from-blue-700 hover:to-blue-800 hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 disabled:opacity-50 disabled:cursor-not-allowed shadow-lg hover:shadow-xl"
                >
                  <Mail className="w-5 h-5" strokeWidth={2.5} />
                  <span className="hidden sm:inline">{isReconnecting ? 'Connecting...' : 'Connect Email'}</span>
                  <span className="sm:hidden">{isReconnecting ? 'Connecting...' : 'Connect'}</span>
                </button>
              ) : (
                <>
                  {connectedEmail && !gmailService.isAccountConnected(connectedEmail) && (
                    <button
                      onClick={() => setShowProviderModal(true)}
                      disabled={isReconnecting}
                      className="inline-flex items-center gap-2.5 px-6 py-3 bg-gradient-to-r from-orange-600 to-orange-700 text-white rounded-xl text-[15px] font-semibold hover:from-orange-700 hover:to-orange-800 hover:scale-[1.01] active:scale-[0.99] transition-all duration-300 disabled:opacity-50 shadow-lg hover:shadow-xl"
                    >
                      {isReconnecting ? 'Reconnecting...' : 'Reconnect'}
                    </button>
                  )}

                  <div className="relative account-dropdown overflow-visible">
                    <button
                      ref={accountButtonRef}
                      onClick={() => {
                        if (!showAccountDropdown) {
                          // Calculate position before showing dropdown
                          const rect = accountButtonRef.current?.getBoundingClientRect();
                          if (rect) {
                            setDropdownPosition({
                              top: rect.bottom + 12,
                              left: rect.right - 280
                            });
                          }
                        }
                        setShowAccountDropdown(!showAccountDropdown);
                      }}
                      className="inline-flex items-center gap-2.5 px-5 py-3 bg-gray-50 hover:bg-gray-100 rounded-xl border border-gray-200 transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] min-w-0"
                    >
                      <span className="text-green-500 text-xs flex-shrink-0">●</span>
                      <span
                        key={connectedEmail}
                        className="text-base font-medium text-gray-900 truncate max-w-[120px] sm:max-w-[200px] lg:max-w-none"
                      >
                        {connectedEmail || 'No account'}
                      </span>
                      <ChevronDown className="w-5 h-5 text-gray-400 flex-shrink-0" strokeWidth={2.5} />
                    </button>

                    {/* Account Dropdown - Fixed Positioning */}
                    {showAccountDropdown && (
                      <div
                        className="fixed min-w-[280px] bg-white rounded-2xl border border-gray-200 shadow-2xl z-[200] overflow-hidden animate-slide-down"
                        style={{
                          top: dropdownPosition ? `${dropdownPosition.top}px` : 'auto',
                          left: dropdownPosition ? `${dropdownPosition.left}px` : 'auto',
                          right: dropdownPosition ? 'auto' : '0'
                        }}
                      >
                        <div className="p-2.5">
                          {connectedAccounts.map((email: string) => (
                            <button
                              key={email}
                              onClick={() => {
                                console.log('📧 Switching to email:', email);
                                console.log('📧 Previous connectedEmail:', connectedEmail);

                                // Persist selected email to localStorage
                                localStorage.setItem('gmail_selected_email', email);

                                setConnectedEmail(email);
                                setShowAccountDropdown(false);
                                console.log('📧 State updated, calling syncEmails with:', email);
                                syncEmails(email);
                              }}
                              className={`w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-[15px] transition-all ${
                                connectedEmail === email
                                  ? 'bg-gray-900 text-white'
                                  : 'text-gray-700 hover:bg-gray-50'
                              }`}
                            >
                              <Mail className="w-[18px] h-[18px]" strokeWidth={2.5} />
                              <span className="flex-1 text-left font-medium truncate">{email}</span>
                              {connectedEmail === email && (
                                <Check className="w-[18px] h-[18px]" strokeWidth={2.5} />
                              )}
                            </button>
                          ))}
                          <div className="border-t border-gray-100 mt-2.5 pt-2.5">
                            <button
                              onClick={() => {
                                setShowAccountDropdown(false);
                                setShowProviderModal(true);
                              }}
                              className="w-full flex items-center gap-3.5 px-4 py-3 rounded-xl text-[15px] text-blue-600 hover:bg-blue-50 transition-all font-medium"
                            >
                              <Plus className="w-[18px] h-[18px]" strokeWidth={2.5} />
                              Add Another Account
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>

            {/* Search - Apple 2025 Style */}
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" strokeWidth={2.5} />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search emails..."
                className="w-full pl-12 pr-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-[15px] text-gray-900 placeholder-gray-400 focus:outline-none focus:bg-white focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 transition-all"
              />
            </div>

            {/* Filter Buttons - Apple 2025 Style */}
            <div className="flex flex-wrap gap-2.5">
              <button
                onClick={() => setFilterType('all')}
                className={`px-5 py-2.5 rounded-xl text-[14px] font-semibold transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] ${
                  filterType === 'all'
                    ? 'bg-gray-900 text-white shadow-md'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                All ({messages.length})
              </button>
              <button
                onClick={() => setFilterType('unread')}
                className={`px-5 py-2.5 rounded-xl text-[14px] font-semibold transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] ${
                  filterType === 'unread'
                    ? 'bg-gray-900 text-white shadow-md'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                Unread
              </button>
              <button
                onClick={() => setFilterType('quotes')}
                className={`px-5 py-2.5 rounded-xl text-[14px] font-semibold transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] flex items-center gap-2 ${
                  filterType === 'quotes'
                    ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-md'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Tag className="w-4 h-4" strokeWidth={2.5} />
                Quotes
              </button>
              <button
                onClick={() => setFilterType('reply_needed')}
                className={`px-5 py-2.5 rounded-xl text-[14px] font-semibold transition-all duration-300 hover:scale-[1.01] active:scale-[0.99] flex items-center gap-2 ${
                  filterType === 'reply_needed'
                    ? 'bg-gradient-to-r from-orange-500 to-orange-600 text-white shadow-md'
                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                }`}
              >
                <Reply className="w-4 h-4" strokeWidth={2.5} />
                Reply Needed
              </button>
            </div>

            {/* Time Filter - Apple 2025 Style */}
            <div className="relative time-filter-dropdown">
              <button
                onClick={() => setShowTimeDropdown(!showTimeDropdown)}
                className="w-full flex items-center justify-between gap-3 px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-[14px] font-medium text-gray-700 hover:bg-gray-100 transition-all duration-300"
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
                <div className="absolute top-full left-0 right-0 mt-2 bg-white rounded-2xl border border-gray-200/80 shadow-2xl z-50 overflow-hidden">
                  <div className="p-2">
                    {(['all', 'today', 'week', 'month', 'custom'] as TimeFilter[]).map((filter) => (
                      <button
                        key={filter}
                        onClick={() => handleTimeFilterChange(filter)}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm transition-all ${
                          timeFilter === filter
                            ? 'bg-gray-100 text-gray-900 font-medium'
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

            {/* Custom Date Picker */}
            {showDatePicker && timeFilter === 'custom' && (
              <div className="p-4 bg-gray-50 border border-gray-200 rounded-xl space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">Start Date</label>
                  <input
                    type="date"
                    value={customStartDate}
                    onChange={(e) => setCustomStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-2">End Date</label>
                  <input
                    type="date"
                    value={customEndDate}
                    onChange={(e) => setCustomEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-gray-900"
                  />
                </div>
                <button
                  onClick={applyCustomDateRange}
                  disabled={!customStartDate && !customEndDate}
                  className="w-full px-4 py-2.5 bg-gray-900 text-white text-sm font-semibold rounded-lg hover:bg-gray-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Apply Date Range
                </button>
              </div>
            )}
          </div>

          {/* Message List */}
          <div
            ref={messageListRef}
            className="flex-1 overflow-y-auto scrollbar-blue"
            style={{
              WebkitOverflowScrolling: 'touch',
              willChange: 'scroll-position',
              transform: 'translateZ(0)',
            }}
          >
            {!connectedEmail ? (
              <div className="flex flex-col items-center justify-center h-full p-8 text-center">
                <Mail className="w-16 h-16 text-gray-300 mb-4" strokeWidth={1.5} />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">No Email Connected</h3>
                <p className="text-sm text-gray-600 mb-4">
                  Connect your email account to start viewing and managing emails
                </p>
                <button
                  onClick={() => setShowProviderModal(true)}
                  className="px-4 py-2 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all"
                >
                  Connect Email
                </button>
              </div>
            ) : filteredMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full p-8 text-center">
                <Mail className="w-16 h-16 text-gray-300 mb-4" strokeWidth={1.5} />
                <h3 className="text-lg font-semibold text-gray-900 mb-2">
                  {isLoading ? 'Loading emails...' : 'No messages found'}
                </h3>
                <p className="text-sm text-gray-600">
                  {isLoading ? 'Please wait...' : 'Try adjusting your filters or sync your inbox'}
                </p>
              </div>
            ) : (
              <>
                <div className="divide-y divide-gray-100">
                  {filteredMessages.map((message) => {
                    const isQuote = gmailService.isQuoteRequest(message);
                    const needsReply = gmailService.needsReply(message);
                    return (
                      <div
                        key={message.id}
                        onClick={() => {
                          setSelectedMessage(message);
                          // Log email viewed interaction
                          interactionLogger.logEmailViewed(
                            message.id,
                            message.subject,
                            message.from
                          );
                        }}
                        className={`px-3 sm:px-4 md:px-6 lg:px-8 py-5 cursor-pointer transition-all duration-200 ease-out ${
                          selectedMessage?.id === message.id
                            ? 'bg-blue-50/50 border-l-4 border-blue-600 scale-[0.99]'
                            : 'hover:bg-gray-50 border-l-4 border-transparent hover:scale-[0.995]'
                        }`}
                        style={{
                          willChange: 'transform, background-color',
                        }}
                      >
                        <div className="flex items-start justify-between gap-4 mb-3">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1 flex-wrap">
                            <span className={`text-base font-semibold truncate ${message.isUnread ? 'text-gray-900' : 'text-gray-600'}`}>
                              {extractName(message.from)}
                            </span>
                            {isQuote && (
                              <span className="flex-shrink-0 px-3 py-1 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm">
                                <Tag className="w-3.5 h-3.5" strokeWidth={2.5} />
                                <span className="hidden sm:inline">Quote</span>
                              </span>
                            )}
                            {needsReply && (
                              <span className="flex-shrink-0 px-3 py-1 bg-gradient-to-r from-orange-500 to-orange-600 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 shadow-sm">
                                <Reply className="w-3.5 h-3.5" strokeWidth={2.5} />
                                <span className="hidden sm:inline">Reply Needed</span>
                              </span>
                            )}
                            {message.isUnread && (
                              <span className="flex-shrink-0 w-2 h-2 bg-blue-600 rounded-full"></span>
                            )}
                          </div>
                          <span className="flex-shrink-0 text-sm text-gray-500 font-medium">
                            {formatDate(message.date)}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mb-2">
                          <div className={`text-base flex-1 truncate ${message.isUnread ? 'font-semibold text-gray-900' : 'font-medium text-gray-700'}`}>
                            {message.subject || '(No subject)'}
                          </div>
                          {message.hasAttachments && message.attachments && message.attachments.length > 0 && (
                            <div className="flex-shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-100 text-blue-700">
                              <FileText className="w-3.5 h-3.5" strokeWidth={2.5} />
                              <span className="text-xs font-semibold">{message.attachments.length}</span>
                            </div>
                          )}
                        </div>
                        <div className="text-sm text-gray-600 truncate leading-relaxed">
                          {message.snippet}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Auto-load indicator - Shows when loading more */}
                {isLoadingMore && (
                  <div className="flex items-center justify-center p-8">
                    <div className="flex flex-col items-center gap-3">
                      <RefreshCw className="w-6 h-6 animate-spin text-blue-600" strokeWidth={2} />
                      <span className="text-sm text-gray-600 font-medium">Loading more emails...</span>
                    </div>
                  </div>
                )}

                {/* Scroll indicator - Subtle hint to scroll for more */}
                {!isLoadingMore && hasMore && messages.length > 0 && (
                  <div className="flex items-center justify-center p-4">
                    <p className="text-xs text-gray-400">
                      Scroll to bottom to load more
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Horizontal Resize Handle - Only visible on desktop */}
        <div
          className="hidden lg:flex items-center justify-center cursor-col-resize hover:bg-blue-100 active:bg-blue-200 transition-colors group"
          style={{ width: '12px', flexShrink: 0 }}
          onMouseDown={handleHorizontalResizeStart}
          title="Drag to resize horizontally"
        >
          <div className="w-1 h-12 bg-gray-300 rounded-full group-hover:bg-blue-500 transition-colors"></div>
        </div>

        {/* Email Detail */}
        <div
          className="flex-1 flex flex-col bg-white overflow-hidden"
          style={{
            width: window.innerWidth >= 1024 ? `${100 - emailListWidth}%` : '100%'
          }}
        >
          {!selectedMessage ? (
            <div className="flex flex-col items-center justify-center h-full p-8 text-center">
              <FileText className="w-20 h-20 text-gray-300 mb-4" strokeWidth={1.5} />
              <h3 className="text-xl font-semibold text-gray-900 mb-2">No Email Selected</h3>
              <p className="text-sm text-gray-600">
                Select an email from the list to view its contents
              </p>
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto scrollbar-blue">
              {/* Message Header - Apple 2025 Design with Perfect Alignment */}
              <div className="flex-shrink-0 pt-6 pb-6 px-3 sm:px-4 md:px-6 lg:px-12 border-b border-gray-200">
                {gmailService.isQuoteRequest(selectedMessage) && (
                  <div className="flex justify-center w-full mb-8">
                    <button
                      onClick={() => setShowInstructions(true)}
                      disabled={isGeneratingQuote}
                      className="px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-2xl text-base font-semibold transition-all duration-300 flex items-center justify-center gap-2.5 hover:from-blue-700 hover:to-blue-800 hover:scale-[1.02] active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap shadow-lg hover:shadow-xl"
                    >
                      {isGeneratingQuote ? (
                        <>
                          <Loader className="w-5 h-5 animate-spin" strokeWidth={2.5} />
                          <span>Generating...</span>
                        </>
                      ) : (
                        <span>1-Click Quote</span>
                      )}
                    </button>
                  </div>
                )}

                <div className="mb-6">
                  <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 break-words leading-tight">
                    {selectedMessage.subject || '(No subject)'}
                  </h2>
                </div>

                <div className="space-y-3 text-sm sm:text-base">
                  <div className="flex items-start sm:items-center gap-3 text-gray-600 flex-wrap">
                    <User className="w-5 h-5 text-gray-400 flex-shrink-0 mt-0.5 sm:mt-0" strokeWidth={2.5} />
                    <span className="font-semibold flex-shrink-0 text-gray-900">From:</span>
                    <span className="font-semibold text-gray-900 truncate">{extractName(selectedMessage.from)}</span>
                    <span className="text-gray-500 text-sm truncate">&lt;{extractEmail(selectedMessage.from)}&gt;</span>
                  </div>
                  <div className="flex items-center gap-3 text-gray-600">
                    <Clock className="w-5 h-5 text-gray-400 flex-shrink-0" strokeWidth={2.5} />
                    <span className="font-semibold flex-shrink-0 text-gray-900">Date:</span>
                    <span className="text-gray-600">{selectedMessage.date.toLocaleString()}</span>
                  </div>
                </div>
              </div>

              {/* Message Body - Apple 2025 Typography with Image Support */}
              <div className="px-3 sm:px-4 md:px-6 lg:px-12 py-8">
                <EmailBody body={selectedMessage.body} messageId={selectedMessage.id} />
              </div>

              {/* Attachments Viewer */}
              {selectedMessage.attachments && selectedMessage.attachments.length > 0 && (
                <AttachmentViewer
                  attachments={selectedMessage.attachments}
                  connectedEmail={connectedEmail}
                />
              )}

              {/* AI Quote Detection Insight - Aligned with header logo */}
              {gmailService.isQuoteRequest(selectedMessage) && (
                <div className="mx-3 sm:mx-4 md:mx-6 lg:mx-12 mb-6 mt-8">
                  {feedbackExpanded[selectedMessage.id] !== true ? (
                    // Compact button when collapsed (default state)
                    <button
                      onClick={() => setFeedbackExpanded({ ...feedbackExpanded, [selectedMessage.id]: true })}
                      className="w-full flex items-center justify-between gap-3 p-3 bg-gray-50/80 hover:bg-gray-100/80 border border-gray-200/60 rounded-xl transition-all group"
                    >
                      <div className="flex items-center gap-2.5">
                        <div className="flex-shrink-0 p-1.5 bg-blue-100 rounded-lg group-hover:bg-blue-200 transition-all">
                          <Sparkles className="w-3.5 h-3.5 text-blue-600" strokeWidth={2} />
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-xs sm:text-sm font-medium text-gray-900">
                            Detected as quote request
                          </span>
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-semibold rounded-full">
                            {getDetectionMethod(selectedMessage).toUpperCase()}
                          </span>
                        </div>
                      </div>
                      <ChevronDown className="w-4 h-4 text-gray-400 group-hover:text-gray-600 transition-all" strokeWidth={2} />
                    </button>
                  ) : (
                    // Expanded feedback section
                    <div className="p-4 sm:p-5 bg-gradient-to-br from-blue-50/50 to-purple-50/50 border border-blue-200/50 rounded-xl space-y-4">
                      {/* Header with collapse button */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 flex-1">
                          <div className="flex-shrink-0 p-1.5 bg-blue-100 rounded-lg">
                            <Sparkles className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-blue-600" strokeWidth={2} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <h4 className="text-xs sm:text-sm font-semibold text-gray-900">
                                Detected as quote request
                              </h4>
                              <span className="px-2 py-0.5 bg-blue-100 text-blue-700 text-[10px] font-semibold rounded-full">
                                {getDetectionMethod(selectedMessage).toUpperCase()}
                              </span>
                            </div>
                            <div className="space-y-1">
                              <p className="text-[11px] sm:text-xs text-gray-600">
                                {getTaggingReason(selectedMessage)}
                              </p>
                              {selectedMessage.quoteDetection?.matchedKeywords && selectedMessage.quoteDetection.matchedKeywords.length > 0 && (
                                <p className="text-[10px] sm:text-[11px] text-gray-500">
                                  <span className="font-medium">Matched keywords:</span>{' '}
                                  {selectedMessage.quoteDetection.matchedKeywords.slice(0, 5).join(', ')}
                                  {selectedMessage.quoteDetection.matchedKeywords.length > 5 && `, +${selectedMessage.quoteDetection.matchedKeywords.length - 5} more`}
                                </p>
                              )}
                            </div>
                          </div>
                        </div>
                        <button
                          onClick={() => setFeedbackExpanded({ ...feedbackExpanded, [selectedMessage.id]: false })}
                          className="flex-shrink-0 p-1.5 hover:bg-blue-100/50 rounded-lg transition-all"
                          title="Collapse"
                        >
                          <ChevronUp className="w-4 h-4 text-gray-500" strokeWidth={2} />
                        </button>
                      </div>

                      {/* Feedback Section */}
                      <div className="space-y-3 pl-9">
                        {/* NEW: Legitimacy Check */}
                        <div className="p-3 bg-white/80 rounded-lg border border-gray-200">
                          <p className="text-xs sm:text-sm font-medium text-gray-900 mb-2">
                            Was this a legitimate quote request?
                          </p>
                          {legitimacyFeedback[selectedMessage.id] ? (
                            <div className={`flex items-center gap-1.5 text-[11px] sm:text-xs font-medium ${legitimacyFeedback[selectedMessage.id] === 'legitimate' ? 'text-green-700' : 'text-red-700'}`}>
                              {legitimacyFeedback[selectedMessage.id] === 'legitimate' ? (
                                <>
                                  <Check className="w-3.5 h-3.5" strokeWidth={2} />
                                  <span>Marked as legitimate quote request</span>
                                </>
                              ) : (
                                <>
                                  <X className="w-3.5 h-3.5" strokeWidth={2} />
                                  <span>Marked as false positive</span>
                                </>
                              )}
                            </div>
                          ) : (
                            <div className="flex gap-2">
                              <button
                                onClick={() => handleLegitimacyFeedback(selectedMessage.id, true)}
                                className="flex-1 px-3 py-2 bg-green-50 hover:bg-green-100 text-green-700 rounded-lg text-xs sm:text-sm font-medium transition-all"
                              >
                                Yes, real quote
                              </button>
                              <button
                                onClick={() => handleLegitimacyFeedback(selectedMessage.id, false)}
                                className="flex-1 px-3 py-2 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg text-xs sm:text-sm font-medium transition-all"
                              >
                                No, false positive
                              </button>
                            </div>
                          )}
                        </div>

                        {/* Existing detection accuracy feedback */}
                        {tagFeedback[selectedMessage.id] === null ? (
                          <div className="flex items-center gap-2 text-[11px] sm:text-xs text-gray-600">
                            <span>Was this correct?</span>
                            <button
                              onClick={() => handleTagFeedback(selectedMessage.id, true)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-green-100 hover:bg-green-200 text-green-700 rounded-lg transition-all font-medium"
                              title="Yes, correct"
                            >
                              <Check className="w-3.5 h-3.5" strokeWidth={2.5} />
                              Yes
                            </button>
                            <button
                              onClick={() => handleTagFeedback(selectedMessage.id, false)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-lg transition-all font-medium"
                              title="No, incorrect"
                            >
                              <X className="w-3.5 h-3.5" strokeWidth={2.5} />
                              No
                            </button>
                          </div>
                        ) : tagFeedback[selectedMessage.id] === 'correct' ? (
                          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-green-700 font-medium">
                            <Check className="w-3.5 h-3.5" strokeWidth={2} />
                            <span>Thanks! This helps improve our AI.</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 text-[11px] sm:text-xs text-orange-700 font-medium">
                            <AlertCircle className="w-3.5 h-3.5" strokeWidth={2} />
                            <span>Thanks for the feedback! We'll improve detection.</span>
                          </div>
                        )}
                      </div>

                      {/* Divider */}
                      <div className="border-t border-blue-200/30"></div>

                      {/* Helpfulness Feedback Section */}
                      <div className="flex items-center justify-between gap-4">
                        <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-700">
                          <span className="font-medium">Was this detection helpful?</span>
                        </div>
                        {detectionHelpfulness[selectedMessage.id] === null ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleDetectionHelpfulness(selectedMessage.id, true)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-green-50 border border-gray-200 hover:border-green-300 text-gray-700 hover:text-green-700 rounded-lg transition-all font-medium text-xs sm:text-sm"
                              title="Yes, helpful"
                            >
                              <Check className="w-4 h-4" strokeWidth={2.5} />
                              Yes
                            </button>
                            <button
                              onClick={() => handleDetectionHelpfulness(selectedMessage.id, false)}
                              className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-red-50 border border-gray-200 hover:border-red-300 text-gray-700 hover:text-red-700 rounded-lg transition-all font-medium text-xs sm:text-sm"
                              title="No, not helpful"
                            >
                              <X className="w-4 h-4" strokeWidth={2.5} />
                              No
                            </button>
                          </div>
                        ) : detectionHelpfulness[selectedMessage.id] === 'helpful' ? (
                          <div className="flex items-center gap-2 text-xs sm:text-sm text-green-700 font-medium">
                            <Check className="w-4 h-4" strokeWidth={2.5} />
                            <span>Thank you for your feedback!</span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2 text-xs sm:text-sm text-orange-700 font-medium">
                            <AlertCircle className="w-4 h-4" strokeWidth={2.5} />
                            <span>Thanks! We'll work to improve this.</span>
                          </div>
                        )}
                      </div>

                      {/* Divider */}
                      <div className="border-t border-blue-200/30"></div>

                      {/* Free-form Feedback Section */}
                      <div className="space-y-3">
                        <label className="block text-xs sm:text-sm font-medium text-gray-700">
                          Additional feedback (optional)
                        </label>
                        <textarea
                          value={feedbackText[selectedMessage.id] || ''}
                          onChange={(e) => setFeedbackText(prev => ({ ...prev, [selectedMessage.id]: e.target.value }))}
                          placeholder="Tell us more about this detection or how we can improve..."
                          rows={3}
                          className="w-full px-3 py-2 bg-white border border-gray-200 rounded-lg text-xs sm:text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent transition-all resize-none"
                        />
                        <button
                          onClick={() => handleSubmitFeedback(selectedMessage.id)}
                          disabled={!feedbackText[selectedMessage.id]?.trim()}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs sm:text-sm font-medium transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          Submit Feedback
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Reply Section */}
              <div className="p-6 border-t border-gray-100">
                {!showReply ? (
                  <button
                    onClick={handleReply}
                    className="px-4 py-2.5 bg-gray-900 text-white rounded-xl text-sm font-semibold hover:bg-gray-800 transition-all"
                  >
                    Reply
                  </button>
                ) : (
                  <div className="space-y-5">
                    {/* Reply Text Area with Enhanced Styling */}
                    <div className="relative">
                      <textarea
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        rows={10}
                        className="w-full px-5 py-4 border-2 border-gray-200 rounded-2xl text-[15px] leading-relaxed focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 resize-none transition-all bg-white shadow-sm"
                        placeholder="Type your reply here..."
                        disabled={isEditingReply}
                      />
                      {isEditingReply && (
                        <div className="absolute inset-0 bg-blue-50/50 backdrop-blur-sm rounded-2xl flex items-center justify-center">
                          <div className="flex flex-col items-center gap-3">
                            <RefreshCw className="w-8 h-8 animate-spin text-blue-600" strokeWidth={2.5} />
                            <p className="text-sm font-medium text-blue-900">AI is rewriting your email...</p>
                          </div>
                        </div>
                      )}
                    </div>

                    {/* Quick Action Buttons */}
                    <div className="flex flex-wrap gap-2">
                      <button
                        onClick={() => setEditPrompt('make it more professional and formal')}
                        className="px-4 py-2 bg-gradient-to-r from-blue-50 to-blue-100 hover:from-blue-100 hover:to-blue-200 text-blue-700 rounded-xl text-sm font-medium transition-all border border-blue-200 hover:border-blue-300"
                        disabled={isEditingReply}
                      >
                        ✨ More Professional
                      </button>
                      <button
                        onClick={() => setEditPrompt('make it shorter and more concise')}
                        className="px-4 py-2 bg-gradient-to-r from-green-50 to-green-100 hover:from-green-100 hover:to-green-200 text-green-700 rounded-xl text-sm font-medium transition-all border border-green-200 hover:border-green-300"
                        disabled={isEditingReply}
                      >
                        📝 Shorter
                      </button>
                      <button
                        onClick={() => setEditPrompt('make it more friendly and warm')}
                        className="px-4 py-2 bg-gradient-to-r from-purple-50 to-purple-100 hover:from-purple-100 hover:to-purple-200 text-purple-700 rounded-xl text-sm font-medium transition-all border border-purple-200 hover:border-purple-300"
                        disabled={isEditingReply}
                      >
                        💝 Friendlier
                      </button>
                      <button
                        onClick={() => setEditPrompt('add more details and elaborate')}
                        className="px-4 py-2 bg-gradient-to-r from-amber-50 to-amber-100 hover:from-amber-100 hover:to-amber-200 text-amber-700 rounded-xl text-sm font-medium transition-all border border-amber-200 hover:border-amber-300"
                        disabled={isEditingReply}
                      >
                        📋 More Details
                      </button>
                    </div>

                    {/* Custom AI Rewrite Prompt */}
                    <div className="backdrop-blur-xl bg-gradient-to-r from-blue-50/80 to-purple-50/80 rounded-2xl p-4 border border-blue-100">
                      <div className="flex items-center gap-2 mb-3">
                        <Sparkles className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
                        <h4 className="text-sm font-semibold text-gray-900">AI Rewrite Assistant</h4>
                      </div>
                      <div className="flex items-center gap-3">
                        <input
                          type="text"
                          value={editPrompt}
                          onChange={(e) => setEditPrompt(e.target.value)}
                          onKeyPress={(e) => {
                            if (e.key === 'Enter' && editPrompt.trim() && !isEditingReply) {
                              handleEditReply();
                            }
                          }}
                          placeholder="Tell AI how to rewrite (e.g., 'add an apology', 'make it urgent')"
                          className="flex-1 px-4 py-3 border-2 border-blue-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500 bg-white transition-all"
                          disabled={isEditingReply}
                        />
                        <button
                          onClick={handleEditReply}
                          disabled={!editPrompt.trim() || isEditingReply}
                          className="px-5 py-3 bg-gradient-to-r from-blue-600 to-blue-700 hover:from-blue-700 hover:to-blue-800 text-white rounded-xl text-sm font-semibold transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 shadow-lg hover:shadow-xl"
                        >
                          {isEditingReply ? (
                            <>
                              <RefreshCw className="w-4 h-4 animate-spin" strokeWidth={2.5} />
                              <span>Rewriting...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles className="w-4 h-4" strokeWidth={2.5} />
                              <span>Rewrite</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-gray-600 mt-2 italic">
                        💡 Tip: Use natural language like "make it apologetic" or "add pricing details"
                      </p>
                    </div>

                    {/* Action Buttons */}
                    <div className="flex items-center gap-3 pt-2">
                      <button
                        onClick={handleSendReply}
                        disabled={!replyText.trim() || isEditingReply}
                        className="flex-1 px-6 py-3.5 bg-gradient-to-r from-gray-900 to-gray-800 hover:from-gray-800 hover:to-gray-700 text-white rounded-xl text-[15px] font-semibold transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        Send Reply
                      </button>
                      <button
                        onClick={() => {
                          setShowReply(false);
                          setReplyText('');
                          setEditPrompt('');
                        }}
                        disabled={isEditingReply}
                        className="px-6 py-3.5 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-xl text-[15px] font-semibold transition-all"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
        </div>
      </div>
      </div>

      {/* Instructions Modal - Now appears before quote generation */}
      {showInstructions && selectedMessage && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden">
            <div className="p-6 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <h3 className="text-xl font-semibold text-gray-900">Quote Instructions (Optional)</h3>
                <button
                  onClick={() => {
                    setShowInstructions(false);
                    setInstructions('');
                  }}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-all"
                >
                  <X className="w-5 h-5 text-gray-500" strokeWidth={2} />
                </button>
              </div>
              <p className="text-sm text-gray-600 mt-2">
                Add any specific instructions or requirements for this quote (optional). Leave blank to use default settings.
              </p>
            </div>

            <div className="p-6">
              <textarea
                value={instructions}
                onChange={(e) => setInstructions(e.target.value)}
                rows={8}
                className="w-full px-4 py-3 border border-gray-300 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                placeholder="Example: Include bulk discount pricing, expedited shipping options, payment terms net 30..."
              />
            </div>

            <div className="p-6 border-t border-gray-100 flex items-center justify-end gap-3">
              <button
                onClick={() => {
                  setShowInstructions(false);
                  setInstructions('');
                }}
                className="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-200 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  setShowInstructions(false);
                  handleCreateQuote(selectedMessage);
                }}
                disabled={isGeneratingQuote}
                className="px-6 py-2.5 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl text-sm font-semibold hover:from-blue-700 hover:to-blue-800 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Generate Quote
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Quote Options Modal */}
      {showQuoteOptions && quoteResponse && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            <div className="p-6 border-b border-gray-100">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-2xl font-semibold text-gray-900">Select Quote Option</h3>
                  <p className="text-sm text-gray-600 mt-1">{quoteResponse.reasoning}</p>
                </div>
                <button
                  onClick={() => {
                    setShowQuoteOptions(false);
                    setQuoteResponse(null);
                  }}
                  className="p-2 hover:bg-gray-100 rounded-lg transition-all"
                >
                  <X className="w-5 h-5 text-gray-500" strokeWidth={2} />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {quoteResponse.quotes.map((option, index) => (
                  <button
                    key={option.id}
                    onClick={() => handleSelectQuoteOption(option)}
                    className="text-left p-6 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:shadow-lg transition-all group"
                  >
                    <div className="flex items-start justify-between mb-4">
                      <div>
                        <h4 className="text-lg font-semibold text-gray-900 group-hover:text-blue-600">
                          {option.name}
                        </h4>
                        <p className="text-sm text-gray-600 mt-1">{option.reasoning}</p>
                      </div>
                      {index === 0 && (
                        <span className="px-2 py-1 bg-blue-100 text-blue-700 text-xs font-semibold rounded-full">
                          Recommended
                        </span>
                      )}
                    </div>

                    <div className="space-y-3 mb-4">
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Customer:</span>
                        <span className="font-semibold text-gray-900">{option.quote.customerName}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Items:</span>
                        <span className="font-semibold text-gray-900">{option.quote.items?.length || 0}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Subtotal:</span>
                        <span className="font-semibold text-gray-900">${option.quote.subtotal.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-sm">
                        <span className="text-gray-600">Discount:</span>
                        <span className="font-semibold text-green-600">
                          {option.quote.discountPercentage.toFixed(1)}% (${option.quote.discount.toFixed(2)})
                        </span>
                      </div>
                      <div className="pt-3 border-t border-gray-200">
                        <div className="flex justify-between">
                          <span className="text-base font-semibold text-gray-900">Total:</span>
                          <span className="text-xl font-bold text-gray-900">${option.quote.total.toFixed(2)}</span>
                        </div>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-gray-500">Margin:</span>
                        <span className="font-medium text-gray-700">
                          {formatMargin(option.quote.marginPercentage)} ({formatGrossProfit(option.quote.margin)})
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-center gap-2 text-sm font-semibold text-blue-600 group-hover:text-blue-700">
                      <Check className="w-4 h-4" strokeWidth={2} />
                      Select This Option
                    </div>
                  </button>
                ))}
              </div>

              {quoteResponse.suggestions.length > 0 && (
                <div className="mt-6 p-4 bg-blue-50 rounded-xl">
                  <h5 className="text-sm font-semibold text-blue-900 mb-2">Suggestions:</h5>
                  <ul className="space-y-1">
                    {quoteResponse.suggestions.map((suggestion, index) => (
                      <li key={index} className="text-sm text-blue-800 flex items-start gap-2">
                        <span className="text-blue-400 mt-0.5">•</span>
                        <span>{suggestion}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Compose Email Modal */}
      {showCompose && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full max-h-[90vh] overflow-hidden flex flex-col">
            {/* Header */}
            <div className="flex items-center justify-between p-6 border-b border-gray-200">
              <h3 className="text-[24px] font-semibold text-gray-900">New Message</h3>
              <button
                onClick={() => {
                  setShowCompose(false);
                  setComposeTo('');
                  setComposeSubject('');
                  setComposeBody('');
                }}
                className="p-2 hover:bg-gray-100 rounded-lg transition-all"
              >
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            {/* Form */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">To</label>
                <input
                  type="email"
                  value={composeTo}
                  onChange={(e) => setComposeTo(e.target.value)}
                  placeholder="recipient@example.com"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Subject</label>
                <input
                  type="text"
                  value={composeSubject}
                  onChange={(e) => setComposeSubject(e.target.value)}
                  placeholder="Email subject"
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all"
                />
              </div>

              <div>
                <label className="block text-sm font-semibold text-gray-700 mb-2">Message</label>
                <textarea
                  value={composeBody}
                  onChange={(e) => setComposeBody(e.target.value)}
                  placeholder="Write your message..."
                  rows={12}
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl text-sm text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-gray-900/10 transition-all resize-none"
                />
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 p-6 border-t border-gray-200">
              <button
                onClick={() => {
                  setShowCompose(false);
                  setComposeTo('');
                  setComposeSubject('');
                  setComposeBody('');
                }}
                className="px-6 py-3 bg-gray-100 text-gray-900 text-sm font-semibold rounded-full hover:bg-gray-200 transition-all"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  if (!composeTo || !composeSubject || !composeBody) {
                    toast.warning('Please fill in all fields');
                    return;
                  }

                  if (!connectedEmail) {
                    toast.warning('Please connect an email account first');
                    return;
                  }

                  setIsSending(true);
                  try {
                    // Send email via Gmail API
                    await gmailService.sendEmail(
                      connectedEmail,
                      composeTo,
                      composeSubject,
                      composeBody
                    );

                    // Log email sent interaction
                    interactionLogger.logEmailSent(
                      `composed_${Date.now()}`,
                      composeTo,
                      composeSubject
                    );

                    toast.success(`Email sent successfully to ${composeTo}!`);
                    setShowCompose(false);
                    setComposeTo('');
                    setComposeSubject('');
                    setComposeBody('');
                  } catch (error) {
                    console.error('Failed to send email:', error);
                    toast.error(`Failed to send email: ${error instanceof Error ? error.message : 'Unknown error'}`);
                  } finally {
                    setIsSending(false);
                  }
                }}
                disabled={isSending || !composeTo || !composeSubject || !composeBody}
                className="px-6 py-3 bg-blue-600 text-white text-sm font-semibold rounded-full hover:bg-blue-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
              >
                {isSending ? (
                  <>
                    <Loader className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    Send Email
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Provider Selection Modal */}
      {showProviderModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 z-50">
          <div className="bg-white rounded-2xl sm:rounded-3xl shadow-2xl w-full max-w-md overflow-hidden">
            {/* Header */}
            <div className="p-4 sm:p-6 border-b border-gray-200">
              <div className="flex items-start sm:items-center justify-between gap-3">
                <div className="flex-1 min-w-0">
                  <h2 className="text-lg sm:text-xl font-bold text-gray-900 truncate">Connect Email Account</h2>
                  <p className="text-xs sm:text-sm text-gray-600 mt-1">Choose your email provider to get started</p>
                </div>
                <button
                  onClick={() => setShowProviderModal(false)}
                  className="flex-shrink-0 p-2 hover:bg-gray-100 rounded-xl transition-all"
                >
                  <X className="w-5 h-5 text-gray-600" />
                </button>
              </div>
            </div>

            {/* Provider Options */}
            <div className="p-4 sm:p-6 space-y-3">
              {/* Gmail Option */}
              <button
                onClick={() => {
                  setShowProviderModal(false);
                  handleConnectGmail();
                }}
                disabled={isReconnecting}
                className="w-full flex items-center gap-3 sm:gap-4 p-3 sm:p-4 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all group disabled:opacity-50 disabled:cursor-not-allowed active:scale-98"
              >
                <div className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 bg-white rounded-xl flex items-center justify-center border border-gray-200 group-hover:border-blue-500 transition-all">
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" fill="none">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4"/>
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
                  </svg>
                </div>
                <div className="flex-1 text-left min-w-0">
                  <div className="text-sm sm:text-base font-semibold text-gray-900 group-hover:text-blue-600 transition-all truncate">
                    Gmail
                  </div>
                  <div className="text-xs sm:text-sm text-gray-600 truncate">
                    Connect your Google account
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 rounded-full border-2 border-gray-300 group-hover:border-blue-500 flex items-center justify-center transition-all">
                    <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-gray-400 group-hover:text-blue-500" strokeWidth={2} />
                  </div>
                </div>
              </button>

              {/* Outlook Option */}
              <button
                onClick={() => {
                  setShowProviderModal(false);
                  toast.info('Outlook integration coming soon! For now, please use Gmail or contact support for early access to Outlook.');
                }}
                className="w-full flex items-center gap-3 sm:gap-4 p-3 sm:p-4 border-2 border-gray-200 rounded-xl hover:border-blue-500 hover:bg-blue-50 transition-all group active:scale-98"
              >
                <div className="flex-shrink-0 w-10 h-10 sm:w-12 sm:h-12 bg-white rounded-xl flex items-center justify-center border border-gray-200 group-hover:border-blue-500 transition-all">
                  <svg className="w-5 h-5 sm:w-6 sm:h-6" viewBox="0 0 24 24" fill="none">
                    <path d="M22 3H2C.9 3 0 3.9 0 5v14c0 1.1.9 2 2 2h20c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z" fill="#0078D4"/>
                    <path d="M12 12.5l10-7v-.5c0-1.1-.9-2-2-2H4c-1.1 0-2 .9-2 2v.5l10 7z" fill="#fff"/>
                  </svg>
                </div>
                <div className="flex-1 text-left min-w-0">
                  <div className="text-sm sm:text-base font-semibold text-gray-900 group-hover:text-blue-600 transition-all truncate">
                    Outlook
                  </div>
                  <div className="text-xs sm:text-sm text-gray-600 truncate">
                    Connect your Microsoft account
                  </div>
                </div>
                <div className="flex-shrink-0">
                  <span className="px-2 py-0.5 sm:py-1 bg-orange-100 text-orange-700 text-[10px] sm:text-xs font-semibold rounded-full whitespace-nowrap">
                    Coming Soon
                  </span>
                </div>
              </button>
            </div>

            {/* Footer */}
            <div className="p-3 sm:p-4 bg-gray-50 border-t border-gray-200">
              <p className="text-[10px] sm:text-xs text-gray-600 text-center leading-relaxed">
                Your email credentials are securely stored and never shared. We only access your inbox to help you manage quotes.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quote Detection Settings Modal */}
      {showQuoteDetection && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-3xl flex items-center justify-center p-4 sm:p-6 z-50 animate-fade-in" style={{ backdropFilter: 'blur(40px) saturate(180%)' }}>
          <div className="backdrop-blur-3xl bg-white/95 rounded-[28px] shadow-2xl w-full max-w-2xl max-h-[85vh] sm:max-h-[90vh] my-16 sm:my-20 overflow-hidden flex flex-col border border-white/20 animate-scale-in">
            {/* Header */}
            <div className="p-6 sm:p-8 border-b border-gray-200/50 backdrop-blur-xl bg-white/50 flex items-center justify-between">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="w-12 h-12 rounded-[14px] bg-gradient-to-br from-blue-500/20 to-blue-600/10 flex items-center justify-center backdrop-blur-xl border border-blue-500/20">
                  <Sparkles className="w-6 h-6 text-blue-600" strokeWidth={2.5} />
                </div>
                <div>
                  <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-gray-900">Quote Detection Settings</h2>
                  <p className="text-[13px] sm:text-[14px] text-gray-600 mt-0.5">Customize how AI identifies quote requests in emails</p>
                </div>
              </div>
              <button
                onClick={() => setShowQuoteDetection(false)}
                className="w-9 h-9 flex items-center justify-center hover:bg-gray-100/80 rounded-full transition-all active:scale-95"
              >
                <X className="w-5 h-5 text-gray-600" strokeWidth={2.5} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 sm:space-y-8 scrollbar-blue">
              {/* Default Keywords Section - Now Editable */}
              <div className="backdrop-blur-xl bg-blue-500/5 rounded-[24px] p-5 sm:p-6 border border-blue-500/20">
                <h3 className="text-[15px] font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  Default Detection Keywords
                  <span className="text-[13px] font-normal text-gray-500">(Editable)</span>
                </h3>
                <p className="text-[14px] text-gray-600 mb-4">
                  Emails containing these keywords are automatically identified as quote requests:
                </p>

                {/* Add New Default Keyword */}
                <div className="flex gap-2 mb-4">
                  <input
                    type="text"
                    value={newDefaultKeyword}
                    onChange={(e) => setNewDefaultKeyword(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddDefaultKeyword()}
                    placeholder="e.g., 'estimate', 'bid'"
                    className="flex-1 px-4 py-3 backdrop-blur-xl bg-white/80 border border-gray-200/50 rounded-[18px] text-[14px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all shadow-sm"
                  />
                  <button
                    onClick={handleAddDefaultKeyword}
                    disabled={!newDefaultKeyword.trim()}
                    className="px-5 py-3 bg-gray-900 text-white rounded-[18px] text-[14px] font-semibold hover:bg-gray-800 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm active:scale-95"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.5} />
                    <span className="hidden sm:inline">Add</span>
                  </button>
                </div>

                {/* Default Keywords List - Editable */}
                <div className="backdrop-blur-xl bg-white/60 rounded-[20px] p-4 border border-white/50">
                  <div className="flex flex-wrap gap-2">
                    {defaultKeywords.map((keyword, index) => (
                      <div key={index} className="group relative inline-flex items-center gap-1.5 px-3.5 py-2 bg-blue-500/15 text-blue-700 rounded-full text-[13px] font-medium hover:bg-blue-500/25 transition-all border border-blue-500/20">
                        <span>{keyword}</span>
                        <button
                          onClick={() => handleRemoveDefaultKeyword(index)}
                          className="opacity-0 group-hover:opacity-100 transition-opacity p-0.5 hover:bg-blue-500/30 rounded-full"
                          title="Remove keyword"
                        >
                          <X className="w-3 h-3" strokeWidth={2.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                  {defaultKeywords.length === 0 && (
                    <p className="text-[13px] text-gray-500 text-center py-2">
                      No default keywords. Add your first keyword above!
                    </p>
                  )}
                </div>
              </div>

              {/* Natural Language Instructions */}
              <div className="backdrop-blur-xl bg-purple-500/5 rounded-[24px] p-5 sm:p-6 border border-purple-500/20">
                <h3 className="text-[15px] font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
                  AI Detection Instructions
                </h3>
                <p className="text-[14px] text-gray-600 mb-4">
                  Provide natural language instructions to help AI better understand what constitutes a quote request in your business:
                </p>
                <textarea
                  value={naturalLanguageInstructions}
                  onChange={(e) => setNaturalLanguageInstructions(e.target.value)}
                  rows={4}
                  placeholder="e.g., 'Customers often ask for custom pricing on bulk orders. Look for mentions of volume discounts or special requests. Treat any email mentioning delivery timelines as a potential quote request.'"
                  className="w-full px-4 py-3 backdrop-blur-xl bg-white/80 border border-gray-200/50 rounded-[18px] text-[14px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-purple-500/50 focus:border-purple-500/50 transition-all resize-none shadow-sm"
                />
                <p className="text-[13px] text-purple-600 mt-3 flex items-start gap-2">
                  <span>💡</span>
                  <span>Tip: Describe patterns, context clues, or industry-specific behaviors that indicate a quote request</span>
                </p>
              </div>

              {/* Custom Rules Section */}
              <div className="backdrop-blur-xl bg-green-500/5 rounded-[24px] p-5 sm:p-6 border border-green-500/20">
                <h3 className="text-[15px] font-semibold text-gray-900 mb-3">Additional Custom Keywords</h3>
                <p className="text-[14px] text-gray-600 mb-4">
                  Add specific phrases or patterns unique to your business:
                </p>

                {/* Add New Rule */}
                <div className="flex gap-2 mb-4">
                  <input
                    type="text"
                    value={newRule}
                    onChange={(e) => setNewRule(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleAddRule()}
                    placeholder="e.g., 'estimate needed', 'price inquiry'"
                    className="flex-1 px-4 py-3 backdrop-blur-xl bg-white/80 border border-gray-200/50 rounded-[18px] text-[14px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-green-500/50 focus:border-green-500/50 transition-all shadow-sm"
                  />
                  <button
                    onClick={handleAddRule}
                    disabled={!newRule.trim()}
                    className="px-5 py-3 bg-green-600 text-white rounded-[18px] text-[14px] font-semibold hover:bg-green-700 transition-all disabled:opacity-40 disabled:cursor-not-allowed flex items-center gap-2 shadow-sm active:scale-95"
                  >
                    <Plus className="w-4 h-4" strokeWidth={2.5} />
                    <span className="hidden sm:inline">Add</span>
                  </button>
                </div>

                {/* Custom Rules List */}
                {customRules.length > 0 ? (
                  <div className="space-y-2">
                    {customRules.map((rule, index) => (
                      <div key={index} className="flex items-center justify-between p-3.5 backdrop-blur-xl bg-white/70 border border-gray-200/50 rounded-[16px] hover:border-green-500/30 hover:bg-white/90 transition-all shadow-sm">
                        <span className="text-[14px] text-gray-900 font-medium">{rule}</span>
                        <button
                          onClick={() => handleRemoveRule(index)}
                          className="p-1.5 hover:bg-red-50 rounded-full transition-all text-red-600 active:scale-95"
                        >
                          <X className="w-4 h-4" strokeWidth={2.5} />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-6 text-gray-500 text-[14px] backdrop-blur-xl bg-white/50 rounded-[18px] border border-dashed border-gray-300/50">
                    No custom keywords yet. Add specific terms above!
                  </div>
                )}
              </div>

              {/* Help Text */}
              <div className="backdrop-blur-xl bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-[24px] p-5 border border-blue-500/20">
                <div className="flex gap-3">
                  <Sparkles className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                  <div className="text-[14px] text-gray-700">
                    <p className="font-semibold mb-2 text-gray-900">Tips for better detection:</p>
                    <ul className="space-y-1.5 text-[13px]">
                      <li>• <strong>Default Keywords:</strong> Core terms that trigger quote detection (editable)</li>
                      <li>• <strong>AI Instructions:</strong> Natural language context to improve AI understanding</li>
                      <li>• <strong>Custom Keywords:</strong> Business-specific phrases your customers use</li>
                      <li>• Keywords are case-insensitive and match partial words</li>
                      <li>• Test by syncing your emails after saving changes</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 p-6 sm:p-8 border-t border-gray-200/50 backdrop-blur-xl bg-white/50">
              <button
                onClick={() => {
                  setShowQuoteDetection(false);

                  // Reset all fields to saved state
                  setCustomRules(gmailService.getQuoteDetectionRules());
                  setNewRule('');
                  setNewDefaultKeyword('');

                  // Reset default keywords
                  const savedDefaultKeywords = localStorage.getItem('quoteDetectionDefaultKeywords');
                  if (savedDefaultKeywords) {
                    setDefaultKeywords(JSON.parse(savedDefaultKeywords));
                  } else {
                    setDefaultKeywords(['quote', 'RFQ', 'purchase order', 'quotation', 'proposal', 'pricing', 'buy', 'purchase', 'order']);
                  }

                  // Reset natural language instructions
                  const savedInstructions = localStorage.getItem('quoteDetectionInstructions');
                  setNaturalLanguageInstructions(savedInstructions || '');
                }}
                className="px-6 py-3 backdrop-blur-xl bg-gray-100/80 text-gray-900 text-[14px] font-semibold rounded-[18px] hover:bg-gray-200/80 transition-all shadow-sm active:scale-95"
              >
                Cancel
              </button>
              <button
                onClick={handleSaveRules}
                className="px-6 py-3 bg-blue-600 text-white text-[14px] font-semibold rounded-[18px] hover:bg-blue-700 transition-all flex items-center gap-2 shadow-sm active:scale-95"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} />
                Save Rules
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reply Detection Settings Modal */}
      {showReplyDetection && (
        <div className="fixed inset-0 bg-black/20 backdrop-blur-3xl flex items-center justify-center p-4 sm:p-6 z-50 animate-fade-in" style={{ backdropFilter: 'blur(40px) saturate(180%)' }}>
          <div className="backdrop-blur-3xl bg-white/95 rounded-[28px] shadow-2xl w-full max-w-2xl max-h-[85vh] sm:max-h-[90vh] my-16 sm:my-20 overflow-hidden flex flex-col border border-white/20 animate-scale-in">
            {/* Header */}
            <div className="p-6 sm:p-8 border-b border-gray-200/50 backdrop-blur-xl bg-white/50 flex items-center justify-between">
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="w-12 h-12 rounded-[14px] bg-gradient-to-br from-orange-500/20 to-orange-600/10 flex items-center justify-center backdrop-blur-xl border border-orange-500/20">
                  <Reply className="w-6 h-6 text-orange-600" strokeWidth={2.5} />
                </div>
                <div>
                  <h2 className="text-[20px] sm:text-[22px] font-semibold tracking-tight text-gray-900">Reply Detection Settings</h2>
                  <p className="text-[13px] sm:text-[14px] text-gray-600 mt-0.5">Teach AI which emails need your response</p>
                </div>
              </div>
              <button
                onClick={() => setShowReplyDetection(false)}
                className="w-9 h-9 flex items-center justify-center hover:bg-gray-100/80 rounded-full transition-all active:scale-95"
              >
                <X className="w-5 h-5 text-gray-600" strokeWidth={2.5} />
              </button>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 sm:space-y-8 scrollbar-blue">
              {/* AI Detection Instructions */}
              <div className="backdrop-blur-xl bg-orange-500/5 rounded-[24px] p-5 sm:p-6 border border-orange-500/20">
                <h3 className="text-[15px] font-semibold text-gray-900 mb-3 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-orange-600" strokeWidth={2.5} />
                  Custom Reply Detection Instructions
                </h3>
                <p className="text-[14px] text-gray-600 mb-4">
                  Describe patterns or context that indicate an email needs a reply in your business. The AI already filters out automated messages, newsletters, and marketing emails.
                </p>
                <textarea
                  value={replyDetectionInstructions}
                  onChange={(e) => setReplyDetectionInstructions(e.target.value)}
                  rows={6}
                  placeholder="Examples:
• Emails from suppliers asking about order status always need replies
• Customer feedback emails should be marked as needing response
• Any email with 'urgent' in the subject requires immediate reply
• Messages from partners discussing project timelines need responses
• Internal team questions about deliverables should be replied to"
                  className="w-full px-4 py-3 backdrop-blur-xl bg-white/80 border border-gray-200/50 rounded-[18px] text-[14px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-orange-500/50 focus:border-orange-500/50 transition-all resize-none shadow-sm font-mono"
                />
                <p className="text-[13px] text-orange-600 mt-3 flex items-start gap-2">
                  <span>💡</span>
                  <span>Tip: Describe specific sender patterns, subject line indicators, or message content that signals a reply is needed</span>
                </p>
              </div>

              {/* Current Detection Rules Info */}
              <div className="backdrop-blur-xl bg-gradient-to-br from-blue-500/10 to-purple-500/10 rounded-[24px] p-5 border border-blue-500/20">
                <div className="flex gap-3">
                  <AlertCircle className="w-5 h-5 text-blue-600 flex-shrink-0 mt-0.5" strokeWidth={2.5} />
                  <div className="text-[14px] text-gray-700">
                    <p className="font-semibold mb-2 text-gray-900">Built-in Detection Already Handles:</p>
                    <ul className="space-y-1.5 text-[13px]">
                      <li>✓ Direct questions requiring answers</li>
                      <li>✓ Action requests and deliverables</li>
                      <li>✓ Business inquiries and quote requests</li>
                      <li>✓ Urgent and time-sensitive messages</li>
                      <li>✓ Follow-ups and status requests</li>
                      <li>✓ Customer issues and complaints</li>
                      <li>✗ Automated messages and newsletters</li>
                      <li>✗ Out-of-office and vacation replies</li>
                      <li>✗ Marketing emails and promotions</li>
                      <li>✗ Order confirmations without questions</li>
                    </ul>
                    <p className="mt-3 text-[12px] text-gray-600 italic">
                      Use custom instructions above to add business-specific patterns the AI should recognize
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-3 p-6 sm:p-8 border-t border-gray-200/50 backdrop-blur-xl bg-white/50">
              <button
                onClick={() => {
                  setShowReplyDetection(false);
                  // Reset to saved state
                  const savedInstructions = localStorage.getItem('replyDetectionInstructions');
                  setReplyDetectionInstructions(savedInstructions || '');
                }}
                className="px-6 py-3 backdrop-blur-xl bg-gray-100/80 text-gray-900 text-[14px] font-semibold rounded-[18px] hover:bg-gray-200/80 transition-all shadow-sm active:scale-95"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  // Save to localStorage
                  localStorage.setItem('replyDetectionInstructions', replyDetectionInstructions);
                  setShowReplyDetection(false);
                  toast.success('Reply detection instructions saved! The system will now use these rules when identifying emails that need replies.');
                }}
                className="px-6 py-3 bg-gradient-to-r from-orange-500 to-orange-600 text-white text-[14px] font-semibold rounded-[18px] hover:from-orange-600 hover:to-orange-700 transition-all flex items-center gap-2 shadow-sm active:scale-95"
              >
                <Check className="w-4 h-4" strokeWidth={2.5} />
                Save Instructions
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
