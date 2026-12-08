/**
 * Enhanced Rules Engine Component
 *
 * Features:
 * - Merged overview and business rules interface
 * - Natural language rule creation
 * - Preprogrammed rule templates
 * - Real-time rule application preview
 * - Best practices for data storage and BI
 */

import { useState, useEffect, useMemo } from 'react';
import { useApp } from '../context/useApp';
import { createRule, getRules } from '../services/rulesApiService';
import {
  // Core / UI
  Plus,
  Repeat,
  Megaphone,
  Flag,
  Search,
  Edit2,
  Trash2,
  Settings as SettingsIcon,
  Check,
  X,
  Play,
  Sparkles,
  MessageSquare,
  Zap,
  Wand2,

  // Pricing & finance
  DollarSign,
  Percent,
  Calculator,
  Coins,
  Receipt,

  // Products & bundles
  Package,
  PackagePlus,
  Boxes,

  // Users & partners
  Users,
  Handshake,
  Network,

  // Shipping & logistics
  Truck,

  // Governance & control
  Shield,
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,

  // Time & subscription
  Calendar,
  CalendarClock,
  RefreshCcw,

  // Analytics & rules
  BarChart3,
  TrendingUp,
  Sliders,
  SlidersHorizontal,
  FileText,
  FileSignature,

  // Geography
  Globe,
  MapPin,

  // Relations & dependencies
  Link,
  Link2,

  // Services
  Wrench
} from 'lucide-react';

import type { BusinessRule, RuleTemplate } from '../services/rulesEngineService';
import {
  RULE_TEMPLATES,
  parseNaturalLanguageRule
} from '../services/rulesEngineService';
import VoiceInput from './VoiceInput';
import CustomerTiersModal from './CustomerTiersModal';
import { getCustomerTiers } from '../services/customerTiersApiService';


const CATEGORY_ICONS: Record<string, any> = {
  // Core pricing
  pricing: DollarSign,
  discount: Percent,
  markup: Calculator,
  floor_price: ShieldCheck,

  // Volume & quantity
  volume_tier: BarChart3,
  block_pricing: Boxes,
  quantity_dependency: Link2,

  // Quote / summary
  quote: FileText,
  summary_adjustment: Sliders,

  // Customer / account
  customer_specific: Users,
  contract_pricing: FileSignature,
  partner: Handshake,
  channel: Network,

  // Product relationships
  bundle: PackagePlus,
  dependency: Link,
  upsell: TrendingUp,
  cross_sell: Repeat,

  // Product configuration
  product_config: SlidersHorizontal,

  // Subscription & term
  subscription: RefreshCcw,
  term_discount: CalendarClock,

  // Geographic / market
  geographic: Globe,
  localization: MapPin,
  currency: Coins,

  // Promotions & campaigns
  promotion: Megaphone,
  seasonal: Calendar,
  campaign: Flag,

  // Governance & control
  approval: Shield,
  governance: ShieldAlert,
  compliance: CheckCircle2,

  // Logistics & extras
  shipping: Truck,
  tax: Receipt,
  inventory: Package,
  service: Wrench,

  // Events / triggers
  on_request_received: SettingsIcon,
  on_quote_draft_created: Edit2,
  on_line_item_add: Package,
  scheduled: Calendar,

  // Fallback
  default: SettingsIcon
};


const CATEGORY_COLORS: Record<string, string> = {
  pricing: 'blue',
  discount: 'green',
  approval: 'red',
  inventory: 'orange',
  shipping: 'indigo',
  tax: 'yellow',
  product_config: 'purple',
  customer_specific: 'pink',
  volume_tier: 'cyan',
  seasonal: 'amber',
  on_request_received: 'gray',
  on_quote_draft_created: 'blue',
  on_line_item_add: 'orange',
  scheduled: 'purple',
  default: 'gray'
};

export default function EnhancedRulesEngine() {
  const [rules, setRules] = useState<BusinessRule[]>([]);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [naturalLanguageInput, setNaturalLanguageInput] = useState('');
  const [isProcessingNL, setIsProcessingNL] = useState(false);
  const [selectedRule, setSelectedRule] = useState<BusinessRule | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const { currentUser } = useApp();
    const [showCustomerTiersModal, setShowCustomerTiersModal] = useState(false);
  const [pendingCustomerTierTemplate, setPendingCustomerTierTemplate] =
    useState<RuleTemplate | null>(null);
  const [showCustomerTierEditButton, setShowCustomerTierEditButton] =
    useState(false);
  // Debug: print currentUser and email
  console.log('currentUser:', currentUser);
  console.log('currentUser.email:', currentUser?.email);

  // Debug visual: mostrar cuántas reglas se cargaron
  // const renderDebugRules = () => {
  //   if (!rules || rules.length === 0) {
  //     return <div className="text-xs text-red-500 mb-2">No se cargaron reglas para este usuario.  {rules.length}</div>;
  //   }
  //   return <div className="text-xs text-green-600 mb-2">Reglas cargadas: {rules.length}</div>;
  // };

  useEffect(() => {
    loadRules();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser]);

  const loadRules = async () => {
    // if (!currentUser?.email) return;
    try {
      const res = await getRules(currentUser.email);
      console.log('Business rules response:', res);
      if (res && res.success && Array.isArray(res.data)) {
        console.log('Rules loaded from backend:', res.data);
        setRules(res.data);
      } else {
        setRules([]);
      }
    } catch (err) {
      setRules([]);
      console.error('Error loading rules from backend', err);
    }
  };

  const stats = useMemo(() => {
    return {
      total: rules.length,
      active: rules.filter(r => r.enabled).length,
      byCategory: rules.reduce((acc, rule) => {
        acc[rule.category] = (acc[rule.category] || 0) + 1;
        return acc;
      }, {} as Record<string, number>),
      totalApplications: rules.reduce((sum, r) => sum + r.timesApplied, 0)
    };
  }, [rules]);

  const filteredRules = useMemo(() => {
    const filtered = rules.filter(rule => {
      const matchesSearch = !searchQuery ||
        rule.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        rule.description.toLowerCase().includes(searchQuery.toLowerCase());

      const matchesCategory = !selectedCategory || rule.category === selectedCategory;

      // Mostrar todas las reglas, aunque tengan arrays vacíos en conditions/actions
      return matchesSearch && matchesCategory;
    });
    console.log('Rules to render:', filtered);
    return filtered;
  }, [rules, searchQuery, selectedCategory]);

  const handleCreateFromNaturalLanguage = async (forcedCategory?: string) => {
    if (!naturalLanguageInput.trim()) return;
    setIsProcessingNL(true);
    try {
      const parsedRule = await parseNaturalLanguageRule(naturalLanguageInput);
      const category = (forcedCategory || parsedRule.category || 'discount') as import('../services/rulesEngineService').RuleCategory;
      const newRule: Partial<BusinessRule> = {
        name: parsedRule.name || 'New Rule',
        description: parsedRule.description || naturalLanguageInput,
        category,
        conditions: parsedRule.conditions || [],
        actions: parsedRule.actions || [],
        enabled: true,
        priority: rules.length + 1,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        createdBy: currentUser?.email || 'current_user',
        lastModifiedBy: currentUser?.email || 'current_user',
        appliesToProducts: [],
        appliesToCustomers: [],
        naturalLanguageRule: naturalLanguageInput,
        timesApplied: 0
      };
      await createRule(newRule, currentUser?.email || '');
      loadRules();
      setNaturalLanguageInput('');
      setShowCreateModal(false);
    } catch (error) {
      console.error('Error parsing or saving rule:', error);
      alert('Could not parse or save rule. Please try a different format or use a template.');
    } finally {
      setIsProcessingNL(false);
    }
  };

    const isCustomerTierTemplate = (template: RuleTemplate) => {
    const customerTierTemplateIds = [
      'customer_tier_pricing',
      'customer_specific_pricing',
      'partner_pricing',
    ];

    const customerTierCategories = [
      'customer_specific',
      'customer',
      'contract_pricing',
      'partner',
    ];

    return (
      customerTierTemplateIds.includes(template.id) ||
      customerTierCategories.includes(template.category)
    );
  };

  const buildRuleFromTemplate = (template: RuleTemplate): BusinessRule => {
    return {
      id: `rule_${Date.now()}`,
      name: template.name,
      description: template.description,
      category: template.category,
      conditions: template.conditions as any[],
      actions: template.actions as any[],
      enabled: true,
      priority: rules.length + 1,
      version: 1,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      createdBy: currentUser?.email || 'current_user',
      lastModifiedBy: currentUser?.email || 'current_user',
      appliesToProducts: [],
      appliesToCustomers: [],
      timesApplied: 0,
    };
  };

  const openTemplateEditor = (
    template: RuleTemplate,
    options?: { showTierEditButton?: boolean }
  ) => {
    const newRule = buildRuleFromTemplate(template);

    setSelectedRule(newRule);
    setShowTemplates(false);
    setShowCustomerTierEditButton(Boolean(options?.showTierEditButton));
    setShowCreateModal(true);
  };

  const handleCreateFromTemplate = async (template: RuleTemplate) => {
    if (!isCustomerTierTemplate(template)) {
      openTemplateEditor(template);
      return;
    }

    try {
      const res = await getCustomerTiers();
      const tiers = res?.success && Array.isArray(res.data) ? res.data : [];
      const activeTiers = tiers.filter((tier: any) => tier.active !== false);

      if (activeTiers.length === 0) {
        setPendingCustomerTierTemplate(template);
        setShowTemplates(false);
        setShowCustomerTiersModal(true);
        return;
      }

      openTemplateEditor(template, { showTierEditButton: true });
    } catch (error) {
      console.error('Error checking customer tiers:', error);
      setPendingCustomerTierTemplate(template);
      setShowTemplates(false);
      setShowCustomerTiersModal(true);
    }
  };

  const handleDeleteRule = async (ruleId: string) => {
    if (!confirm('Are you sure you want to delete this rule?')) return;
    if (!currentUser?.email) return;
    await import('../services/rulesApiService').then(api => api.deleteRule(ruleId, currentUser.email));
    loadRules();
  };

  const handleToggleRule = async (rule: BusinessRule) => {
    if (!currentUser?.email) return;
    const updated = { ...rule, enabled: !rule.enabled };
    await import('../services/rulesApiService').then(api => api.updateRule(rule.id, updated, currentUser.email));
    loadRules();
  };

  const handlePreviewRule = (rule: BusinessRule) => {
    setSelectedRule(rule);
    setShowPreview(true);
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header Section with Stats */}
      <div className="backdrop-blur-xl bg-gradient-to-br from-gray-900/5 via-blue-500/5 to-purple-500/5 rounded-[28px] p-6 sm:p-8 border border-gray-200/50">
        <div className="mb-6">
          <h2 className="text-[24px] sm:text-[28px] font-semibold tracking-tight text-gray-900">
            Business Rules Engine
          </h2>
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="backdrop-blur-xl bg-white/80 rounded-[20px] p-4 border border-gray-200/50">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-[12px] bg-blue-500/10 flex items-center justify-center">
                <SettingsIcon className="w-5 h-5 text-blue-600" strokeWidth={2.5} />
              </div>
              <div>
                <div className="text-[22px] font-bold text-gray-900">{stats.total}</div>
                <div className="text-[12px] text-gray-600">Total Rules</div>
              </div>
            </div>
          </div>

          <div className="backdrop-blur-xl bg-white/80 rounded-[20px] p-4 border border-gray-200/50">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-[12px] bg-green-500/10 flex items-center justify-center">
                <Check className="w-5 h-5 text-green-600" strokeWidth={2.5} />
              </div>
              <div>
                <div className="text-[22px] font-bold text-gray-900">{stats.active}</div>
                <div className="text-[12px] text-gray-600">Active Rules</div>
              </div>
            </div>
          </div>

          <div className="backdrop-blur-xl bg-white/80 rounded-[20px] p-4 border border-gray-200/50">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-[12px] bg-purple-500/10 flex items-center justify-center">
                <BarChart3 className="w-5 h-5 text-purple-600" strokeWidth={2.5} />
              </div>
              <div>
                <div className="text-[22px] font-bold text-gray-900">{Object.keys(stats.byCategory).length}</div>
                <div className="text-[12px] text-gray-600">Categories</div>
              </div>
            </div>
          </div>

          <div className="backdrop-blur-xl bg-white/80 rounded-[20px] p-4 border border-gray-200/50">
            <div className="flex items-center gap-3 mb-2">
              <div className="w-10 h-10 rounded-[12px] bg-orange-500/10 flex items-center justify-center">
                <Zap className="w-5 h-5 text-orange-600" strokeWidth={2.5} />
              </div>
              <div>
                <div className="text-[22px] font-bold text-gray-900">{stats.totalApplications}</div>
                <div className="text-[12px] text-gray-600">Applied</div>
              </div>
            </div>
          </div>
        </div>
      </div>
          {/* Debug visual: reglas */}
          {/* {renderDebugRules()} */}

      {/* Action Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" strokeWidth={2.5} />
          <input
            type="text"
            placeholder="Search rules by name or description..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3 backdrop-blur-xl bg-white/80 border border-gray-200/50 rounded-[18px] text-[14px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all shadow-sm"
          />
        </div>

        <button
          onClick={() => setShowTemplates(true)}
          className="flex items-center justify-center gap-2 px-5 py-3 backdrop-blur-xl bg-white/80 border border-gray-200/50 text-gray-900 rounded-[18px] text-[14px] font-semibold hover:bg-gray-50 transition-all shadow-sm active:scale-95"
        >
          <Wand2 className="w-4 h-4" strokeWidth={2.5} />
          <span>Templates</span>
        </button>

        <button
          onClick={() => {
            setSelectedRule(null);
            setShowCreateModal(true);
          }}
          className="flex items-center justify-center gap-2 px-5 py-3 bg-blue-600 text-white rounded-[18px] text-[14px] font-semibold hover:bg-blue-700 transition-all shadow-sm active:scale-95"
        >
          <Plus className="w-4 h-4" strokeWidth={2.5} />
          <span>Create Rule</span>
        </button>
      </div>

      {/* Category Filter */}
      <div className="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
        <button
          onClick={() => setSelectedCategory(null)}
          className={`px-4 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition-all ${
            !selectedCategory
              ? 'bg-gray-900 text-white'
              : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
          }`}
        >
          All Rules
        </button>
        {Object.entries(stats.byCategory).map(([category, count]) => {
          const Icon = CATEGORY_ICONS[category] || SettingsIcon;
          const color = CATEGORY_COLORS[category] || 'gray';
          const isSelected = selectedCategory === category;

          return (
            <button
              key={category}
              onClick={() => setSelectedCategory(category)}
              className={`flex items-center gap-2 px-4 py-2 rounded-full text-[13px] font-semibold whitespace-nowrap transition-all ${
                isSelected
                  ? `bg-${color}-600 text-white`
                  : `bg-${color}-50 text-${color}-700 hover:bg-${color}-100`
              }`}
            >
              <Icon className="w-3.5 h-3.5" strokeWidth={2.5} />
              <span>{category.replace('_', ' ')}</span>
              <span className={`px-1.5 py-0.5 rounded-full text-[11px] ${
                isSelected ? 'bg-white/20' : 'bg-black/10'
              }`}>
                {count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Rules List */}
      <div className="space-y-3">
        {filteredRules.length === 0 ? (
          <div className="backdrop-blur-xl bg-white/80 rounded-[24px] p-12 border border-gray-200/50 text-center">
            <Sparkles className="w-12 h-12 text-gray-400 mx-auto mb-4" strokeWidth={1.5} />
            <h3 className="text-[18px] font-semibold text-gray-900 mb-2">No rules found</h3>
            <p className="text-[14px] text-gray-600 mb-6">
              {searchQuery || selectedCategory
                ? 'Try adjusting your filters or search query'
                : 'Create your first business rule to automate pricing, discounts, and approvals'}
            </p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="inline-flex items-center gap-2 px-5 py-3 bg-blue-600 text-white rounded-[18px] text-[14px] font-semibold hover:bg-blue-700 transition-all shadow-sm active:scale-95"
            >
              <Plus className="w-4 h-4" strokeWidth={2.5} />
              <span>Create First Rule</span>
            </button>
          </div>
        ) : (
          filteredRules.map((rule) => (
            <RuleCard
              key={rule.id}
              rule={rule}
              onEdit={() => {
                setSelectedRule(rule);
                setShowCreateModal(true);
              }}
              onDelete={() => handleDeleteRule(rule.id)}
              onToggle={() => handleToggleRule(rule)}
              onPreview={() => handlePreviewRule(rule)}
            />
          ))
        )}
      </div>

      {/* Create/Edit Modal */}
      {showCreateModal && (
        <RuleEditorModal
  rule={selectedRule}
  onClose={() => {
    setShowCreateModal(false);
    setSelectedRule(null);
    setShowCustomerTierEditButton(false);
  }}
  onSave={() => {
    loadRules();
    setShowCreateModal(false);
    setSelectedRule(null);
    setShowCustomerTierEditButton(false);
  }}
  naturalLanguageInput={naturalLanguageInput}
  onNaturalLanguageChange={setNaturalLanguageInput}
  onCreateFromNL={handleCreateFromNaturalLanguage}
  isProcessingNL={isProcessingNL}
  showCustomerTierEditButton={showCustomerTierEditButton}
  onEditCustomerTiers={() => setShowCustomerTiersModal(true)}
/>
      )}

      {/* Templates Modal */}
      {showTemplates && (
        <TemplatesModal
          onClose={() => setShowTemplates(false)}
          onSelectTemplate={handleCreateFromTemplate}
        />
      )}

      {/* Preview Modal */}
      {showPreview && selectedRule && (
        <RulePreviewModal
          rule={selectedRule}
          onClose={() => {
            setShowPreview(false);
            setSelectedRule(null);
          }}
        />
      )}

            {showCustomerTiersModal && (
        <CustomerTiersModal
          onClose={() => {
            setShowCustomerTiersModal(false);
            setPendingCustomerTierTemplate(null);
          }}
          onContinue={
            pendingCustomerTierTemplate
              ? () => {
                  const template = pendingCustomerTierTemplate;

                  setShowCustomerTiersModal(false);
                  setPendingCustomerTierTemplate(null);

                  openTemplateEditor(template, {
                    showTierEditButton: true,
                  });
                }
              : undefined
          }
          continueLabel="Continue to Rule"
        />
      )}
    </div>
  );
}

// Rule Card Component
function RuleCard({
  rule,
  onEdit,
  onDelete,
  onToggle,
  onPreview
}: {
  rule: BusinessRule;
  onEdit: () => void;
  onDelete: () => void;
  onToggle: () => void;
  onPreview: () => void;
}) {
  // Fallback seguro para ícono y color
  const safeCategory = rule.category && CATEGORY_ICONS[rule.category] ? rule.category : 'default';
  const Icon = CATEGORY_ICONS[safeCategory] || SettingsIcon;
  const color = CATEGORY_COLORS[safeCategory] || 'gray';

  return (
    <div className="backdrop-blur-xl bg-white/80 rounded-[20px] p-5 border border-gray-200/50 hover:border-gray-300/50 transition-all shadow-sm hover:shadow-md group">
      <div className="flex items-start gap-4">
        <div className={`w-12 h-12 rounded-[14px] bg-${color}-500/10 flex items-center justify-center flex-shrink-0`}>
          <Icon className={`w-6 h-6 text-${color}-600`} strokeWidth={2.5} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-4 mb-2">
            <div className="flex-1">
              <h3 className="text-[16px] font-semibold text-gray-900 mb-1">{rule.name}</h3>
              <p className="text-[13px] text-gray-600 line-clamp-2">{rule.description}</p>
            </div>

            <div className="flex items-center gap-2 flex-shrink-0">
              <button
                onClick={onPreview}
                className="p-2 hover:bg-gray-100 rounded-[10px] transition-all active:scale-95"
                title="Preview rule"
              >
                <Play className="w-4 h-4 text-gray-600" strokeWidth={2.5} />
              </button>
              <button
                onClick={onEdit}
                className="p-2 hover:bg-gray-100 rounded-[10px] transition-all active:scale-95"
                title="Edit rule"
              >
                <Edit2 className="w-4 h-4 text-gray-600" strokeWidth={2.5} />
              </button>
              <button
                onClick={onDelete}
                className="p-2 hover:bg-red-50 rounded-[10px] transition-all active:scale-95"
                title="Delete rule"
              >
                <Trash2 className="w-4 h-4 text-red-600" strokeWidth={2.5} />
              </button>
              <button
                onClick={onToggle}
                className={`p-2 rounded-[10px] transition-all active:scale-95 ${
                  rule.enabled ? 'bg-green-50 hover:bg-green-100' : 'bg-gray-100 hover:bg-gray-200'
                }`}
                title={rule.enabled ? 'Disable rule' : 'Enable rule'}
              >
                <Check
                  className={`w-4 h-4 ${rule.enabled ? 'text-green-600' : 'text-gray-400'}`}
                  strokeWidth={2.5}
                />
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 mt-3">
            <span className={`px-2.5 py-1 bg-${color}-50 text-${color}-700 rounded-full text-[11px] font-semibold`}>
              {rule.category.replace('_', ' ')}
            </span>
            <span className="px-2.5 py-1 bg-gray-100 text-gray-700 rounded-full text-[11px] font-semibold">
              Priority: {rule.priority}
            </span>
            {rule.timesApplied > 0 && (
              <span className="px-2.5 py-1 bg-blue-50 text-blue-700 rounded-full text-[11px] font-semibold">
                Applied {rule.timesApplied}x
              </span>
            )}
            {rule.naturalLanguageRule && (
              <span className="px-2.5 py-1 bg-purple-50 text-purple-700 rounded-full text-[11px] font-semibold flex items-center gap-1">
                <MessageSquare className="w-3 h-3" strokeWidth={2.5} />
                Natural Language
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// Placeholder components - would be fully implemented
function RuleEditorModal({
  rule,
  onClose,
  onSave,
  naturalLanguageInput,
  onNaturalLanguageChange,
  onCreateFromNL,
  isProcessingNL,
  showCustomerTierEditButton,
  onEditCustomerTiers,
}: any) {
  const { currentUser } = useApp();
  // Fix: ensure category is typed as RuleCategory
  const [category, setCategory] = useState<import('../services/rulesEngineService').RuleCategory>(
    () => (rule && rule.category ? rule.category : 'discount') as import('../services/rulesEngineService').RuleCategory
  );
  const [description, setDescription] = useState<string>(rule?.description || '');
  const [name, setName] = useState<string>(rule?.name || '');
  const [priority, setPriority] = useState<number>(rule?.priority ?? 1);
  const [enabled, setEnabled] = useState<boolean>(rule?.enabled ?? true);
  // Puedes agregar más campos editables aquí si lo deseas

  const handleSaveClick = async () => {
    const { updateRule, createRule } = await import('../services/rulesApiService');
    if (rule && rule.id) {
      // Editar regla existente: enviar todos los campos editables
      await updateRule(
        rule.id,
        {
          ...rule,
          name,
          description,
          category,
          priority,
          enabled
        },
        currentUser?.email || ''
      );
      onSave();
    } else if (rule && rule.name) {
      // Crear desde template
      await createRule({ ...rule, name, description, category, priority, enabled }, currentUser?.email || '');
      onSave();
    } else if (naturalLanguageInput.trim()) {
      // Crear desde lenguaje natural
      await onCreateFromNL(category, description);
    } else {
      alert('Please describe your rule or use a template');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/20 backdrop-blur-3xl flex items-center justify-center p-4 sm:p-6 z-50 animate-fade-in">
      <div className="backdrop-blur-3xl bg-white/95 rounded-[28px] shadow-2xl w-full max-w-3xl max-h-[90vh] overflow-hidden flex flex-col border border-white/20 animate-scale-in">
        <div className="p-6 border-b border-gray-200/50 flex items-center justify-between gap-4">
  <h2 className="text-[20px] font-semibold text-gray-900">
    {rule ? 'Edit Rule' : 'Create New Rule'}
  </h2>

  {showCustomerTierEditButton && (
    <button
      type="button"
      onClick={onEditCustomerTiers}
      className="px-3 py-1.5 bg-gray-100 text-gray-700 rounded-full text-[12px] font-semibold hover:bg-gray-200 transition-all"
    >
      Edit Customer Tiers
    </button>
  )}
</div>
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Editable fields */}
          <div className="mb-4">
            <label className="block text-[14px] font-semibold text-gray-900 mb-2">Name</label>
            <input
              className="w-full px-4 py-2 rounded-[12px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 mb-2"
              value={name}
              onChange={e => setName(e.target.value)}
              placeholder="Rule name"
            />
          </div>
          <div className="mb-4">
            <label className="block text-[14px] font-semibold text-gray-900 mb-2">Description</label>
            <textarea
              className="w-full px-4 py-2 rounded-[12px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 mb-2"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Rule description"
              rows={2}
            />
          </div>
          <div className="mb-4">
            <label className="block text-[14px] font-semibold text-gray-900 mb-2">Category</label>
            <select
              className="w-full px-4 py-2 rounded-[12px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 mb-2"
              value={category}
              onChange={e => setCategory(e.target.value as import('../services/rulesEngineService').RuleCategory)}
            >
              <option value="pricing">Pricing</option>
              <option value="discount">Discount</option>
              <option value="approval">Approval</option>
              <option value="inventory">Inventory</option>
              <option value="shipping">Shipping</option>
              <option value="tax">Tax</option>
              <option value="product_config">Product Config</option>
              <option value="customer_specific">Customer Specific</option>
              <option value="volume_tier">Volume Tier</option>
              <option value="seasonal">Seasonal</option>
            </select>
          </div>
          <div className="mb-4">
            <label className="block text-[14px] font-semibold text-gray-900 mb-2">Priority</label>
            <input
              type="number"
              className="w-full px-4 py-2 rounded-[12px] border border-gray-300 focus:outline-none focus:ring-2 focus:ring-blue-500/50 mb-2"
              value={priority}
              onChange={e => setPriority(Number(e.target.value))}
              min={1}
            />
          </div>
          <div className="mb-4 flex items-center gap-2">
            <input
              type="checkbox"
              checked={enabled}
              onChange={e => setEnabled(e.target.checked)}
              id="enabled-checkbox"
            />
            <label htmlFor="enabled-checkbox" className="text-[14px] text-gray-900">Enabled</label>
          </div>
          {/* Show rule preview if it's from a template */}
          {rule && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-[18px] mb-4">
              <h3 className="text-[15px] font-semibold text-blue-900 mb-2">{name}</h3>
              <p className="text-[13px] text-blue-700 mb-3">{description}</p>
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-1 bg-blue-100 text-blue-800 rounded-full text-[11px] font-semibold">
                  {category.replace('_', ' ')}
                </span>
                <span className="text-[11px] text-blue-600">
                  {rule.conditions?.length || 0} conditions • {rule.actions?.length || 0} actions
                </span>
              </div>
            </div>
          )}
          <div>
            <label className="block text-[14px] font-semibold text-gray-900 mb-3">
              {rule ? 'Or modify the rule with natural language' : 'Describe your rule in plain English'}
            </label>
            {/* Voice Input Button */}
            <div className="mb-4 flex justify-center">
              <VoiceInput
                onTranscript={(transcript) => onNaturalLanguageChange(transcript)}
                onError={(error) => console.error('Voice input error:', error)}
                disabled={isProcessingNL}
                startLabel="Start Voice Input"
                stopLabel="Stop Recording"
                className="flex items-center justify-center gap-2 px-6 py-3 rounded-[18px] text-[14px] font-semibold transition-all shadow-sm active:scale-95 bg-gradient-to-r from-purple-600 to-purple-700 hover:from-purple-700 hover:to-purple-800 text-white disabled:opacity-50 disabled:cursor-not-allowed"
              />
            </div>
            <textarea
              value={naturalLanguageInput}
              onChange={(e) => onNaturalLanguageChange(e.target.value)}
              placeholder="e.g., Give 15% discount when quantity is 100 or more"
              className="w-full px-4 py-3 backdrop-blur-xl bg-white/80 border border-gray-200/50 rounded-[18px] text-[14px] text-gray-900 placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-500/50 focus:border-blue-500/50 transition-all shadow-sm resize-none"
              rows={3}
            />
            {!rule && (
              <button
                onClick={onCreateFromNL}
                disabled={isProcessingNL || !naturalLanguageInput.trim()}
                className="mt-3 flex items-center gap-2 px-5 py-2.5 bg-purple-600 text-white rounded-[18px] text-[14px] font-semibold hover:bg-purple-700 transition-all shadow-sm active:scale-95 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Sparkles className="w-4 h-4" strokeWidth={2.5} />
                {isProcessingNL ? 'Processing...' : 'Create from Natural Language'}
              </button>
            )}
          </div>
        </div>
        <div className="p-6 border-t border-gray-200/50 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-5 py-2.5 bg-gray-100 text-gray-900 rounded-[18px] text-[14px] font-semibold hover:bg-gray-200 transition-all shadow-sm active:scale-95"
          >
            Cancel
          </button>
          <button
            onClick={handleSaveClick}
            disabled={!rule && !naturalLanguageInput.trim()}
            className="px-5 py-2.5 bg-blue-600 text-white rounded-[18px] text-[14px] font-semibold hover:bg-blue-700 transition-all shadow-sm active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {rule ? 'Save Template Rule' : 'Save Rule'}
          </button>
        </div>
      </div>
    </div>
  );
}

function TemplatesModal({ onClose, onSelectTemplate }: any) {
  return (
    <div className="fixed inset-0 bg-black/20 backdrop-blur-3xl flex items-center justify-center p-4 sm:p-6 z-50 animate-fade-in">
      <div className="backdrop-blur-3xl bg-white/95 rounded-[28px] shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-white/20 animate-scale-in">
        <div className="p-6 border-b border-gray-200/50 flex items-center justify-between">
          <h2 className="text-[20px] font-semibold text-gray-900">Rule Templates</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-all">
            <X className="w-5 h-5 text-gray-600" strokeWidth={2.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {RULE_TEMPLATES.map((template) => {
              const Icon = CATEGORY_ICONS[template.category] || SettingsIcon;
              const color = CATEGORY_COLORS[template.category] || 'gray';

              return (
                <button
                  key={template.id}
                  onClick={() => onSelectTemplate(template)}
                  className="text-left p-5 backdrop-blur-xl bg-white/80 rounded-[20px] border border-gray-200/50 hover:border-gray-300/50 transition-all shadow-sm hover:shadow-md group"
                >
                  <div className="flex items-start gap-3 mb-3">
                    <div className={`w-10 h-10 rounded-[12px] bg-${color}-500/10 flex items-center justify-center flex-shrink-0`}>
                      <Icon className={`w-5 h-5 text-${color}-600`} strokeWidth={2.5} />
                    </div>
                    <div className="flex-1">
                      <h3 className="text-[15px] font-semibold text-gray-900 mb-1">{template.name}</h3>
                      <p className="text-[13px] text-gray-600">{template.description}</p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    {template.naturalLanguageExamples.slice(0, 2).map((example, i) => (
                      <div key={i} className="text-[12px] text-gray-500 flex items-start gap-2">
                        <MessageSquare className="w-3 h-3 mt-0.5 flex-shrink-0" strokeWidth={2.5} />
                        <span>"{example}"</span>
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

function RulePreviewModal({ rule, onClose }: { rule: BusinessRule; onClose: () => void }) {
  // Mock preview - would show actual rule application
  return (
    <div className="fixed inset-0 bg-black/20 backdrop-blur-3xl flex items-center justify-center p-4 sm:p-6 z-50 animate-fade-in">
      <div className="backdrop-blur-3xl bg-white/95 rounded-[28px] shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col border border-white/20 animate-scale-in">
        <div className="p-6 border-b border-gray-200/50 flex items-center justify-between">
          <h2 className="text-[20px] font-semibold text-gray-900">Rule Preview: {rule.name}</h2>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-full transition-all">
            <X className="w-5 h-5 text-gray-600" strokeWidth={2.5} />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-6">
          <p className="text-[14px] text-gray-600">
            Preview showing how this rule would affect your quotes and products...
          </p>
        </div>
      </div>
    </div>
  );
}
