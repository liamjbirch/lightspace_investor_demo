import { useState, useEffect } from 'react';
import { emailService, type EmailThread } from '../services/emailService';
import { calendarService, type CalendarEvent } from '../services/calendarService';
import { useApp } from '../context/AppContext';
import type { Quote } from '../types';

interface CustomerProfile {
  email: string;
  name: string;
  threads: EmailThread[];
  events: CalendarEvent[];
  quotes: Quote[];
  totalRevenue: number;
  lastInteraction: Date;
  journeyStage: 'awareness' | 'consideration' | 'decision' | 'retention';
  healthScore: number;
}

export default function CustomerJourney() {
  const { quotes } = useApp();
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<CustomerProfile | null>(null);
  const [filterStage, setFilterStage] = useState<string>('all');

  useEffect(() => {
    loadCustomers();
  }, [quotes]);

  const loadCustomers = () => {
    const threads = emailService.getAllThreads();
    const events = calendarService.getAllEvents();

    // Group data by customer email
    const customerMap = new Map<string, CustomerProfile>();

    // Add threads
    threads.forEach(thread => {
      if (!customerMap.has(thread.customerEmail)) {
        customerMap.set(thread.customerEmail, {
          email: thread.customerEmail,
          name: thread.customerName || thread.customerEmail,
          threads: [],
          events: [],
          quotes: [],
          totalRevenue: 0,
          lastInteraction: thread.lastActivity,
          journeyStage: 'awareness',
          healthScore: 50
        });
      }

      const profile = customerMap.get(thread.customerEmail)!;
      profile.threads.push(thread);

      if (thread.lastActivity > profile.lastInteraction) {
        profile.lastInteraction = thread.lastActivity;
      }
    });

    // Add events
    events.forEach(event => {
      event.attendees.forEach(attendee => {
        if (customerMap.has(attendee.email)) {
          const profile = customerMap.get(attendee.email)!;
          profile.events.push(event);

          if (event.startTime > profile.lastInteraction) {
            profile.lastInteraction = event.startTime;
          }
        }
      });
    });

    // Add quotes and calculate metrics
    quotes.forEach(quote => {
      // Try to match quotes to customers by name or email (simplified)
      const matchingProfile = Array.from(customerMap.values()).find(
        p => p.name.toLowerCase().includes(quote.customerName.toLowerCase()) ||
             quote.customerName.toLowerCase().includes(p.name.toLowerCase())
      );

      if (matchingProfile) {
        matchingProfile.quotes.push(quote);

        if (quote.status === 'approved' || quote.status === 'sent') {
          const quoteTotal = (quote.items || []).reduce((sum, item) => sum + item.total, 0);
          matchingProfile.totalRevenue += quoteTotal;
        }
      }
    });

    // Calculate journey stage and health score for each customer
    customerMap.forEach(profile => {
      // Determine journey stage
      if (profile.quotes.some(q => q.status === 'approved')) {
        profile.journeyStage = 'retention';
      } else if (profile.quotes.length > 0) {
        profile.journeyStage = 'decision';
      } else if (profile.threads.length > 1 || profile.events.length > 0) {
        profile.journeyStage = 'consideration';
      } else {
        profile.journeyStage = 'awareness';
      }

      // Calculate health score (0-100)
      let score = 50; // Base

      // Recent activity is good
      const daysSinceInteraction = (Date.now() - profile.lastInteraction.getTime()) / (1000 * 60 * 60 * 24);
      if (daysSinceInteraction < 7) score += 20;
      else if (daysSinceInteraction < 14) score += 10;
      else if (daysSinceInteraction > 30) score -= 20;

      // Multiple touchpoints are good
      score += Math.min(profile.threads.length * 5, 15);
      score += Math.min(profile.events.length * 10, 20);

      // Quotes are good
      score += Math.min(profile.quotes.length * 10, 20);

      // Positive sentiment is good
      const positiveSentiment = profile.threads.filter(t => t.sentiment === 'positive').length;
      const negativeSentiment = profile.threads.filter(t => t.sentiment === 'negative').length;
      score += positiveSentiment * 5;
      score -= negativeSentiment * 10;

      // Revenue is great
      if (profile.totalRevenue > 0) score += 15;

      profile.healthScore = Math.max(0, Math.min(100, score));
    });

    const customerList = Array.from(customerMap.values())
      .sort((a, b) => b.lastInteraction.getTime() - a.lastInteraction.getTime());

    setCustomers(customerList);
  };

  const filteredCustomers = filterStage === 'all'
    ? customers
    : customers.filter(c => c.journeyStage === filterStage);

  const getHealthColor = (score: number) => {
    if (score >= 70) return 'text-green-600 bg-green-100';
    if (score >= 40) return 'text-yellow-600 bg-yellow-100';
    return 'text-red-600 bg-red-100';
  };

  const getStageColor = (stage: CustomerProfile['journeyStage']) => {
    const colors = {
      awareness: 'bg-gray-100 text-gray-800',
      consideration: 'bg-blue-100 text-blue-800',
      decision: 'bg-purple-100 text-purple-800',
      retention: 'bg-green-100 text-green-800'
    };
    return colors[stage];
  };

  const renderJourneyTimeline = (customer: CustomerProfile) => {
    const allEvents: Array<{
      date: Date;
      type: 'email' | 'meeting' | 'quote';
      title: string;
      status?: string;
    }> = [];

    // Add email threads
    customer.threads.forEach(thread => {
      thread.messages.forEach(msg => {
        allEvents.push({
          date: msg.timestamp,
          type: 'email',
          title: msg.subject,
          status: thread.status
        });
      });
    });

    // Add meetings
    customer.events.forEach(event => {
      allEvents.push({
        date: event.startTime,
        type: 'meeting',
        title: event.title,
        status: event.status
      });
    });

    // Add quotes
    customer.quotes.forEach(quote => {
      allEvents.push({
        date: new Date(quote.createdAt),
        type: 'quote',
        title: `Quote #${quote.id.slice(0, 8)}`,
        status: quote.status
      });
    });

    // Sort by date
    allEvents.sort((a, b) => a.date.getTime() - b.date.getTime());

    return (
      <div className="space-y-4">
        {allEvents.map((event, index) => (
          <div key={index} className="flex items-start">
            <div className="flex flex-col items-center mr-4">
              <div className={`w-3 h-3 rounded-full ${
                event.type === 'email' ? 'bg-blue-500' :
                event.type === 'meeting' ? 'bg-purple-500' :
                'bg-green-500'
              }`} />
              {index < allEvents.length - 1 && (
                <div className="w-0.5 h-12 bg-gray-300" />
              )}
            </div>

            <div className="flex-1 pb-8">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-medium text-gray-900">{event.title}</span>
                <span className="text-xs px-2 py-1 rounded bg-gray-100 text-gray-600">
                  {event.type}
                </span>
                {event.status && (
                  <span className="text-xs px-2 py-1 rounded bg-indigo-100 text-indigo-700">
                    {event.status}
                  </span>
                )}
              </div>
              <p className="text-sm text-gray-500">{event.date.toLocaleString()}</p>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const renderInsights = (customer: CustomerProfile) => {
    const insights: string[] = [];

    // Activity insights
    const daysSinceLastInteraction = Math.round(
      (Date.now() - customer.lastInteraction.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSinceLastInteraction > 14) {
      insights.push(`No activity in ${daysSinceLastInteraction} days - needs follow-up`);
    } else if (daysSinceLastInteraction < 7) {
      insights.push('Recently active - good engagement');
    }

    // Sentiment insights
    const positiveSentiment = customer.threads.filter(t => t.sentiment === 'positive').length;
    const negativeSentiment = customer.threads.filter(t => t.sentiment === 'negative').length;

    if (negativeSentiment > positiveSentiment) {
      insights.push('Multiple concerns raised - requires attention');
    } else if (positiveSentiment > 2) {
      insights.push('Positive sentiment across conversations');
    }

    // Stage-specific insights
    if (customer.journeyStage === 'consideration' && customer.quotes.length === 0) {
      insights.push('Ready for quote - no quote sent yet');
    }

    if (customer.journeyStage === 'decision' && customer.events.length === 0) {
      insights.push('Consider scheduling a call to close the deal');
    }

    if (customer.journeyStage === 'retention' && daysSinceLastInteraction > 30) {
      insights.push('Retention risk - schedule check-in call');
    }

    // Revenue insights
    if (customer.totalRevenue > 50000) {
      insights.push('High-value customer - prioritize relationship');
    }

    return insights;
  };

  return (
    <div className="h-[calc(100vh-4rem)] flex">
      {/* Customer List */}
      <div className="w-1/3 border-r border-gray-200 flex flex-col bg-white">
        <div className="p-4 border-b border-gray-200">
          <h2 className="text-xl font-bold mb-4">Customer Journey</h2>

          <select
            value={filterStage}
            onChange={(e) => setFilterStage(e.target.value)}
            className="w-full border border-gray-300 rounded-lg px-3 py-2 text-sm mb-4"
          >
            <option value="all">All Stages</option>
            <option value="awareness">Awareness</option>
            <option value="consideration">Consideration</option>
            <option value="decision">Decision</option>
            <option value="retention">Retention</option>
          </select>

          <div className="grid grid-cols-2 gap-2 text-sm">
            <div className="bg-gray-50 p-2 rounded">
              <p className="text-gray-600">Total Customers</p>
              <p className="text-2xl font-bold">{customers.length}</p>
            </div>
            <div className="bg-indigo-50 p-2 rounded">
              <p className="text-gray-600">Avg Health Score</p>
              <p className="text-2xl font-bold">
                {customers.length > 0
                  ? Math.round(customers.reduce((sum, c) => sum + c.healthScore, 0) / customers.length)
                  : 0}
              </p>
            </div>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {filteredCustomers.length === 0 ? (
            <div className="p-8 text-center text-gray-500">
              <p>No customers yet</p>
              <p className="text-sm mt-2">Customer data will appear here</p>
            </div>
          ) : (
            filteredCustomers.map(customer => (
              <div
                key={customer.email}
                onClick={() => setSelectedCustomer(customer)}
                className={`p-4 border-b border-gray-200 cursor-pointer hover:bg-gray-50 ${
                  selectedCustomer?.email === customer.email ? 'bg-indigo-50' : ''
                }`}
              >
                <div className="flex items-start justify-between mb-2">
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-gray-900 truncate">{customer.name}</h3>
                    <p className="text-sm text-gray-600 truncate">{customer.email}</p>
                  </div>
                  <span className={`ml-2 px-2 py-1 rounded text-xs font-medium ${getHealthColor(customer.healthScore)}`}>
                    {customer.healthScore}
                  </span>
                </div>

                <div className="flex items-center gap-2 mb-2">
                  <span className={`px-2 py-1 rounded text-xs font-medium ${getStageColor(customer.journeyStage)}`}>
                    {customer.journeyStage}
                  </span>
                  {customer.totalRevenue > 0 && (
                    <span className="text-xs text-green-600 font-medium">
                      ${customer.totalRevenue.toLocaleString()}
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-4 text-xs text-gray-500">
                  <span>{customer.threads.length} threads</span>
                  <span>{customer.events.length} meetings</span>
                  <span>{customer.quotes.length} quotes</span>
                </div>

                <p className="text-xs text-gray-500 mt-2">
                  Last activity: {new Date(customer.lastInteraction).toLocaleDateString()}
                </p>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Customer Detail */}
      <div className="flex-1 flex flex-col bg-gray-50 overflow-y-auto">
        {selectedCustomer ? (
          <div className="p-6">
            {/* Header */}
            <div className="bg-white rounded-lg shadow p-6 mb-6">
              <div className="flex items-start justify-between mb-4">
                <div>
                  <h2 className="text-2xl font-bold text-gray-900">{selectedCustomer.name}</h2>
                  <p className="text-gray-600">{selectedCustomer.email}</p>
                </div>
                <div className="text-right">
                  <div className={`inline-block px-4 py-2 rounded-lg text-lg font-bold ${getHealthColor(selectedCustomer.healthScore)}`}>
                    Health: {selectedCustomer.healthScore}/100
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-4 mb-4">
                <div>
                  <p className="text-sm text-gray-600">Journey Stage</p>
                  <span className={`inline-block px-3 py-1 rounded text-sm font-medium ${getStageColor(selectedCustomer.journeyStage)}`}>
                    {selectedCustomer.journeyStage}
                  </span>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Email Threads</p>
                  <p className="text-2xl font-bold">{selectedCustomer.threads.length}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Meetings</p>
                  <p className="text-2xl font-bold">{selectedCustomer.events.length}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600">Total Revenue</p>
                  <p className="text-2xl font-bold text-green-600">
                    ${selectedCustomer.totalRevenue.toLocaleString()}
                  </p>
                </div>
              </div>

              <div className="border-t border-gray-200 pt-4">
                <h3 className="font-semibold text-gray-900 mb-2">AI Insights</h3>
                <ul className="space-y-2">
                  {renderInsights(selectedCustomer).map((insight, i) => (
                    <li key={i} className="flex items-start text-sm">
                      <svg className="w-5 h-5 mr-2 text-indigo-600 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" />
                      </svg>
                      <span className="text-gray-700">{insight}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Timeline */}
            <div className="bg-white rounded-lg shadow p-6">
              <h3 className="text-lg font-semibold text-gray-900 mb-4">Activity Timeline</h3>
              {renderJourneyTimeline(selectedCustomer)}
            </div>
          </div>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-500">
            <div className="text-center">
              <svg className="w-16 h-16 mx-auto mb-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z" />
              </svg>
              <p className="text-lg font-medium mb-2">Select a customer</p>
              <p className="text-sm">View their journey and engagement history</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
