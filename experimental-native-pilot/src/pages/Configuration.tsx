import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Settings,
  Upload,
  CheckCircle,
  ChevronRight,
  Plus,
  Trash2,
  Save,
  Sparkles,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useToast } from '../contexts/ToastContext';
import type { DiscountRule, Product } from '../types';

const STEPS = ['Business Rules', 'Product Catalog', 'AI Instructions'];

export default function Configuration() {
  const navigate = useNavigate();
  const { configuration, updateConfiguration } = useApp();
  const toast = useToast();
  const [currentStep, setCurrentStep] = useState(0);

  // Business Rules State
  const [discountRules, setDiscountRules] = useState(configuration.businessRules.discountRules);

  // Product Catalog State
  const [catalogFile, setCatalogFile] = useState<File | null>(null);
  const [products, setProducts] = useState(configuration.productCatalog);

  // AI Instructions State
  const [aiInstructions, setAiInstructions] = useState(configuration.aiInstructions);

  const handleSave = () => {
    updateConfiguration({
      businessRules: {
        ...configuration.businessRules,
        discountRules,
      },
      productCatalog: products,
      aiInstructions,
    });

    toast.success('Configuration saved successfully!');
    navigate('/');
  };

  const handleNext = () => {
    if (currentStep < STEPS.length - 1) {
      setCurrentStep(currentStep + 1);
    }
  };

  const handlePrev = () => {
    if (currentStep > 0) {
      setCurrentStep(currentStep - 1);
    }
  };

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-gray-900 mb-2">System Configuration</h1>
        <p className="text-gray-600">Configure business rules, product catalog, and AI instructions in 3 simple steps</p>
      </div>

      {/* Step Indicator */}
      <div className="card mb-8">
        <div className="flex items-center justify-between">
          {STEPS.map((step, index) => (
            <div key={step} className="flex items-center flex-1">
              <div className="flex items-center gap-3">
                <div
                  className={`
                    w-10 h-10 rounded-full flex items-center justify-center font-semibold
                    ${index <= currentStep
                      ? 'bg-primary-600 text-white'
                      : 'bg-gray-200 text-gray-600'
                    }
                  `}
                >
                  {index < currentStep ? (
                    <CheckCircle className="w-6 h-6" />
                  ) : (
                    index + 1
                  )}
                </div>
                <span
                  className={`text-sm font-medium ${
                    index <= currentStep ? 'text-gray-900' : 'text-gray-500'
                  }`}
                >
                  {step}
                </span>
              </div>
              {index < STEPS.length - 1 && (
                <div
                  className={`flex-1 h-1 mx-4 ${
                    index < currentStep ? 'bg-primary-600' : 'bg-gray-200'
                  }`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Step Content */}
      <div className="card mb-8">
        {currentStep === 0 && (
          <BusinessRulesStep
            rules={discountRules}
            onChange={setDiscountRules}
          />
        )}
        {currentStep === 1 && (
          <ProductCatalogStep
            products={products}
            onProductsChange={setProducts}
            catalogFile={catalogFile}
            onFileChange={setCatalogFile}
          />
        )}
        {currentStep === 2 && (
          <AIInstructionsStep
            instructions={aiInstructions}
            onChange={setAiInstructions}
          />
        )}
      </div>

      {/* Navigation */}
      <div className="flex justify-between">
        <button
          onClick={handlePrev}
          disabled={currentStep === 0}
          className="btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Previous
        </button>

        <div className="flex gap-3">
          <button
            onClick={() => navigate('/')}
            className="btn-secondary"
          >
            Cancel
          </button>

          {currentStep < STEPS.length - 1 ? (
            <button onClick={handleNext} className="btn-primary flex items-center gap-2">
              <span>Next</span>
              <ChevronRight className="w-5 h-5" />
            </button>
          ) : (
            <button onClick={handleSave} className="btn-primary flex items-center gap-2">
              <Save className="w-5 h-5" />
              <span>Save Configuration</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function BusinessRulesStep({
  rules,
  onChange,
}: {
  rules: DiscountRule[];
  onChange: (rules: DiscountRule[]) => void;
}) {
  const addRule = () => {
    const newRule: DiscountRule = {
      id: Date.now().toString(),
      name: 'New Discount Rule',
      description: '',
      type: 'percentage',
      value: 0,
      conditions: [],
      priority: rules.length + 1,
      active: true,
      stackable: false,
    };
    onChange([...rules, newRule]);
  };

  const updateRule = (id: string, updates: Partial<DiscountRule>) => {
    onChange(rules.map(rule => rule.id === id ? { ...rule, ...updates } : rule));
  };

  const deleteRule = (id: string) => {
    onChange(rules.filter(rule => rule.id !== id));
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Settings className="w-6 h-6 text-primary-600" />
        <h2 className="text-2xl font-bold text-gray-900">Business Rules & Discounts</h2>
      </div>

      <p className="text-gray-600 mb-6">
        Define discount rules, pricing policies, and approval thresholds for your quotes.
      </p>

      <div className="space-y-4">
        {rules.map((rule) => (
          <div key={rule.id} className="p-4 border border-gray-200 rounded-lg">
            <div className="flex items-start justify-between mb-3">
              <div className="flex-1 grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Rule Name
                  </label>
                  <input
                    type="text"
                    value={rule.name}
                    onChange={(e) => updateRule(rule.id, { name: e.target.value })}
                    className="input"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    Type
                  </label>
                  <select
                    value={rule.type}
                    onChange={(e) => updateRule(rule.id, { type: e.target.value as any })}
                    className="input"
                  >
                    <option value="percentage">Percentage</option>
                    <option value="fixed">Fixed Amount</option>
                    <option value="tiered">Tiered</option>
                  </select>
                </div>
              </div>
              <button
                onClick={() => deleteRule(rule.id)}
                className="ml-4 p-2 text-red-600 hover:bg-red-50 rounded"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Value {rule.type === 'percentage' ? '(%)' : '($)'}
                </label>
                <input
                  type="number"
                  value={rule.value}
                  onChange={(e) => updateRule(rule.id, { value: parseFloat(e.target.value) })}
                  className="input"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Priority
                </label>
                <input
                  type="number"
                  value={rule.priority}
                  onChange={(e) => updateRule(rule.id, { priority: parseInt(e.target.value) })}
                  className="input"
                />
              </div>
              <div className="flex flex-col gap-2">
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={rule.active}
                    onChange={(e) => updateRule(rule.id, { active: e.target.checked })}
                    className="rounded"
                  />
                  <span>Active</span>
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={rule.stackable}
                    onChange={(e) => updateRule(rule.id, { stackable: e.target.checked })}
                    className="rounded"
                  />
                  <span>Stackable</span>
                </label>
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Description
              </label>
              <textarea
                value={rule.description}
                onChange={(e) => updateRule(rule.id, { description: e.target.value })}
                rows={2}
                className="input"
                placeholder="Describe when this rule applies..."
              />
            </div>
          </div>
        ))}

        <button
          onClick={addRule}
          className="btn-secondary w-full flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span>Add Discount Rule</span>
        </button>
      </div>
    </div>
  );
}

function ProductCatalogStep({
  products,
  onProductsChange,
  catalogFile,
  onFileChange,
}: {
  products: Product[];
  onProductsChange: (products: Product[]) => void;
  catalogFile: File | null;
  onFileChange: (file: File | null) => void;
}) {
  const [selectedProductIds, setSelectedProductIds] = useState<Set<string>>(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 8;

  const totalPages = Math.max(1, Math.ceil(products.length / itemsPerPage));
  const startIndex = (currentPage - 1) * itemsPerPage;
  const paginatedProducts = useMemo(
    () => products.slice(startIndex, startIndex + itemsPerPage),
    [products, startIndex]
  );

  const selectedCount = selectedProductIds.size;
  const allPageSelected = paginatedProducts.length > 0 && paginatedProducts.every((product) => selectedProductIds.has(product.id));
  const allProductsSelected = products.length > 0 && products.every((product) => selectedProductIds.has(product.id));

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
        paginatedProducts.forEach((product) => next.delete(product.id));
      } else {
        paginatedProducts.forEach((product) => next.add(product.id));
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    setSelectedProductIds(() => {
      if (allProductsSelected) return new Set();
      return new Set(products.map((product) => product.id));
    });
  };

  const clearSelection = () => setSelectedProductIds(new Set());

  const deleteSelectedProducts = () => {
    if (selectedCount === 0) return;
    const confirmed = window.confirm(`Delete ${selectedCount} selected product${selectedCount === 1 ? '' : 's'}? This cannot be undone.`);
    if (!confirmed) return;

    onProductsChange(products.filter((product) => !selectedProductIds.has(product.id)));
    clearSelection();
    setCurrentPage(1);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    onFileChange(file);

    // Parse CSV file
    const text = await file.text();
    const lines = text.split('\n');

    const newProducts: Product[] = [];
    for (let i = 1; i < lines.length; i++) {
      if (!lines[i].trim()) continue;

      const values = lines[i].split(',').map(v => v.trim());
      const product: Product = {
        id: Date.now().toString() + i,
        sku: values[0] || '',
        name: values[1] || '',
        description: values[2] || '',
        category: values[3] || '',
        listPrice: parseFloat(values[4]) || 0,
        costPrice: parseFloat(values[5]) || 0,
        minimumPrice: parseFloat(values[6]) || 0,
        stock: parseInt(values[7]) || 0,
        unit: values[8] || 'ea',
        active: true,
      };
      newProducts.push(product);
    }

    onProductsChange(newProducts);
    clearSelection();
    setCurrentPage(1);
  };

  const addProduct = () => {
    const newProduct: Product = {
      id: Date.now().toString(),
      sku: '',
      name: '',
      description: '',
      category: '',
      listPrice: 0,
      costPrice: 0,
      minimumPrice: 0,
      stock: 0,
      unit: 'ea',
      active: true,
    };
    onProductsChange([...products, newProduct]);
    setCurrentPage(Math.max(1, Math.ceil((products.length + 1) / itemsPerPage)));
  };

  const updateProduct = (id: string, updates: Partial<Product>) => {
    onProductsChange(products.map(p => p.id === id ? { ...p, ...updates } : p));
  };

  const deleteProduct = (id: string) => {
    onProductsChange(products.filter(p => p.id !== id));
    setSelectedProductIds((prev) => {
      const next = new Set(prev);
      next.delete(id);
      return next;
    });
  };

  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Upload className="w-6 h-6 text-primary-600" />
        <h2 className="text-2xl font-bold text-gray-900">Product Catalog</h2>
      </div>

      <p className="text-gray-600 mb-6">
        Upload your product catalog or manually add products. Supports CSV format with columns: SKU, Name, Description, Category, List Price, Cost Price, Minimum Price, Stock, Unit.
      </p>

      {/* File Upload */}
      <div className="mb-6 p-6 border-2 border-dashed border-gray-300 rounded-lg text-center">
        <Upload className="w-12 h-12 text-gray-400 mx-auto mb-3" />
        <label className="cursor-pointer">
          <input
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <span className="btn-primary inline-block">
            Upload CSV File
          </span>
        </label>
        {catalogFile && (
          <p className="mt-3 text-sm text-gray-600">
            Uploaded: {catalogFile.name}
          </p>
        )}
      </div>

      {/* Product List */}
      <div className="space-y-4 max-h-96 overflow-y-auto">
        <div className="p-3 border border-gray-200 rounded-lg bg-gray-50 flex flex-wrap items-center gap-2">
          <button
            onClick={toggleSelectPage}
            className="btn-secondary"
          >
            {allPageSelected ? 'Unselect Page' : 'Select Page'}
          </button>
          <button
            onClick={toggleSelectAll}
            className="btn-secondary"
          >
            {allProductsSelected ? 'Unselect All' : 'Select All'}
          </button>
          <button
            onClick={clearSelection}
            disabled={selectedCount === 0}
            className="btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Clear Selection
          </button>
          <button
            onClick={deleteSelectedProducts}
            disabled={selectedCount === 0}
            className="px-4 py-2 rounded-lg bg-red-600 text-white font-medium hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            Delete Selected ({selectedCount})
          </button>
        </div>

        {paginatedProducts.map((product) => (
          <div key={product.id} className="p-4 border border-gray-200 rounded-lg">
            <div className="flex items-start justify-between mb-3">
              <div className="flex items-center gap-3 flex-1">
                <input
                  type="checkbox"
                  checked={selectedProductIds.has(product.id)}
                  onChange={() => toggleProductSelection(product.id)}
                  className="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                />
                <div className="flex-1 grid grid-cols-3 gap-3">
                <input
                  type="text"
                  value={product.sku}
                  onChange={(e) => updateProduct(product.id, { sku: e.target.value })}
                  placeholder="SKU"
                  className="input"
                />
                <input
                  type="text"
                  value={product.name}
                  onChange={(e) => updateProduct(product.id, { name: e.target.value })}
                  placeholder="Product Name"
                  className="input col-span-2"
                />
                </div>
              </div>
              <button
                onClick={() => deleteProduct(product.id)}
                className="ml-4 p-2 text-red-600 hover:bg-red-50 rounded"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-4 gap-3">
              <input
                type="text"
                value={product.category}
                onChange={(e) => updateProduct(product.id, { category: e.target.value })}
                placeholder="Category"
                className="input"
              />
              <input
                type="number"
                value={product.listPrice}
                onChange={(e) => updateProduct(product.id, { listPrice: parseFloat(e.target.value) })}
                placeholder="List Price"
                className="input"
              />
              <input
                type="number"
                value={product.costPrice}
                onChange={(e) => updateProduct(product.id, { costPrice: parseFloat(e.target.value) })}
                placeholder="Cost Price"
                className="input"
              />
              <input
                type="number"
                value={product.stock}
                onChange={(e) => updateProduct(product.id, { stock: parseInt(e.target.value) })}
                placeholder="Stock"
                className="input"
              />
            </div>
          </div>
        ))}

        {products.length > itemsPerPage && (
          <div className="flex items-center justify-between p-3 border border-gray-200 rounded-lg bg-white">
            <span className="text-sm text-gray-600">
              Showing {startIndex + 1}-{Math.min(startIndex + itemsPerPage, products.length)} of {products.length}
            </span>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
                className="btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Previous
              </button>
              <span className="text-sm text-gray-700">
                Page {currentPage} of {totalPages}
              </span>
              <button
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
                className="btn-secondary disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next
              </button>
            </div>
          </div>
        )}

        <button
          onClick={addProduct}
          className="btn-secondary w-full flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          <span>Add Product Manually</span>
        </button>
      </div>
    </div>
  );
}

function AIInstructionsStep({
  instructions,
  onChange,
}: {
  instructions: any;
  onChange: (instructions: any) => void;
}) {
  return (
    <div>
      <div className="flex items-center gap-2 mb-6">
        <Sparkles className="w-6 h-6 text-primary-600" />
        <h2 className="text-2xl font-bold text-gray-900">AI Instructions</h2>
      </div>

      <p className="text-gray-600 mb-6">
        Customize how DocuScout AI generates quotes, applies discounts, and ensures compliance.
      </p>

      <div className="space-y-6">
        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            System Prompt
          </label>
          <textarea
            value={instructions.systemPrompt}
            onChange={(e) => onChange({ ...instructions, systemPrompt: e.target.value })}
            rows={3}
            className="input"
            placeholder="Define the AI's role and behavior..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Quote Generation Instructions
          </label>
          <textarea
            value={instructions.quoteGenerationInstructions}
            onChange={(e) => onChange({ ...instructions, quoteGenerationInstructions: e.target.value })}
            rows={3}
            className="input"
            placeholder="How should the AI generate quotes?"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Discount Guidelines
          </label>
          <textarea
            value={instructions.discountGuidelines}
            onChange={(e) => onChange({ ...instructions, discountGuidelines: e.target.value })}
            rows={3}
            className="input"
            placeholder="Rules for applying discounts..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Compliance Rules
          </label>
          <textarea
            value={instructions.complianceRules}
            onChange={(e) => onChange({ ...instructions, complianceRules: e.target.value })}
            rows={3}
            className="input"
            placeholder="Legal and regulatory requirements..."
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-gray-700 mb-2">
            Custom Instructions
          </label>
          <textarea
            value={instructions.customInstructions}
            onChange={(e) => onChange({ ...instructions, customInstructions: e.target.value })}
            rows={4}
            className="input"
            placeholder="Any additional instructions for DocuScout AI..."
          />
        </div>
      </div>
    </div>
  );
}
