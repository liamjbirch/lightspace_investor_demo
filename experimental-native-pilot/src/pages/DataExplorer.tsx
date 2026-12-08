import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Search,
  Database,
  TrendingUp,
  Download,
  History,
  Sparkles,
  Filter,
  BarChart3,
  Table2,
  ChevronDown,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Save,
  Trash2,
  Eye,
  X,
  Mic,
  Lightbulb,
  RefreshCw,
  Sliders,
  Grid3x3,
  CheckSquare,
  Square,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { processNaturalLanguageQuery } from '../services/queryService';
import DataVisualization from '../components/DataVisualization';
import AdvancedQueryBuilder from '../components/AdvancedQueryBuilder';
import PivotTableBuilder from '../components/PivotTableBuilder';

interface QueryResult {
  data: any[];
  columns: string[];
  message?: string;
  explanation?: string;
  insights?: string[];
  totalCount?: number;
}

interface SavedQuery {
  id: string;
  name: string;
  query: string;
  dataset: string;
  timestamp: number;
}

const DataExplorer: React.FC = () => {
  const navigate = useNavigate();
  const { quotes, configuration, bulkDeleteProducts } = useApp();

  // State management
  const [query, setQuery] = useState('');
  const [selectedDataset, setSelectedDataset] = useState<string>('quotes');
  const [results, setResults] = useState<QueryResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'chart'>('table');
  const [showHistory, setShowHistory] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [queryHistory, setQueryHistory] = useState<SavedQuery[]>([]);
  const [savedQueries, setSavedQueries] = useState<SavedQuery[]>([]);

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(25);

  // Sorting
  const [sortColumn, setSortColumn] = useState<string | null>(null);
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('asc');

  // Filtering
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({});
  const [showFilters, setShowFilters] = useState(false);

  // Advanced features
  const [showAdvancedBuilder, setShowAdvancedBuilder] = useState(false);
  const [showPivotTable, setShowPivotTable] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [refreshInterval, setRefreshInterval] = useState(30); // seconds
  const [lastRefreshTime, setLastRefreshTime] = useState<Date | null>(null);
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [deletingProducts, setDeletingProducts] = useState(false);

  const isProductsDataset = selectedDataset === 'products';

  const datasets = [
    {
      id: 'quotes',
      name: 'Quotes',
      icon: Database,
      color: 'blue',
      description: 'Sales quotes and proposals',
      count: quotes.length
    },
    {
      id: 'products',
      name: 'Products',
      icon: BarChart3,
      color: 'green',
      description: 'Product catalog and inventory',
      count: configuration.productCatalog.length
    },
    {
      id: 'emails',
      name: 'Emails',
      icon: TrendingUp,
      color: 'purple',
      description: 'Email communications',
      count: JSON.parse(localStorage.getItem('gmail_messages_cache') || '[]').length
    },
    {
      id: 'rules',
      name: 'Business Rules',
      icon: Sparkles,
      color: 'orange',
      description: 'Pricing and business logic',
      count: configuration.businessRules.discountRules.length
    }
  ];

  const suggestions = useMemo(() => {
    const base = {
      quotes: [
        'Show quotes from this week',
        'Find quotes above $50,000',
        'Show pending quotes',
        'List draft quotes',
        'Show quotes from this month'
      ],
      products: [
        'Products with margin below 20%',
        'Show low stock items',
        'Find inactive products',
        'Top selling products',
        'Products by category'
      ],
      emails: [
        'Recent emails with quotes',
        'Unread quote requests',
        'Emails from this week',
        'Important messages',
        'Customer inquiries'
      ],
      rules: [
        'Show active rules',
        'List percentage-based rules',
        'Find inactive rules',
        'Rules by category',
        'Recent rule changes'
      ]
    };
    return base[selectedDataset as keyof typeof base] || [];
  }, [selectedDataset]);

  // Load saved data on mount
  useEffect(() => {
    const history = JSON.parse(localStorage.getItem('query_history') || '[]');
    const saved = JSON.parse(localStorage.getItem('saved_queries') || '[]');
    setQueryHistory(history.slice(0, 10)); // Keep last 10
    setSavedQueries(saved);
  }, []);

  // Auto-refresh functionality
  useEffect(() => {
    if (!autoRefresh || !query || !results) return;

    const intervalId = setInterval(() => {
      executeQuery(query);
      setLastRefreshTime(new Date());
    }, refreshInterval * 1000);

    return () => clearInterval(intervalId);
  }, [autoRefresh, refreshInterval, query, results]);

  // Execute query
  const executeQuery = async (queryText: string = query) => {
    if (!queryText.trim()) return;

    setLoading(true);
    setShowSuggestions(false);

    try {
      // Add to history
      const historyItem: SavedQuery = {
        id: Date.now().toString(),
        name: queryText,
        query: queryText,
        dataset: selectedDataset,
        timestamp: Date.now()
      };

      const newHistory = [historyItem, ...queryHistory].slice(0, 10);
      setQueryHistory(newHistory);
      localStorage.setItem('query_history', JSON.stringify(newHistory));

      // Process query
      const result = await processNaturalLanguageQuery(
        queryText,
        selectedDataset,
        {
          configuration,
          quotes
        }
      );

      setResults(result);
      setCurrentPage(1);
      setSortColumn(null);
      setColumnFilters({});
    } catch (error) {
      console.error('Query error:', error);
      setResults({
        data: [],
        columns: [],
        message: 'Error executing query. Please try again.',
        explanation: error instanceof Error ? error.message : 'Unknown error'
      });
    } finally {
      setLoading(false);
    }
  };

  // Save current query
  const saveQuery = () => {
    if (!query.trim() || !results) return;

    const saved: SavedQuery = {
      id: Date.now().toString(),
      name: query,
      query,
      dataset: selectedDataset,
      timestamp: Date.now()
    };

    const newSaved = [saved, ...savedQueries];
    setSavedQueries(newSaved);
    localStorage.setItem('saved_queries', JSON.stringify(newSaved));
  };

  // Delete saved query
  const deleteSavedQuery = (id: string) => {
    const filtered = savedQueries.filter(q => q.id !== id);
    setSavedQueries(filtered);
    localStorage.setItem('saved_queries', JSON.stringify(filtered));
  };

  // Export data
  const exportData = (format: 'json' | 'csv') => {
    if (!results || results.data.length === 0) return;

    let content = '';
    let filename = `export_${selectedDataset}_${Date.now()}`;

    if (format === 'json') {
      content = JSON.stringify(results.data, null, 2);
      filename += '.json';
    } else {
      // CSV format
      const headers = results.columns.join(',');
      const rows = results.data.map(row =>
        results.columns.map(col => {
          const value = row[col];
          // Escape quotes and wrap in quotes if contains comma
          if (typeof value === 'string' && (value.includes(',') || value.includes('"'))) {
            return `"${value.replace(/"/g, '""')}"`;
          }
          return value;
        }).join(',')
      );
      content = [headers, ...rows].join('\n');
      filename += '.csv';
    }

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Sort data
  const sortedData = useMemo(() => {
    if (!results || !sortColumn) return results?.data || [];

    const sorted = [...results.data].sort((a, b) => {
      const aVal = a[sortColumn];
      const bVal = b[sortColumn];

      if (aVal === bVal) return 0;
      if (aVal == null) return 1;
      if (bVal == null) return -1;

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal;
      }

      const aStr = String(aVal).toLowerCase();
      const bStr = String(bVal).toLowerCase();
      const comparison = aStr.localeCompare(bStr);
      return sortDirection === 'asc' ? comparison : -comparison;
    });

    return sorted;
  }, [results, sortColumn, sortDirection]);

  // Filter data
  const filteredData = useMemo(() => {
    if (!results || Object.keys(columnFilters).length === 0) return sortedData;

    return sortedData.filter(row => {
      return Object.entries(columnFilters).every(([column, filterValue]) => {
        if (!filterValue) return true;
        const cellValue = String(row[column] || '').toLowerCase();
        return cellValue.includes(filterValue.toLowerCase());
      });
    });
  }, [sortedData, columnFilters, results]);

  // Paginate data
  const paginatedData = useMemo(() => {
    const startIndex = (currentPage - 1) * itemsPerPage;
    return filteredData.slice(startIndex, startIndex + itemsPerPage);
  }, [filteredData, currentPage, itemsPerPage]);

  const getRowProductId = (row: any): string | null => {
    if (!row || typeof row !== 'object' || row.id == null) return null;
    return String(row.id);
  };

  const filteredProductIds = useMemo(
    () => (isProductsDataset
      ? filteredData.map((row) => getRowProductId(row)).filter((id): id is string => !!id)
      : []),
    [filteredData, isProductsDataset]
  );

  const paginatedProductIds = useMemo(
    () => (isProductsDataset
      ? paginatedData.map((row) => getRowProductId(row)).filter((id): id is string => !!id)
      : []),
    [paginatedData, isProductsDataset]
  );

  const selectedCount = selectedProductIds.size;
  const allFilteredSelected = filteredProductIds.length > 0 && filteredProductIds.every((id) => selectedProductIds.has(id));
  const allPageSelected = paginatedProductIds.length > 0 && paginatedProductIds.every((id) => selectedProductIds.has(id));

  const toggleProductSelection = (id: string) => {
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectPage = () => {
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        paginatedProductIds.forEach((id) => next.delete(id));
      } else {
        paginatedProductIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const toggleSelectAllFiltered = () => {
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        filteredProductIds.forEach((id) => next.delete(id));
      } else {
        filteredProductIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedProductIds(new Set());

  const handleDeleteSelectedProducts = async () => {
    if (!isProductsDataset || selectedCount === 0 || deletingProducts) return;

    const confirmed = window.confirm(`Delete ${selectedCount} selected product${selectedCount !== 1 ? 's' : ''}? This cannot be undone.`);
    if (!confirmed) return;

    setDeletingProducts(true);
    try {
      const idsToDelete = Array.from(selectedProductIds);
      const { deletedIds } = await bulkDeleteProducts(idsToDelete);
      const deletedSet = new Set(deletedIds);

      setResults((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          data: prev.data.filter((row) => {
            const id = getRowProductId(row);
            return !id || !deletedSet.has(id);
          }),
        };
      });

      setSelectedProductIds((prev) => {
        const next = new Set(prev);
        deletedIds.forEach((id) => next.delete(id));
        return next;
      });
    } finally {
      setDeletingProducts(false);
    }
  };

  useEffect(() => {
    if (!isProductsDataset) {
      clearSelection();
    }
  }, [isProductsDataset]);

  const totalPages = Math.ceil(filteredData.length / itemsPerPage);

  const handleSort = (column: string) => {
    if (sortColumn === column) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc');
    } else {
      setSortColumn(column);
      setSortDirection('asc');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-slate-50 animate-fade-in">
      {/* Hero Section - Apple Style */}
      <div className="relative overflow-hidden bg-gradient-to-br from-blue-600 via-blue-700 to-indigo-800">
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxwYXRoIGQ9Ik0zNiAxOGMzLjMxNCAwIDYgMi42ODYgNiA2cy0yLjY4NiA2LTYgNi02LTIuNjg2LTYtNiAyLjY4Ni02IDYtNiIgc3Ryb2tlPSJyZ2JhKDI1NSwyNTUsMjU1LDAuMSkiLz48L2c+PC9zdmc+')] opacity-30"></div>

        <div className="relative max-w-7xl mx-auto px-6 py-20 animate-slide-up">
          <button
            onClick={() => navigate(-1)}
            className="mb-6 flex items-center gap-2 text-white/80 hover:text-white transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="text-sm font-medium">Back</span>
          </button>

          <div className="flex items-center gap-4 mb-4">
            <div className="w-16 h-16 bg-white/10 backdrop-blur-xl rounded-2xl flex items-center justify-center">
              <Database className="w-8 h-8 text-white" />
            </div>
            <div>
              <p className="text-xl text-white/90 mt-1">
                Discover insights through natural language
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-6 -mt-8 pb-16">
        {/* Dataset Selection - Card Style */}
        <div className="bg-white rounded-3xl shadow-xl border border-gray-100 p-8 mb-8 animate-slide-up" style={{ animationDelay: '0.1s' }}>
          <h2 className="text-2xl font-semibold text-gray-900 mb-6">Choose your data</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {datasets.map((dataset) => {
              const Icon = dataset.icon;
              const isSelected = selectedDataset === dataset.id;

              return (
                <button
                  key={dataset.id}
                  onClick={() => {
                    setSelectedDataset(dataset.id);
                    setResults(null);
                    setQuery('');
                  }}
                  className={`
                    relative overflow-hidden rounded-2xl p-6 text-left transition-all duration-300
                    ${isSelected
                      ? `bg-${dataset.color}-50 border-2 border-${dataset.color}-500 shadow-lg scale-105`
                      : 'bg-gray-50 border-2 border-transparent hover:border-gray-200 hover:shadow-md'
                    }
                  `}
                >
                  <div className={`
                    w-12 h-12 rounded-xl flex items-center justify-center mb-4
                    ${isSelected ? `bg-${dataset.color}-500` : 'bg-white'}
                  `}>
                    <Icon className={`w-6 h-6 ${isSelected ? 'text-white' : 'text-gray-600'}`} />
                  </div>
                  <h3 className="text-lg font-semibold text-gray-900 mb-1">{dataset.name}</h3>
                  <p className="text-sm text-gray-600 mb-3">{dataset.description}</p>
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-gray-500">
                      {dataset.count.toLocaleString()} records
                    </span>
                    {isSelected && (
                      <div className={`w-2 h-2 rounded-full bg-${dataset.color}-500 animate-pulse`}></div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Query Interface */}
        <div className="bg-white rounded-3xl shadow-xl border border-gray-100 p-8 mb-8 animate-slide-up" style={{ animationDelay: '0.2s' }}>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-2xl font-semibold text-gray-900">Ask a question</h2>
            <div className="flex items-center gap-3">
              <button
                onClick={() => setShowAdvancedBuilder(true)}
                className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-blue-600 text-white rounded-xl hover:from-purple-700 hover:to-blue-700 transition-all shadow-sm"
                title="Advanced Query Builder"
              >
                <Sliders className="w-4 h-4" />
                <span className="text-sm font-medium">Query Builder</span>
              </button>
              <button
                onClick={() => setShowHistory(!showHistory)}
                className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-colors"
              >
                <History className="w-4 h-4" />
                <span className="text-sm font-medium">History</span>
              </button>
              {results && (
                <>
                  <button
                    onClick={saveQuery}
                    className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:text-gray-900 hover:bg-gray-50 rounded-xl transition-colors"
                  >
                    <Save className="w-4 h-4" />
                    <span className="text-sm font-medium">Save</span>
                  </button>
                  <div className="relative group">
                    <button
                      onClick={() => setAutoRefresh(!autoRefresh)}
                      className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${
                        autoRefresh
                          ? 'bg-green-100 text-green-700 border border-green-300'
                          : 'text-gray-600 hover:bg-gray-50'
                      }`}
                      title="Auto-refresh"
                    >
                      <RefreshCw className={`w-4 h-4 ${autoRefresh ? 'animate-spin' : ''}`} />
                      <span className="text-sm font-medium">
                        {autoRefresh ? 'Auto-Refresh On' : 'Auto-Refresh'}
                      </span>
                    </button>
                    {autoRefresh && (
                      <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-100 p-3 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                        <label className="block text-xs font-medium text-gray-600 mb-2">
                          Refresh every:
                        </label>
                        <select
                          value={refreshInterval}
                          onChange={(e) => setRefreshInterval(Number(e.target.value))}
                          className="w-full px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-blue-500"
                        >
                          <option value={10}>10 seconds</option>
                          <option value={30}>30 seconds</option>
                          <option value={60}>1 minute</option>
                          <option value={300}>5 minutes</option>
                          <option value={600}>10 minutes</option>
                        </select>
                        {lastRefreshTime && (
                          <p className="text-xs text-gray-500 mt-2">
                            Last: {lastRefreshTime.toLocaleTimeString()}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Search Input with Suggestions */}
          <div className="relative">
            <div className="relative">
              <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onFocus={() => setShowSuggestions(true)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    executeQuery();
                  }
                }}
                placeholder={`Ask anything about ${datasets.find(d => d.id === selectedDataset)?.name.toLowerCase()}...`}
                className="w-full pl-14 pr-32 py-5 text-lg bg-gray-50 border-2 border-gray-200 rounded-2xl focus:outline-none focus:border-blue-500 focus:bg-white transition-all"
              />
              <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-2">
                <button
                  onClick={() => {/* Voice input handler */}}
                  className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                  title="Voice input"
                >
                  <Mic className="w-5 h-5" />
                </button>
                <button
                  onClick={() => executeQuery()}
                  disabled={loading || !query.trim()}
                  className="px-6 py-2.5 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all font-medium shadow-sm"
                >
                  {loading ? (
                    <div className="flex items-center gap-2">
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                      <span>Searching...</span>
                    </div>
                  ) : (
                    'Search'
                  )}
                </button>
              </div>
            </div>

            {/* Suggestions Dropdown */}
            {showSuggestions && !loading && !results && (
              <div className="absolute z-10 w-full mt-2 bg-white rounded-2xl shadow-2xl border border-gray-100 overflow-hidden">
                <div className="p-4 bg-gray-50 border-b border-gray-100">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Lightbulb className="w-4 h-4" />
                    <span className="text-sm font-medium">Try asking...</span>
                  </div>
                </div>
                <div className="max-h-80 overflow-y-auto">
                  {suggestions.map((suggestion, idx) => (
                    <button
                      key={idx}
                      onClick={() => {
                        setQuery(suggestion);
                        setShowSuggestions(false);
                        executeQuery(suggestion);
                      }}
                      className="w-full px-6 py-3 text-left hover:bg-blue-50 transition-colors text-gray-700 border-b border-gray-50 last:border-0"
                    >
                      <span className="text-sm">{suggestion}</span>
                    </button>
                  ))}

                  {savedQueries.length > 0 && (
                    <>
                      <div className="px-6 py-3 bg-gray-50 border-t border-gray-100">
                        <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Saved Queries</span>
                      </div>
                      {savedQueries.slice(0, 5).map((saved) => (
                        <div
                          key={saved.id}
                          className="flex items-center gap-2 px-6 py-3 hover:bg-blue-50 border-b border-gray-50 last:border-0"
                        >
                          <button
                            onClick={() => {
                              setQuery(saved.query);
                              setSelectedDataset(saved.dataset);
                              setShowSuggestions(false);
                              executeQuery(saved.query);
                            }}
                            className="flex-1 text-left"
                          >
                            <span className="text-sm text-gray-700">{saved.query}</span>
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              deleteSavedQuery(saved.id);
                            }}
                            className="p-1.5 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Query History Sidebar */}
          {showHistory && queryHistory.length > 0 && (
            <div className="mt-6 p-6 bg-gray-50 rounded-2xl">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-semibold text-gray-700 uppercase tracking-wide">Recent Queries</h3>
                <button
                  onClick={() => setShowHistory(false)}
                  className="p-1 text-gray-400 hover:text-gray-600 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="space-y-2">
                {queryHistory.map((item) => (
                  <button
                    key={item.id}
                    onClick={() => {
                      setQuery(item.query);
                      setSelectedDataset(item.dataset);
                      executeQuery(item.query);
                      setShowHistory(false);
                    }}
                    className="w-full px-4 py-3 bg-white rounded-xl hover:shadow-md transition-all text-left group"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="text-sm text-gray-900 truncate group-hover:text-blue-600 transition-colors">
                          {item.query}
                        </p>
                        <p className="text-xs text-gray-500 mt-1">
                          {datasets.find(d => d.id === item.dataset)?.name} • {new Date(item.timestamp).toLocaleDateString()}
                        </p>
                      </div>
                      <Eye className="w-4 h-4 text-gray-400 group-hover:text-blue-600 transition-colors flex-shrink-0" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Results Section */}
        {results && (
          <div className="bg-white rounded-3xl shadow-xl border border-gray-100 overflow-hidden animate-slide-up" style={{ animationDelay: '0.3s' }}>
            {/* Results Header */}
            <div className="p-8 border-b border-gray-100">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h2 className="text-2xl font-semibold text-gray-900 mb-2">
                    {results.message || 'Results'}
                  </h2>
                  {results.explanation && (
                    <p className="text-gray-600">{results.explanation}</p>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-2 bg-gray-50 rounded-xl p-1">
                    <button
                      onClick={() => setViewMode('table')}
                      className={`p-2 rounded-lg transition-all ${
                        viewMode === 'table'
                          ? 'bg-white shadow-sm text-blue-600'
                          : 'text-gray-500 hover:text-gray-700'
                      }`}
                    >
                      <Table2 className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setViewMode('chart')}
                      className={`p-2 rounded-lg transition-all ${
                        viewMode === 'chart'
                          ? 'bg-white shadow-sm text-blue-600'
                          : 'text-gray-500 hover:text-gray-700'
                      }`}
                    >
                      <BarChart3 className="w-4 h-4" />
                    </button>
                  </div>

                  <button
                    onClick={() => setShowPivotTable(true)}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-xl hover:bg-green-700 transition-all shadow-sm"
                    title="Pivot Table"
                  >
                    <Grid3x3 className="w-4 h-4" />
                    <span className="text-sm font-medium">Pivot</span>
                  </button>

                  <button
                    onClick={() => setShowFilters(!showFilters)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-xl transition-all ${
                      showFilters
                        ? 'bg-blue-600 text-white shadow-sm'
                        : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    <Filter className="w-4 h-4" />
                    <span className="text-sm font-medium">Filters</span>
                  </button>

                  <div className="relative group">
                    <button className="flex items-center gap-2 px-4 py-2 text-gray-600 hover:bg-gray-50 rounded-xl transition-colors">
                      <Download className="w-4 h-4" />
                      <span className="text-sm font-medium">Export</span>
                      <ChevronDown className="w-4 h-4" />
                    </button>
                    <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-gray-100 opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-10">
                      <button
                        onClick={() => exportData('json')}
                        className="w-full px-4 py-3 text-left text-sm text-gray-700 hover:bg-gray-50 rounded-t-xl transition-colors"
                      >
                        Export as JSON
                      </button>
                      <button
                        onClick={() => exportData('csv')}
                        className="w-full px-4 py-3 text-left text-sm text-gray-700 hover:bg-gray-50 rounded-b-xl transition-colors border-t border-gray-100"
                      >
                        Export as CSV
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Insights */}
              {results.insights && results.insights.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {results.insights.map((insight, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2 px-4 py-2 bg-blue-50 text-blue-700 rounded-xl text-sm"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>{insight}</span>
                    </div>
                  ))}
                </div>
              )}

              {/* Column Filters */}
              {showFilters && results.columns.length > 0 && (
                <div className="mt-6 grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4">
                  {results.columns.map((column) => (
                    <div key={column}>
                      <label className="block text-xs font-medium text-gray-600 mb-2">
                        Filter {column}
                      </label>
                      <input
                        type="text"
                        value={columnFilters[column] || ''}
                        onChange={(e) => {
                          setColumnFilters({
                            ...columnFilters,
                            [column]: e.target.value
                          });
                          setCurrentPage(1);
                        }}
                        placeholder={`Search ${column}...`}
                        className="w-full px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-blue-500 transition-colors"
                      />
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Data Visualization */}
            {viewMode === 'chart' && results.data.length > 0 && (
              <div className="p-8">
                <DataVisualization
                  data={filteredData}
                  columns={results.columns}
                  dataset={selectedDataset}
                />
              </div>
            )}

            {/* Results Table */}
            {viewMode === 'table' && results.data.length > 0 && (
              <div>
                {isProductsDataset && (
                  <div className="px-8 py-4 border-b border-gray-100 bg-gray-50/70 flex flex-wrap items-center gap-3">
                    <button
                      onClick={toggleSelectPage}
                      className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition-colors"
                    >
                      {allPageSelected ? 'Unselect page' : 'Select page'}
                    </button>
                    <button
                      onClick={toggleSelectAllFiltered}
                      className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition-colors"
                    >
                      {allFilteredSelected ? 'Unselect filtered' : 'Select filtered'}
                    </button>
                    <button
                      onClick={clearSelection}
                      disabled={selectedCount === 0}
                      className="px-3 py-1.5 text-sm rounded-lg border border-gray-200 bg-white hover:bg-gray-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Clear selection
                    </button>
                    <button
                      onClick={handleDeleteSelectedProducts}
                      disabled={selectedCount === 0 || deletingProducts}
                      className="px-3 py-1.5 text-sm rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
                    >
                      <Trash2 className="w-4 h-4" />
                      {deletingProducts ? 'Deleting...' : `Delete selected (${selectedCount})`}
                    </button>
                  </div>
                )}
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        {isProductsDataset && (
                          <th className="px-4 py-4 text-left w-12">
                            <button
                              onClick={toggleSelectPage}
                              className="text-gray-600 hover:text-gray-900"
                              aria-label={allPageSelected ? 'Unselect page rows' : 'Select page rows'}
                            >
                              {allPageSelected ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                            </button>
                          </th>
                        )}
                        {results.columns.map((column) => (
                          <th
                            key={column}
                            className="px-6 py-4 text-left"
                          >
                            <button
                              onClick={() => handleSort(column)}
                              className="flex items-center gap-2 text-xs font-semibold text-gray-600 uppercase tracking-wide hover:text-gray-900 transition-colors group"
                            >
                              <span>{column}</span>
                              <ArrowUpDown className={`w-3.5 h-3.5 transition-all ${
                                sortColumn === column
                                  ? 'text-blue-600'
                                  : 'text-gray-400 opacity-0 group-hover:opacity-100'
                              }`} />
                            </button>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {paginatedData.map((row, idx) => (
                        <tr key={idx} className="hover:bg-gray-50 transition-colors">
                          {isProductsDataset && (
                            <td className="px-4 py-4">
                              {getRowProductId(row) ? (
                                <input
                                  type="checkbox"
                                  checked={selectedProductIds.has(getRowProductId(row) as string)}
                                  onChange={() => toggleProductSelection(getRowProductId(row) as string)}
                                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                                />
                              ) : null}
                            </td>
                          )}
                          {results.columns.map((column) => (
                            <td key={column} className="px-6 py-4 text-sm text-gray-700">
                              {typeof row[column] === 'object'
                                ? JSON.stringify(row[column])
                                : String(row[column] || '-')}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="px-8 py-6 border-t border-gray-100 flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-600">
                        Showing {((currentPage - 1) * itemsPerPage) + 1} to{' '}
                        {Math.min(currentPage * itemsPerPage, filteredData.length)} of{' '}
                        {filteredData.length} results
                      </span>
                      <select
                        value={itemsPerPage}
                        onChange={(e) => {
                          setItemsPerPage(Number(e.target.value));
                          setCurrentPage(1);
                        }}
                        className="px-3 py-1.5 text-sm bg-gray-50 border border-gray-200 rounded-lg focus:outline-none focus:border-blue-500"
                      >
                        <option value={10}>10 per page</option>
                        <option value={25}>25 per page</option>
                        <option value={50}>50 per page</option>
                        <option value={100}>100 per page</option>
                      </select>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                        disabled={currentPage === 1}
                        className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>

                      <div className="flex items-center gap-1">
                        {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                          let pageNum;
                          if (totalPages <= 5) {
                            pageNum = i + 1;
                          } else if (currentPage <= 3) {
                            pageNum = i + 1;
                          } else if (currentPage >= totalPages - 2) {
                            pageNum = totalPages - 4 + i;
                          } else {
                            pageNum = currentPage - 2 + i;
                          }

                          return (
                            <button
                              key={pageNum}
                              onClick={() => setCurrentPage(pageNum)}
                              className={`w-10 h-10 rounded-lg font-medium text-sm transition-all ${
                                currentPage === pageNum
                                  ? 'bg-blue-600 text-white shadow-sm'
                                  : 'text-gray-600 hover:bg-gray-50'
                              }`}
                            >
                              {pageNum}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                        disabled={currentPage === totalPages}
                        className="p-2 text-gray-600 hover:bg-gray-50 rounded-lg disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Empty State */}
            {results.data.length === 0 && (
              <div className="px-8 py-16 text-center">
                <div className="w-16 h-16 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Search className="w-8 h-8 text-gray-400" />
                </div>
                <h3 className="text-lg font-semibold text-gray-900 mb-2">No results found</h3>
                <p className="text-gray-600">Try adjusting your query or filters</p>
              </div>
            )}
          </div>
        )}

        {/* Empty State - No Query */}
        {!results && !loading && (
          <div className="bg-white rounded-3xl shadow-xl border border-gray-100 p-16 text-center">
            <div className="w-20 h-20 bg-gradient-to-br from-blue-50 to-indigo-50 rounded-full flex items-center justify-center mx-auto mb-6">
              <Sparkles className="w-10 h-10 text-blue-600" />
            </div>
            <h3 className="text-2xl font-semibold text-gray-900 mb-3">Start exploring your data</h3>
            <p className="text-gray-600 mb-8 max-w-md mx-auto">
              Ask questions in natural language and get instant insights from your data
            </p>
            <div className="flex flex-wrap gap-2 justify-center">
              {suggestions.slice(0, 3).map((suggestion, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setQuery(suggestion);
                    executeQuery(suggestion);
                  }}
                  className="px-4 py-2 bg-blue-50 text-blue-700 rounded-xl hover:bg-blue-100 transition-colors text-sm font-medium"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Advanced Query Builder Modal */}
        {showAdvancedBuilder && (
          <AdvancedQueryBuilder
            dataset={selectedDataset}
            availableFields={
              results?.columns ||
              (selectedDataset === 'quotes'
                ? ['customer', 'status', 'total', 'createdAt', 'createdBy']
                : selectedDataset === 'products'
                ? ['name', 'sku', 'price', 'listPrice', 'category', 'stock']
                : selectedDataset === 'emails'
                ? ['from', 'subject', 'date', 'isQuoteRequest']
                : ['name', 'category', 'enabled', 'priority'])
            }
            onQueryGenerated={(generatedQuery) => {
              setQuery(generatedQuery);
              setShowAdvancedBuilder(false);
              executeQuery(generatedQuery);
            }}
            onClose={() => setShowAdvancedBuilder(false)}
          />
        )}

        {/* Pivot Table Modal */}
        {showPivotTable && results && (
          <PivotTableBuilder
            data={filteredData}
            columns={results.columns}
            onClose={() => setShowPivotTable(false)}
          />
        )}
      </div>
    </div>
  );
};

export default DataExplorer;
