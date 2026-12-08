/**
 * Public Quote Builder Component
 * Allows unauthenticated users to build quotes from the landing page
 */

import { useState, useMemo } from 'react';
import { ShoppingCart, Plus, Minus, Trash2, FileDown, Mail, X, Edit2, Check } from 'lucide-react';
import { sanitizeInput } from '../utils/security';
import { generateQuoteNumber, formatQuoteDate, downloadQuotePDF } from '../services/pdfService';
import { storePublicQuoteLead, canSubmitQuote } from '../services/publicQuoteService';

// Format number with commas and 2 decimal places
const formatCurrency = (amount: number): string => {
  return amount.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
};

interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  category: string;
  listPrice: number;
}

interface QuoteItem {
  id: string;
  product: Product;
  quantity: number;
  unitPrice: number;
  total: number;
}

interface EmailGateProps {
  onSubmit: (email: string, name: string) => void;
  onClose: () => void;
  isLoading: boolean;
}

function EmailGate({ onSubmit, onClose, isLoading }: EmailGateProps) {
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [errors, setErrors] = useState<{ email?: string; name?: string }>({});

  const validateEmail = (email: string): boolean => {
    const re = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return re.test(email);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const newErrors: { email?: string; name?: string } = {};

    if (!name.trim()) {
      newErrors.name = 'Name is required';
    }

    if (!email.trim()) {
      newErrors.email = 'Email is required';
    } else if (!validateEmail(email)) {
      newErrors.email = 'Please enter a valid email';
    }

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    // Sanitize inputs before submission
    onSubmit(sanitizeInput(email), sanitizeInput(name));
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-md bg-white rounded-2xl sm:rounded-3xl shadow-2xl p-6 sm:p-8 animate-slide-up my-auto">
        <button
          onClick={onClose}
          className="absolute top-3 right-3 sm:top-4 sm:right-4 p-2 text-gray-400 hover:text-gray-600 transition-colors touch-manipulation"
          aria-label="Close"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="flex items-center justify-center w-14 h-14 sm:w-16 sm:h-16 rounded-full bg-blue-100 mx-auto mb-4 sm:mb-6">
          <Mail className="w-7 h-7 sm:w-8 sm:h-8 text-blue-600" />
        </div>

        <h2 className="text-xl sm:text-2xl font-bold text-gray-900 text-center mb-2">
          Download Your Quote
        </h2>
        <p className="text-sm sm:text-base text-gray-600 text-center mb-6 sm:mb-8">
          Enter your details to download the PDF quote
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Full Name *
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: undefined }));
              }}
              placeholder="John Doe"
              className={`w-full px-4 py-3 border ${
                errors.name ? 'border-red-300' : 'border-gray-200'
              } rounded-2xl text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30 transition-all`}
              disabled={isLoading}
              maxLength={100}
            />
            {errors.name && (
              <p className="text-sm text-red-600 mt-1">{errors.name}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Email Address *
            </label>
            <input
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder="john@company.com"
              className={`w-full px-4 py-3 border ${
                errors.email ? 'border-red-300' : 'border-gray-200'
              } rounded-2xl text-[15px] focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30 transition-all`}
              disabled={isLoading}
              maxLength={100}
            />
            {errors.email && (
              <p className="text-sm text-red-600 mt-1">{errors.email}</p>
            )}
          </div>

          <button
            type="submit"
            disabled={isLoading}
            className="w-full px-6 py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-2xl text-[15px] font-semibold hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
          >
            {isLoading ? (
              <>
                <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                Generating PDF...
              </>
            ) : (
              <>
                <FileDown className="w-5 h-5" />
                Download Quote PDF
              </>
            )}
          </button>
        </form>

        <p className="text-xs text-gray-500 text-center mt-6">
          By downloading, you agree to receive updates about your quote. You can unsubscribe anytime.
        </p>
      </div>
    </div>
  );
}

export default function PublicQuoteBuilder() {
  // Sample products (in production, this would come from an API)
  const initialProducts: Product[] = [
    {
      id: '1',
      sku: 'WID-001',
      name: 'Premium Widget',
      description: 'High-quality widget for professional use',
      category: 'Widgets',
      listPrice: 199.99
    },
    {
      id: '2',
      sku: 'WID-002',
      name: 'Standard Widget',
      description: 'Reliable widget for everyday tasks',
      category: 'Widgets',
      listPrice: 99.99
    },
    {
      id: '3',
      sku: 'SRV-001',
      name: 'Consulting Package',
      description: 'Expert consulting services',
      category: 'Services',
      listPrice: 2499.99
    },
    {
      id: '4',
      sku: 'SFT-001',
      name: 'Enterprise Software License',
      description: 'Full-featured enterprise software',
      category: 'Software',
      listPrice: 4999.99
    }
  ];

  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [editingProduct, setEditingProduct] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<Product | null>(null);
  const [selectedItems, setSelectedItems] = useState<QuoteItem[]>([]);
  const [showEmailGate, setShowEmailGate] = useState(false);
  const [isGeneratingPDF, setIsGeneratingPDF] = useState(false);

  const startEditing = (product: Product) => {
    setEditingProduct(product.id);
    setEditForm({ ...product });
  };

  const cancelEditing = () => {
    setEditingProduct(null);
    setEditForm(null);
  };

  const saveProduct = () => {
    if (!editForm) return;

    // Sanitize inputs
    const sanitizedProduct = {
      ...editForm,
      name: sanitizeInput(editForm.name),
      sku: sanitizeInput(editForm.sku),
      description: sanitizeInput(editForm.description),
      category: sanitizeInput(editForm.category),
      listPrice: Math.max(0, editForm.listPrice) // Ensure positive price
    };

    setProducts(products.map(p => p.id === sanitizedProduct.id ? sanitizedProduct : p));

    // Update any selected items with the new product info
    setSelectedItems(items =>
      items.map(item =>
        item.product.id === sanitizedProduct.id
          ? {
              ...item,
              product: sanitizedProduct,
              unitPrice: sanitizedProduct.listPrice,
              total: item.quantity * sanitizedProduct.listPrice
            }
          : item
      )
    );

    setEditingProduct(null);
    setEditForm(null);
  };

  const addToQuote = (product: Product) => {
    const existingItem = selectedItems.find(item => item.product.id === product.id);

    if (existingItem) {
      updateQuantity(existingItem.id, existingItem.quantity + 1);
    } else {
      const newItem: QuoteItem = {
        id: crypto.randomUUID(),
        product,
        quantity: 1,
        unitPrice: product.listPrice,
        total: product.listPrice
      };
      setSelectedItems([...selectedItems, newItem]);
    }
  };

  const updateQuantity = (itemId: string, newQuantity: number) => {
    if (newQuantity < 1) return;

    setSelectedItems(items =>
      items.map(item =>
        item.id === itemId
          ? { ...item, quantity: newQuantity, total: item.unitPrice * newQuantity }
          : item
      )
    );
  };

  const removeItem = (itemId: string) => {
    setSelectedItems(items => items.filter(item => item.id !== itemId));
  };

  const summary = useMemo(() => {
    const subtotal = selectedItems.reduce((sum, item) => sum + item.total, 0);
    const tax = subtotal * 0.1; // 10% tax
    const total = subtotal + tax;

    return { subtotal, tax, total };
  }, [selectedItems]);

  const handleDownloadQuote = () => {
    setShowEmailGate(true);
  };

  const handleEmailSubmit = async (email: string, name: string) => {
    setIsGeneratingPDF(true);

    try {
      // Rate limiting check (max 5 per hour per email)
      if (!canSubmitQuote(email, 5)) {
        alert('Too many quote requests. Please wait before requesting another quote.');
        setIsGeneratingPDF(false);
        return;
      }

      // Generate quote number
      const quoteNumber = generateQuoteNumber();

      // Generate quote data
      const quoteData = {
        items: selectedItems.map(item => ({
          id: item.id,
          product: {
            name: item.product.name,
            sku: item.product.sku,
            description: item.product.description
          },
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          total: item.total
        })),
        summary: {
          subtotal: summary.subtotal,
          tax: summary.tax,
          total: summary.total
        }
      };

      // Store lead in database (secure, parameterized query)
      const storeResult = await storePublicQuoteLead({
        customerName: name,
        customerEmail: email,
        quoteNumber: quoteNumber,
        quoteData: quoteData
      });

      if (!storeResult.success) {
        console.error('Failed to store lead:', storeResult.error);
        // Continue with PDF generation even if storage fails
      }

      // Prepare PDF data
      const pdfData = {
        ...quoteData,
        customerName: name,
        customerEmail: email,
        quoteNumber: quoteNumber,
        quoteDate: formatQuoteDate()
      };

      // Generate and download PDF
      downloadQuotePDF(pdfData);

      // Close modal after success
      setTimeout(() => {
        setShowEmailGate(false);
        setIsGeneratingPDF(false);

        // Show success message
        alert(`Quote PDF is being generated! Check your downloads and email at ${email}.`);
      }, 1000);

    } catch (error) {
      console.error('Error generating PDF:', error);
      alert('Failed to generate PDF. Please try again.');
      setIsGeneratingPDF(false);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-8">
      {/* Product Catalog */}
      <div className="space-y-3 lg:space-y-4 order-1">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3 sm:mb-4 lg:mb-6">
          <h3 className="text-lg sm:text-xl lg:text-2xl font-semibold text-gray-900">Select Products</h3>
          <p className="text-xs sm:text-sm text-gray-500 flex items-center gap-1">
            Click <Edit2 className="w-3 h-3 inline" /> to customize
          </p>
        </div>

        {products.map((product) => (
          <div
            key={product.id}
            className={`bg-white/80 backdrop-blur-xl rounded-xl sm:rounded-2xl border p-4 sm:p-6 transition-all ${
              editingProduct === product.id
                ? 'border-blue-500 shadow-lg'
                : 'border-gray-200/60 hover:border-blue-300'
            }`}
          >
            {editingProduct === product.id && editForm ? (
              // Edit Mode
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Product Name</label>
                  <input
                    type="text"
                    value={editForm.name}
                    onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30"
                    maxLength={100}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Description</label>
                  <textarea
                    value={editForm.description}
                    onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30 resize-none"
                    rows={2}
                    maxLength={200}
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">SKU</label>
                    <input
                      type="text"
                      value={editForm.sku}
                      onChange={(e) => setEditForm({ ...editForm, sku: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30"
                      maxLength={50}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-gray-700 mb-1">Category</label>
                    <input
                      type="text"
                      value={editForm.category}
                      onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                      className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30"
                      maxLength={50}
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-gray-700 mb-1">Price ($)</label>
                  <input
                    type="number"
                    value={editForm.listPrice}
                    onChange={(e) => setEditForm({ ...editForm, listPrice: parseFloat(e.target.value) || 0 })}
                    className="w-full px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500/30"
                    min="0"
                    step="0.01"
                  />
                </div>
                <div className="flex gap-2 pt-2">
                  <button
                    onClick={saveProduct}
                    className="flex-1 px-4 py-2.5 sm:py-2 bg-green-600 text-white rounded-lg sm:rounded-xl text-sm font-semibold hover:bg-green-700 active:bg-green-800 transition-colors flex items-center justify-center gap-2 touch-manipulation"
                  >
                    <Check className="w-4 h-4" />
                    Save
                  </button>
                  <button
                    onClick={cancelEditing}
                    className="flex-1 px-4 py-2.5 sm:py-2 bg-gray-100 text-gray-700 rounded-lg sm:rounded-xl text-sm font-semibold hover:bg-gray-200 active:bg-gray-300 transition-colors touch-manipulation"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              // View Mode
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-start gap-2 mb-1">
                    <h4 className="text-base sm:text-lg font-semibold text-gray-900 flex-1">
                      {product.name}
                    </h4>
                    <button
                      onClick={() => startEditing(product)}
                      className="p-1.5 text-gray-400 hover:text-blue-600 transition-colors flex-shrink-0 touch-manipulation"
                      title="Edit product"
                      aria-label="Edit product"
                    >
                      <Edit2 className="w-4 h-4" />
                    </button>
                  </div>
                  <p className="text-sm text-gray-600 mb-2">{product.description}</p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
                    <span>SKU: {product.sku}</span>
                    <span className="hidden sm:inline">•</span>
                    <span>{product.category}</span>
                  </div>
                </div>
                <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-start gap-3 sm:gap-3 sm:text-right sm:ml-4">
                  <div className="text-xl sm:text-2xl font-bold text-gray-900">
                    ${formatCurrency(product.listPrice)}
                  </div>
                  <button
                    onClick={() => addToQuote(product)}
                    className="px-4 py-2 bg-blue-600 text-white rounded-lg sm:rounded-xl text-sm font-semibold hover:bg-blue-700 active:bg-blue-800 transition-colors flex items-center gap-2 whitespace-nowrap touch-manipulation"
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Quote Summary */}
      <div className="lg:sticky lg:top-24 lg:self-start order-2">
        <div className="bg-white/80 backdrop-blur-xl rounded-2xl sm:rounded-3xl border border-gray-200/60 p-6 sm:p-8 shadow-lg">
          <div className="flex items-center gap-3 mb-4 sm:mb-6">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-blue-100 flex items-center justify-center">
              <ShoppingCart className="w-5 h-5 text-blue-600" />
            </div>
            <h3 className="text-xl sm:text-2xl font-semibold text-gray-900">Your Quote</h3>
          </div>

          {selectedItems.length === 0 ? (
            <div className="text-center py-8 sm:py-12">
              <ShoppingCart className="w-14 h-14 sm:w-16 sm:h-16 text-gray-300 mx-auto mb-3 sm:mb-4" />
              <p className="text-sm sm:text-base text-gray-600">No items added yet</p>
              <p className="text-xs sm:text-sm text-gray-500 mt-2">
                Select products to get started
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-3 sm:space-y-4 mb-4 sm:mb-6">
                {selectedItems.map((item) => (
                  <div
                    key={item.id}
                    className="flex flex-col sm:flex-row sm:items-start gap-3 sm:gap-4 p-3 sm:p-4 bg-gray-50/50 rounded-xl"
                  >
                    <div className="flex-1 min-w-0">
                      <h4 className="font-semibold text-gray-900 text-sm mb-1 truncate">
                        {item.product.name}
                      </h4>
                      <p className="text-xs text-gray-500">
                        ${formatCurrency(item.unitPrice)} each
                      </p>
                    </div>
                    <div className="flex items-center justify-between sm:justify-start gap-3">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity - 1)}
                          className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors touch-manipulation"
                          aria-label="Decrease quantity"
                        >
                          <Minus className="w-4 h-4" />
                        </button>
                        <span className="w-8 text-center font-semibold text-gray-900 text-sm">
                          {item.quantity}
                        </span>
                        <button
                          onClick={() => updateQuantity(item.id, item.quantity + 1)}
                          className="p-1.5 text-gray-400 hover:text-gray-600 transition-colors touch-manipulation"
                          aria-label="Increase quantity"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="flex items-center gap-3 sm:gap-4">
                        <div className="font-semibold text-gray-900 text-sm sm:text-base min-w-[70px] text-right">
                          ${formatCurrency(item.total)}
                        </div>
                        <button
                          onClick={() => removeItem(item.id)}
                          className="p-1.5 text-red-500 hover:text-red-700 transition-colors touch-manipulation"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="border-t border-gray-200 pt-3 sm:pt-4 space-y-2 sm:space-y-3">
                <div className="flex items-center justify-between text-sm sm:text-base text-gray-700">
                  <span>Subtotal</span>
                  <span className="font-semibold">${formatCurrency(summary.subtotal)}</span>
                </div>
                <div className="flex items-center justify-between text-sm sm:text-base text-gray-700">
                  <span>Tax (10%)</span>
                  <span className="font-semibold">${formatCurrency(summary.tax)}</span>
                </div>
                <div className="flex items-center justify-between text-lg sm:text-xl font-bold text-gray-900 pt-2 sm:pt-3 border-t border-gray-200">
                  <span>Total</span>
                  <span>${formatCurrency(summary.total)}</span>
                </div>
              </div>

              <button
                onClick={handleDownloadQuote}
                className="w-full mt-4 sm:mt-6 px-6 py-3 sm:py-4 bg-gradient-to-r from-blue-600 to-blue-700 text-white rounded-xl sm:rounded-2xl text-sm sm:text-[15px] font-semibold hover:from-blue-700 hover:to-blue-800 transition-all shadow-lg hover:shadow-xl flex items-center justify-center gap-2 touch-manipulation"
              >
                <FileDown className="w-5 h-5" />
                Download Quote PDF
              </button>

              <p className="text-xs text-gray-500 text-center mt-3 sm:mt-4">
                Get instant access to your customized quote
              </p>
            </>
          )}
        </div>
      </div>

      {/* Email Gate Modal */}
      {showEmailGate && (
        <EmailGate
          onSubmit={handleEmailSubmit}
          onClose={() => setShowEmailGate(false)}
          isLoading={isGeneratingPDF}
        />
      )}
    </div>
  );
}
