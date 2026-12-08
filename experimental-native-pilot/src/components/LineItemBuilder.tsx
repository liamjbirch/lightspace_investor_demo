/**
 * Line Item Builder Component
 *
 * Helps users build quote line items from product catalog
 * with automatic rule and discount application
 */

import { useState, useEffect, useMemo } from 'react';
import {
  Plus,
  Minus,
  X,
  Search,
  ShoppingCart,
  Sparkles,
  Package,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { productsAPI } from '../services/apiService';
import type { Product, QuoteItem } from '../types';
import { rulesStorage } from '../services/rulesEngineService';
import { knownUnitCost } from '../utils/quoteProfitability';

interface SelectedProduct {
  product: Product;
  quantity: number;
  costBasis: number | null;
}

interface AppliedDiscount {
  ruleId: string;
  ruleName: string;
  amount: number;
  type: 'percentage' | 'fixed' | 'tiered';
}

interface LineItemBuilderProps {
  initialItems?: QuoteItem[];
  customerTier?: 'standard' | 'distributor' | 'enterprise' | 'vip';
  onComplete: (items: QuoteItem[], summary: {
    subtotal: number;
    totalDiscount: number;
    total: number;
    appliedRules: AppliedDiscount[];
  }) => void;
  onCancel: () => void;
}

export default function LineItemBuilder({
  initialItems = [],
  customerTier = 'standard',
  onComplete,
  onCancel,
}: LineItemBuilderProps) {

  const { configuration, products: contextProducts } = useApp();
  const [catalogProducts, setCatalogProducts] = useState<Product[]>(contextProducts);
  const [selectedProducts, setSelectedProducts] = useState<SelectedProduct[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [showCatalog, setShowCatalog] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);

  // Always fetch latest products from DB on mount
  useEffect(() => {
    async function fetchProducts() {
      const result = await productsAPI.getAll();
      if (result.success && result.data) {
        setCatalogProducts(result.data.map(p => ({
          ...p,
          description: '',
          minimumPrice: 0,
          unit: '',
          listPrice: typeof p.listPrice === 'string' ? parseFloat(p.listPrice) : p.listPrice,
          costPrice: typeof p.costPrice === 'string' ? parseFloat(p.costPrice) : p.costPrice
        })));
      }
    }
    fetchProducts();
  }, []);

  // Initialize with existing items if provided
  useEffect(() => {
    if (initialItems.length > 0) {
      const initial = initialItems.map(item => {
        const product = catalogProducts.find(p => p.id === item.productId);
        return product ? { product, quantity: item.quantity, costBasis: knownUnitCost(item.costBasis) } : null;
      }).filter(Boolean) as SelectedProduct[];
      setSelectedProducts(initial);
      setShowCatalog(false);
    }
  }, [initialItems, catalogProducts]);

  // Get all business rules
  const businessRules = useMemo(() => {
    return rulesStorage.getAllRules().filter(r => r.enabled);
  }, []);

  // Filter products by search and category
  const filteredProducts = useMemo(() => {
    console.log('[LineItemBuilder] catalogProducts:', catalogProducts);
    const filtered = catalogProducts.filter(product => {
      if (!product.active) return false;

      const matchesSearch = !searchQuery ||
        product.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
        product.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = !selectedCategory || product.category === selectedCategory;

      return matchesSearch && matchesCategory;
    });
    console.log('[LineItemBuilder] filteredProducts:', filtered);
    return filtered;
  }, [catalogProducts, searchQuery, selectedCategory]);

  // Get unique categories
  const categories = useMemo(() => {
    return Array.from(new Set(catalogProducts.map(p => p.category))).filter(Boolean);
  }, [catalogProducts]);

  // Calculate pricing with rules applied
  const calculation = useMemo(() => {
    let subtotal = 0;
    const itemCalculations: any[] = [];
    const appliedRules: AppliedDiscount[] = [];
    let totalDiscountAmount = 0;

    selectedProducts.forEach(({ product, quantity, costBasis }) => {
      let unitPrice = product.listPrice;
      let itemDiscount = 0;
      const itemTotal = unitPrice * quantity;
      subtotal += itemTotal;

      // Apply pricing rules (markups/margins)
      // const applicablePricingRules = configuration.businessRules.pricingRules.filter(rule => {
      //   return rule.active && (
      //     rule.applicableTo.includes('all') ||
      //     rule.applicableTo.includes(product.id) ||
      //     rule.applicableTo.includes(product.category)
      //   );
      // });  

      // applicablePricingRules.forEach(rule => {
      //   if (rule.type === 'margin') {
      //     // Calculate price to achieve target margin
      //     const targetPrice = product.costPrice / (1 - rule.value / 100);
      //     if (targetPrice > unitPrice) {
      //       unitPrice = targetPrice;
      //     }
      //   } else if (rule.type === 'markup') {
      //     unitPrice = product.costPrice * (1 + rule.value / 100);
      //   }
      // });

      // Apply discount rules
      const applicableDiscountRules = configuration.businessRules.discountRules.filter(rule => {
        if (!rule.active) return false;

        return rule.conditions.every(condition => {
          switch (condition.field) {
            case 'customerTier':
              return customerTier === condition.value;
            case 'quantity':
              if (condition.operator === 'greaterThan') {
                return quantity > condition.value;
              } else if (condition.operator === 'lessThan') {
                return quantity < condition.value;
              } else if (condition.operator === 'equals') {
                return quantity === condition.value;
              }
              return false;
            case 'productCategory':
              return product.category === condition.value;
            case 'totalAmount':
              const itemSubtotal = unitPrice * quantity;
              if (condition.operator === 'greaterThan') {
                return itemSubtotal > condition.value;
              }
              return false;
            default:
              return true;
          }
        });
      });

      // Sort by priority and apply discounts
      const sortedRules = applicableDiscountRules.sort((a, b) => a.priority - b.priority);
      let cumulativeDiscount = 0;

      sortedRules.forEach(rule => {
        let discount = 0;
        if (rule.type === 'percentage') {
          discount = (unitPrice * quantity * rule.value) / 100;
        } else if (rule.type === 'fixed') {
          discount = rule.value * quantity;
        }

        if (rule.stackable) {
          cumulativeDiscount += discount;
        } else if (discount > cumulativeDiscount) {
          cumulativeDiscount = discount;
        }

        appliedRules.push({
          ruleId: rule.id,
          ruleName: rule.name,
          amount: discount,
          type: rule.type,
        });
      });

      itemDiscount = cumulativeDiscount;
      totalDiscountAmount += itemDiscount;

      itemCalculations.push({
        product,
        costBasis,
        quantity,
        unitPrice,
        listPrice: product.listPrice,
        discount: itemDiscount,
        total: (unitPrice * quantity) - itemDiscount,
      });
    });

    return {
      items: itemCalculations,
      subtotal,
      totalDiscount: totalDiscountAmount,
      total: subtotal - totalDiscountAmount,
      appliedRules,
    };
  }, [selectedProducts, customerTier, configuration, businessRules]);

  const handleAddProduct = (product: Product) => {
    const existing = selectedProducts.find(sp => sp.product.id === product.id);
    if (existing) {
      setSelectedProducts(prev =>
        prev.map(sp =>
          sp.product.id === product.id
            ? { ...sp, quantity: sp.quantity + 1 }
            : sp
        )
      );
    } else {
      setSelectedProducts(prev => [...prev, { product, quantity: 1, costBasis: knownUnitCost(product.costPrice) }]);
    }
  };

  const handleUpdateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      handleRemoveProduct(productId);
      return;
    }
    setSelectedProducts(prev =>
      prev.map(sp =>
        sp.product.id === productId ? { ...sp, quantity } : sp
      )
    );
  };

  const handleRemoveProduct = (productId: string) => {
    setSelectedProducts(prev => prev.filter(sp => sp.product.id !== productId));
  };

  const handleComplete = () => {
    const quoteItems: QuoteItem[] = calculation.items.map((item, index) => ({
      id: `item-${Date.now()}-${index}`,
      productId: item.product.id,
      productName: item.product.name,
      productSku: item.product.sku,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      costBasis: item.costBasis,
      listPrice: item.listPrice,
      discount: item.discount,
      total: item.total,
    }));

    onComplete(quoteItems, {
      subtotal: calculation.subtotal,
      totalDiscount: calculation.totalDiscount,
      total: calculation.total,
      appliedRules: calculation.appliedRules,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl max-w-6xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-6 border-b border-gray-200">
          <div>
            <h2 className="text-2xl font-bold text-gray-900">Build Quote Line Items</h2>
            <p className="text-sm text-gray-600 mt-1">
              Select products from your catalog and rules will be applied automatically
            </p>
          </div>
          <button
            onClick={onCancel}
            className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="flex-1 overflow-hidden flex">
          {/* Product Catalog (Left Side) */}
          {showCatalog && (
            <div className="w-1/2 border-r border-gray-200 flex flex-col">
              <div className="p-6 border-b border-gray-200 space-y-4">
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 w-5 h-5 text-gray-400" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search products..."
                    className="w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => setSelectedCategory(null)}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                      selectedCategory === null
                        ? 'bg-gray-900 text-white'
                        : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                    }`}
                  >
                    All
                  </button>
                  {categories.map(category => (
                    <button
                      key={category}
                      onClick={() => setSelectedCategory(category)}
                      className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                        selectedCategory === category
                          ? 'bg-gray-900 text-white'
                          : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                      }`}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-6 space-y-3">
                {filteredProducts.map(product => (
                  <div
                    key={product.id}
                    className="p-4 border border-gray-200 rounded-xl hover:border-blue-500 hover:shadow-md transition-all cursor-pointer group"
                    onClick={() => handleAddProduct(product)}
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <Package className="w-4 h-4 text-gray-400" />
                          <h3 className="font-semibold text-gray-900">{product.name}</h3>
                        </div>
                        <p className="text-sm text-gray-600 mb-2">{product.description}</p>
                        <div className="flex items-center gap-3 text-sm">
                          <span className="text-gray-500">SKU: {product.sku}</span>
                          <span className="text-gray-500">•</span>
                          <span className="font-semibold text-gray-900">
                            ${product.listPrice.toFixed(2)}
                          </span>
                          {/* Stock oculto para cotizaciones, descomentar si se requiere mostrar */}
                          {/* {product.stock > 0 ? (
                            <span className="text-green-600 text-xs">In Stock: {product.stock}</span>
                          ) : (
                            <span className="text-red-600 text-xs">Out of Stock</span>
                          )} */}
                        </div>
                      </div>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          handleAddProduct(product);
                        }}
                        className="p-2 bg-blue-600 text-white rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Plus className="w-5 h-5" />
                      </button>
                    </div>
                  </div>
                ))}

                {filteredProducts.length === 0 && (
                  <div className="text-center py-12">
                    <Package className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-600">No products found</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Selected Items & Summary (Right Side) */}
          <div className={`${showCatalog ? 'w-1/2' : 'w-full'} flex flex-col`}>
            <div className="p-6 border-b border-gray-200 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                <ShoppingCart className="w-5 h-5" />
                Selected Items ({selectedProducts.length})
              </h3>
              {!showCatalog && (
                <button
                  onClick={() => setShowCatalog(true)}
                  className="px-4 py-2 bg-blue-600 text-white rounded-lg text-sm font-medium hover:bg-blue-700 transition-colors"
                >
                  Add More Products
                </button>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {selectedProducts.length === 0 ? (
                <div className="text-center py-12">
                  <ShoppingCart className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                  <p className="text-gray-600">No items selected yet</p>
                  <p className="text-sm text-gray-500 mt-2">
                    Click on products from the catalog to add them
                  </p>
                </div>
              ) : (
                <>
                  {calculation.items.map(({ product, quantity, listPrice, discount, total }) => (
                    <div
                      key={product.id}
                      className="p-4 border border-gray-200 rounded-xl"
                    >
                      <div className="flex items-start justify-between mb-3">
                        <div className="flex-1">
                          <h4 className="font-semibold text-gray-900">{product.name}</h4>
                          <p className="text-sm text-gray-500">SKU: {product.sku}</p>
                        </div>
                        <button
                          onClick={() => handleRemoveProduct(product.id)}
                          className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-4 mb-3">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => handleUpdateQuantity(product.id, quantity - 1)}
                            className="p-1.5 border border-gray-300 rounded-lg hover:bg-gray-50"
                          >
                            <Minus className="w-4 h-4" />
                          </button>
                          <input
                            type="number"
                            value={quantity}
                            onChange={(e) => handleUpdateQuantity(product.id, parseInt(e.target.value) || 0)}
                            className="w-16 text-center border border-gray-300 rounded-lg py-1"
                            min="1"
                          />
                          <button
                            onClick={() => handleUpdateQuantity(product.id, quantity + 1)}
                            className="p-1.5 border border-gray-300 rounded-lg hover:bg-gray-50"
                          >
                            <Plus className="w-4 h-4" />
                          </button>
                        </div>

                        <div className="flex-1 text-right">
                          <div className="text-sm text-gray-500">
                            ${listPrice.toFixed(2)} × {quantity}
                          </div>
                          {discount > 0 && (
                            <div className="text-sm text-green-600 font-medium">
                              -{discount.toFixed(2)} discount
                            </div>
                          )}
                          <div className="text-lg font-semibold text-gray-900">
                            ${total.toFixed(2)}
                          </div>
                        </div>
                      </div>
                    </div>
                  ))}
                </>
              )}
            </div>

            {/* Summary Section */}
            {selectedProducts.length > 0 && (
              <div className="border-t border-gray-200 p-6 space-y-4">
                {/* Applied Rules */}
                {calculation.appliedRules.length > 0 && (
                  <div className="bg-blue-50 rounded-xl p-4 space-y-2">
                    <div className="flex items-center gap-2 text-blue-900 font-semibold mb-2">
                      <Sparkles className="w-4 h-4" />
                      Applied Rules
                    </div>
                    {calculation.appliedRules.map((rule, idx) => (
                      <div key={idx} className="flex items-center justify-between text-sm">
                        <span className="text-blue-700">{rule.ruleName}</span>
                        <span className="text-blue-900 font-medium">
                          -${rule.amount.toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Price Summary */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-gray-700">
                    <span>Subtotal</span>
                    <span className="font-semibold">${calculation.subtotal.toFixed(2)}</span>
                  </div>
                  {calculation.totalDiscount > 0 && (
                    <div className="flex items-center justify-between text-green-600">
                      <span>Total Discount</span>
                      <span className="font-semibold">-${calculation.totalDiscount.toFixed(2)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xl font-bold text-gray-900 pt-2 border-t border-gray-200">
                    <span>Total</span>
                    <span>${calculation.total.toFixed(2)}</span>
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex gap-3">
                  <button
                    onClick={onCancel}
                    className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleComplete}
                    className="flex-1 px-6 py-3 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl font-semibold hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg hover:shadow-xl"
                  >
                    Add to Quote
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
