import { formatMargin } from '../utils/quoteProfitability';
import { useMemo, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { analyticsService } from '../services/analyticsService';
import { expirationService } from '../services/expirationService';
import {
  TrendingUp,
  DollarSign,
  Target,
  Zap,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';

export default function Analytics() {
  const { quotes, loadQuotes } = useApp();

  // Load quotes when component mounts
  useEffect(() => {
    loadQuotes();
  }, []);

  // Calculate analytics
  const analytics = useMemo(() => {
    return analyticsService.calculateAnalytics(quotes);
  }, [quotes]);

  const expirationStats = useMemo(() => {
    return expirationService.calculateExpirationStats(quotes);
  }, [quotes]);

  const weekOverWeekChange = useMemo(() => {
    return analyticsService.calculateWeekOverWeekChange(quotes);
  }, [quotes]);

  return (
    <div className="relative">
      {/* Hero Section - Minimal */}
      <section className="mb-12 sm:mb-16 md:mb-20">
        {/* Primary Metrics - 3 Large Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
          {/* Revenue */}
          <div className="group relative backdrop-blur-2xl bg-white/50 rounded-[32px] border border-gray-200/50 p-10 hover:bg-white/70-900/5 transition-all duration-700 hover:-translate-y-1">
            <div className="mb-8">
              <div className="w-14 h-14 rounded-[18px] bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center mb-6">
                <DollarSign className="w-7 h-7 text-white" strokeWidth={2.5} />
              </div>
              <p className="text-[13px] sm:text-[15px] text-gray-600 mb-3 tracking-tight">Total Pipeline</p>
              <p className="text-[32px] sm:text-[42px] md:text-[56px] font-semibold text-gray-900 leading-none tracking-tighter mb-3">
                ${((analytics.totalQuoteValue || 0) / 1000).toFixed(0)}K
              </p>
              <div className="flex items-center gap-2">
                {weekOverWeekChange.change >= 0 ? (
                  <>
                    <ArrowUpRight className="w-4 h-4 text-green-600" strokeWidth={2.5} />
                    <span className="text-[13px] font-medium text-green-600">
                      +{weekOverWeekChange.change} quotes this week
                    </span>
                  </>
                ) : (
                  <>
                    <ArrowDownRight className="w-4 h-4 text-orange-600" strokeWidth={2.5} />
                    <span className="text-[13px] font-medium text-orange-600">
                      {weekOverWeekChange.change} quotes this week
                    </span>
                  </>
                )}
              </div>
            </div>

            {/* Supporting stat */}
            <div className="pt-6 border-t border-gray-200/50">
              <p className="text-[13px] text-gray-600 mb-1">Average Deal Size</p>
              <p className="text-[28px] font-semibold text-gray-900 tracking-tight">
                ${((analytics.avgQuoteValue || 0) / 1000).toFixed(1)}K
              </p>
            </div>
          </div>

          {/* Win Rate */}
          <div className="group relative backdrop-blur-2xl bg-white/50 rounded-[32px] border border-gray-200/50 p-10 hover:bg-white/70-900/5 transition-all duration-700 hover:-translate-y-1">
            <div className="mb-8">
              <div className="w-14 h-14 rounded-[18px] bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center mb-6">
                <TrendingUp className="w-7 h-7 text-white" strokeWidth={2.5} />
              </div>
              <p className="text-[13px] sm:text-[15px] text-gray-600 mb-3 tracking-tight">Win Rate</p>
              <p className="text-[32px] sm:text-[42px] md:text-[56px] font-semibold text-gray-900 leading-none tracking-tighter mb-3">
                {(analytics.winRate || 0).toFixed(1)}%
              </p>
              <div className="flex items-center gap-2">
                {analytics.winRate > 30 ? (
                  <>
                    <ArrowUpRight className="w-4 h-4 text-green-600" strokeWidth={2.5} />
                    <span className="text-[13px] font-medium text-green-600">Above industry avg</span>
                  </>
                ) : (
                  <>
                    <ArrowDownRight className="w-4 h-4 text-orange-600" strokeWidth={2.5} />
                    <span className="text-[13px] font-medium text-orange-600">Room to improve</span>
                  </>
                )}
              </div>
            </div>

            {/* Supporting stat */}
            <div className="pt-6 border-t border-gray-200/50">
              <p className="text-[13px] text-gray-600 mb-1">Quotes Won</p>
              <p className="text-[28px] font-semibold text-gray-900 tracking-tight">
                {analytics.quotesSent}
              </p>
            </div>
          </div>

          {/* Margin */}
          <div className="group relative backdrop-blur-2xl bg-white/50 rounded-[32px] border border-gray-200/50 p-10 hover:bg-white/70-900/5 transition-all duration-700 hover:-translate-y-1">
            <div className="mb-8">
              <div className="w-14 h-14 rounded-[18px] bg-gradient-to-br from-purple-500 to-purple-600 flex items-center justify-center mb-6">
                <Target className="w-7 h-7 text-white" strokeWidth={2.5} />
              </div>
              <p className="text-[13px] sm:text-[15px] text-gray-600 mb-3 tracking-tight">Average Margin</p>
              <p className="text-[32px] sm:text-[42px] md:text-[56px] font-semibold text-gray-900 leading-none tracking-tighter mb-3">
                {formatMargin(analytics.avgMargin)}
              </p>
              <div className="flex items-center gap-2">
                {analytics.avgMargin === null ? (
                  <span className="text-[13px] text-gray-600">Cost information incomplete</span>
                ) : analytics.avgMargin > 25 ? (
                  <>
                    <ArrowUpRight className="w-4 h-4 text-green-600" strokeWidth={2.5} />
                    <span className="text-[13px] font-medium text-green-600">Healthy margins</span>
                  </>
                ) : (
                  <>
                    <ArrowDownRight className="w-4 h-4 text-orange-600" strokeWidth={2.5} />
                    <span className="text-[13px] font-medium text-orange-600">Below target</span>
                  </>
                )}
              </div>
            </div>

            {/* Supporting stat */}
            <div className="pt-6 border-t border-gray-200/50">
              <p className="text-[13px] text-gray-600 mb-1">Total Discounts Given</p>
              <p className="text-[28px] font-semibold text-gray-900 tracking-tight">
                ${((analytics.totalDiscount || 0) / 1000).toFixed(1)}K
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Secondary Metrics - Clean Grid */}
      <section className="mb-12 sm:mb-16 md:mb-20">
        <h2 className="text-[24px] sm:text-[32px] md:text-[40px] font-semibold tracking-tighter text-gray-900 mb-6 sm:mb-8 md:mb-10">
          Performance
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          <MetricCard
            label="Total Quotes"
            value={analytics.totalQuotes.toString()}
            change={`${weekOverWeekChange.change >= 0 ? '+' : ''}${weekOverWeekChange.change} this week`}
            trend={weekOverWeekChange.change >= 0 ? 'up' : weekOverWeekChange.change < 0 ? 'down' : 'neutral'}
          />
          <MetricCard
            label="Approval Rate"
            value={`${(((analytics.quotesApproved || 0) / Math.max(analytics.totalQuotes || 1, 1)) * 100).toFixed(0)}%`}
            change={(analytics.quotesApproved || 0) / Math.max(analytics.totalQuotes || 1, 1) > 0.7 ? "Strong" : "Needs work"}
            trend={(analytics.quotesApproved || 0) / Math.max(analytics.totalQuotes || 1, 1) > 0.7 ? "up" : "down"}
          />
          <MetricCard
            label="Avg Quote Time"
            value={(analytics.avgTimeToQuote || 0) > 0 ? `${(analytics.avgTimeToQuote || 0).toFixed(0)}m` : 'N/A'}
            change={analytics.avgTimeToQuote < 10 ? "Fast" : "Could be faster"}
            trend={analytics.avgTimeToQuote < 10 ? "up" : "down"}
          />
          <MetricCard
            label="Quotes/Day"
            value={(analytics.quotesPerDay || 0).toFixed(1)}
            change={analytics.quotesPerDay > 2 ? "High volume" : analytics.quotesPerDay > 0.5 ? "Steady volume" : "Low volume"}
            trend={analytics.quotesPerDay > 2 ? "up" : analytics.quotesPerDay > 0.5 ? "neutral" : "down"}
          />
        </div>
      </section>

      {/* Velocity & Conversion - Side by Side */}
      <section className="mb-12 sm:mb-16 md:mb-20">
        <h2 className="text-[24px] sm:text-[32px] md:text-[40px] font-semibold tracking-tighter text-gray-900 mb-6 sm:mb-8 md:mb-10">
          Efficiency
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
          {/* Velocity */}
          <div className="relative backdrop-blur-2xl bg-white/50 rounded-[32px] border border-gray-200/50 p-10">
            <div className="flex items-center gap-3 mb-8">
              <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-blue-500 to-blue-600 flex items-center justify-center">
                <Zap className="w-6 h-6 text-white" strokeWidth={2.5} />
              </div>
              <h3 className="text-[28px] font-semibold tracking-tight text-gray-900">
                Velocity
              </h3>
            </div>

            <div className="space-y-8">
              <VelocityMetric
                label="Quote Creation"
                value={analytics.avgTimeToQuote}
                unit="min"
                target={10}
                showValue={analytics.avgTimeToQuote > 0}
              />
              <VelocityMetric
                label="Approval Time"
                value={analytics.avgApprovalTime}
                unit="hrs"
                target={24}
                showValue={analytics.avgApprovalTime > 0}
              />
              <VelocityMetric
                label="Time to Close"
                value={analytics.avgTimeToClose}
                unit="days"
                target={14}
                showValue={analytics.avgTimeToClose > 0}
              />
            </div>
          </div>

          {/* Conversion Funnel */}
          <div className="relative backdrop-blur-2xl bg-white/50 rounded-[32px] border border-gray-200/50 p-10">
            <div className="flex items-center gap-3 mb-8">
              <div className="w-12 h-12 rounded-[16px] bg-gradient-to-br from-green-500 to-green-600 flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-white" strokeWidth={2.5} />
              </div>
              <h3 className="text-[28px] font-semibold tracking-tight text-gray-900">
                Conversion
              </h3>
            </div>

            <div className="space-y-8">
              <ConversionStep
                label="Created"
                value={analytics.totalQuotes}
                percentage={100}
                width={100}
              />
              <ConversionStep
                label="Approved"
                value={analytics.quotesApproved}
                percentage={(analytics.quotesApproved / analytics.totalQuotes) * 100}
                width={(analytics.quotesApproved / analytics.totalQuotes) * 100}
              />
              <ConversionStep
                label="Won"
                value={analytics.quotesSent}
                percentage={(analytics.quotesSent / analytics.totalQuotes) * 100}
                width={(analytics.quotesSent / analytics.totalQuotes) * 100}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Expiration Alert - Conditional */}
      {(expirationStats.expiringToday + expirationStats.expiringThisWeek > 0) && (
        <section className="mb-20">
          <div className="relative backdrop-blur-2xl bg-gradient-to-br from-orange-50 to-red-50 rounded-[32px] border border-orange-200/50 p-10">
            <div className="flex items-center justify-between mb-8">
              <div>
                <h3 className="text-[32px] font-semibold tracking-tight text-gray-900 mb-2">
                  Action Required
                </h3>
                <p className="text-[15px] text-gray-600">
                  {expirationStats.expiringToday + expirationStats.expiringThisWeek} quotes need attention
                </p>
              </div>
              <div className="flex items-center gap-6">
                <div className="text-center">
                  <p className="text-[48px] font-semibold text-red-600 leading-none mb-2">
                    {expirationStats.expiringToday}
                  </p>
                  <p className="text-[13px] text-gray-600">Expiring Today</p>
                </div>
                <div className="w-px h-16 bg-gray-300" />
                <div className="text-center">
                  <p className="text-[48px] font-semibold text-orange-600 leading-none mb-2">
                    {expirationStats.expiringThisWeek}
                  </p>
                  <p className="text-[13px] text-gray-600">This Week</p>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}

// Simplified Components

function MetricCard({
  label,
  value,
  change,
  trend
}: {
  label: string;
  value: string;
  change: string;
  trend: 'up' | 'down' | 'neutral';
}) {
  return (
    <div className="relative backdrop-blur-2xl bg-white/50 rounded-[24px] border border-gray-200/50 p-6 hover:bg-white/70 transition-all duration-500">
      <p className="text-[11px] sm:text-[13px] text-gray-600 mb-2 sm:mb-3 tracking-tight">{label}</p>
      <p className="text-[24px] sm:text-[32px] md:text-[40px] font-semibold text-gray-900 leading-none tracking-tighter mb-2 sm:mb-3">
        {value}
      </p>
      <div className="flex items-center gap-2">
        {trend === 'up' && <ArrowUpRight className="w-3.5 h-3.5 text-green-600" strokeWidth={2.5} />}
        {trend === 'down' && <ArrowDownRight className="w-3.5 h-3.5 text-orange-600" strokeWidth={2.5} />}
        <span className={`text-[11px] font-medium ${
          trend === 'up' ? 'text-green-600' : trend === 'down' ? 'text-orange-600' : 'text-gray-600'
        }`}>
          {change}
        </span>
      </div>
    </div>
  );
}

function VelocityMetric({
  label,
  value,
  unit,
  target,
  showValue
}: {
  label: string;
  value: number;
  unit: string;
  target: number;
  showValue: boolean;
}) {
  const isGood = value <= target && value > 0;

  return (
    <div>
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[17px] font-medium text-gray-900">{label}</span>
        <span className={`text-[24px] font-semibold tracking-tight ${
          isGood ? 'text-green-600' : value > 0 ? 'text-orange-600' : 'text-gray-400'
        }`}>
          {showValue ? `${(value || 0).toFixed(1)} ${unit}` : 'N/A'}
        </span>
      </div>
      <p className="text-[13px] text-gray-600">
        Target: {target} {unit}
      </p>
    </div>
  );
}

function ConversionStep({
  label,
  value,
  percentage,
  width
}: {
  label: string;
  value: number;
  percentage: number;
  width: number;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between mb-3">
        <span className="text-[17px] font-medium text-gray-900">{label}</span>
        <span className="text-[24px] font-semibold text-gray-900 tracking-tight">
          {value}
        </span>
      </div>
      <div className="w-full bg-gray-200 rounded-full h-3">
        <div
          className="h-3 rounded-full bg-gradient-to-r from-gray-900 to-gray-700 transition-all duration-700"
          style={{ width: `${width}%` }}
        />
      </div>
      <p className="text-[11px] text-gray-600 mt-2">
        {(percentage || 0).toFixed(0)}% of total
      </p>
    </div>
  );
}
