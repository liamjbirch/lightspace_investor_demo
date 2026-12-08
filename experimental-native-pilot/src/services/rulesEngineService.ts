/**
 * Rules Engine Service
 *
 * Handles business rule creation, storage, and application
 * Best practices for data engineering and BI:
 * - Normalized data structure with proper indexing
 * - Versioning for rule changes
 * - Audit trail for compliance
 * - Efficient query patterns
 * - Type-safe rule definitions
 */

export interface RuleCondition {
  field: string;
  operator:
    | 'equals'
    | 'not_equals'
    | 'greater_than'
    | 'less_than'
    | 'greater_or_equal'
    | 'less_or_equal'
    | 'contains'
    | 'not_contains'
    | 'contains_any'
    | 'contains_all'
    | 'in'
    | 'not_in'
    | 'between'
    | 'before'
    | 'after'
    | 'exists'
    | 'not_exists';
  value: any;
  logicalOperator?: 'AND' | 'OR';
}

export interface RuleAction {
  type:
    | 'set_discount'        // descuento a nivel item/quote
    | 'set_price'           // override net/list unit/total price
    | 'set_field'           // setear cualquier campo del modelo
    | 'require_approval'    // mandar a aprobación
    | 'send_notification'   // notificar
    | 'apply_markup'        // markup sobre costo o precio base
    | 'apply_discount'        // markup sobre costo o precio base
    | 'set_shipping'        // shipping fee
    | 'override_price'      // precio por contrato / customer-specific
    | 'block_quote'         // bloquear / invalidar cotización
    | 'set_floor_price'     // imponer precio mínimo
    | 'set_quantity'        // ajustar qty por dependencia (ej: 2x)
    | 'add_line_item';      // agregar producto dependiente
  field?: string;          // p.ej. 'netPrice', 'shippingFee', 'quantity', etc.
  value: any;
  valueType:
    | 'percentage'
    | 'fixed'
    | 'formula'
    | 'custom'
    | 'percentage_of_total' // PoT (percent of quote/net total)
    | 'markup'              // cost-plus (cost * (1 + markup))
    | 'contract_price';     // contracted pricebook / negotiated price
}


export interface BusinessRule {
  id: string;
  name: string;
  description: string;
  category: RuleCategory;

  // Rule definition
  conditions: RuleCondition[];
  actions: RuleAction[];

  // Metadata
  enabled: boolean;
  priority: number; // Higher priority rules execute first
  version: number;

  // Timestamps and audit
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  lastModifiedBy: string;

  // Application scope
  appliesToProducts: string[]; // Empty array means all products
  appliesToCustomers: string[]; // Empty array means all customers

  // Natural language representation
  naturalLanguageRule?: string;

  // Analytics
  timesApplied: number;
  lastApplied?: string;
}

export type RuleCategory =
  // Core pricing
  | 'pricing'
  | 'discount'
  | 'markup'
  | 'floor_price'
  | 'customer'
  | 'configuration'
  | 'sales'

  // Volume & quantity
  | 'volume_tier'
  | 'block_pricing'
  | 'quantity_dependency'

  // Quote / summary level
  | 'quote'
  | 'summary_adjustment'

  // Customer / account
  | 'customer_specific'
  | 'contract_pricing'
  | 'partner'
  | 'channel'

  // Product relationships
  | 'bundle'
  | 'dependency'
  | 'upsell'
  | 'cross_sell'
  | 'product_config'

  // Subscription & term
  | 'subscription'
  | 'term_discount'

  // Geographic / market
  | 'geographic'
  | 'localization'
  | 'currency'

  // Promotions & campaigns
  | 'promotion'
  | 'seasonal'
  | 'campaign'

  // Governance & control
  | 'approval'
  | 'governance'
  | 'compliance'

  // Logistics & extras
  | 'shipping'
  | 'tax'
  | 'inventory'
  | 'service';


export interface RuleTemplate {
  id: string;
  name: string;
  description: string;
  category: RuleCategory;
  icon: string;
  conditions: Partial<RuleCondition>[];
  actions: Partial<RuleAction>[];
  naturalLanguageExamples: string[];
}

// Predefined rule templates for quick setup
export const RULE_TEMPLATES: RuleTemplate[] = [
  {
    id: 'volume_discount',
    name: 'Volume Discount',
    description: 'Apply discounts based on quantity purchased',
    category: 'volume_tier',
    icon: 'package',
    conditions: [
      { field: 'quantity', operator: 'greater_or_equal', value: 0 }
    ],
    actions: [
      { type: 'set_discount', valueType: 'percentage', value: 0 }
    ],
    naturalLanguageExamples: [
      'Give 10% discount when quantity is 100 or more',
      'Apply 15% off for orders above 500 units',
      'Discount 20% if buying more than 1000 pieces'
    ]
  },
  {
    id: 'customer_tier_pricing',
    name: 'Customer Tier Pricing',
    description: 'Different pricing for different customer types',
    category: 'customer_specific',
    icon: 'users',
    conditions: [
      { field: 'customerType', operator: 'equals', value: '' }
    ],
    actions: [
      { type: 'set_discount', valueType: 'percentage', value: 0 }
    ],
    naturalLanguageExamples: [
      'Distributors get 25% discount',
      'Give wholesale customers 20% off',
      'VIP customers receive 30% discount'
    ]
  },
  {
    id: 'seasonal_pricing',
    name: 'Seasonal Pricing',
    description: 'Adjust prices based on date ranges',
    category: 'seasonal',
    icon: 'calendar',
    conditions: [
      { field: 'currentDate', operator: 'between', value: [] }
    ],
    actions: [
      { type: 'apply_markup', valueType: 'percentage', value: 0 }
    ],
    naturalLanguageExamples: [
      'Increase prices by 15% during December',
      'Apply 10% markup from June to August',
      'Holiday pricing: 20% increase for Black Friday week'
    ]
  },
  {
    id: 'minimum_order',
    name: 'Minimum Order Requirement',
    description: 'Require approval or block orders below minimum',
    category: 'approval',
    icon: 'shield',
    conditions: [
      { field: 'orderTotal', operator: 'less_than', value: 0 }
    ],
    actions: [
      { type: 'require_approval', value: true, valueType: 'custom' }
    ],
    naturalLanguageExamples: [
      'Require approval for orders under $500',
      'Block quotes less than $1000',
      'Manager approval needed if total is below $2000'
    ]
  },
  {
    id: 'product_bundle',
    name: 'Product Bundle Discount',
    description: 'Discount when specific products are purchased together',
    category: 'product_config',
    icon: 'package',
    conditions: [
      { field: 'productIds', operator: 'contains', value: [] }
    ],
    actions: [
      { type: 'set_discount', valueType: 'fixed', value: 0 }
    ],
    naturalLanguageExamples: [
      'Give $50 off when buying Product A and Product B together',
      'Bundle discount: 20% when purchasing items X, Y, and Z',
      'Combo deal: Buy 2 get 15% off'
    ]
  },
  {
    id: 'free_shipping',
    name: 'Free Shipping Threshold',
    description: 'Offer free shipping above certain order value',
    category: 'shipping',
    icon: 'truck',
    conditions: [
      { field: 'orderTotal', operator: 'greater_or_equal', value: 0 }
    ],
    actions: [
      { type: 'set_shipping', valueType: 'fixed', value: 0 }
    ],
    naturalLanguageExamples: [
      'Free shipping on orders over $100',
      'No shipping fee if total exceeds $500',
      'Complimentary delivery for purchases above $1000'
    ]
  },
  {
  id: 'volume_tiered_quantity_discount',
  name: 'Volume / Tiered Quantity Discount',
  description: 'Apply progressive discounts as quantity thresholds are reached',
  category: 'pricing',
  icon: 'layers',
  conditions: [{ field: 'quantity', operator: 'greater_or_equal', value: 11 }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 10 }],
  naturalLanguageExamples: [
    'Buy more than 10 units and get 10% off',
    'Orders above 50 units receive a higher discount',
    'Volume-based discounts apply automatically'
  ]
},
{
  id: 'block_pricing',
  name: 'Volume / Tiered Pricing (Block Pricing)',
  description: 'Sell products in predefined quantity blocks at flat prices',
  category: 'pricing',
  icon: 'box',
  conditions: [{ field: 'quantity', operator: 'between', value: [50, 250] }],
  actions: [{ type: 'set_price', valueType: 'fixed', value: 47.95 }],
  naturalLanguageExamples: [
    '50–250 units for a flat price',
    'Fixed price per quantity tier',
    'Non-linear unit pricing by block'
  ]
},
{
  id: 'percent_of_total',
  name: 'Percent of Total Pricing',
  description: 'Price items as a percentage of the total quote value',
  category: 'pricing',
  icon: 'percent',
  conditions: [{ field: 'quoteTotal', operator: 'greater_than', value: 0 }],
  actions: [{ type: 'set_price', valueType: 'percentage_of_total', value: 10 }],
  naturalLanguageExamples: [
    'Support priced at 10% of total quote',
    'Service fee based on total order value',
    'Percentage-based add-on pricing'
  ]
},
{
  id: 'cost_plus_pricing',
  name: 'Cost-Plus / Markup Pricing',
  description: 'Set price based on cost plus a defined markup',
  category: 'pricing',
  icon: 'calculator',
  conditions: [{ field: 'cost', operator: 'greater_than', value: 0 }],
  actions: [{ type: 'set_price', valueType: 'markup', value: 25 }],
  naturalLanguageExamples: [
    'Price equals cost plus 25%',
    'Markup-based pricing for resellers',
    'Manufacturing cost-plus pricing'
  ]
},
{
  id: 'customer_specific_pricing',
  name: 'Customer-Specific Pricing',
  description: 'Override list prices for specific customers or contracts',
  category: 'customer',
  icon: 'user-check',
  conditions: [{ field: 'customerHasContract', operator: 'equals', value: true }],
  actions: [{ type: 'override_price', valueType: 'contract_price' }],
  naturalLanguageExamples: [
    'Special pricing for contracted customers',
    'Account-specific negotiated pricing',
    'Custom price books per customer'
  ]
},
{
  id: 'bundle_pricing',
  name: 'Bundling / Package Pricing',
  description: 'Apply discounts when specific products are purchased together',
  category: 'bundle',
  icon: 'package',
  conditions: [{ field: 'bundleProducts', operator: 'contains_all', value: ['productA', 'productB'] }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 30 }],
  naturalLanguageExamples: [
    'Buy printer and get ink at 30% off',
    'Bundle discount applied automatically',
    'Package pricing for product combinations'
  ]
},
{
  id: 'attribute_based_pricing',
  name: 'Conditional / Attribute-Based Pricing',
  description: 'Adjust pricing based on selected attributes or options',
  category: 'configuration',
  icon: 'sliders',
  conditions: [{ field: 'selectedAttribute', operator: 'equals', value: 'premium' }],
  actions: [{ type: 'apply_markup', valueType: 'percentage', value: 15 }],
  naturalLanguageExamples: [
    'Premium color adds 15%',
    'Extended warranty adds fixed cost',
    'Feature-based price adjustments'
  ]
},
{
  id: 'multi_product_dependency',
  name: 'Multi-Product Dependency Rule',
  description: 'Adjust pricing or quantities based on product dependencies',
  category: 'dependency',
  icon: 'link',
  conditions: [{ field: 'products', operator: 'contains_all', value: ['A', 'B'] }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 10 }],
  naturalLanguageExamples: [
    'Discount applies only if both products are selected',
    'Maintenance quantity tied to hardware quantity',
    'Dependent product pricing rules'
  ]
},
{
  id: 'promotional_pricing',
  name: 'Promotional / Time-Limited Pricing',
  description: 'Apply temporary promotional discounts',
  category: 'promotion',
  icon: 'clock',
  conditions: [{ field: 'quoteDate', operator: 'before', value: '2026-12-31' }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 15 }],
  naturalLanguageExamples: [
    '15% off before year end',
    'Seasonal promotion pricing',
    'Limited-time campaign discount'
  ]
},
{
  id: 'minimum_margin_rule',
  name: 'Minimum Margin / Floor Price',
  description: 'Prevent pricing below a defined margin threshold',
  category: 'governance',
  icon: 'shield',
  conditions: [{ field: 'netMargin', operator: 'less_than', value: 12 }],
  actions: [{ type: 'block_quote' }],
  naturalLanguageExamples: [
    'Net price cannot drop below 12% margin',
    'Floor pricing enforced',
    'Margin protection rule'
  ]
},
{
  id: 'partner_pricing',
  name: 'Partner / Channel Pricing',
  description: 'Apply special pricing rules for partners or resellers',
  category: 'partner',
  icon: 'handshake',
  conditions: [{ field: 'customerType', operator: 'equals', value: 'partner' }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 20 }],
  naturalLanguageExamples: [
    'Partner discount tier pricing',
    'Special reseller rates',
    'Channel-based pricing rules'
  ]
},
{
  id: 'geographic_pricing',
  name: 'Geographic / Market-Based Pricing',
  description: 'Adjust prices based on region, market, or currency',
  category: 'localization',
  icon: 'globe',
  conditions: [{ field: 'region', operator: 'equals', value: 'high_tariff' }],
  actions: [{ type: 'apply_markup', valueType: 'percentage', value: 10 }],
  naturalLanguageExamples: [
    'Prices increase in high-tariff regions',
    'Automatic FX conversion with markup',
    'Market-specific pricing adjustments'
  ]
},
{
  id: 'subscription_term_discount',
  name: 'Subscription / Term-Based Discount',
  description: 'Offer discounts for longer subscription commitments',
  category: 'subscription',
  icon: 'calendar',
  conditions: [{ field: 'subscriptionTerm', operator: 'greater_or_equal', value: 36 }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 25 }],
  naturalLanguageExamples: [
    '3-year subscription gets 25% off',
    'Long-term commitment discount',
    'Multi-year pricing incentives'
  ]
},
{
  id: 'upsell_cross_sell',
  name: 'Upsell / Cross-Sell Incentive',
  description: 'Apply incentives when upgrading or adding related products',
  category: 'sales',
  icon: 'trending-up',
  conditions: [{ field: 'upgradeType', operator: 'equals', value: 'enterprise' }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 20 }],
  naturalLanguageExamples: [
    'Upgrade to enterprise and save 20%',
    'Cross-sell incentive applied',
    'Upgrade promotion pricing'
  ]
},
{
  id: 'summary_level_adjustment',
  name: 'Summary-Level Adjustment',
  description: 'Apply discounts or charges at the quote level',
  category: 'quote',
  icon: 'file-text',
  conditions: [{ field: 'quoteTotal', operator: 'greater_or_equal', value: 100000 }],
  actions: [{ type: 'apply_discount', valueType: 'percentage', value: 5 }],
  naturalLanguageExamples: [
    '5% off entire quote over $100,000',
    'High-value order discount',
    'Quote-level pricing adjustment'
  ]
}

];

/**
 * Parse natural language rule into structured format
 * Uses AI to understand intent and extract rule components
 */
export async function parseNaturalLanguageRule(naturalText: string): Promise<Partial<BusinessRule>> {
  // This would integrate with Claude API in production
  // For now, we'll use pattern matching and return structured data

  const text = naturalText.toLowerCase();

  // Detect rule type
  let category: RuleCategory = 'discount';
  let conditions: RuleCondition[] = [];
  let actions: RuleAction[] = [];

  // Pattern: discount based on quantity
  if (text.includes('quantity') || text.includes('units') || text.includes('pieces')) {
    category = 'volume_tier';

    // Extract quantity threshold
    const quantityMatch = text.match(/(\d+)\s*(or more|or above|and above|and more)/i);
    if (quantityMatch) {
      conditions.push({
        field: 'quantity',
        operator: 'greater_or_equal',
        value: parseInt(quantityMatch[1])
      });
    }

    // Extract discount percentage
    const discountMatch = text.match(/(\d+)%\s*(off|discount)/i);
    if (discountMatch) {
      actions.push({
        type: 'set_discount',
        valueType: 'percentage',
        value: parseInt(discountMatch[1])
      });
    }
  }

  // Pattern: customer type based
  if (text.includes('distributor') || text.includes('wholesale') || text.includes('vip') || text.includes('customer')) {
    category = 'customer_specific';

    const customerTypes = ['distributor', 'wholesale', 'vip', 'retail', 'reseller'];
    const foundType = customerTypes.find(type => text.includes(type));

    if (foundType) {
      conditions.push({
        field: 'customerType',
        operator: 'equals',
        value: foundType
      });
    }

    const discountMatch = text.match(/(\d+)%/i);
    if (discountMatch) {
      actions.push({
        type: 'set_discount',
        valueType: 'percentage',
        value: parseInt(discountMatch[1])
      });
    }
  }

  // Pattern: minimum order / approval
  if (text.includes('approval') || text.includes('require') || text.includes('below') || text.includes('under')) {
    category = 'approval';

    const amountMatch = text.match(/\$(\d+)/);
    if (amountMatch) {
      conditions.push({
        field: 'orderTotal',
        operator: 'less_than',
        value: parseInt(amountMatch[1])
      });
    }

    actions.push({
      type: 'require_approval',
      value: true,
      valueType: 'custom'
    });
  }

  // Pattern: free shipping
  if (text.includes('free shipping') || text.includes('no shipping')) {
    category = 'shipping';

    const amountMatch = text.match(/\$(\d+)/);
    if (amountMatch) {
      conditions.push({
        field: 'orderTotal',
        operator: 'greater_or_equal',
        value: parseInt(amountMatch[1])
      });
    }

    actions.push({
      type: 'set_shipping',
      valueType: 'fixed',
      value: 0
    });
  }

  return {
    name: generateRuleName(naturalText),
    description: naturalText,
    category,
    conditions,
    actions,
    naturalLanguageRule: naturalText
  };
}

function generateRuleName(text: string): string {
  // Extract key words and create a concise name
  const words = text.split(' ').filter(w => w.length > 3);
  return words.slice(0, 4).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
}

/**
 * Apply business rules to a quote
 * Rules are applied in priority order
 */
export function applyRulesToQuote(
  quote: any,
  rules: BusinessRule[],
  products: any[],
  customerInfo: any
): any {
  let modifiedQuote = { ...quote };
  const appliedRules: Array<{ id: string; name: string }> = [];
  // Sort rules by priority (higher first)
  const sortedRules = [...rules]
    .filter(r => r.enabled)
    .sort((a, b) => b.priority - a.priority);


  for (const rule of sortedRules) {
    // Check if rule applies
    const applies = evaluateConditions(rule.conditions, modifiedQuote, products, customerInfo);
    if (!applies) {
      continue;
    }

    // Apply actions
    for (const action of rule.actions) {
      modifiedQuote = applyAction(action, modifiedQuote);
    }

    appliedRules.push({ id: rule.id, name: rule.name });
  }

  return {
    quote: modifiedQuote,
    appliedRules
  };
}

function evaluateConditions(
  conditions: RuleCondition[],
  quote: any,
  products: any[],
  customerInfo: any
): boolean {
  if (conditions.length === 0) return true;

  let result = true;
  let currentLogic: 'AND' | 'OR' = 'AND';

  for (const condition of conditions) {
    const value = getFieldValue(condition.field, quote, products, customerInfo);
    const conditionResult = evaluateCondition(condition, value);

    if (currentLogic === 'AND') {
      result = result && conditionResult;
    } else {
      result = result || conditionResult;
    }

    if (condition.logicalOperator) {
      currentLogic = condition.logicalOperator;
    }
  }

  return result;
}

function evaluateCondition(condition: RuleCondition, actualValue: any): boolean {
  switch (condition.operator) {
    case 'equals':
      // Handle case-insensitive string comparison
      if (typeof actualValue === 'string' && typeof condition.value === 'string') {
        return actualValue.toLowerCase() === condition.value.toLowerCase();
      }
      return actualValue === condition.value;
    case 'not_equals':
      if (typeof actualValue === 'string' && typeof condition.value === 'string') {
        return actualValue.toLowerCase() !== condition.value.toLowerCase();
      }
      return actualValue !== condition.value;
    case 'greater_than':
      return actualValue > condition.value;
    case 'less_than':
      return actualValue < condition.value;
    case 'greater_or_equal':
      return actualValue >= condition.value;
    case 'less_or_equal':
      return actualValue <= condition.value;
    case 'contains':
      if (Array.isArray(actualValue)) {
        return actualValue.includes(condition.value);
      }
      if (typeof actualValue === 'string' && typeof condition.value === 'string') {
        return actualValue.toLowerCase().includes(condition.value.toLowerCase());
      }
      return false;
    case 'not_contains':
      if (Array.isArray(actualValue)) {
        return !actualValue.includes(condition.value);
      }
      if (typeof actualValue === 'string' && typeof condition.value === 'string') {
        return !actualValue.toLowerCase().includes(condition.value.toLowerCase());
      }
      return true;
    case 'in':
      return Array.isArray(condition.value) && condition.value.includes(actualValue);
    case 'between':
      return actualValue >= condition.value[0] && actualValue <= condition.value[1];
    default:
      return false;
  }
}

function getFieldValue(field: string, quote: any, _products: any[], customerInfo: any): any {
  // Map field names to actual quote/customer properties
  const fieldMap: Record<string, any> = {
    'quantity': quote.items?.reduce((sum: number, item: any) => sum + (item.quantity || 0), 0) || 0,
    'orderTotal': quote.totalAmount || quote.total || 0,
    'customerType': customerInfo?.type || customerInfo?.tier || 'retail',
    'customerTier': customerInfo?.tier || customerInfo?.type || 'standard',
    'customerName': customerInfo?.name || '',
    'customerEmail': customerInfo?.email || '',
    'customerCompany': customerInfo?.company || '',
    'productIds': quote.items?.map((item: any) => item.productId) || [],
    'currentDate': new Date().toISOString(),
    ...quote,
    ...customerInfo
  };

  return fieldMap[field];
}

function applyAction(action: RuleAction, quote: any): any {
  const modified = { ...quote };

  switch (action.type) {
    case 'set_discount':
    case 'apply_discount':
      if (action.valueType === 'percentage') {
        const discountPct = Number(action.value) || 0;
        // Calculate discount on subtotal, not total (which includes tax)
        const subtotal = Number(modified.subtotal || 0);
        const discount = subtotal * (discountPct / 100);
        modified.discount = discount;
        modified.discountTotal = discount;
        modified.discountPercentage = discountPct;
        
        // Recalculate total: (subtotal - discount) + tax on the after-discount amount
        const afterDiscount = Math.max(0, subtotal - discount);
        const tax = afterDiscount * 0.08; // 8% tax on after-discount amount
        modified.tax = tax;
        modified.taxTotal = tax;
        const total = afterDiscount + tax + Number(modified.feesTotal || 0);
        modified.total = total;
        modified.totalAmount = total;
      } else if (action.valueType === 'fixed') {
        const subtotal = Number(modified.subtotal || 0);
        const fixedDiscount = Number(action.value) || 0;
        modified.discount = fixedDiscount;
        modified.discountTotal = fixedDiscount;
        
        // Calculate percentage from fixed discount
        modified.discountPercentage = subtotal > 0 ? (fixedDiscount / subtotal) * 100 : 0;
        
        // Recalculate total
        const afterDiscount = Math.max(0, subtotal - fixedDiscount);
        const tax = afterDiscount * 0.08;
        modified.tax = tax;
        modified.taxTotal = tax;
        const total = afterDiscount + tax + Number(modified.feesTotal || 0);
        modified.total = total;
        modified.totalAmount = total;
      }
      break;

    case 'apply_markup':
      if (action.valueType === 'percentage') {
        const baseTotal = Number(modified.totalAmount || modified.total || 0);
        const markup = baseTotal * ((Number(action.value) || 0) / 100);
        modified.markup = (modified.markup || 0) + markup;
        const total = baseTotal + markup;
        modified.totalAmount = total;
        modified.total = total;
      }
      break;

    case 'set_shipping':
      modified.shippingCost = Number(action.value) || 0;
      const shippingTotal = Number(modified.subtotal || modified.totalAmount || modified.total || 0) + modified.shippingCost;
      modified.totalAmount = shippingTotal;
      modified.total = shippingTotal;
      break;

    case 'require_approval':
      modified.requiresApproval = true;
      modified.approvalReason = action.value || 'Rule-based approval required';
      break;

    case 'set_field':
      if (action.field) {
        modified[action.field] = action.value;
      }
      break;
  }

  return modified;
}

/**
 * Data storage service with best practices
 * Uses localStorage with proper indexing and versioning
 */
class RulesStorageService {
  private readonly STORAGE_KEY = 'business_rules_v1';
  private readonly INDEX_KEY = 'rules_index_v1';
  private readonly AUDIT_KEY = 'rules_audit_v1';

  /**
   * Save rule with versioning and audit trail
   */
  async saveRule(rule: BusinessRule): Promise<void> {
    const rules = this.getAllRules();
    const existingIndex = rules.findIndex(r => r.id === rule.id);

    if (existingIndex >= 0) {
      // Update existing rule, increment version
      rules[existingIndex] = {
        ...rule,
        version: (rules[existingIndex].version || 0) + 1,
        updatedAt: new Date().toISOString()
      };
    } else {
      // New rule
      rules.push({
        ...rule,
        version: 1,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      });
    }

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(rules));
    this.updateIndex(rules);
    this.logAuditEvent('save', rule.id);
  }

  /**
   * Get all rules with optional filtering
   */
  getAllRules(filters?: { category?: RuleCategory; enabled?: boolean }): BusinessRule[] {
    const data = localStorage.getItem(this.STORAGE_KEY);
    let rules: BusinessRule[] = data ? JSON.parse(data) : [];

    if (filters?.category) {
      rules = rules.filter(r => r.category === filters.category);
    }

    if (filters?.enabled !== undefined) {
      rules = rules.filter(r => r.enabled === filters.enabled);
    }

    return rules.sort((a, b) => b.priority - a.priority);
  }

  /**
   * Delete rule
   */
  async deleteRule(ruleId: string): Promise<void> {
    const rules = this.getAllRules();
    const filtered = rules.filter(r => r.id !== ruleId);
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
    this.updateIndex(filtered);
    this.logAuditEvent('delete', ruleId);
  }

  /**
   * Update index for fast lookups
   */
  private updateIndex(rules: BusinessRule[]): void {
    const index = {
      byCategory: {} as Record<string, string[]>,
      byPriority: rules.map(r => ({ id: r.id, priority: r.priority })).sort((a, b) => b.priority - a.priority),
      lastUpdated: new Date().toISOString()
    };

    rules.forEach(rule => {
      if (!index.byCategory[rule.category]) {
        index.byCategory[rule.category] = [];
      }
      index.byCategory[rule.category].push(rule.id);
    });

    localStorage.setItem(this.INDEX_KEY, JSON.stringify(index));
  }

  /**
   * Audit trail for compliance
   */
  private logAuditEvent(action: string, ruleId: string): void {
    const auditData = localStorage.getItem(this.AUDIT_KEY);
    const audit = auditData ? JSON.parse(auditData) : [];

    audit.push({
      timestamp: new Date().toISOString(),
      action,
      ruleId,
      user: 'current_user' // Would be actual user in production
    });

    // Keep last 1000 events
    if (audit.length > 1000) {
      audit.shift();
    }

    localStorage.setItem(this.AUDIT_KEY, JSON.stringify(audit));
  }

  /**
   * Export rules for backup or migration
   */
  exportRules(): string {
    return JSON.stringify({
      rules: this.getAllRules(),
      exportedAt: new Date().toISOString(),
      version: '1.0'
    }, null, 2);
  }

  /**
   * Import rules from backup
   */
  importRules(jsonData: string): void {
    const data = JSON.parse(jsonData);
    if (data.rules && Array.isArray(data.rules)) {
      localStorage.setItem(this.STORAGE_KEY, JSON.stringify(data.rules));
      this.updateIndex(data.rules);
    }
  }
}

export const rulesStorage = new RulesStorageService();
