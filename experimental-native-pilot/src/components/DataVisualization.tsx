import React, { useMemo } from 'react';
import { TrendingUp, DollarSign, Package, Activity } from 'lucide-react';

interface VisualizationProps {
  data: any[];
  columns: string[];
  dataset: string;
}

const DataVisualization: React.FC<VisualizationProps> = ({ data, dataset }) => {
  // Generate chart data based on dataset type
  const chartData = useMemo(() => {
    if (data.length === 0) return null;

    if (dataset === 'quotes') {
      // Status distribution
      const statusCounts = data.reduce((acc: Record<string, number>, item) => {
        const status = item.status || 'unknown';
        acc[status] = (acc[status] || 0) + 1;
        return acc;
      }, {});

      const statusColors: Record<string, string> = {
        draft: '#94a3b8',
        sent: '#3b82f6',
        pending: '#f59e0b',
        approved: '#10b981',
        rejected: '#ef4444',
        unknown: '#6b7280'
      };

      return {
        type: 'status',
        title: 'Quote Status Distribution',
        data: Object.entries(statusCounts).map(([label, value]) => ({
          label: label.charAt(0).toUpperCase() + label.slice(1),
          value: value as number,
          color: statusColors[label] || '#6b7280'
        })),
        totalValue: data.reduce((sum, q) => sum + (q.totalAmount || 0), 0)
      };
    } else if (dataset === 'products') {
      // Category distribution or margin analysis
      const categories = data.reduce((acc: Record<string, number>, item) => {
        const cat = item.category || 'Uncategorized';
        acc[cat] = (acc[cat] || 0) + 1;
        return acc;
      }, {});

      const categoryColors = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

      return {
        type: 'category',
        title: 'Product Category Distribution',
        data: Object.entries(categories).map(([label, value], idx) => ({
          label,
          value: value as number,
          color: categoryColors[idx % categoryColors.length]
        })),
        avgMargin: data.reduce((sum, p) => sum + (p.margin || 0), 0) / data.length
      };
    }

    return null;
  }, [data, dataset]);

  if (!chartData || chartData.data.length === 0) {
    return null;
  }

  const maxValue = Math.max(...chartData.data.map(d => d.value));
  const total = chartData.data.reduce((sum, d) => sum + d.value, 0);

  return (
    <div className="space-y-6 animate-scale-in">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-gradient-to-br from-blue-50 to-blue-100 rounded-2xl p-6 border border-blue-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-blue-700">Total Records</span>
            <Activity className="w-5 h-5 text-blue-600" />
          </div>
          <div className="text-3xl font-bold text-blue-900">{data.length}</div>
          <p className="text-xs text-blue-600 mt-1">Across {chartData.data.length} categories</p>
        </div>

        {dataset === 'quotes' && chartData.totalValue !== undefined && (
          <div className="bg-gradient-to-br from-green-50 to-green-100 rounded-2xl p-6 border border-green-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-green-700">Total Value</span>
              <DollarSign className="w-5 h-5 text-green-600" />
            </div>
            <div className="text-3xl font-bold text-green-900">
              ${chartData.totalValue.toLocaleString()}
            </div>
            <p className="text-xs text-green-600 mt-1">
              Avg: ${(chartData.totalValue / data.length).toLocaleString()}
            </p>
          </div>
        )}

        {dataset === 'products' && chartData.avgMargin !== undefined && (
          <div className="bg-gradient-to-br from-purple-50 to-purple-100 rounded-2xl p-6 border border-purple-200">
            <div className="flex items-center justify-between mb-2">
              <span className="text-sm font-medium text-purple-700">Avg Margin</span>
              <TrendingUp className="w-5 h-5 text-purple-600" />
            </div>
            <div className="text-3xl font-bold text-purple-900">
              {chartData.avgMargin.toFixed(1)}%
            </div>
            <p className="text-xs text-purple-600 mt-1">
              {chartData.avgMargin > 20 ? 'Healthy margins' : 'Review pricing'}
            </p>
          </div>
        )}

        <div className="bg-gradient-to-br from-orange-50 to-orange-100 rounded-2xl p-6 border border-orange-200">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm font-medium text-orange-700">Top Category</span>
            <Package className="w-5 h-5 text-orange-600" />
          </div>
          <div className="text-2xl font-bold text-orange-900 truncate">
            {chartData.data[0]?.label || 'N/A'}
          </div>
          <p className="text-xs text-orange-600 mt-1">
            {chartData.data[0]?.value || 0} items
          </p>
        </div>
      </div>

      {/* Bar Chart */}
      <div className="bg-white rounded-2xl border border-gray-100 p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-gray-900">{chartData.title}</h3>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <span>Total: {total}</span>
          </div>
        </div>

        <div className="space-y-4">
          {chartData.data.map((item, idx) => {
            const percentage = (item.value / maxValue) * 100;
            const percentOfTotal = (item.value / total) * 100;

            return (
              <div key={idx} className="group">
                <div className="flex items-center justify-between mb-2">
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <div
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: item.color }}
                    ></div>
                    <span className="text-sm font-medium text-gray-700 truncate">
                      {item.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 flex-shrink-0">
                    <span className="text-sm text-gray-500">
                      {percentOfTotal.toFixed(1)}%
                    </span>
                    <span className="text-sm font-semibold text-gray-900 w-12 text-right">
                      {item.value}
                    </span>
                  </div>
                </div>
                <div className="relative h-2 bg-gray-100 rounded-full overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full transition-all duration-700 ease-out group-hover:opacity-80"
                    style={{
                      width: `${percentage}%`,
                      backgroundColor: item.color
                    }}
                  ></div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Donut Chart (for small datasets) */}
      {chartData.data.length <= 6 && (
        <div className="bg-white rounded-2xl border border-gray-100 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-6">Distribution Overview</h3>
          <div className="flex items-center justify-center gap-12">
            {/* Donut visualization */}
            <div className="relative w-48 h-48">
              <svg viewBox="0 0 100 100" className="transform -rotate-90">
                {chartData.data.reduce((acc, item, idx) => {
                  const percentage = (item.value / total) * 100;
                  const previousPercentage = acc.offset;
                  const strokeDasharray = `${percentage} ${100 - percentage}`;
                  const strokeDashoffset = -previousPercentage;

                  acc.offset += percentage;
                  acc.elements.push(
                    <circle
                      key={idx}
                      cx="50"
                      cy="50"
                      r="40"
                      fill="none"
                      stroke={item.color}
                      strokeWidth="12"
                      strokeDasharray={strokeDasharray}
                      strokeDashoffset={strokeDashoffset}
                      className="transition-all duration-500 hover:stroke-width-[14]"
                      style={{
                        transformOrigin: 'center',
                        transition: 'stroke-width 0.3s ease'
                      }}
                    />
                  );

                  return acc;
                }, { offset: 0, elements: [] as React.ReactNode[] }).elements}
              </svg>
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="text-center">
                  <div className="text-3xl font-bold text-gray-900">{total}</div>
                  <div className="text-xs text-gray-500">Total</div>
                </div>
              </div>
            </div>

            {/* Legend */}
            <div className="space-y-3">
              {chartData.data.map((item, idx) => {
                const percentOfTotal = (item.value / total) * 100;
                return (
                  <div key={idx} className="flex items-center gap-3">
                    <div
                      className="w-4 h-4 rounded-full flex-shrink-0"
                      style={{ backgroundColor: item.color }}
                    ></div>
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-gray-900 truncate">
                        {item.label}
                      </div>
                      <div className="text-xs text-gray-500">
                        {item.value} ({percentOfTotal.toFixed(1)}%)
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Trend indicators */}
      {dataset === 'quotes' && (
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-5 border border-gray-200">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-green-100 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-green-600" />
              </div>
              <div>
                <div className="text-sm text-gray-600">Approved Rate</div>
                <div className="text-2xl font-bold text-gray-900">
                  {((data.filter(q => q.status === 'approved').length / data.length) * 100).toFixed(0)}%
                </div>
              </div>
            </div>
            <p className="text-xs text-gray-500">
              {data.filter(q => q.status === 'approved').length} approved out of {data.length}
            </p>
          </div>

          <div className="bg-gradient-to-br from-gray-50 to-gray-100 rounded-2xl p-5 border border-gray-200">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 bg-orange-100 rounded-xl flex items-center justify-center">
                <Activity className="w-5 h-5 text-orange-600" />
              </div>
              <div>
                <div className="text-sm text-gray-600">In Progress</div>
                <div className="text-2xl font-bold text-gray-900">
                  {data.filter(q => q.status === 'pending' || q.status === 'sent').length}
                </div>
              </div>
            </div>
            <p className="text-xs text-gray-500">
              Pending approval or awaiting response
            </p>
          </div>
        </div>
      )}
    </div>
  );
};

export default DataVisualization;
