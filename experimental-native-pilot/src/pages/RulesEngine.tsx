import { useState, useEffect, useRef, useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Plus,
  Search,
  Edit2,
  Trash2,
  Settings as SettingsIcon,
  Package,
  X,
  Database,
  Sparkles,
  Link as LinkIcon,
  CheckCircle,
  RefreshCw,
  Download,
  Mail,
  HelpCircle,
  Users,
} from 'lucide-react';
import { productsAPI } from '../services/apiService';
import { gmailService } from '../services/gmailService';
import { testIntegration, syncIntegration, saveIntegration, listIntegrations, listIntegrationConnections, deleteIntegrationConnection } from '../services/integrationsService';
import { integrationService } from '../services/integrationService';
import Swal from 'sweetalert2';

const showAlert = (message: string, icon: 'success' | 'error' | 'warning' | 'info' | 'question' = 'info') => {
  void Swal.fire({
    text: message,
    icon,
    confirmButtonText: 'OK',
  });
};



function toBase64Url(bytes: Uint8Array): string {
  let str = "";
  for (let i = 0; i < bytes.length; i++) str += String.fromCharCode(bytes[i]);
  return btoa(str).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function randomString(byteLength = 64): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return toBase64Url(bytes);
}

async function generateCodeChallenge(codeVerifier: string): Promise<string> {
  const enc = new TextEncoder();
  const data = enc.encode(codeVerifier);
  const digest = await crypto.subtle.digest("SHA-256", data);

  return toBase64Url(new Uint8Array(digest));
}



// Helper to read nested paths like "data.items"
function accessPath(obj: any, path?: string) {
  if (!path) return undefined;
  const parts = path.split('.');
  let cur: any = obj;
  for (const part of parts) {
    if (cur == null) return undefined;
    cur = cur[part];
  }
  return cur;
}
import { useApp } from '../context/AppContext';
import EnhancedRulesEngine from '../components/EnhancedRulesEngine';

type RulesTab = 'rules' | 'catalog' | 'integrations' | 'ai';
type EntityType = 'product' | 'client';
type DbProvider = 'mysql' | 'postgresql' | 'mongodb';
const VALID_TABS: RulesTab[] = ['catalog', 'rules', 'integrations', 'ai'];

function getInitialRulesTab(rawTab: string | null): RulesTab {
  if (rawTab && VALID_TABS.includes(rawTab as RulesTab)) {
    return rawTab as RulesTab;
  }
  return 'rules';
}

export default function RulesEngine() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = getInitialRulesTab(searchParams.get('tab'));
  const [activeTab, setActiveTab] = useState<RulesTab>(initialTab);
  const { configuration, updateConfiguration } = useApp();


  // Load products when switching to catalog tab
  useEffect(() => {
  
    if (activeTab === 'catalog') {
      const loadProducts = async () => {
        try {
          console.log('🔄 RulesEngine: Loading products from API...');
          const result = await productsAPI.getAll({ limit: 50, offset: 0 });
          if (result.success && result.data) {
            console.log('✅ RulesEngine: Products loaded:', result.data.length);
            // Convert database products to AppContext product format
            const dbProducts = result.data.map((p) => {
              const product = p as any;

              const listPrice =
                typeof product.listPrice === 'string'
                  ? parseFloat(product.listPrice)
                  : Number(product.listPrice ?? product.price ?? 0);

              const costPrice =
                typeof product.costPrice === 'string'
                  ? parseFloat(product.costPrice)
                  : Number(product.costPrice ?? product.price ?? listPrice ?? 0);

              return {
                id: product.id,
                sku: product.sku,
                name: product.name,
                description: product.description || product.metadata?.description || '',
                category: product.category || 'general',
                listPrice,
                costPrice,
                minimumPrice: costPrice * 1.1,
                stock: product.stock || 0,
                unit: 'ea',
                active: product.active ?? true,
                metadata: {
                  ...(product.metadata || {}),
                  source: product.source || product.metadata?.source || 'local',
                  externalId: product.externalId,
                },
              };
            });
            updateConfiguration({
              productCatalog: dbProducts,
            });
          } else {
            console.log('⚠️ RulesEngine: No products returned from API');
          }
        } catch (error) {
          console.error('❌ RulesEngine: Error loading products:', error);
        }
      };
      loadProducts();
    }
  }, [activeTab]); // Solo depender de activeTab, no de updateConfiguration

  const tabs = [
    { id: 'catalog' as RulesTab, name: 'Products', icon: Package },
    { id: 'rules' as RulesTab, name: 'Rules', icon: SettingsIcon },
    { id: 'integrations' as RulesTab, name: 'Integrations', icon: LinkIcon },
    { id: 'ai' as RulesTab, name: 'AI Instructions', icon: Sparkles },
  ];

  const handleTabChange = (tab: RulesTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  return (
    <div className="relative">
      <div className="mb-4 sm:mb-6 px-4 sm:px-0">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-gray-900">Configure Docuscout</h1>
      </div>

      {/* Tabs */}
      <div className="mb-8 sm:mb-10 lg:mb-12 overflow-x-auto -mx-4 sm:mx-0">
        <nav className="flex gap-2 sm:gap-3 px-4 sm:px-0 min-w-max sm:min-w-0">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => handleTabChange(tab.id)}
                className={`
                  group relative flex items-center gap-2.5 px-4 sm:px-5 py-2.5 sm:py-3 rounded-full text-[13px] sm:text-[14px] font-semibold tracking-tight transition-all duration-500 ease-out tap-target gpu-accelerated whitespace-nowrap
                  ${isActive
                    ? 'text-white'
                    : 'text-gray-600 hover:text-gray-900'
                  }
                `}
              >
                {/* Active Background */}
                {isActive && (
                  <div className="absolute inset-0 bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900 rounded-full gpu-accelerated" />
                )}

                {/* Hover Background */}
                {!isActive && (
                  <div className="absolute inset-0 bg-gray-100/0 group-hover:bg-gray-100/80 rounded-full transition-all duration-300 gpu-accelerated" />
                )}

                {/* Icon */}
                <Icon
                  className={`w-4 h-4 sm:w-4.5 sm:h-4.5 relative z-10 transition-all duration-300 ${isActive ? 'scale-100' : 'group-hover:scale-110'}`}
                  strokeWidth={2.5}
                />

                {/* Label */}
                <span className="relative z-10">{tab.name}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Tab Content */}
      {activeTab === 'rules' && <EnhancedRulesEngine />}
      {activeTab === 'catalog' && <CatalogTab products={configuration.productCatalog} />}
      {activeTab === 'integrations' && <IntegrationsTab />}
      {activeTab === 'ai' && <AIInstructionsTab instructions={configuration.aiInstructions} />}
    </div>
  );
}

// Product Catalog Tab - Enhanced with Add Product and Bulk Upload
function CatalogTab({ products }: { products: any[] }) {
  const { addProduct, updateProduct, deleteProduct, bulkDeleteProducts, importProducts } = useApp();
  const PAGE_SIZE = 50;
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [localProducts, setLocalProducts] = useState(products);
  const [currentPage, setCurrentPage] = useState(1);
  const [selectedProductKeys, setSelectedProductKeys] = useState<Set<string>>(new Set());
  const [deletingSelected, setDeletingSelected] = useState(false);
  const [showAddProduct, setShowAddProduct] = useState(false);
  const [showBulkUpload, setShowBulkUpload] = useState(false);
  const [newProduct, setNewProduct] = useState({
    name: '',
    sku: '',
    price: '',
    listPrice: '',
    category: '',
    description: '',
  });
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [editingProduct, setEditingProduct] = useState<any>(null);
  const [showEditProduct, setShowEditProduct] = useState(false);

  const [serverTotal, setServerTotal] = useState<number>(0);

  const getProductKey = (product: any): string => String(product.id || product.sku || '');
  const isLocalProduct = (product: any): boolean => (product.metadata?.source || 'local') === 'local';
  const canDeleteProduct = (product: any): boolean => Boolean(product?.id);

  // Load products from API (server-side pagination + optional search)
  const loadFromServer = useCallback(async ({ search, page }: { search?: string; page: number }) => {
    setLoading(true);
    try {
      const offset = Math.max(0, (page - 1) * PAGE_SIZE);
      const result = await productsAPI.getAll({ search: search || undefined, limit: PAGE_SIZE, offset });
      if (result.success && result.data) {
        setLocalProducts(result.data);
        setServerTotal(Number((result as any).total ?? result.data.length ?? 0));
      }
    } catch {
      // keep current list
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounced server-side search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim());
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Reset to first page while typing a new search term
  useEffect(() => {
    setCurrentPage(1);
    setSelectedProductKeys(new Set());
  }, [searchQuery]);

  // Fetch current page whenever search/page changes or products prop refreshes
  useEffect(() => {
    void loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });
  }, [debouncedSearchQuery, currentPage, products, loadFromServer]);

  // Products are already paged and filtered server-side
  const filteredProducts = localProducts;

  const totalPages = Math.max(1, Math.ceil(serverTotal / PAGE_SIZE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const pageProducts = filteredProducts;
  const deletableFilteredProducts = pageProducts.filter((product: any) => canDeleteProduct(product));
  const deletablePageProducts = pageProducts.filter((product: any) => canDeleteProduct(product));
  const selectedCount = selectedProductKeys.size;
  const allPageSelected = deletablePageProducts.length > 0 && deletablePageProducts.every((product: any) => selectedProductKeys.has(getProductKey(product)));
  const allFilteredSelected = deletableFilteredProducts.length > 0 && deletableFilteredProducts.every((product: any) => selectedProductKeys.has(getProductKey(product)));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const toggleProductSelection = (product: any) => {
    const key = getProductKey(product);
    if (!key || !canDeleteProduct(product)) return;

    setSelectedProductKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  const toggleSelectPage = () => {
    const keys = deletablePageProducts.map((product: any) => getProductKey(product)).filter(Boolean);
    if (!keys.length) return;

    setSelectedProductKeys((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        keys.forEach((key) => next.delete(key));
      } else {
        keys.forEach((key) => next.add(key));
      }
      return next;
    });
  };

  const toggleSelectFiltered = () => {
    const keys = deletableFilteredProducts.map((product: any) => getProductKey(product)).filter(Boolean);
    if (!keys.length) return;

    setSelectedProductKeys((prev) => {
      const next = new Set(prev);
      if (allFilteredSelected) {
        keys.forEach((key) => next.delete(key));
      } else {
        keys.forEach((key) => next.add(key));
      }
      return next;
    });
  };

  const clearSelection = () => setSelectedProductKeys(new Set());

  const handleSync = async () => {
    await loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });
    showAlert('Products synced successfully!');
  };

  const handleAddProduct = async () => {
    // Validation
    if (!newProduct.name?.trim()) {
      showAlert('⚠️ Product name is required');
      return;
    }
    if (!newProduct.sku?.trim()) {
      showAlert('⚠️ SKU is required');
      return;
    }
    if (!newProduct.price || parseFloat(newProduct.price) <= 0) {
      showAlert('⚠️ Please enter a valid price greater than 0');
      return;
    }

    try {
      const price = parseFloat(newProduct.price);
      const listPrice = newProduct.listPrice ? parseFloat(newProduct.listPrice) : price;

     const product = {
  id: crypto.randomUUID(),
  name: newProduct.name.trim(),
  sku: newProduct.sku.trim().toUpperCase(),
  description: newProduct.description?.trim() || '',
  category: newProduct.category?.trim() || 'Uncategorized',
  listPrice,
  costPrice: price,
  minimumPrice: price * 0.9,
  stock: 0,
  unit: 'ea',
  active: true,
};

await addProduct(product);

      // Reload from server to reflect actual DB state
      await loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });

      setShowAddProduct(false);
      setNewProduct({ name: '', sku: '', price: '', listPrice: '', category: '', description: '' });
      showAlert('✅ Product added successfully!');
    } catch (error: any) {
      console.error('Error adding product:', error);
      showAlert('❌ Failed to add product. Please try again.');
    }
  };

  const downloadCSVTemplate = () => {
    const template = 'name,sku,price,listPrice,category,description\n' +
      'Example Product 1,SKU-001,99.99,149.99,Electronics,High-quality product\n' +
      'Example Product 2,SKU-002,199.99,249.99,Hardware,Professional grade tool\n';

    const blob = new Blob([template], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'product-catalog-template.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleBulkUpload = () => {
    if (!uploadFile) {
      showAlert('⚠️ Please select a CSV file');
      return;
    }

    // Validate file type
    if (!uploadFile.name.toLowerCase().endsWith('.csv')) {
      showAlert('⚠️ Please select a valid CSV file');
      return;
    }

    // Validate file size (max 5MB)
    if (uploadFile.size > 5 * 1024 * 1024) {
      showAlert('⚠️ File size must be less than 5MB');
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => {
      showAlert('❌ Failed to read file. Please try again.');
    };

    reader.onload = async (e) => {
      try {
        const text = e.target?.result as string;
        if (!text || text.trim().length === 0) {
          showAlert('⚠️ The CSV file is empty');
          return;
        }

        const lines = text.split('\n').filter(line => line.trim());
        if (lines.length < 2) {
          showAlert('⚠️ CSV file must contain at least a header row and one data row');
          return;
        }

        const headers = lines[0].split(',').map(h => h.trim().toLowerCase());

        // Validate required headers
        const requiredHeaders = ['name', 'sku', 'price'];
        const missingHeaders = requiredHeaders.filter(h => !headers.includes(h));
        if (missingHeaders.length > 0) {
          showAlert(`⚠️ Missing required columns: ${missingHeaders.join(', ')}\n\nPlease use the template with all required headers.`);
          return;
        }

        const newProducts = [];
        const errors = [];

        for (let i = 1; i < lines.length; i++) {
          const values = lines[i].split(',');
          if (values.length < headers.length) {
            errors.push(`Row ${i + 1}: Incomplete data`);
            continue;
          }

          const product: any = {};
          headers.forEach((header, idx) => {
            product[header] = values[idx]?.trim() || '';
          });

          // Validation
          if (!product.name?.trim()) {
            errors.push(`Row ${i + 1}: Missing product name`);
            continue;
          }
          if (!product.sku?.trim()) {
            errors.push(`Row ${i + 1}: Missing SKU`);
            continue;
          }
          if (!product.price || isNaN(parseFloat(product.price)) || parseFloat(product.price) <= 0) {
            errors.push(`Row ${i + 1}: Invalid price`);
            continue;
          }

          product.name = product.name.trim();
          product.sku = product.sku.trim().toUpperCase();
          product.price = parseFloat(product.price);
          product.listPrice = parseFloat(product.listprice || product.listprice || product.price) || product.price;
          product.category = product.category?.trim() || 'Uncategorized';
          product.description = product.description?.trim() || '';
          product.id = Date.now().toString() + i;

          newProducts.push(product);
        }

        if (newProducts.length === 0) {
          showAlert(`❌ No products were imported.\n\n${errors.length > 0 ? 'Errors:\n' + errors.join('\n') : 'Please check your CSV file format.'}`);
          return;
        }

        await importProducts(newProducts.map((product: any) => ({
          id: product.id,
          sku: product.sku,
          name: product.name,
          description: product.description || '',
          category: product.category || 'Uncategorized',
          listPrice: product.listPrice,
          costPrice: product.price,
          minimumPrice: product.price * 0.9,
          stock: 0,
          unit: 'ea',
          active: true,
        })));
        await loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });
        setShowBulkUpload(false);
        setUploadFile(null);

        let message = `✅ Successfully imported ${newProducts.length} product${newProducts.length !== 1 ? 's' : ''}!`;
        if (errors.length > 0) {
          message += `\n\n⚠️ ${errors.length} row${errors.length !== 1 ? 's' : ''} skipped:\n${errors.slice(0, 5).join('\n')}`;
          if (errors.length > 5) {
            message += `\n...and ${errors.length - 5} more`;
          }
        }
        showAlert(message);
      } catch (error) {
        console.error('Error parsing CSV:', error);
        showAlert(error instanceof Error ? error.message : 'Catalog import failed. Check the file and try again.', 'error');
      }
    };
    reader.readAsText(uploadFile);
  };

  const handleEditProduct = (product: any) => {
    const priceValue = product.costPrice ?? product.price ?? product.listPrice ?? '';
    const listPriceValue = product.listPrice ?? product.price ?? product.costPrice ?? '';

    setEditingProduct({
      ...product,
      price: priceValue !== '' ? String(priceValue) : '',
      listPrice: listPriceValue !== '' ? String(listPriceValue) : '',
      description: product.description || product.metadata?.description || '',
      category: product.category || '',
    });
    setShowEditProduct(true);
  };

  const handleSaveEdit = async () => {
    // Validation
    if (!editingProduct.name?.trim()) {
      showAlert('⚠️ Product name is required');
      return;
    }
    if (!editingProduct.sku?.trim()) {
      showAlert('⚠️ SKU is required');
      return;
    }
    if (!editingProduct.price || parseFloat(editingProduct.price) <= 0) {
      showAlert('⚠️ Please enter a valid price greater than 0');
      return;
    }

    try {
      const price = parseFloat(editingProduct.price);
      const listPrice = editingProduct.listPrice ? parseFloat(editingProduct.listPrice) : price;

      const updatedProductData = {
        name: editingProduct.name.trim(),
        sku: editingProduct.sku.trim().toUpperCase(),
        listPrice,
        costPrice: price,
        category: editingProduct.category?.trim() || 'Uncategorized',
        description: editingProduct.description?.trim() || '',
        stock: Number(editingProduct.stock || 0),
        active: editingProduct.active !== false,
      };

      // Update in database using context function
      await updateProduct(editingProduct.id, updatedProductData);

      // Reload from server to reflect actual DB state
      await loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });

      setShowEditProduct(false);
      setEditingProduct(null);
      showAlert('✅ Product updated successfully!');
    } catch (error) {
      console.error('Error updating product:', error);
      showAlert('❌ Failed to update product. Please try again.');
    }
  };

  const handleDeleteProduct = async (product: any) => {
    if (!canDeleteProduct(product)) {
      showAlert('⚠️ This product cannot be deleted from this view.');
      return;
    }

    if (!confirm(`⚠️ Are you sure you want to delete "${product.name}"?\n\nThis action cannot be undone.`)) {
      return;
    }

    try {
      await deleteProduct(product.id);
      await loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });
      clearSelection();
      showAlert('✅ Product deleted successfully!');
    } catch (error: any) {
      console.error('Error deleting product:', error);
      const message = error?.message || 'Failed to delete product. Please try again.';
      if (message.toLowerCase().includes('not found')) {
        await loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });
        showAlert('ℹ️ This product was already removed or the catalog was out of date. I refreshed the list.', 'info');
      } else {
        showAlert(`❌ ${message}`, 'error');
      }
    }
  };

  const handleDeleteSelected = async () => {
    if (selectedCount === 0) return;

    const selectedProducts = localProducts.filter((product: any) => selectedProductKeys.has(getProductKey(product)) && canDeleteProduct(product));
    if (selectedProducts.length === 0) {
      clearSelection();
      return;
    }

    const confirmed = confirm(`⚠️ Are you sure you want to delete ${selectedProducts.length} selected product(s)?\n\nThis action cannot be undone.`);
    if (!confirmed) return;

    setDeletingSelected(true);
    try {
      const { deletedCount, failedIds } = await bulkDeleteProducts(
        selectedProducts.map((product: any) => product.id)
      );
      await loadFromServer({ search: debouncedSearchQuery || undefined, page: currentPage });
      clearSelection();

      if (deletedCount === selectedProducts.length) {
        showAlert(`✅ Deleted ${deletedCount} product(s) successfully!`, 'success');
      } else if (deletedCount > 0) {
        showAlert(`⚠️ Deleted ${deletedCount} of ${selectedProducts.length} product(s). ${failedIds.length} could not be deleted.`, 'warning');
      } else {
        showAlert('ℹ️ None of the selected products could be deleted because the catalog was out of date. I refreshed the list.', 'info');
      }
    } catch (error) {
      console.error('Error deleting selected products:', error);
      showAlert('❌ Failed to delete selected products. Please try again.', 'error');
    } finally {
      setDeletingSelected(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search products..."
            className="w-full pl-12 pr-4 py-4 bg-white border border-gray-200/50 rounded-2xl text-[15px] focus:outline-none focus:ring-2 focus:ring-gray-900/10"
          />
        </div>
        <button
          onClick={() => setShowAddProduct(true)}
          className="px-6 py-3 bg-gray-900 text-white rounded-full font-semibold hover:bg-gray-800 transition-all flex items-center justify-center gap-2"
        >
          <Plus className="w-5 h-5" />
          Add Product
        </button>
        <button
          onClick={() => setShowBulkUpload(true)}
          className="px-6 py-3 bg-green-600 text-white rounded-full font-semibold hover:bg-green-700 transition-all flex items-center justify-center gap-2"
        >
          <Database className="w-5 h-5" />
          Bulk Upload
        </button>
        <button
          onClick={handleSync}
          disabled={loading}
          className="px-6 py-3 bg-blue-600 text-white rounded-full font-semibold hover:bg-blue-700 transition-all disabled:opacity-50 flex items-center justify-center gap-2"
        >
          <RefreshCw className={`w-5 h-5 ${loading ? 'animate-spin' : ''}`} />
          Sync
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h2 className="text-[24px] font-semibold text-gray-900 mb-4">Product Catalog</h2>
        <p className="text-[15px] text-gray-600 mb-6">
          Manage your product catalog, pricing, and inventory. You have {serverTotal} products configured.
        </p>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between mb-4">
          <div className="text-[13px] text-gray-600">
            {selectedCount > 0 ? `${selectedCount} selected` : 'Select products to delete'}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={toggleSelectPage}
              disabled={deletablePageProducts.length === 0}
              className="px-3 py-1.5 text-[12px] font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              {allPageSelected ? 'Unselect Page' : 'Select Page'}
            </button>
            <button
              type="button"
              onClick={toggleSelectFiltered}
              disabled={deletableFilteredProducts.length === 0}
              className="px-3 py-1.5 text-[12px] font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              {allFilteredSelected ? 'Unselect loaded' : 'Select loaded'}
            </button>
            <button
              type="button"
              onClick={clearSelection}
              disabled={selectedCount === 0}
              className="px-3 py-1.5 text-[12px] font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
            >
              Clear
            </button>
            <button
              type="button"
              onClick={handleDeleteSelected}
              disabled={selectedCount === 0 || deletingSelected}
              className="px-3 py-1.5 text-[12px] font-semibold text-white bg-red-600 rounded-lg hover:bg-red-700 disabled:opacity-50"
            >
              {deletingSelected ? 'Deleting...' : `Delete Selected (${selectedCount})`}
            </button>
          </div>
        </div>

        <div className="space-y-3">
          {filteredProducts.length === 0 ? (
            <div className="text-center py-12">
              <Package className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <h3 className="text-[18px] font-semibold text-gray-900 mb-2">No products found</h3>
              <p className="text-[15px] text-gray-600">
                {searchQuery ? 'Try adjusting your search' : 'Add products or upload a catalog to get started'}
              </p>
            </div>
          ) : (
            pageProducts.map((product: any, idx: number) => (
              <div key={idx} className="flex items-center justify-between gap-4 p-4 bg-gray-50 rounded-xl border border-gray-200 hover:border-gray-300 transition-all group">
                <div className="flex-shrink-0">
                  {canDeleteProduct(product) ? (
                    <input
                      type="checkbox"
                      checked={selectedProductKeys.has(getProductKey(product))}
                      onChange={() => toggleProductSelection(product)}
                      className="h-4 w-4 rounded border-gray-300 text-gray-900 focus:ring-gray-800"
                      aria-label={`Select ${product.name}`}
                    />
                  ) : (
                    <div className="h-4 w-4" />
                  )}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <h3 className="text-[15px] font-semibold text-gray-900 truncate">{product.name}</h3>
                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${((product.metadata?.source || 'local') === 'salesforce') ? 'bg-blue-100 text-blue-700' : 'bg-gray-200 text-gray-700'}`}>
                      {(product.metadata?.source || 'local') === 'salesforce' ? 'Salesforce' : 'Local'}
                    </span>
                  </div>
                  <p className="text-[13px] text-gray-600 truncate">{product.sku}</p>
                </div>
                <div className="text-right flex-shrink-0">
                  <p className="text-[15px] font-semibold text-gray-900">${product.listPrice?.toLocaleString() || product.price?.toLocaleString() || '0'}</p>
                  <p className="text-[12px] text-gray-600">{product.category || 'Uncategorized'}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                  {isLocalProduct(product) && (
                    <button
                      onClick={() => handleEditProduct(product)}
                      className="p-2 hover:bg-blue-100 text-blue-600 rounded-lg transition-all"
                      title="Edit product"
                    >
                      <Edit2 className="w-4 h-4" strokeWidth={2} />
                    </button>
                  )}
                  {canDeleteProduct(product) && (
                    <button
                      onClick={() => handleDeleteProduct(product)}
                      className="p-2 hover:bg-red-100 text-red-600 rounded-lg transition-all"
                      title="Delete product"
                    >
                      <Trash2 className="w-4 h-4" strokeWidth={2} />
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>

        {serverTotal > 0 && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <p className="text-[13px] text-gray-600">
              Showing {serverTotal === 0 ? 0 : ((safeCurrentPage - 1) * PAGE_SIZE) + 1}-
              {Math.min(((safeCurrentPage - 1) * PAGE_SIZE) + filteredProducts.length, serverTotal)} of {serverTotal}
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                disabled={safeCurrentPage === 1}
                className="px-3 py-1.5 text-[12px] font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                Previous
              </button>
              <span className="text-[12px] text-gray-600">Page {safeCurrentPage} of {totalPages}</span>
              <button
                type="button"
                onClick={() => setCurrentPage((prev) => Math.min(totalPages, prev + 1))}
                disabled={safeCurrentPage === totalPages}
                className="px-3 py-1.5 text-[12px] font-medium text-gray-700 border border-gray-300 rounded-lg hover:bg-gray-50 disabled:opacity-50"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Add Product Modal */}
      {showAddProduct && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-[24px] font-semibold text-gray-900">Add New Product</h2>
              <button onClick={() => setShowAddProduct(false)} className="p-2 hover:bg-gray-100 rounded-lg">
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">Product Name *</label>
                <input
                  type="text"
                  value={newProduct.name}
                  onChange={(e) => setNewProduct({...newProduct, name: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                  placeholder="e.g., Widget Pro 3000"
                />
              </div>
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">SKU *</label>
                <input
                  type="text"
                  value={newProduct.sku}
                  onChange={(e) => setNewProduct({...newProduct, sku: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                  placeholder="e.g., SKU-001"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[14px] font-medium text-gray-700 mb-2">Price *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newProduct.price}
                    onChange={(e) => setNewProduct({...newProduct, price: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                    placeholder="99.99"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-medium text-gray-700 mb-2">List Price</label>
                  <input
                    type="number"
                    step="0.01"
                    value={newProduct.listPrice}
                    onChange={(e) => setNewProduct({...newProduct, listPrice: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                    placeholder="149.99"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">Category</label>
                <input
                  type="text"
                  value={newProduct.category}
                  onChange={(e) => setNewProduct({...newProduct, category: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                  placeholder="e.g., Electronics"
                />
              </div>
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">Description</label>
                <textarea
                  value={newProduct.description}
                  onChange={(e) => setNewProduct({...newProduct, description: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900 min-h-[80px]"
                  placeholder="Product description..."
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => setShowAddProduct(false)}
                  className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-all font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddProduct}
                  className="flex-1 px-6 py-3 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all font-medium"
                >
                  Add Product
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Edit Product Modal */}
      {showEditProduct && editingProduct && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-[24px] font-semibold text-gray-900">Edit Product</h2>
              <button onClick={() => {
                setShowEditProduct(false);
                setEditingProduct(null);
              }} className="p-2 hover:bg-gray-100 rounded-lg">
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">Product Name *</label>
                <input
                  type="text"
                  value={editingProduct.name}
                  onChange={(e) => setEditingProduct({...editingProduct, name: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                  placeholder="e.g., Widget Pro 3000"
                />
              </div>
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">SKU *</label>
                <input
                  type="text"
                  value={editingProduct.sku}
                  onChange={(e) => setEditingProduct({...editingProduct, sku: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                  placeholder="e.g., SKU-001"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[14px] font-medium text-gray-700 mb-2">Price *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingProduct.price}
                    onChange={(e) => setEditingProduct({...editingProduct, price: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                    placeholder="99.99"
                  />
                </div>
                <div>
                  <label className="block text-[14px] font-medium text-gray-700 mb-2">List Price</label>
                  <input
                    type="number"
                    step="0.01"
                    value={editingProduct.listPrice}
                    onChange={(e) => setEditingProduct({...editingProduct, listPrice: e.target.value})}
                    className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                    placeholder="149.99"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">Category</label>
                <input
                  type="text"
                  value={editingProduct.category || ''}
                  onChange={(e) => setEditingProduct({...editingProduct, category: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900"
                  placeholder="e.g., Electronics"
                />
              </div>
              <div>
                <label className="block text-[14px] font-medium text-gray-700 mb-2">Description</label>
                <textarea
                  value={editingProduct.description || ''}
                  onChange={(e) => setEditingProduct({...editingProduct, description: e.target.value})}
                  className="w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900 min-h-[80px]"
                  placeholder="Product description..."
                />
              </div>
              <div className="flex gap-3 pt-4">
                <button
                  onClick={() => {
                    setShowEditProduct(false);
                    setEditingProduct(null);
                  }}
                  className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-all font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleSaveEdit}
                  className="flex-1 px-6 py-3 bg-blue-600 text-white rounded-xl hover:bg-blue-700 transition-all font-medium"
                >
                  Save Changes
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Upload Modal */}
      {showBulkUpload && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-[24px] font-semibold text-gray-900">Bulk Upload Products</h2>
              <button onClick={() => setShowBulkUpload(false)} className="p-2 hover:bg-gray-100 rounded-lg">
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            <div className="space-y-6">
              <div className="bg-blue-50 border border-blue-200 rounded-xl p-4">
                <h3 className="text-[15px] font-semibold text-gray-900 mb-2">CSV File Requirements</h3>
                <p className="text-[13px] text-gray-600 mb-3">
                  Your CSV file must include the following headers:
                </p>
                <div className="bg-white rounded-lg p-3 font-mono text-[12px] text-gray-800 mb-3">
                  name, sku, price, listPrice, category, description
                </div>
                <button
                  onClick={downloadCSVTemplate}
                  className="text-[13px] text-blue-600 hover:text-blue-700 font-semibold flex items-center gap-2"
                >
                  <Download className="w-4 h-4" />
                  Download Template CSV
                </button>
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv"
                  onChange={(e) => setUploadFile(e.target.files?.[0] || null)}
                  className="hidden"
                />
                <button
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full p-8 border-2 border-dashed border-gray-300 rounded-xl hover:border-gray-400 transition-all"
                >
                  <Database className="w-12 h-12 text-gray-400 mx-auto mb-3" />
                  <p className="text-[15px] font-semibold text-gray-900 mb-1">
                    {uploadFile ? uploadFile.name : 'Click to select CSV file'}
                  </p>
                  <p className="text-[13px] text-gray-600">
                    CSV files only
                  </p>
                </button>
              </div>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowBulkUpload(false)}
                  className="flex-1 px-6 py-3 border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-all font-medium"
                >
                  Cancel
                </button>
                <button
                  onClick={handleBulkUpload}
                  disabled={!uploadFile}
                  className="flex-1 px-6 py-3 bg-gray-900 text-white rounded-xl hover:bg-gray-800 transition-all font-medium disabled:opacity-50"
                >
                  Upload Products
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// AI Instructions Tab - Enhanced with Editing and Free-form Input
export function AIInstructionsTab({ instructions }: { instructions: any }) {
  const [isEditing, setIsEditing] = useState(false);
  const [editedInstructions, setEditedInstructions] = useState({
    systemPrompt: instructions.systemPrompt || '',
    quoteGenerationInstructions: instructions.quoteGenerationInstructions || '',
    discountGuidelines: instructions.discountGuidelines || '',
  });
  const [customInstructions, setCustomInstructions] = useState<string[]>([]);
  const [newInstruction, setNewInstruction] = useState('');

  useEffect(() => {
    // Load custom instructions from localStorage
    const stored = localStorage.getItem('custom_ai_instructions');
    if (stored) {
      setCustomInstructions(JSON.parse(stored));
    }
  }, []);

  const handleSave = () => {
    // In production, this would save to the backend
    showAlert('Instructions saved! In production, this would update your AI configuration.');
    setIsEditing(false);
  };

  const handleAddCustomInstruction = () => {
    if (!newInstruction.trim()) return;

    const updated = [...customInstructions, newInstruction.trim()];
    setCustomInstructions(updated);
    localStorage.setItem('custom_ai_instructions', JSON.stringify(updated));
    setNewInstruction('');
  };

  const handleRemoveCustomInstruction = (index: number) => {
    const updated = customInstructions.filter((_, i) => i !== index);
    setCustomInstructions(updated);
    localStorage.setItem('custom_ai_instructions', JSON.stringify(updated));
  };

  return (
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-[24px] font-semibold text-gray-900">AI Instructions</h2>
            <p className="text-[15px] text-gray-600 mt-1">
              Configure how the AI assistant generates quotes and interacts with customers.
            </p>
          </div>
          <button
            onClick={() => isEditing ? handleSave() : setIsEditing(true)}
            className="px-6 py-3 bg-gray-900 text-white rounded-full font-semibold hover:bg-gray-800 transition-all flex items-center gap-2"
          >
            <Edit2 className="w-4 h-4" />
            {isEditing ? 'Save Changes' : 'Edit Instructions'}
          </button>
        </div>

        <div className="space-y-6 mt-6">
          {/* System Prompt */}
          <div>
            <h3 className="text-[17px] font-semibold text-gray-900 mb-3 flex items-center gap-2">
              System Prompt
              {isEditing && <span className="text-xs text-gray-500 font-normal">(Editable)</span>}
            </h3>
            {isEditing ? (
              <textarea
                value={editedInstructions.systemPrompt}
                onChange={(e) => setEditedInstructions({...editedInstructions, systemPrompt: e.target.value})}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900 min-h-[120px] font-mono text-sm"
                placeholder="Enter system-level instructions for the AI..."
              />
            ) : (
              <div className="bg-gray-50 rounded-xl border border-gray-200 p-4">
                <p className="text-[14px] text-gray-700 whitespace-pre-wrap">
                  {instructions.systemPrompt || 'No system prompt configured'}
                </p>
              </div>
            )}
          </div>

          {/* Quote Generation Instructions */}
          <div>
            <h3 className="text-[17px] font-semibold text-gray-900 mb-3 flex items-center gap-2">
              Quote Generation Instructions
              {isEditing && <span className="text-xs text-gray-500 font-normal">(Editable)</span>}
            </h3>
            {isEditing ? (
              <textarea
                value={editedInstructions.quoteGenerationInstructions}
                onChange={(e) => setEditedInstructions({...editedInstructions, quoteGenerationInstructions: e.target.value})}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900 min-h-[120px] font-mono text-sm"
                placeholder="Enter instructions for quote generation..."
              />
            ) : (
              <div className="bg-gray-50 rounded-xl border border-gray-200 p-4">
                <p className="text-[14px] text-gray-700 whitespace-pre-wrap">
                  {instructions.quoteGenerationInstructions || 'No quote generation instructions configured'}
                </p>
              </div>
            )}
          </div>

          {/* Discount Guidelines */}
          <div>
            <h3 className="text-[17px] font-semibold text-gray-900 mb-3 flex items-center gap-2">
              Discount Guidelines
              {isEditing && <span className="text-xs text-gray-500 font-normal">(Editable)</span>}
            </h3>
            {isEditing ? (
              <textarea
                value={editedInstructions.discountGuidelines}
                onChange={(e) => setEditedInstructions({...editedInstructions, discountGuidelines: e.target.value})}
                className="w-full px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900 min-h-[120px] font-mono text-sm"
                placeholder="Enter discount guidelines..."
              />
            ) : (
              <div className="bg-gray-50 rounded-xl border border-gray-200 p-4">
                <p className="text-[14px] text-gray-700 whitespace-pre-wrap">
                  {instructions.discountGuidelines || 'No discount guidelines configured'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Custom Free-form Instructions */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <h3 className="text-[20px] font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-purple-600" />
          Custom Instructions
        </h3>
        <p className="text-[14px] text-gray-600 mb-6">
          Add free-form instructions to guide AI behavior in specific scenarios. These instructions supplement the core system instructions above.
        </p>

        {/* Add Instruction Form */}
        <div className="flex gap-3 mb-6">
          <input
            type="text"
            value={newInstruction}
            onChange={(e) => setNewInstruction(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleAddCustomInstruction()}
            placeholder="e.g., Always include expedited shipping options for high-value customers..."
            className="flex-1 px-4 py-3 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-gray-900 text-sm"
          />
          <button
            onClick={handleAddCustomInstruction}
            disabled={!newInstruction.trim()}
            className="px-6 py-3 bg-purple-600 text-white rounded-full font-semibold hover:bg-purple-700 transition-all disabled:opacity-50 flex items-center gap-2"
          >
            <Plus className="w-4 h-4" />
            Add
          </button>
        </div>

        {/* Custom Instructions List */}
        <div className="space-y-3">
          {customInstructions.length === 0 ? (
            <div className="text-center py-8 bg-gray-50 rounded-xl border border-dashed border-gray-300">
              <Sparkles className="w-10 h-10 text-gray-400 mx-auto mb-2" />
              <p className="text-sm text-gray-600">No custom instructions yet. Add your first instruction above!</p>
            </div>
          ) : (
            customInstructions.map((instruction, index) => (
              <div key={index} className="flex items-start gap-3 p-4 bg-gradient-to-br from-purple-50 to-blue-50 border border-purple-200 rounded-xl group hover:border-purple-300 transition-all">
                <div className="flex-1">
                  <p className="text-[14px] text-gray-800">{instruction}</p>
                </div>
                <button
                  onClick={() => handleRemoveCustomInstruction(index)}
                  className="opacity-0 group-hover:opacity-100 transition-opacity p-2 hover:bg-red-100 rounded-lg"
                  title="Remove instruction"
                >
                  <Trash2 className="w-4 h-4 text-red-600" />
                </button>
              </div>
            ))
          )}
        </div>

        {customInstructions.length > 0 && (
          <div className="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-xl">
            <p className="text-[12px] text-blue-800">
              💡 <strong>Tip:</strong> Custom instructions are applied along with your core AI instructions. Be specific and clear to get the best results.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// Integrations Tab - Enterprise Level
function IntegrationsTab() {
  const SAP_PROVIDER_NAME = 'SAP S/4HANA';

  const defaultSapMapping = {
    name: 'ProductDescription',
    sku: 'Product',
    price: 'Price',
    listPrice: 'Price',
    category: 'ProductType',
    description: 'ProductDescription'
  };

  const defaultByDesignMapping = {
    name: 'Description',
    sku: 'ID',
    price: 'PriceAmount',
    listPrice: 'PriceAmount',
    category: 'ProductCategoryID',
    description: 'Description'
  };

  const normalizeBaseUrl = (url?: string) => {
    if (!url) return '';
    return url.trim().replace(/\/+$/, '');
  };

  const buildSapEffectiveUrl = (draft: any) => {
    if (draft?.url) return draft.url;
    const base = normalizeBaseUrl(draft?.sapBaseUrl);
    const servicePath = (draft?.sapServicePath || '').trim();
    const entitySet = (draft?.sapEntitySet || (draft?.sapProduct === 'business-bydesign' ? 'ProductCollection' : 'A_Product')).trim();
    if (!base || !servicePath) return '';
    const normalizedServicePath = servicePath.startsWith('/') ? servicePath : `/${servicePath}`;
    return `${base}${normalizedServicePath}/${entitySet}?$top=100&$format=json`;
  };

  const getEffectiveSamplePath = (draft: any) => {
    if (draft?.samplePath) return draft.samplePath;
    if (draft?.name === SAP_PROVIDER_NAME) {
      if (draft?.sapProduct === 'business-bydesign') {
        return 'd.results';
      }
      return draft?.sapOdataVersion === 'v4' ? 'value' : 'd.results';
    }
    return '';
  };

  const buildHeadersForDraft = (draft: any) => {
    let headersObj: Record<string, string> = {};
    if (draft?.headers) {
      headersObj = JSON.parse(draft.headers);
    }

    if (draft?.name === SAP_PROVIDER_NAME) {
      headersObj = {
        Accept: 'application/json',
        ...headersObj,
      };

      if (draft?.sapClient) {
        headersObj['sap-client'] = String(draft.sapClient).trim();
      }

      if (draft?.sapProduct === 'business-bydesign') {
        headersObj['DataServiceVersion'] = '2.0';
      }

      if (draft?.sapAuthType === 'basic' && draft?.sapUsername && draft?.sapPassword) {
        headersObj['Authorization'] = `Basic ${btoa(`${draft.sapUsername}:${draft.sapPassword}`)}`;
      }
    }

    return headersObj;
  };

  const validateDraft = (draft: any) => {
    const dbProvider = getDbProviderFromDraft(draft);
    if (!draft?.name) return 'Name is required.';
    if (dbProvider === 'mysql') {
      if (!draft.mysqlHost || !draft.mysqlUser || !draft.mysqlDatabase) return 'MySQL requires host, user and database.';
      return null;
    }
    if (dbProvider === 'postgresql') {
      if (!draft.pgHost || !draft.pgUser || !draft.pgDatabase) return 'PostgreSQL requires host, user and database.';
      return null;
    }
    if (dbProvider === 'mongodb') {
      if (!draft.mongoHost || !draft.mongoDatabase) return 'MongoDB requires host and database.';
      return null;
    }
    const effectiveUrl = buildSapEffectiveUrl(draft);
    if (!effectiveUrl) {
      return draft?.name === SAP_PROVIDER_NAME
        ? 'SAP requires Base URL and OData Service Path (or API URL).'
        : 'API URL is required.';
    }
    if (draft?.name === SAP_PROVIDER_NAME) {
      if (draft?.sapProduct === 'business-bydesign') {
        if (!draft?.sapTenant) {
          return 'SAP Business ByDesign requires tenant/host value.';
        }
      } else if (!draft?.sapClient || String(draft.sapClient).length !== 3) {
        return 'SAP Client must be a 3-digit value (e.g., 100).';
      }
      if (draft?.sapAuthType === 'basic' && (!draft?.sapUsername || !draft?.sapPassword)) {
        return 'SAP Basic auth requires username and password.';
      }
      if (draft?.sapAuthType === 'oauth2_client_credentials' && (!draft?.sapTokenUrl || !draft?.sapOauthClientId || !draft?.sapOauthClientSecret)) {
        return 'SAP OAuth2 requires token URL, client ID, and client secret.';
      }
    }
    return null;
  };

  const [gmailStatus, setGmailStatus] = useState<'connected' | 'disconnected'>('disconnected');
  // State for expanded provider card
  const [expandedProvider, setExpandedProvider] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<'all' | 'ERP' | 'CRM' | 'DATABASE' | 'COMMUNICATION'>('all');
  const { configuration, updateConfiguration } = useApp();

  // Modal / config state for API integrations
  const [showConfigModal, setShowConfigModal] = useState(false);
  const [savedIntegrations, setSavedIntegrations] = useState<any[]>([]);
  const [editingIntegration, setEditingIntegration] = useState<any>(null);
  const [configDraft, setConfigDraft] = useState<any>({ name: '', url: '', authType: 'none', apiKey: '', headers: '', samplePath: '', entityType: 'product', selectedTable: '', selectedCollection: '', availableColumns: [], previewRows: [], mapping: { name: 'name', sku: 'sku', price: 'price', listPrice: 'listPrice', category: 'category', description: 'description' } });
  // Salesforce object selection state
  const [testResult, setTestResult] = useState<any>(null);
  const [syncing, setSyncing] = useState(false);
  const [loadingColumns, setLoadingColumns] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [savingIntegration, setSavingIntegration] = useState(false);

  const { currentUser } = useApp();
  useEffect(() => {
    checkIntegrations();
    fetchSavedIntegrations();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.email, currentUser?.id]);

  const fetchSavedIntegrations = async () => {
    try {
      const userIdentifier = currentUser?.email || currentUser?.id || localStorage.getItem('userEmail') || localStorage.getItem('userId') || undefined;
      const res = await listIntegrationConnections(userIdentifier);
      if (res && res.ok && Array.isArray(res.data)) setSavedIntegrations(res.data);
    } catch (err) { console.error('Failed to load user connections', err); }
  };


  const inferMappingFromColumns = (columns: string[], entityType: EntityType) => {
    const normalized = columns.map((c) => ({ original: c, lower: c.toLowerCase() }));
    const findBest = (candidates: string[]) => {
      const exact = normalized.find((c) => candidates.includes(c.lower));
      if (exact) return exact.original;
      const partial = normalized.find((c) => candidates.some((candidate) => c.lower.includes(candidate)));
      return partial?.original || '';
    };

    if (entityType === 'product') {
      return {
        name: findBest(['name', 'product_name', 'description', 'title']),
        sku: findBest(['sku', 'product_code', 'code', 'item_code']),
        price: findBest(['price', 'unit_price', 'cost', 'amount']),
        listPrice: findBest(['listprice', 'list_price', 'price', 'unit_price']),
        category: findBest(['category', 'product_category', 'type']),
        description: findBest(['description', 'details', 'product_description']),
      };
    }

    return {
      name: findBest(['name', 'customer_name', 'client_name', 'full_name']),
      email: findBest(['email', 'mail']),
      phone: findBest(['phone', 'phone_number', 'mobile', 'cell']),
      address: findBest(['address', 'street', 'full_address']),
    };
  };

  const normalizeDbColumns = (response: any): string[] => {
    if (!response) return [];
    if (Array.isArray(response.columns)) {
      return response.columns.map((c: any) => (typeof c === 'string' ? c : c?.name || c?.column_name || '')).filter(Boolean);
    }
    if (Array.isArray(response.fields)) {
      return response.fields.map((c: any) => (typeof c === 'string' ? c : c?.name || c?.field || '')).filter(Boolean);
    }
    return [];
  };

  const normalizePreviewRows = (response: any): any[] => {
    if (!response) return [];
    if (Array.isArray(response.rows)) return response.rows;
    if (Array.isArray(response.data)) return response.data;
    if (Array.isArray(response.preview)) return response.preview;
    return [];
  };

  const getDbProviderFromDraft = (draft: any): DbProvider | null => {
    if (draft?.name === 'MySQL') return 'mysql';
    if (draft?.name === 'PostgreSQL') return 'postgresql';
    if (draft?.name === 'MongoDB') return 'mongodb';
    return null;
  };

  const buildDatabaseConnectionPayload = (draft: any) => {
    const provider = getDbProviderFromDraft(draft);
    if (provider === 'mysql') return { provider: 'mysql', host: draft.mysqlHost, port: draft.mysqlPort, user: draft.mysqlUser, password: draft.mysqlPassword, database: draft.mysqlDatabase };
    if (provider === 'postgresql') return { provider: 'postgresql', host: draft.pgHost, port: draft.pgPort, user: draft.pgUser, password: draft.pgPassword, database: draft.pgDatabase, ssl: !!draft.pgSSL };
    if (provider === 'mongodb') return { provider: 'mongodb', host: draft.mongoHost, port: draft.mongoPort, user: draft.mongoUser, password: draft.mongoPassword, database: draft.mongoDatabase };
    return null;
  };

  const resetDbState = () => {
    setTestResult(null);
    setConfigDraft((prev: any) => ({
      ...prev,
      selectedTable: '',
      selectedCollection: '',
      availableColumns: [],
      previewRows: [],
      mapping: inferMappingFromColumns([], (prev.entityType || 'product') as EntityType),
    }));
  };

  const handleEntityTypeChange = (entityType: EntityType) => {
    const columns = Array.isArray(configDraft.availableColumns) ? configDraft.availableColumns : [];
    const inferred = inferMappingFromColumns(columns, entityType);
    setConfigDraft((prev: any) => ({ ...prev, entityType, mapping: inferred }));
  };

  const handleListDbObjects = async () => {
    const provider = getDbProviderFromDraft(configDraft);
    if (!provider) return;
    const validationError = validateDraft(configDraft);
    if (validationError) {
      showAlert(validationError, 'warning');
      return;
    }
    setTestResult(null);
    try {
      let res: any;
      if (provider === 'mysql') {
        res = await integrationService.testMySQLConnection({ host: configDraft.mysqlHost, port: configDraft.mysqlPort, user: configDraft.mysqlUser, password: configDraft.mysqlPassword, database: configDraft.mysqlDatabase });
      } else if (provider === 'postgresql') {
        res = await integrationService.testPostgreSQLConnection({ host: configDraft.pgHost, port: configDraft.pgPort, user: configDraft.pgUser, password: configDraft.pgPassword, database: configDraft.pgDatabase, ssl: !!configDraft.pgSSL });
      } else {
        res = await integrationService.testMongoDBConnection({ host: configDraft.mongoHost, port: configDraft.mongoPort, user: configDraft.mongoUser, password: configDraft.mongoPassword, database: configDraft.mongoDatabase });
      }
      setTestResult(res);
      if (!res.ok) {
        showAlert('Connection failed: ' + (res.error || 'unknown'), 'error');
        return;
      }
      showAlert('Connection successful!', 'success');
    } catch (err: any) {
      const errorMsg = err?.message || String(err) || 'unknown';
      setTestResult({ ok: false, error: errorMsg });
      showAlert('Test error: ' + errorMsg, 'error');
    }
  };

  const handleLoadDbColumns = async () => {
    const provider = getDbProviderFromDraft(configDraft);
    if (!provider) return;
    const objectName = provider === 'mongodb' ? configDraft.selectedCollection : configDraft.selectedTable;
    if (!objectName) {
      showAlert('Please select a table or collection first.', 'warning');
      return;
    }
    setLoadingColumns(true);
    try {
      let res: any;
      if (provider === 'mysql') {
        res = await integrationService.getMySQLSchema({ host: configDraft.mysqlHost, port: configDraft.mysqlPort, user: configDraft.mysqlUser, password: configDraft.mysqlPassword, database: configDraft.mysqlDatabase, table: objectName });
      } else if (provider === 'postgresql') {
        res = await integrationService.getPostgreSQLSchema({ host: configDraft.pgHost, port: configDraft.pgPort, user: configDraft.pgUser, password: configDraft.pgPassword, database: configDraft.pgDatabase, ssl: !!configDraft.pgSSL, table: objectName });
      } else {
        res = await integrationService.getMongoDBSchema({ host: configDraft.mongoHost, port: configDraft.mongoPort, user: configDraft.mongoUser, password: configDraft.mongoPassword, database: configDraft.mongoDatabase, collection: objectName });
      }
      if (!res.ok) {
        showAlert('Could not load columns: ' + (res.error || 'unknown'), 'error');
        return;
      }
      const columns = normalizeDbColumns(res);
      const inferred = inferMappingFromColumns(columns, (configDraft.entityType || 'product') as EntityType);
      setConfigDraft((prev: any) => ({ ...prev, availableColumns: columns, mapping: inferred }));
      showAlert('Columns loaded successfully.', 'success');
    } catch (err: any) {
      showAlert('Error loading columns: ' + (err?.message || String(err)), 'error');
    } finally {
      setLoadingColumns(false);
    }
  };

  const handlePreviewDbData = async () => {
    const provider = getDbProviderFromDraft(configDraft);
    if (!provider) return;
    const objectName = provider === 'mongodb' ? configDraft.selectedCollection : configDraft.selectedTable;
    if (!objectName) {
      showAlert('Please select a table or collection first.', 'warning');
      return;
    }
    setPreviewLoading(true);
    try {
      let res: any;
      if (provider === 'mysql') {
        res = await integrationService.previewMySQLTable({ host: configDraft.mysqlHost, port: configDraft.mysqlPort, user: configDraft.mysqlUser, password: configDraft.mysqlPassword, database: configDraft.mysqlDatabase, table: objectName, limit: 10 });
      } else if (provider === 'postgresql') {
        res = await integrationService.previewPostgreSQLTable({ host: configDraft.pgHost, port: configDraft.pgPort, user: configDraft.pgUser, password: configDraft.pgPassword, database: configDraft.pgDatabase, ssl: !!configDraft.pgSSL, table: objectName, limit: 10 });
      } else {
        res = await integrationService.previewMongoCollection({ host: configDraft.mongoHost, port: configDraft.mongoPort, user: configDraft.mongoUser, password: configDraft.mongoPassword, database: configDraft.mongoDatabase, collection: objectName, limit: 10 });
      }
      if (!res.ok) {
        showAlert('Preview failed: ' + (res.error || 'unknown'), 'error');
        return;
      }
      const rows = normalizePreviewRows(res);
      setConfigDraft((prev: any) => ({ ...prev, previewRows: rows }));
      showAlert(`Preview loaded (${rows.length} row${rows.length !== 1 ? 's' : ''}).`, 'success');
    } catch (err: any) {
      showAlert('Preview error: ' + (err?.message || String(err)), 'error');
    } finally {
      setPreviewLoading(false);
    }
  };

 const handleSaveDbIntegration = async () => {
  try {
    setSavingIntegration(true);

    if (!configDraft.name) {
      showAlert("Integration name is required");
      return;
    }

    const dbProvider = getDbProviderFromDraft(configDraft);

    if (!dbProvider) {
      showAlert("Database type is required");
      return;
    }

    if (!configDraft.selectedTable && !configDraft.selectedCollection) {
      showAlert("Select a table or collection before saving");
      return;
    }

    let provider_id = editingIntegration?.id || configDraft.provider_id;

    if (!provider_id && configDraft.name) {
      const found = integrations.find((i) => i.name === configDraft.name);
      if (found) provider_id = found.id;
    }

    const uuidRegex =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

    if (!provider_id || !uuidRegex.test(provider_id)) {
      provider_id = null;
    }

    const payload = {
      ...configDraft,

      id: editingIntegration?.id || configDraft.id,

      name: configDraft.name,
      integrationType: "database",
      type: "database",

      dbType: dbProvider,
      provider: dbProvider,// mysql | postgres | mongodb

      host:
  dbProvider === "mysql"
    ? configDraft.mysqlHost
    : dbProvider === "postgresql"
    ? configDraft.pgHost
    : configDraft.mongoHost,

port:
  dbProvider === "mysql"
    ? configDraft.mysqlPort
    : dbProvider === "postgresql"
    ? configDraft.pgPort
    : configDraft.mongoPort,

database:
  dbProvider === "mysql"
    ? configDraft.mysqlDatabase
    : dbProvider === "postgresql"
    ? configDraft.pgDatabase
    : configDraft.mongoDatabase,

user:
  dbProvider === "mysql"
    ? configDraft.mysqlUser
    : dbProvider === "postgresql"
    ? configDraft.pgUser
    : configDraft.mongoUser,

password:
  dbProvider === "mysql"
    ? configDraft.mysqlPassword
    : dbProvider === "postgresql"
    ? configDraft.pgPassword
    : configDraft.mongoPassword,

ssl: dbProvider === "postgresql" ? !!configDraft.pgSSL : false,

      selectedTable: configDraft.selectedTable || null,
      selectedCollection: configDraft.selectedCollection || null,
      selectedSchema: configDraft.selectedSchema || null,

      tableName: configDraft.selectedTable || null,
      collectionName: configDraft.selectedCollection || null,

      columns: configDraft.columns || [],
      fields: configDraft.fields || [],
      mapping: configDraft.mapping || {},

      status: "connected",
      provider_id,
    };

    const res = await saveIntegration(payload, currentUser?.id);

    if (res.ok) {
      showAlert("Database integration saved");
      await fetchSavedIntegrations();
      setShowConfigModal(false);
    } else {
      showAlert("Save failed: " + (res.error || res.status));
    }
  } catch (err: any) {
    showAlert("Save error: " + (err.message || err));
  } finally {
    setSavingIntegration(false);
  }
};

  const handleRunDbSync = async () => {
    const provider = getDbProviderFromDraft(configDraft);
    if (!provider) return;
    const objectName = provider === 'mongodb' ? configDraft.selectedCollection : configDraft.selectedTable;
    if (!objectName) {
      showAlert('Please select a table or collection before syncing.', 'warning');
      return;
    }
    setSyncing(true);
    try {
      const payload = {
        type: 'database',
        provider,
        connection: buildDatabaseConnectionPayload(configDraft),
        entityType: configDraft.entityType,
        selectedTable: provider === 'mongodb' ? '' : configDraft.selectedTable,
        selectedCollection: provider === 'mongodb' ? configDraft.selectedCollection : '',
        mapping: configDraft.mapping,
      };
      const res = await syncIntegration(payload, currentUser?.email || currentUser?.id);
      if (!res.ok) {
        showAlert('Sync failed: ' + (res.error || res.status), 'error');
        return;
      }
      if (configDraft.entityType === 'product' && Array.isArray((res as any).products)) {
        const existing = configuration.productCatalog || [];
        const existingSKUs = new Set(existing.map((p: any) => (p.sku || '').toString().toLowerCase()));
        const toAdd = (res as any).products.filter((p: any) => p.sku && !existingSKUs.has(p.sku.toString().toLowerCase()));
        if (toAdd.length > 0) updateConfiguration({ productCatalog: [...existing, ...toAdd] });
        showAlert(`Sync complete. Imported ${(res as any).imported ?? toAdd.length ?? 0} product(s).`, 'success');
      } else {
        showAlert(`Sync complete. Imported ${(res as any).imported ?? 0} record(s).`, 'success');
      }
    } catch (err: any) {
      showAlert('Sync error: ' + (err?.message || String(err)), 'error');
    } finally {
      setSyncing(false);
    }
  };

  const checkIntegrations = async () => {
    const accounts = await gmailService.getConnectedAccounts();
    setGmailStatus(accounts.length > 0 ? 'connected' : 'disconnected');
  };

  const handleDeleteConnection = async (connection: any) => {
    const label = connection?.name || connection?.url || 'this connection';
    const result = await Swal.fire({
      title: 'Delete integration?',
      text: `Are you sure you want to delete ${label}?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Delete',
      cancelButtonText: 'Cancel',
    });
    if (!result.isConfirmed) return;

    try {
      const userIdentifier = currentUser?.email || currentUser?.id || localStorage.getItem('userEmail') || localStorage.getItem('userId') || undefined;
      const response = await deleteIntegrationConnection(connection.id, userIdentifier);
      if (!response.ok) {
        showAlert('Could not delete the integration: ' + (response.error || response.status), 'error');
        return;
      }

      await fetchSavedIntegrations();
      showAlert(`Integration deleted${response.deletedCount ? ` (${response.deletedCount})` : ''}.`);
    } catch (err: any) {
      showAlert('Error deleting integration: ' + (err?.message || String(err)), 'error');
    }
  };

  const handleGmailConnect = () => {
    showAlert('Gmail integration is configured via the Inbox page. Go to Inbox to connect your Gmail account.');
  };

const categories = [
  { id: 'all', name: 'All Integrations', icon: LinkIcon },
  { id: 'ERP', name: 'ERP Systems', icon: Package },
  { id: 'CRM', name: 'CRM Platforms', icon: Users },
  { id: 'DATABASE', name: 'Databases', icon: Database },
  { id: 'COMMUNICATION', name: 'Communication', icon: Mail },
] as const;


  // Mapeo de color e icono por nombre (igual al array hardcodeado)
  const integrationMeta = [
    { name: 'SAP S/4HANA', color: 'blue', icon: '🏢', order: 1 },
    { name: 'Oracle NetSuite', color: 'orange', icon: '☁️', order: 2 },
    { name: 'Microsoft Dynamics 365', color: 'blue', icon: '🪟', order: 3 },
    { name: 'Odoo', color: 'purple', icon: '🔄', order: 4 },
    { name: 'Salesforce', color: 'blue', icon: '⚡', order: 5 },
    { name: 'HubSpot', color: 'orange', icon: '🧲', order: 6 },
    { name: 'Zoho CRM', color: 'red', icon: '🎯', order: 7 },
    { name: 'PostgreSQL', color: 'blue', icon: '🐘', order: 8 },
    { name: 'MySQL', color: 'blue', icon: '🐬', order: 9 },
    { name: 'MongoDB', color: 'green', icon: '🍃', order: 10 },
    { name: 'Gmail', color: 'red', icon: '✉️', order: 11 },
    { name: 'Microsoft Outlook', color: 'blue', icon: '📧', order: 12 },
    { name: 'Slack', color: 'purple', icon: '💬', order: 13 },
    { name: 'Custom Integration', color: 'gray', icon: '🔧', order: 14 },
  ];

  // const { currentUser } = useApp();
  const [catalogIntegrations, setCatalogIntegrations] = useState<any[]>([]);
  useEffect(() => {
    (async () => {
      try {
        const userIdentifier = currentUser?.email || currentUser?.id || localStorage.getItem('userEmail') || localStorage.getItem('userId') || undefined;
        const res = await listIntegrations(userIdentifier);
        let mapped: any[] = [];
        if (res && res.ok && Array.isArray(res.data)) {
          mapped = res.data.map((i: any) => {
            const meta = integrationMeta.find(m => m.name === i.name);
            return {
              ...i,
              color: meta?.color || 'blue',
              icon: meta?.icon || '🔗',
              order: meta?.order || 99,
              status: i.name === 'Gmail' ? (gmailStatus === 'connected' ? 'connected' : 'available') : (i.status || 'available'),
            };
          });
        }
        // Always show SAP S/4HANA as a quick-connect option if not already present
        if (!mapped.some(i => i.name === 'SAP S/4HANA')) {
          mapped.unshift({
            id: 'sap-s4hana',
            name: 'SAP S/4HANA',
            color: 'blue',
            icon: '🏢',
            order: 1,
            status: 'available',
            description: 'Connect to your SAP S/4HANA system to sync products and pricing.',
            features: ['Product Sync', 'Price Sync', 'Secure API'],
            complexity: 'enterprise',
            type: 'ERP',
            quickConnect: true
          });
        }
        mapped.sort((a: any, b: any) => (a.order ?? 99) - (b.order ?? 99));
        setCatalogIntegrations(mapped);
      } catch (err: any) {
        setCatalogIntegrations([]);
        console.error('Failed to load integrations', (err && typeof err === 'object' && 'message' in err) ? err.message : String(err));
      }
    })();
  }, [gmailStatus, currentUser]);

  const integrations = catalogIntegrations;
  

  const filteredIntegrations = selectedCategory === 'all'
    ? integrations
    : integrations.filter(i => i.type === selectedCategory);

  const getComplexityBadge = (complexity: string) => {
    const styles = {
      simple: 'bg-green-100 text-green-700 border-green-200',
      standard: 'bg-blue-100 text-blue-700 border-blue-200',
      technical: 'bg-purple-100 text-purple-700 border-purple-200',
      enterprise: 'bg-orange-100 text-orange-700 border-orange-200'
    };
    return styles[complexity as keyof typeof styles] || styles.standard;
  };

  const getColorClasses = (color: string) => {
    const colorMap = {
      blue: { bg: 'from-blue-50 to-blue-100', border: 'border-blue-200', button: 'bg-blue-600 hover:bg-blue-700', icon: 'bg-blue-600' },
      purple: { bg: 'from-purple-50 to-purple-100', border: 'border-purple-200', button: 'bg-purple-600 hover:bg-purple-700', icon: 'bg-purple-600' },
      green: { bg: 'from-green-50 to-green-100', border: 'border-green-200', button: 'bg-green-600 hover:bg-green-700', icon: 'bg-green-600' },
      orange: { bg: 'from-orange-50 to-orange-100', border: 'border-orange-200', button: 'bg-orange-600 hover:bg-orange-700', icon: 'bg-orange-600' },
      red: { bg: 'from-red-50 to-red-100', border: 'border-red-200', button: 'bg-red-600 hover:bg-red-700', icon: 'bg-red-600' },
      gray: { bg: 'from-gray-50 to-gray-100', border: 'border-gray-200', button: 'bg-gray-800 hover:bg-gray-900', icon: 'bg-gray-800' }
    };
    return colorMap[color as keyof typeof colorMap] || colorMap.blue;
  };
  
  
  return (
    <div className="space-y-8 animate-fade-in">


      {/* Header */}
      <div className="bg-gradient-to-r from-blue-50 via-purple-50 to-pink-50 rounded-3xl border border-gray-200 p-8">
        <div className="flex items-start justify-between mb-6">
          <div>
            <h2 className="text-3xl font-semibold text-gray-900 mb-2">Enterprise Integrations</h2>
            <p className="text-base text-gray-600 max-w-2xl">
              Connect DocuScout Quotes with your existing business systems. Seamless integration with leading ERP, CRM, and database platforms.
            </p>
          </div>
            <div className="flex items-center gap-2 px-4 py-2 bg-white rounded-full border border-gray-200 shadow-sm">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-sm font-medium text-gray-700">{
                Array.from(new Set(savedIntegrations.filter(conn => conn.status === 'connected').map(conn => conn.provider_id))).length
              } Connected</span>
            </div>
        </div>

        {/* Category Filters */}
        <div className="flex flex-wrap gap-2">
          {categories.map((cat) => {
            const Icon = cat.icon;
            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm transition-all ${
                  selectedCategory === cat.id
                    ? 'bg-white text-gray-900 shadow-md border border-gray-200'
                    : 'text-gray-600 hover:bg-white/50 hover:text-gray-900'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{cat.name}</span>
                <span className="px-2 py-0.5 bg-gray-100 rounded-full text-xs font-semibold">
                  {cat.id === 'all' ? integrations.length : integrations.filter(i => i.type === cat.id).length}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Integration Cards Grid */}
      {filteredIntegrations.length === 0 ? (
        <div className="bg-gray-50 border border-gray-200 rounded-xl p-6 text-center text-gray-500">
          No integrations available.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredIntegrations.map((integration, idx) => {
            const colors = getColorClasses(integration.color);
            const providerConnections = savedIntegrations.filter(conn => conn.provider_id === integration.id);
            const isExpanded = expandedProvider === integration.id;
            return (
              <div
                key={integration.id}
                className={`group p-6 bg-gradient-to-br ${colors.bg} rounded-2xl border ${colors.border} hover:shadow-xl transition-all duration-300 hover:scale-[1.02] animate-slide-up`}
                style={{ animationDelay: `${idx * 0.05}s` }}
              >
                <div className="flex items-center gap-3">
                  <div className="text-4xl">{integration.icon}</div>
                  <div>
                    <h3 className="text-lg font-semibold text-gray-900">{integration.name}</h3>
                    <span className={`inline-block mt-1 px-2 py-0.5 text-xs font-medium rounded-full border ${getComplexityBadge(integration.complexity)}`}>
                      {integration.complexity}
                    </span>
                  </div>
                </div>
                {integration.status === 'connected' && (
                  <CheckCircle className="w-6 h-6 text-green-600 flex-shrink-0" />
                )}
                <p className="text-sm text-gray-700 mb-4 line-clamp-2">
                  {integration.description}
                </p>
                {/* Features */}
                <div className="flex flex-wrap gap-1.5 mb-5">
                  {integration.features?.slice(0, 3).map((feature: any, i: number) => (
                    <span key={i} className="px-2 py-1 bg-white/60 rounded-lg text-xs font-medium text-gray-700">
                      {feature}
                    </span>
                  ))}
                  {integration.features?.length > 3 && (
                    <span className="px-2 py-1 bg-white/60 rounded-lg text-xs font-medium text-gray-500">
                      +{integration.features.length - 3} more
                    </span>
                  )}
                </div>
                {/* Toggle to show saved connections */}
                {providerConnections.length > 0 && (
                  <button
                    className="mb-3 px-3 py-1 bg-gray-100 text-gray-800 rounded-full text-xs font-semibold hover:bg-gray-200 transition"
                    onClick={() => setExpandedProvider(isExpanded ? null : integration.id)}
                  >
                    {isExpanded ? 'Hide Connections' : `View Connections (${providerConnections.length})`}
                  </button>
                )}
                {/* Saved connections list (only when expanded) */}
                {isExpanded && providerConnections.length > 0 && (
                  <div className="space-y-2 mb-3">
                    {providerConnections.map(conn => (
                      <div key={conn.id} className="flex items-center justify-between bg-white border rounded-lg p-3 shadow-sm">
                        <div>
                          <div className="font-semibold">{conn.name || conn.url}</div>
                          <div className="text-xs text-gray-500">{conn.url}</div>
                        </div>
                        <div className="flex gap-2">
                          <button
  onClick={() => {
    const settings =
      typeof conn.settings === "string"
        ? JSON.parse(conn.settings)
        : conn.settings || {};

    const dbType = settings.dbType || settings.provider;

    let draft: any = {
      ...conn,
      ...settings,

      id: conn.id,
      provider_id: conn.provider_id,

      headers:
        settings.headers && typeof settings.headers === "object"
          ? JSON.stringify(settings.headers)
          : settings.headers || "",

      selectedTable: settings.selectedTable || settings.tableName || "",
      selectedCollection: settings.selectedCollection || settings.collectionName || "",
      selectedSchema: settings.selectedSchema || "",

      availableColumns: settings.columns || settings.fields || settings.availableColumns || [],
      previewRows: [],

      mapping: settings.mapping || {
        name: "",
        sku: "",
        price: "",
        listPrice: "",
        category: "",
        description: "",
      },
    };

    if (dbType === "postgresql") {
      draft = {
        ...draft,
        name: "PostgreSQL",
        dbType: "postgresql",
        pgHost: settings.host || "",
        pgPort: settings.port || "5432",
        pgUser: settings.user || "",
        pgPassword: settings.password || "",
        pgDatabase: settings.database || "",
        pgSSL: settings.ssl || false,
      };
    }

    if (dbType === "mysql") {
      draft = {
        ...draft,
        name: "MySQL",
        dbType: "mysql",
        mysqlHost: settings.host || "",
        mysqlPort: settings.port || "3306",
        mysqlUser: settings.user || "",
        mysqlPassword: settings.password || "",
        mysqlDatabase: settings.database || "",
      };
    }

    if (dbType === "mongodb") {
      draft = {
        ...draft,
        name: "MongoDB",
        dbType: "mongodb",
        mongoHost: settings.host || "",
        mongoPort: settings.port || "27017",
        mongoUser: settings.user || "",
        mongoPassword: settings.password || "",
        mongoDatabase: settings.database || "",
      };
    }

    setEditingIntegration(conn);
    setConfigDraft(draft);
    setTestResult(null);
    setShowConfigModal(true);
  }}
  className="px-2 py-1 border rounded text-xs"
>
  Edit
</button>
                          <button
                            onClick={() => handleDeleteConnection(conn)}
                            className="px-2 py-1 bg-red-600 text-white rounded text-xs hover:bg-red-700"
                          >
                            Delete
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {/* Action Button */}
                <button
                  onClick={() => {
                    if (integration.id === 'gmail') {
                      handleGmailConnect();
                    } else if (integration.name === 'SAP S/4HANA' || integration.id === 'sap-s4hana') {
                      setEditingIntegration(integration);
                      setConfigDraft({
                        name: 'SAP S/4HANA',
                        sapProduct: 's4hana',
                        url: '',
                        authType: 'none',
                        apiKey: '',
                        headers: '{"Accept":"application/json"}',
                        samplePath: 'd.results',
                        mapping: defaultSapMapping,
                        sapOdataVersion: 'v2',
                        sapEntitySet: 'A_Product',
                        sapEnvironment: 'DEV',
                        sapAuthType: 'basic',
                        sapClient: '',
                        sapTenant: '',
                        sapUsername: '',
                        sapPassword: '',
                        sapBaseUrl: '',
                        sapServicePath: '/sap/opu/odata/sap/API_PRODUCT_SRV'
                      });
                      setTestResult(null);
                      setShowConfigModal(true);
                    } else if (integration.name === 'Salesforce') {
                      setEditingIntegration(integration);
                      setConfigDraft({
                        name: 'Salesforce',
                        url: '',
                        salesforceClientId: '',
                        salesforceClientSecret: '',
                        salesforceInstanceUrl: '',
                        mapping: {
                          name: '',
                          sku: '',
                          price: '',
                          listPrice: '',
                          category: '',
                          description: ''
                        }
                      });
                      setTestResult(null);
                      setShowConfigModal(true);
                    } else if (integration.name === 'Custom Integration' || integration.id === '14') {
                      setEditingIntegration(integration);
                      setConfigDraft({ name: integration.name || '', url: '', authType: 'none', apiKey: '', headers: '', samplePath: '' });
                      setTestResult(null);
                      setShowConfigModal(true);
                    }
                    else if (integration.name === 'PostgreSQL') {
                      setEditingIntegration(integration);
                      setConfigDraft({
                        name: 'PostgreSQL',
                        entityType: 'product',
                        selectedTable: '',
                        selectedCollection: '',
                        availableColumns: [],
                        previewRows: [],
                        pgHost: '',
                        pgPort: 5432,
                        pgUser: '',
                        pgPassword: '',
                        pgDatabase: '',
                        pgSSL: false,
                        mapping: {
                          name: '',
                          sku: '',
                          price: '',
                          listPrice: '',
                          category: '',
                          description: '',
                        },
                      });
                      setTestResult(null);
                      setShowConfigModal(true);
                    }
                    else if (integration.name === 'MySQL') {
                        setEditingIntegration(integration);
                        setConfigDraft({
                          name: 'MySQL',
                          entityType: 'product',
                          selectedTable: '',
                          selectedCollection: '',
                          availableColumns: [],
                          previewRows: [],
                          mysqlHost: '',
                          mysqlPort: 3306,
                          mysqlUser: '',
                          mysqlPassword: '',
                          mysqlDatabase: '',
                          mapping: {
                            name: '',
                            sku: '',
                            price: '',
                            listPrice: '',
                            category: '',
                            description: '',
                          },
                        });
                        setTestResult(null);
                        setShowConfigModal(true);
                      }
                    else if (integration.name === 'MongoDB') {
                    setEditingIntegration(integration);
                    setConfigDraft({
                      name: 'MongoDB',
                      entityType: 'product',
                      selectedTable: '',
                      selectedCollection: '',
                      availableColumns: [],
                      previewRows: [],
                      mongoHost: '',
                      mongoPort: 27017,
                      mongoUser: '',
                      mongoPassword: '',
                      mongoDatabase: '',
                      mapping: {
                        name: '',
                        sku: '',
                        price: '',
                        listPrice: '',
                        category: '',
                        description: '',
                      },
                    });
                    setTestResult(null);
                    setShowConfigModal(true);
                  }
                  else if (integration.name === 'Oracle NetSuite') {
                  setEditingIntegration(integration);
                  setConfigDraft({
                    name: 'Oracle NetSuite',
                    netsuiteAccountId: '',
                    netsuiteConsumerKey: '',
                    netsuiteConsumerSecret: '',
                    netsuiteTokenId: '',
                    netsuiteTokenSecret: '',
                    mapping: {
                      name: '',
                      sku: '',
                      price: '',
                      listPrice: '',
                      category: '',
                      description: ''
                    }
                  });
                  setTestResult(null);
                  setShowConfigModal(true);
                }
                    else {
                      showAlert(`Configure ${integration.name} integration\n\nComing soon: Full setup wizard with authentication, field mapping, and sync configuration.`);
                    }
                  }}
                  disabled={integration.status === 'connected' && integration.id !== 'gmail'}
                  className={`w-full px-4 py-2.5 ${colors.button} text-white text-sm font-semibold rounded-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 group-hover:shadow-lg`}
                >
                  {integration.status === 'connected' ? (
                    <>
                      <CheckCircle className="w-4 h-4" />
                      <span>Connected</span>
                    </>
                  ) : (
                    <>
                      <LinkIcon className="w-4 h-4" />
                      <span>{integration.name === 'SAP S/4HANA' || integration.id === 'sap-s4hana' ? 'Quick Connect' : 'Configure'}</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Integration Configuration Modal */}
      {showConfigModal && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-8 max-h-[85vh] overflow-y-auto animate-fade-in">
            {/* Dynamic visual stepper based on integration type */}
            <div className="flex items-center justify-between mb-6">
              <div className="flex gap-4 items-center">
                {/* API genérica */}
                {!['MySQL','PostgreSQL','MongoDB','SAP S/4HANA','Salesforce','Oracle NetSuite'].includes(configDraft.name || '') && (
                  <>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.name ? 'bg-blue-400' : 'bg-blue-600'}`}>1</div>
                    <span className={`font-medium ${!configDraft.name ? 'text-blue-600' : 'text-gray-700'}`}>Basic Info</span>
                    <div className="w-8 h-0.5 bg-gray-200 mx-2" />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.url ? 'bg-gray-300' : 'bg-blue-600'}`}>2</div>
                    <span className={`font-medium ${!configDraft.url ? 'text-gray-400' : 'text-gray-700'}`}>API</span>
                    <div className="w-8 h-0.5 bg-gray-200 mx-2" />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.mapping?.name ? 'bg-gray-300' : 'bg-blue-600'}`}>3</div>
                    <span className={`font-medium ${!configDraft.mapping?.name ? 'text-gray-400' : 'text-gray-700'}`}>Mapping</span>
                  </>
                )}
                {/* Bases de datos */}
                {['MySQL','PostgreSQL','MongoDB'].includes(configDraft.name || '') && (
                  <>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.name ? 'bg-blue-400' : 'bg-blue-600'}`}>1</div>
                    <span className={`font-medium ${!configDraft.name ? 'text-blue-600' : 'text-gray-700'}`}>Basic Info</span>
                    <div className="w-8 h-0.5 bg-gray-200 mx-2" />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.mysqlHost && !configDraft.pgHost && !configDraft.mongoHost ? 'bg-gray-300' : 'bg-blue-600'}`}>2</div>
                    <span className={`font-medium ${!configDraft.mysqlHost && !configDraft.pgHost && !configDraft.mongoHost ? 'text-gray-400' : 'text-gray-700'}`}>DB Connection</span>
                    <div className="w-8 h-0.5 bg-gray-200 mx-2" />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!testResult?.tables && !testResult?.collections ? 'bg-gray-300' : 'bg-blue-600'}`}>3</div>
                    <span className={`font-medium ${!testResult?.tables && !testResult?.collections ? 'text-gray-400' : 'text-gray-700'}`}>Tables/Collections</span>
                  </>
                )}
                {/* SAP S/4HANA */}
                {['SAP S/4HANA','Oracle NetSuite'].includes(configDraft.name || '') && (
                  <>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.name ? 'bg-blue-400' : 'bg-blue-600'}`}>1</div>
                    <span className={`font-medium ${!configDraft.name ? 'text-blue-600' : 'text-gray-700'}`}>Basic Info</span>
                    <div className="w-8 h-0.5 bg-gray-200 mx-2" />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.sapBaseUrl ? 'bg-gray-300' : 'bg-blue-600'}`}>2</div>
                    <span className={`font-medium ${!configDraft.sapBaseUrl ? 'text-gray-400' : 'text-gray-700'}`}>Credentials</span>
                    <div className="w-8 h-0.5 bg-gray-200 mx-2" />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!testResult?.ok ? 'bg-gray-300' : 'bg-blue-600'}`}>3</div>
                    <span className={`font-medium ${!testResult?.ok ? 'text-gray-400' : 'text-gray-700'}`}>Test</span>
                  </>
                )}
                {/* Salesforce */}
                {configDraft.name === 'Salesforce' && (
                  <>
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.name ? 'bg-blue-400' : 'bg-blue-600'}`}>1</div>
                    <span className={`font-medium ${!configDraft.name ? 'text-blue-600' : 'text-gray-700'}`}>Basic Info</span>
                    <div className="w-8 h-0.5 bg-gray-200 mx-2" />
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-white ${!configDraft.salesforceInstanceUrl ? 'bg-gray-300' : 'bg-blue-600'}`}>2</div>
                    <span className={`font-medium ${!configDraft.salesforceInstanceUrl ? 'text-gray-400' : 'text-gray-700'}`}>Credentials</span>
                  </>
                )}
              </div>
              <button onClick={() => setShowConfigModal(false)} className="p-2 hover:bg-gray-100 rounded-lg">
                <X className="w-5 h-5 text-gray-600" />
              </button>
            </div>

            <div className="space-y-4">
              {/* MySQL Modal Fields */}
              {configDraft.name === 'MySQL' && (
  <div className="space-y-4">
    <div className="grid grid-cols-2 gap-4">
      <div className="col-span-2">
        <label className="text-sm font-medium text-gray-700 mb-1 block">Name</label>
        <input
          value={configDraft.name}
          onChange={(e) => setConfigDraft({ ...configDraft, name: e.target.value })}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Host</label>
        <input
          value={configDraft.mysqlHost || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mysqlHost: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
          placeholder="localhost"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Port</label>
        <input
          type="number"
          value={configDraft.mysqlPort || 3306}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mysqlPort: Number(e.target.value) });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">User</label>
        <input
          value={configDraft.mysqlUser || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mysqlUser: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Password</label>
        <input
          type="password"
          value={configDraft.mysqlPassword || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mysqlPassword: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div className="col-span-2">
        <label className="text-sm font-medium text-gray-700 mb-1 block">Database</label>
        <input
          value={configDraft.mysqlDatabase || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mysqlDatabase: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>
    </div>

    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        onClick={handleListDbObjects}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg"
      >
        List Tables
      </button>

      <button
        type="button"
        onClick={handleLoadDbColumns}
        disabled={loadingColumns || !configDraft.selectedTable}
        className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50"
      >
        {loadingColumns ? 'Loading...' : 'Load Columns'}
      </button>

      <button
        type="button"
        onClick={handlePreviewDbData}
        disabled={previewLoading || !configDraft.selectedTable}
        className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50"
      >
        {previewLoading ? 'Loading Preview...' : 'Preview'}
      </button>
    </div>

    {testResult?.tables?.length > 0 && (
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Select Table</label>
        <select
          value={configDraft.selectedTable || ''}
          onChange={(e) =>
            setConfigDraft({
              ...configDraft,
              selectedTable: e.target.value,
              availableColumns: [],
              previewRows: [],
            })
          }
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        >
          <option value="">Select table</option>
          {testResult.tables.map((table: string) => (
            <option key={table} value={table}>
              {table}
            </option>
          ))}
        </select>
      </div>
    )}
  </div>
)}
              {/* Nombre (solo si no es MySQL) */}
              {configDraft.name !== 'MySQL' && (
                <div className="relative">
                  <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                    Name
                    <span className="ml-1 text-xs text-gray-400" title="Name to identify the integration">?</span>
                  </label>
                  <input value={configDraft.name} onChange={(e) => setConfigDraft({...configDraft, name: e.target.value})} className={`w-full px-3 py-2 text-gray-700 border ${!configDraft.name ? 'border-red-300' : 'border-gray-200'} rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200`} />
                  {!configDraft.name && <span className="absolute right-2 top-9 text-xs text-red-500">Required</span>}
                </div>
              )}
              {configDraft.name === 'Oracle NetSuite' && (
  <>
    <div className="grid grid-cols-2 gap-4">
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">Account ID<span className="ml-1 text-xs text-gray-400" title="NetSuite Account ID">?</span></label>
        <input value={configDraft.netsuiteAccountId || ''} onChange={e => setConfigDraft({ ...configDraft, netsuiteAccountId: e.target.value })} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg" placeholder="1234567" autoComplete="off" />
      </div>
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">Consumer Key<span className="ml-1 text-xs text-gray-400" title="NetSuite Consumer Key">?</span></label>
        <input value={configDraft.netsuiteConsumerKey || ''} onChange={e => setConfigDraft({ ...configDraft, netsuiteConsumerKey: e.target.value })} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg" placeholder="Consumer Key" autoComplete="off" />
      </div>
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">Consumer Secret<span className="ml-1 text-xs text-gray-400" title="NetSuite Consumer Secret">?</span></label>
        <input type="password" value={configDraft.netsuiteConsumerSecret || ''} onChange={e => setConfigDraft({ ...configDraft, netsuiteConsumerSecret: e.target.value })} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg" placeholder="••••••••" autoComplete="new-password" />
      </div>
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">Token ID<span className="ml-1 text-xs text-gray-400" title="NetSuite Token ID">?</span></label>
        <input value={configDraft.netsuiteTokenId || ''} onChange={e => setConfigDraft({ ...configDraft, netsuiteTokenId: e.target.value })} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg" placeholder="Token ID" autoComplete="off" />
      </div>
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">Token Secret<span className="ml-1 text-xs text-gray-400" title="NetSuite Token Secret">?</span></label>
        <input type="password" value={configDraft.netsuiteTokenSecret || ''} onChange={e => setConfigDraft({ ...configDraft, netsuiteTokenSecret: e.target.value })} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg" placeholder="••••••••" autoComplete="new-password" />
      </div>
      <div className="col-span-2 flex items-center gap-4 mt-2">
        <button type="button" className="px-4 py-2 bg-blue-600 text-white rounded-lg" onClick={async () => {
          setTestResult(null);
          try {
            // TODO: Call backend to test NetSuite connection
            showAlert('Test NetSuite connection (not implemented)');
            setTestResult({ ok: true });
          } catch (err) {
            let errorMsg = 'unknown';
            if (typeof err === 'string') errorMsg = err;
            else if (err && typeof err === 'object' && 'message' in err && typeof (err as any).message === 'string') errorMsg = (err as any).message;
            showAlert('Test error: ' + errorMsg);
            setTestResult({ ok: false, error: errorMsg });
          }
        }}>Test Connection</button>
      </div>
    </div>
    {/* Select entityType: products or clients - in English, just above mapping */}
    <div className="mb-4 mt-6">
      <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
        What do you want to import?
        <span className="ml-1 text-xs text-gray-400" title="Select whether to import products or clients">?</span>
      </label>
      <select
        value={configDraft.entityType || 'product'}
        onChange={e => setConfigDraft({ ...configDraft, entityType: e.target.value })}
        className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
      >
        <option value="product">Products</option>
        <option value="client">Clients</option>
      </select>
    </div>
  </>
)}

              {/* API URL (only for integrations other than Salesforce, PostgreSQL, MySQL, and MongoDB) */}
              {configDraft.name !== 'Salesforce' && configDraft.name !== 'Oracle NetSuite' && configDraft.name !== 'PostgreSQL' && configDraft.name !== 'MySQL' && configDraft.name !== 'MongoDB' && (
                <div className="relative">
                  <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                    API URL
                    <span className="ml-1 text-xs text-gray-400" title="Product endpoint URL">?</span>
                  </label>
                  <input value={configDraft.url} onChange={(e) => setConfigDraft({...configDraft, url: e.target.value})} className={`w-full px-3 py-2 text-gray-700 border ${!configDraft.url ? 'border-red-300' : 'border-gray-200'} rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-200`} placeholder="https://api.vendor.com/products" />
                  {!configDraft.url && <span className="absolute right-2 top-9 text-xs text-red-500">Required</span>}
                </div>
              )}
              {configDraft.name === 'MongoDB' && (
  <div className="space-y-4">
    <div className="grid grid-cols-2 gap-4">
      <div className="col-span-2">
        <label className="text-sm font-medium text-gray-700 mb-1 block">Name</label>
        <input
          value={configDraft.name}
          onChange={(e) => setConfigDraft({ ...configDraft, name: e.target.value })}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Host</label>
        <input
          value={configDraft.mongoHost || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mongoHost: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
          placeholder="localhost"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Port</label>
        <input
          type="number"
          value={configDraft.mongoPort || 27017}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mongoPort: Number(e.target.value) });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">User</label>
        <input
          value={configDraft.mongoUser || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mongoUser: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Password</label>
        <input
          type="password"
          value={configDraft.mongoPassword || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mongoPassword: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div className="col-span-2">
        <label className="text-sm font-medium text-gray-700 mb-1 block">Database</label>
        <input
          value={configDraft.mongoDatabase || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, mongoDatabase: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>
    </div>

    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        onClick={handleListDbObjects}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg"
      >
        List Collections
      </button>

      <button
        type="button"
        onClick={handleLoadDbColumns}
        disabled={loadingColumns || !configDraft.selectedCollection}
        className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50"
      >
        {loadingColumns ? 'Loading...' : 'Load Columns'}
      </button>

      <button
        type="button"
        onClick={handlePreviewDbData}
        disabled={previewLoading || !configDraft.selectedCollection}
        className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50"
      >
        {previewLoading ? 'Loading Preview...' : 'Preview'}
      </button>
    </div>

    {testResult?.collections?.length > 0 && (
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Select Collection</label>
        <select
          value={configDraft.selectedCollection || ''}
          onChange={(e) =>
            setConfigDraft({
              ...configDraft,
              selectedCollection: e.target.value,
              availableColumns: [],
              previewRows: [],
            })
          }
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        >
          <option value="">Select collection</option>
          {testResult.collections.map((collection: string) => (
            <option key={collection} value={collection}>
              {collection}
            </option>
          ))}
        </select>
      </div>
    )}
  </div>
)}

              {configDraft.name === 'PostgreSQL' && (
  <div className="space-y-4">
    <div className="grid grid-cols-2 gap-4">
      <div className="col-span-2">
        <label className="text-sm font-medium text-gray-700 mb-1 block">Name</label>
        <input
          value={configDraft.name}
          onChange={(e) => setConfigDraft({ ...configDraft, name: e.target.value })}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Host</label>
        <input
          value={configDraft.pgHost || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, pgHost: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
          placeholder="localhost"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Port</label>
        <input
          type="number"
          value={configDraft.pgPort || 5432}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, pgPort: Number(e.target.value) });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">User</label>
        <input
          value={configDraft.pgUser || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, pgUser: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Password</label>
        <input
          type="password"
          value={configDraft.pgPassword || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, pgPassword: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Database</label>
        <input
          value={configDraft.pgDatabase || ''}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, pgDatabase: e.target.value });
            resetDbState();
          }}
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        />
      </div>

      <div className="flex items-center gap-2 mt-7">
        <input
          id="pgSSL"
          type="checkbox"
          checked={!!configDraft.pgSSL}
          onChange={(e) => {
            setConfigDraft({ ...configDraft, pgSSL: e.target.checked });
            resetDbState();
          }}
        />
        <label htmlFor="pgSSL" className="text-sm text-gray-700">
          SSL
        </label>
      </div>
    </div>

    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        onClick={handleListDbObjects}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg"
      >
        List Tables
      </button>

      <button
        type="button"
        onClick={handleLoadDbColumns}
        disabled={loadingColumns || !configDraft.selectedTable}
        className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50"
      >
        {loadingColumns ? 'Loading...' : 'Load Columns'}
      </button>

      <button
        type="button"
        onClick={handlePreviewDbData}
        disabled={previewLoading || !configDraft.selectedTable}
        className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50"
      >
        {previewLoading ? 'Loading Preview...' : 'Preview'}
      </button>
    </div>

    {testResult?.tables?.length > 0 && (
      <div>
        <label className="text-sm font-medium text-gray-700 mb-1 block">Select Table</label>
        <select
          value={configDraft.selectedTable || ''}
          onChange={(e) =>
            setConfigDraft({
              ...configDraft,
              selectedTable: e.target.value,
              availableColumns: [],
              previewRows: [],
            })
          }
          className="w-full px-3 py-2 border border-gray-200 rounded-lg"
        >
          <option value="">Select table</option>
          {testResult.tables.map((table: string) => (
            <option key={table} value={table}>
              {table}
            </option>
          ))}
        </select>
      </div>
    )}
  </div>
)}

{['MySQL', 'PostgreSQL', 'MongoDB'].includes(configDraft.name || '') && (
  <>
    <div className="mb-4 mt-6">
      <label className="text-sm font-medium text-gray-700 mb-1 block">
        What do you want to import?
      </label>
      <select
        value={configDraft.entityType || 'product'}
        onChange={(e) => handleEntityTypeChange(e.target.value as EntityType)}
        className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
      >
        <option value="product">Products</option>
        <option value="client">Clients</option>
      </select>
    </div>

    {Array.isArray(configDraft.availableColumns) && configDraft.availableColumns.length > 0 && (
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
        <div className="font-semibold mb-2 text-gray-900">Field Mapping</div>
        <div className="grid grid-cols-2 gap-2">
          {(configDraft.entityType === 'client'
            ? ['name', 'email', 'phone', 'address']
            : ['name', 'sku', 'price', 'listPrice', 'category', 'description']
          ).map((field) => (
            <div key={field} className="flex flex-col">
              <label className="text-xs text-gray-600 mb-1">{field}</label>
              <select
                value={configDraft.mapping?.[field] || ''}
                onChange={(e) =>
                  setConfigDraft({
                    ...configDraft,
                    mapping: {
                      ...(configDraft.mapping || {}),
                      [field]: e.target.value,
                    },
                  })
                }
                className="px-3 py-2 border border-gray-200 rounded-lg text-gray-700 text-sm"
              >
                <option value="">-- Select source field --</option>
                {configDraft.availableColumns.map((col: string) => (
                  <option key={col} value={col}>
                    {col}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      </div>
    )}

    {Array.isArray(configDraft.previewRows) && configDraft.previewRows.length > 0 && (
      <div className="bg-gray-50 border border-gray-200 rounded-xl p-4 overflow-auto">
        <div className="font-semibold mb-2 text-gray-900">Preview</div>
        <table className="min-w-full text-sm border-collapse">
          <thead>
            <tr>
              {Object.keys(configDraft.previewRows[0]).map((key) => (
                <th key={key} className="text-left px-3 py-2 border border-gray-200 bg-white">
                  {key}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {configDraft.previewRows.slice(0, 10).map((row: any, idx: number) => (
              <tr key={idx}>
                {Object.keys(configDraft.previewRows[0]).map((key) => (
                  <td key={key} className="px-3 py-2 border border-gray-200 bg-white">
                    {String(row[key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    )}

    <div className="flex gap-3 pt-2 flex-wrap">
      <button
        onClick={handleRunDbSync}
        className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50"
        disabled={syncing || !(configDraft.selectedTable || configDraft.selectedCollection)}
      >
        {syncing ? 'Syncing...' : 'Sync Now'}
      </button>

      <button
        onClick={handleSaveDbIntegration}
        className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50"
        disabled={savingIntegration || !(configDraft.selectedTable || configDraft.selectedCollection)}
      >
        {savingIntegration ? 'Saving...' : 'Save Integration'}
      </button>

      <button
        onClick={() => {
          setShowConfigModal(false);
          setEditingIntegration(null);
          setTestResult(null);
        }}
        className="px-4 py-2 border border-gray-300 rounded-lg"
      >
        Close
      </button>
    </div>
  </>
)}

              {/* SAP Credentials (only show if SAP S/4HANA selected) */}
              {configDraft.name === 'SAP S/4HANA' && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      SAP Product
                      <span className="ml-1 text-xs text-gray-400" title="Choose SAP flavor to preload defaults">?</span>
                    </label>
                    <select
                      value={configDraft.sapProduct || 's4hana'}
                      onChange={(e) => {
                        const sapProduct = e.target.value;
                        if (sapProduct === 'business-bydesign') {
                          setConfigDraft({
                            ...configDraft,
                            sapProduct,
                            sapOdataVersion: 'v2',
                            samplePath: 'd.results',
                            sapEntitySet: 'ProductCollection',
                            sapServicePath: '/sap/byd/odata/cust/v1/khsalesprice',
                            mapping: defaultByDesignMapping,
                            sapClient: '',
                          });
                        } else {
                          setConfigDraft({
                            ...configDraft,
                            sapProduct,
                            sapOdataVersion: 'v2',
                            samplePath: 'd.results',
                            sapEntitySet: 'A_Product',
                            sapServicePath: '/sap/opu/odata/sap/API_PRODUCT_SRV',
                            mapping: defaultSapMapping,
                          });
                        }
                      }}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                    >
                      <option value="s4hana">SAP S/4HANA</option>
                      <option value="business-bydesign">SAP Business ByDesign</option>
                    </select>
                  </div>

                  {/* Environment (optional but recommended) */}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      Environment
                      <span className="ml-1 text-xs text-gray-400" title="DEV / QA / PRD (recommended)">?</span>
                    </label>
                    <select
                      value={configDraft.sapEnvironment || 'DEV'}
                      onChange={(e) => setConfigDraft({ ...configDraft, sapEnvironment: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                    >
                      <option value="DEV">DEV</option>
                      <option value="QA">QA</option>
                      <option value="PRD">PRD</option>
                    </select>
                  </div>

                  {/* Auth Type (required) */}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      Authentication Type
                      <span className="ml-1 text-xs text-gray-400" title="Basic (user/password) or OAuth2 (recommended)">?</span>
                    </label>
                    <select
                      value={configDraft.sapAuthType || 'basic'}
                      onChange={(e) => setConfigDraft({
                        ...configDraft,
                        sapAuthType: e.target.value,
                        authType: e.target.value === 'basic' ? 'none' : 'apiKey'
                      })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                    >
                      <option value="basic">Basic (Username/Password)</option>
                      <option value="oauth2_client_credentials">OAuth2 (Client Credentials)</option>
                    </select>
                  </div>

                  {/* SAP Client (required for S/4HANA) */}
                  {(configDraft.sapProduct || 's4hana') !== 'business-bydesign' && (
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      SAP Client (Mandante)
                      <span className="ml-1 text-xs text-gray-400" title="3-digit client number (e.g., 100)">?</span>
                    </label>
                    <input
                      value={configDraft.sapClient || ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, sapClient: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                      placeholder="e.g. 100"
                      inputMode="numeric"
                      maxLength={3}
                      pattern="[0-9]{3}"
                    />
                  </div>
                  )}

                  {(configDraft.sapProduct || 's4hana') === 'business-bydesign' && (
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      ByDesign Tenant
                      <span className="ml-1 text-xs text-gray-400" title="Tenant or host identifier for ByD">?</span>
                    </label>
                    <input
                      value={configDraft.sapTenant || ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, sapTenant: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                      placeholder="my123456"
                      autoComplete="off"
                    />
                  </div>
                  )}

                  {/* Base URL (required) */}
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      SAP Base URL
                      <span className="ml-1 text-xs text-gray-400" title="SAP host root URL">?</span>
                    </label>
                    <input
                      value={configDraft.sapBaseUrl || ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, sapBaseUrl: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                      placeholder="https://sap.company.com"
                      autoComplete="off"
                    />
                  </div>

                  {/* OData Service Path (required) */}
                  <div className="col-span-2">
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      OData Service Path
                      <span className="ml-1 text-xs text-gray-400" title="OData service name/path">?</span>
                    </label>
                    <input
                      value={configDraft.sapServicePath || ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, sapServicePath: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                      placeholder={
                        (configDraft.sapProduct || 's4hana') === 'business-bydesign'
                          ? '/sap/byd/odata/cust/v1/khsalesprice'
                          : '/sap/opu/odata/sap/API_SALES_ORDER_SRV'
                      }
                      autoComplete="off"
                    />
                    <p className="text-xs text-gray-400 mt-1">
                      Example: <span className="font-mono">{(configDraft.sapProduct || 's4hana') === 'business-bydesign' ? '/sap/byd/odata/cust/v1/khsalesprice' : '/sap/opu/odata/sap/API_MATERIAL_SRV'}</span>
                    </p>
                  </div>

                  {/* BASIC AUTH (required only if basic) */}
                  {(!configDraft.sapAuthType || configDraft.sapAuthType === 'basic') && (
                    <>
                      <div>
                        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                          SAP Username
                          <span className="ml-1 text-xs text-gray-400" title="Technical SAP user for OData">?</span>
                        </label>
                        <input
                          value={typeof configDraft.sapUsername === 'string' ? configDraft.sapUsername : ''}
                          onChange={(e) => setConfigDraft({ ...configDraft, sapUsername: e.target.value })}
                          className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                          placeholder="e.g. TECH_USER"
                          autoComplete="off"
                        />
                      </div>

                      <div>
                        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                          SAP Password
                          <span className="ml-1 text-xs text-gray-400" title="Do not store on the client; send to backend secrets">?</span>
                        </label>
                        <input
                          type="password"
                          value={typeof configDraft.sapPassword === 'string' ? configDraft.sapPassword : ''}
                          onChange={(e) => setConfigDraft({ ...configDraft, sapPassword: e.target.value })}
                          className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                          placeholder="••••••••"
                          autoComplete="new-password"
                        />
                      </div>
                    </>
                  )}

                  {/* OAUTH2 (required only if oauth2_client_credentials) */}
                  {configDraft.sapAuthType === 'oauth2_client_credentials' && (
                    <>
                      <div className="col-span-2">
                        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                          OAuth Token URL
                          <span className="ml-1 text-xs text-gray-400" title="Token endpoint from SAP BTP / IdP">?</span>
                        </label>
                        <input
                          value={configDraft.sapTokenUrl || ''}
                          onChange={(e) => setConfigDraft({ ...configDraft, sapTokenUrl: e.target.value })}
                          className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                          placeholder="https://auth.company.com/oauth/token"
                          autoComplete="off"
                        />
                      </div>

                      <div>
                        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                          OAuth Client ID
                          <span className="ml-1 text-xs text-gray-400" title="Client ID">?</span>
                        </label>
                        <input
                          value={configDraft.sapOauthClientId || ''}
                          onChange={(e) => setConfigDraft({ ...configDraft, sapOauthClientId: e.target.value })}
                          className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                          placeholder="Client ID"
                          autoComplete="off"
                        />
                      </div>

                      <div>
                        <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                          OAuth Client Secret
                          <span className="ml-1 text-xs text-gray-400" title="Client Secret (store in backend secrets)">?</span>
                        </label>
                        <input
                          type="password"
                          value={configDraft.sapOauthClientSecret || ''}
                          onChange={(e) => setConfigDraft({ ...configDraft, sapOauthClientSecret: e.target.value })}
                          className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                          placeholder="••••••••"
                          autoComplete="new-password"
                        />
                      </div>
                    </>
                  )}

                  {/* Optional tech options */}
                  <div className="col-span-2 flex items-center gap-4">
                    <label className="flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        checked={configDraft.sapVerifyTls ?? true}
                        onChange={(e) => setConfigDraft({ ...configDraft, sapVerifyTls: e.target.checked })}
                      />
                      Verify TLS (recommended)
                    </label>

                    <div className="ml-auto flex items-center gap-2">
                      <input
                        value={configDraft.sapTimeoutMs || 30000}
                        onChange={(e) => setConfigDraft({ ...configDraft, sapTimeoutMs: Number(e.target.value) })}
                        className="w-32 px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                        type="number"
                        min={5000}
                        step={1000}
                      />
                      <span className="text-sm text-gray-500">Timeout (ms)</span>

                      <button
                        type="button"
                        className="ml-3 px-3 py-2 rounded-lg border border-gray-200 text-gray-700 hover:bg-gray-50"
                        onClick={() => {
                          // TODO: call your backend: POST /api/integrations/sap/test
                          // send: { sapEnvironment, sapClient, sapBaseUrl, sapServicePath, sapAuthType, credentials... }
                        }}
                      >
                        Test Connection
                      </button>
                    </div>
                  </div>
                </div>
              )}
              {/* Salesforce Connection Fields */}
              {configDraft.name === 'Salesforce' && (
                <div className="grid grid-cols-2 gap-4">
                  <div className="col-span-2">
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      Salesforce Instance URL
                      <span className="ml-1 text-xs text-gray-400" title="e.g. https://yourcompany.salesforce.com">?</span>
                    </label>
                    <input
                      value={configDraft.salesforceInstanceUrl || ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, salesforceInstanceUrl: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                      placeholder="https://yourcompany.salesforce.com"
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      Client ID (Consumer Key)
                      <span className="ml-1 text-xs text-gray-400" title="Salesforce Connected App Client ID">?</span>
                    </label>
                    <input
                      value={configDraft.salesforceClientId || ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, salesforceClientId: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                      placeholder="Client ID"
                      autoComplete="off"
                    />
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      Client Secret (Consumer Secret)
                      <span className="ml-1 text-xs text-gray-400" title="Salesforce Connected App Client Secret">?</span>
                    </label>
                    <input
                      type="password"
                      value={configDraft.salesforceClientSecret || ''}
                      onChange={(e) => setConfigDraft({ ...configDraft, salesforceClientSecret: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                      placeholder="••••••••"
                      autoComplete="new-password"
                    />
                  </div>
                  <div className="col-span-2 flex items-center gap-4 mt-2">
                    <button
                      type="button"
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg"
                     onClick={async () => {
                        try {
                              console.log("Click SF OAuth start");

                              if (!configDraft.salesforceClientId || !configDraft.salesforceInstanceUrl || !configDraft.salesforceClientSecret) {
                                showAlert("Please complete Instance URL, Client ID, and Client Secret.");
                                return;
                              }

                              let instanceUrlInput = configDraft.salesforceInstanceUrl.trim();
                              if (!/^https?:\/\//i.test(instanceUrlInput)) instanceUrlInput = `https://${instanceUrlInput}`;
                              const parsedInstanceUrl = new URL(instanceUrlInput);
                              const oauthHost = parsedInstanceUrl.hostname
                                .replace(/\.lightning\.force\.com$/i, '.my.salesforce.com')
                                .replace(/\.my\.salesforce-setup\.com$/i, '.my.salesforce.com');
                              const instanceUrl = `${parsedInstanceUrl.protocol}//${oauthHost}`;

                              const clientId = configDraft.salesforceClientId.trim();
                              const clientSecret = configDraft.salesforceClientSecret.trim(); // ✅
                              const redirectUri = `${window.location.origin}/salesforce/callback`;
                              const state = crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(16).slice(2)}`;

                              const startedAt = Number(sessionStorage.getItem("sf_oauth_started_at") || "0");
                              const now = Date.now();

                              const inProgress = sessionStorage.getItem("sf_oauth_in_progress") === "1";
                              const oauthLockMs = 30 * 1000;
                              if (inProgress && now - startedAt < oauthLockMs) {
                                showAlert("Connection is already starting. Please try again in a few seconds.");
                                return;
                              }
                              if (inProgress && now - startedAt >= oauthLockMs) {
                                sessionStorage.removeItem("sf_oauth_in_progress");
                                sessionStorage.removeItem("sf_oauth_started_at");
                              }
                              sessionStorage.setItem("sf_oauth_in_progress", "1");
                              sessionStorage.setItem("sf_oauth_started_at", String(now));

                              if (!window.crypto?.subtle) {
                                throw new Error("WebCrypto (crypto.subtle) no está disponible en este navegador/contexto.");
                              }

                              console.log("Generating verifier/challenge...");
                              const codeVerifier = randomString();
                              const codeChallenge = await generateCodeChallenge(codeVerifier);

                              sessionStorage.setItem("sf_instanceUrl", instanceUrl);
                              sessionStorage.setItem("sf_clientId", clientId);
                              sessionStorage.setItem("sf_clientSecret", clientSecret); // ✅ GUARDA SECRET
                              sessionStorage.setItem("sf_redirectUri", redirectUri);
                              sessionStorage.setItem("sf_state", state);
                              sessionStorage.setItem("sf_codeVerifier", codeVerifier);
                              sessionStorage.setItem("sf_providerId", configDraft.provider_id || editingIntegration?.id || "");
                              sessionStorage.setItem("sf_providerName", configDraft.name || "Salesforce");

                              const authUrl =
                                `${instanceUrl}/services/oauth2/authorize` +
                                `?response_type=code` +
                                `&client_id=${encodeURIComponent(clientId)}` +
                                `&redirect_uri=${encodeURIComponent(redirectUri)}` +
                                `&state=${encodeURIComponent(state)}` +
                                `&code_challenge=${encodeURIComponent(codeChallenge)}` +
                                `&code_challenge_method=S256`;

                              console.log("Redirecting to:", authUrl);
                              window.location.assign(authUrl);
                            } catch (e: any) {
                              console.error("Salesforce OAuth start error:", e);
                              showAlert("Error starting Salesforce connection: " + (e?.message || String(e)));

                              sessionStorage.removeItem("sf_oauth_in_progress");
                              sessionStorage.removeItem("sf_oauth_started_at");
                            }

                      }}


                    >Connect Salesforce</button>

                  </div>
                </div>
              )}
              {/* PostgreSQL Modal Fields */}


              {/* Auth, API Key, and Headers only for integrations other than DB, SAP, and Salesforce */}
              {!['MySQL', 'PostgreSQL', 'MongoDB', 'SAP S/4HANA', 'Salesforce', 'Oracle NetSuite'].includes(configDraft.name || '') && (
                <>
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                        Auth Type
                        <span className="ml-1 text-xs text-gray-400" title="Authentication type">?</span>
                      </label>
                      <select value={configDraft.authType} onChange={(e) => setConfigDraft({...configDraft, authType: e.target.value})} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg">
                        <option value="none">None</option>
                        <option value="apiKey">API Key (Bearer)</option>
                      </select>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                        API Key
                        <span className="ml-1 text-xs text-gray-400" title="Authentication key if applicable">?</span>
                      </label>
                      <input value={configDraft.apiKey} onChange={(e) => setConfigDraft({...configDraft, apiKey: e.target.value})} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg" placeholder="Optional" />
                    </div>
                  </div>
                  <div>
                    <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                      Extra Headers (JSON)
                      <span className="ml-1 text-xs text-gray-400" title="Additional headers in JSON format">?</span>
                    </label>
                    <textarea
                      value={typeof configDraft.headers === 'string' ? configDraft.headers : JSON.stringify(configDraft.headers || {}, null, 2)}
                      onChange={(e) => setConfigDraft({ ...configDraft, headers: e.target.value })}
                      className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg min-h-[80px] font-mono text-sm"
                      placeholder='{"Accept":"application/json"}'
                    />
                  </div>
                </>
              )}

              {/* Sample path only for generic API */}
              {!['MySQL', 'PostgreSQL', 'MongoDB', 'SAP S/4HANA', 'Salesforce', 'Oracle NetSuite'].includes(configDraft.name || '') && (
                <div>
                  <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                    Sample path to items (opcional)
                    <span className="ml-1 text-xs text-gray-400" title="Path in the JSON to find products">?</span>
                  </label>
                  <input value={configDraft.samplePath} onChange={(e) => setConfigDraft({...configDraft, samplePath: e.target.value})} className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg" placeholder="e.g. products, data.items" />
                </div>
              )}

              {/* Field Mapping */}
              {/* EntityType dropdown for all integrations, above mapping */}
              {configDraft.name && configDraft.name !== 'Salesforce' && configDraft.name !== 'MongoDB'  && configDraft.name !== 'MySQL'  && configDraft.name !== 'PostgreSQL' && (
                <div className="mb-4 mt-6">
                  <label className="text-sm font-medium text-gray-700 mb-1 flex items-center gap-1">
                    What do you want to import?
                    <span className="ml-1 text-xs text-gray-400" title="Select whether to import products or clients">?</span>
                  </label>
                  <select
                    value={configDraft.entityType || 'product'}
                    onChange={e => setConfigDraft({ ...configDraft, entityType: e.target.value })}
                    className="w-full px-3 py-2 text-gray-700 border border-gray-200 rounded-lg"
                  >
                    <option value="product">Products</option>
                    <option value="client">Clients</option>
                  </select>
                </div>
              )}
              {/* Field Mapping for API integrations (text inputs) */}
              {!['MySQL','PostgreSQL','MongoDB','SAP S/4HANA','Salesforce','Oracle NetSuite'].includes(configDraft.name || '') && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1">Field Mapping <span className="text-xs text-gray-400" title="Map remote fields to local fields">?</span></h3>
                  <p className="text-xs text-gray-500 mb-2">Map remote fields (JSON path or key) to local product fields.</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(configDraft.entityType === 'client'
                      ? ['name','email','phone','address']
                      : ['name','sku','price','listPrice','category','description']
                    ).map((field) => (
                      <div key={field} className="flex flex-col relative">
                        <label className="text-xs text-gray-600 mb-1 flex items-center gap-1">{field}
                          <span className="text-gray-300" title={`Local field: ${field}`}>?</span>
                        </label>
                        <input value={configDraft.mapping?.[field] || ''} onChange={(e) => setConfigDraft({...configDraft, mapping: {...configDraft.mapping, [field]: e.target.value}})} className={`px-3 py-2 border ${!configDraft.mapping?.[field] && field !== 'description' ? 'border-yellow-300' : 'border-gray-200'} rounded-lg text-gray-600 text-sm`} placeholder={field} />
                        {!configDraft.mapping?.[field] && field !== 'description' && <span className="absolute right-2 top-9 text-xs text-yellow-500">Suggested</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Field Mapping for DB, SAP, Salesforce (selects) */}
              {['SAP S/4HANA','Oracle NetSuite'].includes(configDraft.name || '') && (
                <div>
                  <h3 className="text-sm font-medium text-gray-700 mb-2 flex items-center gap-1">Field Mapping <span className="text-xs text-gray-400" title="Map remote fields to local fields">?</span></h3>
                  <p className="text-xs text-gray-500 mb-2">Map columns/fields from the selected table/object/collection to your local product or client fields.</p>
                  {(() => {
                    let availableFields: string[] = [];
                    if (['MySQL','PostgreSQL','MongoDB'].includes(configDraft.name || '')) {
                      availableFields = Array.isArray(configDraft.availableColumns) ? configDraft.availableColumns : [];
                    } else if (configDraft.name === 'SAP S/4HANA' && testResult && testResult.fields) {
                      availableFields = testResult.fields;
                    }
                    if (!availableFields.length) {
                      availableFields = ['name','sku','price','listPrice','category','description','email','phone','address'];
                    }
                    const localFields = configDraft.entityType === 'client'
                      ? ['name','email','phone','address']
                      : ['name','sku','price','listPrice','category','description'];
                    return (
                      <div className="grid grid-cols-2 gap-2">
                        {localFields.map((field) => (
                          <div key={field} className="flex flex-col relative">
                            <label className="text-xs text-gray-600 mb-1 flex items-center gap-1">{field}</label>
                            <select
                              value={configDraft.mapping?.[field] || ''}
                              onChange={e => setConfigDraft({ ...configDraft, mapping: { ...configDraft.mapping, [field]: e.target.value } })}
                              className={`px-3 py-2 border ${!configDraft.mapping?.[field] && field !== 'description' ? 'border-yellow-300' : 'border-gray-200'} rounded-lg text-gray-600 text-sm`}
                            >
                              <option value="">-- Select remote field --</option>
                              {availableFields.map(f => (
                                <option key={f} value={f}>{f}</option>
                              ))}
                            </select>
                          </div>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              )}

              {/* Action buttons with visual feedback */}
              {configDraft.name !== 'Salesforce' && configDraft.name !== 'MongoDB' && configDraft.name !== 'MySQL' && configDraft.name !== 'PostgreSQL' && (
              <div className="flex gap-3 pt-2 flex-wrap">
                {['MySQL','PostgreSQL','MongoDB'].includes(configDraft.name || '') ? (
                  <>
                    <button onClick={handleLoadDbColumns} className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg disabled:opacity-50" disabled={loadingColumns || !(configDraft.selectedTable || configDraft.selectedCollection)}>
                      {loadingColumns ? 'Loading...' : 'Load Columns'}
                    </button>
                    <button onClick={handlePreviewDbData} className="px-4 py-2 border border-gray-300 rounded-lg disabled:opacity-50" disabled={previewLoading || !(configDraft.selectedTable || configDraft.selectedCollection)}>
                      {previewLoading ? 'Loading Preview...' : 'Preview'}
                    </button>
                    <button onClick={handleRunDbSync} className="px-4 py-2 bg-blue-600 text-white rounded-lg disabled:opacity-50" disabled={syncing || !(configDraft.selectedTable || configDraft.selectedCollection)}>
                      {syncing ? 'Syncing...' : 'Sync Now'}
                    </button>
                    <button onClick={handleSaveDbIntegration} className="px-4 py-2 bg-green-600 text-white rounded-lg disabled:opacity-50" disabled={savingIntegration || !(configDraft.selectedTable || configDraft.selectedCollection)}>
                      {savingIntegration ? 'Saving...' : 'Save Integration'}
                    </button>
                    <button onClick={() => { setShowConfigModal(false); }} className="ml-auto px-4 py-2 border border-gray-300 rounded-lg">Close</button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={async () => {
                        setTestResult(null);
                        try {
                          const validationError = validateDraft(configDraft);
                          if (validationError) {
                            showAlert(validationError);
                            return;
                          }
                          const payload = {
                            url: buildSapEffectiveUrl(configDraft),
                            authType: configDraft.authType,
                            apiKey: configDraft.apiKey,
                            headers: buildHeadersForDraft(configDraft),
                            samplePath: getEffectiveSamplePath(configDraft)
                          };
                          const res = await testIntegration(payload);
                          const sampleData = (res as any)?.sample || (res as any)?.data || [];
                          const mapped = sampleData.map((item: any) => {
                            const m = configDraft.mapping || {};
                            return {
                              name: accessPath(item, m.name) || item[m.name] || item.name || '',
                              sku: (accessPath(item, m.sku) || item[m.sku] || item.id || '').toString(),
                              price: parseFloat(accessPath(item, m.price) || item[m.price] || 0) || 0,
                              listPrice: parseFloat(accessPath(item, m.listPrice) || item[m.listPrice] || item.price || 0) || 0,
                              category: accessPath(item, m.category) || item[m.category] || item.category || 'Uncategorized',
                              description: accessPath(item, m.description) || item[m.description] || item.description || '',
                              raw: item,
                            };
                          });
                          setTestResult({...res, mappedSample: mapped});
                        } catch (err: any) {
                          setTestResult({ ok: false, error: err.message || 'invalid_headers_json' });
                        }
                      }}
                      className="px-4 py-2 text-gray-700 border border-gray-300 rounded-lg flex items-center gap-2"
                      disabled={!configDraft.name || !buildSapEffectiveUrl(configDraft)}
                    >
                      <span>Test Connection</span>
                    </button>

                    <button
                      onClick={async () => {
                        try {
                          setSyncing(true);
                          const validationError = validateDraft(configDraft);
                          if (validationError) {
                            showAlert(validationError);
                            return;
                          }
                          const payload = {
                            url: buildSapEffectiveUrl(configDraft),
                            authType: configDraft.authType,
                            apiKey: configDraft.apiKey,
                            headers: buildHeadersForDraft(configDraft),
                            samplePath: getEffectiveSamplePath(configDraft),
                            mapping: configDraft.mapping
                          };
                          const res = await syncIntegration(payload, currentUser?.id);
                          if (!res.ok) {
                            showAlert('Sync failed: ' + (res.error || res.status));
                          } else if ((res as any).products && Array.isArray((res as any).products)) {
                            const existing = configuration.productCatalog || [];
                            const existingSKUs = new Set(existing.map((p: any) => (p.sku || '').toString().toLowerCase()));
                            const toAdd = (res as any).products.filter((p: any) => p.sku && !existingSKUs.has(p.sku.toString().toLowerCase()));
                            const merged = [...existing, ...toAdd];
                            updateConfiguration({ productCatalog: merged });
                            showAlert(`Sync complete. Imported ${toAdd.length} new products.`);
                            setShowConfigModal(false);
                          } else {
                            showAlert('Sync completed but no products returned.');
                          }
                        } catch (err: any) {
                          showAlert('Sync error: ' + (err.message || err));
                        } finally { setSyncing(false); }
                      }}
                      className="px-4 py-2 bg-blue-600 text-white rounded-lg flex items-center gap-2"
                      disabled={syncing || !configDraft.name || !buildSapEffectiveUrl(configDraft)}
                    >
                      {syncing ? 'Syncing...' : 'Sync Now'}
                    </button>

                    <button
                      onClick={async () => {
                        try {
                          const validationError = validateDraft(configDraft);
                          if (validationError) {
                            showAlert(validationError);
                            return;
                          }
                          const payload = {
                            url: buildSapEffectiveUrl(configDraft),
                            authType: configDraft.authType,
                            apiKey: configDraft.apiKey,
                            headers: buildHeadersForDraft(configDraft),
                            samplePath: getEffectiveSamplePath(configDraft)
                          };
                          const res = await testIntegration(payload);
                          const sampleData = (res as any)?.sample || (res as any)?.data || [];
                          const mapped = sampleData.map((item: any) => {
                            const m = configDraft.mapping || {};
                            return {
                              name: accessPath(item, m.name) || item[m.name] || item.name || '',
                              sku: (accessPath(item, m.sku) || item[m.sku] || item.id || '').toString(),
                              price: parseFloat(accessPath(item, m.price) || item[m.price] || 0) || 0,
                              listPrice: parseFloat(accessPath(item, m.listPrice) || item[m.listPrice] || item.price || 0) || 0,
                              category: accessPath(item, m.category) || item[m.category] || item.category || 'Uncategorized',
                              description: accessPath(item, m.description) || item[m.description] || item.description || '',
                              raw: item,
                            };
                          });
                          const existing = configuration.productCatalog || [];
                          const existingSKUs = new Set(existing.map((p: any) => (p.sku || '').toString().toLowerCase()));
                          const newOnes = mapped.filter((p: any) => p.sku && !existingSKUs.has(p.sku.toLowerCase()));
                          setTestResult({...res, mappedSample: mapped, previewNewCount: newOnes.length, previewNew: newOnes});
                        } catch (err: any) {
                          showAlert('Preview error: ' + (err.message || err));
                        }
                      }}
                      className="px-4 py-2 border border-gray-300 rounded-lg"
                      disabled={!configDraft.name || !buildSapEffectiveUrl(configDraft)}
                    >Preview Merge</button>

                    <button
                      onClick={async () => {
                        try {
                          const validationError = validateDraft(configDraft);
                          if (validationError) {
                            showAlert(validationError);
                            return;
                          }
                          const headersObj = buildHeadersForDraft(configDraft);
                          let provider_id = editingIntegration?.id || configDraft.provider_id;
                          if (!provider_id && configDraft.name) {
                            const found = integrations.find(i => i.name === configDraft.name);
                            if (found) provider_id = found.id;
                          }
                          const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
                          if (!provider_id || !uuidRegex.test(provider_id)) {
                            showAlert('Integration id is not a valid UUID. provider_id will not be sent.', 'warning');
                            provider_id = null;
                          }
                          const payload = {
                            ...configDraft,
                            url: buildSapEffectiveUrl(configDraft),
                            samplePath: getEffectiveSamplePath(configDraft),
                            headers: headersObj,
                            provider_id
                          };
                          const res = await saveIntegration(payload, currentUser?.id);
                          if (res.ok) { showAlert('Integration saved'); await fetchSavedIntegrations(); setShowConfigModal(false); }
                          else showAlert('Save failed: ' + (res.error || res.status));
                        } catch (err: any) { showAlert('Save error: ' + (err.message || err)); }
                      }}
                      className="px-4 py-2 bg-green-600 text-white rounded-lg"
                      disabled={!configDraft.name || !buildSapEffectiveUrl(configDraft)}
                    >Save Integration</button>

                    <button onClick={() => { setShowConfigModal(false); }} className="ml-auto px-4 py-2 border border-gray-300 rounded-lg">Close</button>
                  </>
                )}
              </div>
              )}

              {/* Visual summary before saving */}
              {configDraft.name !== 'Salesforce' && (configDraft.name && buildSapEffectiveUrl(configDraft)) && (
                <div className="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-200 text-sm">
                  <div className="font-semibold mb-1 text-blue-900">Configuration summary:</div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div><span className="font-medium">Name:</span> {configDraft.name}</div>
                    <div><span className="font-medium">API URL:</span> {buildSapEffectiveUrl(configDraft) || 'N/A'}</div>
                    <div><span className="font-medium">Auth:</span> {configDraft.authType}</div>
                    <div><span className="font-medium">API Key:</span> {configDraft.apiKey ? '••••••••' : 'N/A'}</div>
                    <div><span className="font-medium">Headers:</span> {configDraft.headers ? <span style={{wordBreak: 'break-all'}}>{typeof configDraft.headers === 'string' ? configDraft.headers : JSON.stringify(configDraft.headers, null, 2)}</span> : 'N/A'}</div>
                    <div><span className="font-medium">Path:</span> {configDraft.samplePath || 'N/A'}</div>
                  </div>
                </div>
              )}

              {/* Feedback de testResult */}
              {configDraft.name !== 'Salesforce' && configDraft.name !== 'MongoDB' && configDraft.name !== 'MySQL' && configDraft.name !== 'PostgreSQL' && testResult && (
                <div className={`mt-4 p-3 rounded-lg border text-sm ${testResult.ok ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}>
                  <pre className="whitespace-pre-wrap text-gray-700 text-xs">{JSON.stringify(testResult, null, 2)}</pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Saved Integrations */}
      {/* {savedIntegrations.length > 0 && (
        <div className="bg-white rounded-2xl border border-gray-200 p-6">
          <h3 className="text-lg font-semibold text-gray-900 mb-3">Saved Integrations</h3>
          <div className="space-y-3">
            {savedIntegrations.map((si: any) => (
              <div key={si.id} className="flex items-center justify-between p-3 border rounded-lg">
                <div>
                  <div className="font-semibold">{si.name || si.url}</div>
                  <div className="text-sm text-gray-500">{si.url}</div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={() => {
                      setEditingIntegration(si);
                      setConfigDraft({
                        ...si,
                        headers: si.headers && typeof si.headers === 'object' ? JSON.stringify(si.headers) : (si.headers || ''),
                      });
                      setTestResult(null);
                      setShowConfigModal(true);
                    }}
                    className="px-3 py-1 border rounded text-sm"
                  >
                    Edit
                  </button>
                  <button
                    onClick={async () => {
                      try {
                        setSyncing(true);
                        const payload = { url: si.url, headers: si.headers || {}, authType: si.authType, apiKey: si.apiKey, samplePath: si.samplePath, mapping: si.mapping };
                        const r = await syncIntegration(payload, currentUser?.email);
                        if (!r.ok) {
                          showAlert('Sync failed: ' + (r.error || r.status));
                        } else {
                          // merge by SKU in frontend
                          const existing = configuration.productCatalog || [];
                          const existingSKUs = new Set(existing.map((p: any) => (p.sku || '').toString().toLowerCase()));
                          const toAdd = (r.products || []).filter((p: any) => p.sku && !existingSKUs.has(p.sku.toString().toLowerCase()));
                          if (toAdd.length > 0) updateConfiguration({ productCatalog: [...existing, ...toAdd] });
                          showAlert(`Sync complete. Imported ${toAdd.length} new products.`);
                        }
                      } catch (err: any) {
                        showAlert('Sync error: ' + (err.message || err));
                      } finally { setSyncing(false); }
                    }}
                    className="px-3 py-1 bg-blue-600 text-white rounded text-sm"
                  >
                    Run
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )} */}

      {/* Help Section */}
      <div className="bg-white rounded-2xl border border-gray-200 p-6">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 bg-blue-100 rounded-xl flex items-center justify-center flex-shrink-0">
            <HelpCircle className="w-6 h-6 text-blue-600" />
          </div>
          <div>
            <h3 className="text-lg font-semibold text-gray-900 mb-2">Need help with integrations?</h3>
            <p className="text-sm text-gray-600 mb-4">
              Our integration specialists can help you connect your systems, configure data mappings, and optimize your workflows.
            </p>
            <button className="px-4 py-2 bg-blue-600 text-white text-sm font-semibold rounded-xl hover:bg-blue-700 transition-all">
              Contact Integration Support
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
