// backend/src/services/aiBusinessRulesService.ts
import { bedrockService } from './bedrockService';

type RuleAction = {
  type: 'apply_discount' | 'apply_markup' | 'set_discount' | 'set_markup';
  value: number;
  valueType?: 'percentage' | 'amount';
};

type RuleCondition = {
  field?: string;
  operator?: string;
  value?: any;
  conditions?: RuleCondition[];
  logic?: 'AND' | 'OR';
};

type EvaluatedRule = {
  id: string;
  name: string;
  priority?: number;
  reason: string;
  action?: RuleAction | string | null;
  description?: string | null;
  stackable?: boolean;
  exclusiveGroup?: string | null;
};

type AIResult = {
  appliedRules: EvaluatedRule[];
  notAppliedRules: Array<{
    id: string;
    name: string;
    priority?: number;
    reason: string;
    description?: string | null;
  }>;
};

function safeJsonParse(value: any): any {
  if (typeof value !== 'string') return value;

  const trimmed = value.trim();
  if (!trimmed) return null;

  try {
    return JSON.parse(trimmed);
  } catch {
    return value;
  }
}

function toNumber(value: any): number {
  if (typeof value === 'string') {
    const cleaned = value.replace(/[$,%\s,]/g, '');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  }

  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function enrichQuote(quote: any): any {
  const items =
    quote?.items ||
    quote?.lineItems ||
    quote?.line_items ||
    quote?.products ||
    quote?.quoteItems ||
    quote?.quote_items ||
    [];

  const totalQuantity = Array.isArray(items)
    ? items.reduce((sum: number, item: any) => {
        return sum + toNumber(item?.quantity ?? item?.qty ?? item?.units ?? 0);
      }, 0)
    : 0;

  return {
    ...quote,
    totalQuantity,
  };
}

function normalizeConditions(rawRule: any): RuleCondition[] {
  const candidates = [
    rawRule?.conditions,
    rawRule?.condition,
    rawRule?.criteria,
    rawRule?.rules,
    rawRule?.conditionsJson,
    rawRule?.conditions_json,
  ];

  for (const candidate of candidates) {
    const parsed = safeJsonParse(candidate);

    if (Array.isArray(parsed)) return parsed;

    if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.conditions)) return parsed.conditions;
      if (Array.isArray(parsed.criteria)) return parsed.criteria;
      if (Array.isArray(parsed.rules)) return parsed.rules;

      if (Array.isArray(parsed.all)) {
        return [{ logic: 'AND', conditions: parsed.all }];
      }

      if (Array.isArray(parsed.any)) {
        return [{ logic: 'OR', conditions: parsed.any }];
      }

      if (parsed.field && parsed.operator) return [parsed];
    }
  }

  return [];
}

function normalizeRuleLogic(rule: any): 'AND' | 'OR' {
  const raw =
    rule?.conditionLogic ||
    rule?.condition_logic ||
    rule?.logic ||
    rule?.match ||
    rule?.matchType ||
    rule?.match_type ||
    'AND';

  const value = String(raw).trim().toUpperCase();

  if (['OR', 'ANY', 'SOME', 'O'].includes(value)) return 'OR';

  return 'AND';
}

function normalizeOperator(operator: any): string {
  const op = String(operator || '').trim().toLowerCase();

  const map: Record<string, string> = {
    '=': 'equals',
    '==': 'equals',
    '===': 'equals',
    equals: 'equals',
    equal: 'equals',
    eq: 'equals',
    is: 'equals',

    '!=': 'not_equals',
    '<>': 'not_equals',
    not_equals: 'not_equals',
    neq: 'not_equals',
    is_not: 'not_equals',

    contains: 'contains',
    includes: 'contains',
    has: 'contains',

    not_contains: 'not_contains',
    does_not_contain: 'not_contains',

    '>': 'greater_than',
    gt: 'greater_than',
    greater_than: 'greater_than',
    more_than: 'greater_than',
    mayor_que: 'greater_than',

    '>=': 'greater_than_or_equal',
    gte: 'greater_than_or_equal',
    greater_than_or_equal: 'greater_than_or_equal',
    at_least: 'greater_than_or_equal',
    minimum: 'greater_than_or_equal',
    mayor_o_igual: 'greater_than_or_equal',

    '<': 'less_than',
    lt: 'less_than',
    less_than: 'less_than',

    '<=': 'less_than_or_equal',
    lte: 'less_than_or_equal',
    less_than_or_equal: 'less_than_or_equal',

    in: 'in',
    one_of: 'in',

    not_in: 'not_in',
    not_one_of: 'not_in',

    exists: 'exists',
    present: 'exists',

    not_exists: 'not_exists',
    missing: 'not_exists',
  };

  return map[op] || op;
}

function flattenValues(value: any): any[] {
  if (Array.isArray(value)) return value.flatMap(flattenValues);
  if (value === undefined || value === null) return [];
  return [value];
}

function getValueByPath(obj: any, path: string): any {
  if (!path) return undefined;

  if (path === 'currentMonth') {
    return String(new Date().getMonth() + 1).padStart(2, '0');
  }

  if (path === 'currentDate') {
    return new Date().toISOString().slice(0, 10);
  }

  const parts = path.split('.');

  function walk(current: any, index: number): any {
    if (current === undefined || current === null) return undefined;
    if (index >= parts.length) return current;

    const key = parts[index];

    if (Array.isArray(current)) {
      return current.map((item) => walk(item, index));
    }

    return walk(current[key], index + 1);
  }

  return walk(obj, 0);
}

function normalizeComparable(value: any): any {
  if (typeof value === 'string') return value.trim().toLowerCase();
  return value;
}

function compareSingleValue(actual: any, operator: string, expected: any): boolean {
  const actualNorm = normalizeComparable(actual);
  const expectedNorm = normalizeComparable(expected);

  switch (operator) {
    case 'equals':
      return actualNorm === expectedNorm;

    case 'not_equals':
      return actualNorm !== expectedNorm;

    case 'contains':
      return String(actualNorm ?? '').includes(String(expectedNorm ?? ''));

    case 'not_contains':
      return !String(actualNorm ?? '').includes(String(expectedNorm ?? ''));

    case 'greater_than':
      return toNumber(actual) > toNumber(expected);

    case 'greater_than_or_equal':
      return toNumber(actual) >= toNumber(expected);

    case 'less_than':
      return toNumber(actual) < toNumber(expected);

    case 'less_than_or_equal':
      return toNumber(actual) <= toNumber(expected);

    case 'in': {
      const expectedList = Array.isArray(expected) ? expected : [expected];
      return expectedList.map(normalizeComparable).includes(actualNorm);
    }

    case 'not_in': {
      const expectedList = Array.isArray(expected) ? expected : [expected];
      return !expectedList.map(normalizeComparable).includes(actualNorm);
    }

    case 'exists':
      return actual !== undefined && actual !== null && actual !== '';

    case 'not_exists':
      return actual === undefined || actual === null || actual === '';

    default:
      return false;
  }
}

function evaluateSingleCondition(
  condition: RuleCondition,
  quote: any
): { result: boolean; reason: string } {
  if (Array.isArray(condition?.conditions)) {
    const logic =
      String(condition.logic || 'AND').toUpperCase() === 'OR' ? 'OR' : 'AND';

    const childResults = condition.conditions.map((child) =>
      evaluateSingleCondition(child, quote)
    );

    const result =
      logic === 'OR'
        ? childResults.some((r) => r.result)
        : childResults.every((r) => r.result);

    return {
      result,
      reason: `Group ${logic}: ${childResults.map((r) => r.reason).join(' | ')}`,
    };
  }

  const field = condition?.field;
  const operator = normalizeOperator(condition?.operator);
  const expected = condition?.value;

  if (!field || !operator) {
    return {
      result: false,
      reason: `Invalid condition: ${JSON.stringify(condition)}`,
    };
  }

  const actualRaw = getValueByPath(quote, field);
  const actualValues = flattenValues(actualRaw);

  let result: boolean;

  if (operator === 'not_contains' || operator === 'not_in' || operator === 'not_equals') {
    result = actualValues.length
      ? actualValues.every((actual) => compareSingleValue(actual, operator, expected))
      : compareSingleValue(undefined, operator, expected);
  } else if (operator === 'exists') {
    result =
      actualValues.length > 0 &&
      actualValues.some((actual) => compareSingleValue(actual, operator, expected));
  } else if (operator === 'not_exists') {
    result =
      actualValues.length === 0 ||
      actualValues.every((actual) => compareSingleValue(actual, operator, expected));
  } else {
    result = actualValues.some((actual) =>
      compareSingleValue(actual, operator, expected)
    );
  }

  return {
    result,
    reason: `${field} ${operator} ${JSON.stringify(expected)}. Actual=${JSON.stringify(
      actualRaw
    )} => ${result ? 'matched' : 'not matched'}`,
  };
}

function evaluateRuleConditions(
  rule: any,
  quote: any
): { hasStructuredConditions: boolean; applies: boolean; reason: string } {
  const conditions = normalizeConditions(rule);

  if (conditions.length === 0) {
    return {
      hasStructuredConditions: false,
      applies: false,
      reason: 'Rule has no structured conditions. It should be inferred by AI.',
    };
  }

  const logic = normalizeRuleLogic(rule);

  const results = conditions.map((condition) =>
    evaluateSingleCondition(condition, quote)
  );

  const applies =
    logic === 'OR'
      ? results.some((r) => r.result)
      : results.every((r) => r.result);

  return {
    hasStructuredConditions: true,
    applies,
    reason: `Logic ${logic}. ${results
      .map((r, i) => `Condition ${i + 1}: ${r.reason}`)
      .join('. ')}`,
  };
}

function normalizeAction(action: any): RuleAction | string | null {
  const parsed = safeJsonParse(action);

  if (!parsed) return null;

  if (typeof parsed === 'string') {
    return parsed.trim() || null;
  }

  if (Array.isArray(parsed)) {
    const firstValid = parsed.map((item) => normalizeAction(item)).find(Boolean);
    return firstValid || null;
  }

  if (typeof parsed === 'object') {
    const allowedTypes = [
      'apply_discount',
      'apply_markup',
      'set_discount',
      'set_markup',
    ];

    const type = parsed.type || parsed.actionType || parsed.action_type;
    const rawValue = parsed.value ?? parsed.amount ?? parsed.percentage;
    const value = Number(rawValue);

    if (allowedTypes.includes(type) && Number.isFinite(value) && value > 0) {
      return {
        type,
        value,
        valueType:
          parsed.valueType === 'amount' || parsed.value_type === 'amount'
            ? 'amount'
            : 'percentage',
      };
    }
  }

  return null;
}

function normalizeRule(rule: any): EvaluatedRule {
  return {
    id: String(rule?.id ?? rule?.ruleId ?? rule?.rule_id ?? ''),
    name: String(rule?.name ?? rule?.ruleName ?? rule?.rule_name ?? ''),
    priority:
      typeof rule?.priority === 'number'
        ? rule.priority
        : Number(rule?.priority ?? 0) || 0,
    reason: String(rule?.reason ?? ''),
    action: normalizeAction(rule?.action ?? rule?.actions),
    description:
      typeof rule?.description === 'string' ? rule.description : null,
    stackable:
      typeof rule?.stackable === 'boolean'
        ? rule.stackable
        : typeof rule?.canStack === 'boolean'
          ? rule.canStack
          : typeof rule?.isStackable === 'boolean'
            ? rule.isStackable
            : undefined,
    exclusiveGroup:
      rule?.exclusiveGroup ||
      rule?.exclusive_group ||
      rule?.discountGroup ||
      rule?.discount_group ||
      null,
  };
}

function tryExpandNaturalLanguageRule(rule: any): any[] {
  const description = String(`${rule?.name || ''}. ${rule?.description || ''}`).trim();

  if (!description) return [rule];

  const expandedRules: any[] = [];

  const patterns = [
    /(?:buy|purchase|comprar|compra|comprando)\s+(?:more than|over|más de|mas de)\s+(\d+)\s+(?:units|unit|unidades|unidad).*?(?:get|give|receive|dar|aplicar|obtén|obten|recibe)\s+(\d+(?:\.\d+)?)\s*%/gi,

    /(?:buy|purchase|comprar|compra|comprando)\s+(\d+)\s+(?:or more|o más|o mas|or above|or greater|o superior).*?(?:get|give|receive|dar|aplicar|obtén|obten|recibe)\s+(\d+(?:\.\d+)?)\s*%/gi,

    /(\d+)\s+(?:units|unit|unidades|unidad)\s+(?:or more|o más|o mas|or above|or greater|o superior).*?(\d+(?:\.\d+)?)\s*%\s*(?:off|discount|descuento)/gi,

    /(?:more than|over|más de|mas de)\s+(\d+)\s+(?:units|unit|unidades|unidad).*?(\d+(?:\.\d+)?)\s*%\s*(?:off|discount|descuento)/gi,
  ];

  for (const pattern of patterns) {
    const matches = [...description.matchAll(pattern)];

    for (const match of matches) {
      const quantity = Number(match[1]);
      const discount = Number(match[2]);

      if (!Number.isFinite(quantity) || !Number.isFinite(discount)) continue;

      const alreadyExists = expandedRules.some(
        (r) =>
          r.conditions?.[0]?.value === quantity &&
          r.action?.value === discount
      );

      if (alreadyExists) continue;

      expandedRules.push({
        ...rule,
        id: `${rule.id || rule.rule_id || rule.ruleId}_${quantity}_${discount}`,
        name: `${rule.name || 'Volume Discount'} (${quantity}+ units => ${discount}%)`,
        conditions: [
          {
            field: 'totalQuantity',
            operator: 'greater_than_or_equal',
            value: quantity,
          },
        ],
        conditionLogic: 'AND',
        action: {
          type: 'apply_discount',
          value: discount,
          valueType: 'percentage',
        },
        stackable: false,
        exclusiveGroup: 'volume',
        description: rule.description,
        reason: `Expanded from natural language volume rule. Quantity threshold ${quantity}, discount ${discount}%.`,
      });
    }
  }

  return expandedRules.length ? expandedRules : [rule];
}

function normalizeAIResult(raw: any): AIResult {
  const appliedRules = Array.isArray(raw?.appliedRules)
    ? raw.appliedRules
        .map(normalizeRule)
        .filter((r: EvaluatedRule) => r.id && r.name)
    : [];

  const notAppliedRules = Array.isArray(raw?.notAppliedRules)
    ? raw.notAppliedRules
        .map((rule: any) => ({
          id: String(rule?.id ?? rule?.ruleId ?? rule?.rule_id ?? ''),
          name: String(rule?.name ?? rule?.ruleName ?? rule?.rule_name ?? ''),
          priority:
            typeof rule?.priority === 'number'
              ? rule.priority
              : Number(rule?.priority ?? 0) || 0,
          reason: String(rule?.reason ?? ''),
          description:
            typeof rule?.description === 'string' ? rule.description : null,
        }))
        .filter((r: any) => r.id && r.name)
    : [];

  return {
    appliedRules,
    notAppliedRules,
  };
}

function extractJsonFromText(text: string) {
  try {
    return JSON.parse(text);
  } catch {
    // continue
  }

  let match = text.match(/```json\s*([\s\S]*?)```/i);
  if (match) {
    try {
      return JSON.parse(match[1].trim());
    } catch {
      // continue
    }
  }

  match = text.match(/```\s*([\s\S]*?)```/);
  if (match) {
    try {
      return JSON.parse(match[1].trim());
    } catch {
      // continue
    }
  }

  match = text.match(/(\{[\s\S]*\})/);
  if (match) {
    try {
      return JSON.parse(match[1].trim());
    } catch {
      // continue
    }
  }

  throw new Error('AI response is not valid JSON');
}

async function evaluateRulesWithAI(
  businessRules: any[],
  quote: any
): Promise<AIResult> {
  if (!businessRules.length) {
    return {
      appliedRules: [],
      notAppliedRules: [],
    };
  }

  const now = new Date();
  const isoDate = now.toISOString();

  const prompt = `
You are an expert quoting assistant.

Evaluate the business rules against the quote.

Today's date is: ${isoDate}

Rules:
1. Return VALID JSON only.
2. Evaluate ALL business rules provided.
3. If a rule applies, include it in appliedRules.
4. If it does not apply, include it in notAppliedRules.
5. Prefer structured action objects.
6. Do not invent unsupported discounts or markups.
7. If the action is ambiguous, mark the rule as not applied.
8. Return ids and names exactly as received.
9. Understand English and Spanish.
10. Understand AND, OR, Y, O.
11. Preserve stackable and exclusiveGroup if present.

Allowed action types:
- apply_discount
- apply_markup
- set_discount
- set_markup

Allowed valueType:
- percentage
- amount

Quote helper fields:
- totalQuantity means total units across all quote items.

Return this exact JSON shape:

{
  "appliedRules": [
    {
      "id": "rule-id",
      "name": "Rule name",
      "priority": 1,
      "reason": "Why it applies.",
      "description": "original description if available",
      "stackable": true,
      "exclusiveGroup": null,
      "action": {
        "type": "apply_discount",
        "value": 10,
        "valueType": "percentage"
      }
    }
  ],
  "notAppliedRules": [
    {
      "id": "rule-id",
      "name": "Rule name",
      "priority": 1,
      "reason": "Why it does not apply.",
      "description": "original description if available"
    }
  ]
}

Business Rules:
\`\`\`json
${JSON.stringify(businessRules, null, 2)}
\`\`\`

Quote:
\`\`\`json
${JSON.stringify(quote, null, 2)}
\`\`\`

Return VALID JSON only. No markdown.
  `.trim();

  const aiResponse = await bedrockService.getCompletion({ prompt });
  const parsed = extractJsonFromText(aiResponse);

  return normalizeAIResult(parsed);
}

export async function evaluateBusinessRulesWithAI(
  businessRules: any[],
  quote: any
): Promise<AIResult> {
  const enrichedQuote = enrichQuote(quote);

  const expandedBusinessRules = (businessRules || []).flatMap((rule) =>
    tryExpandNaturalLanguageRule(rule)
  );

  const structuredApplied: EvaluatedRule[] = [];
  const structuredNotApplied: AIResult['notAppliedRules'] = [];
  const rulesForAI: any[] = [];

  for (const rule of expandedBusinessRules) {
    const evaluation = evaluateRuleConditions(rule, enrichedQuote);

    if (!evaluation.hasStructuredConditions) {
      rulesForAI.push(rule);
      continue;
    }

    const normalizedRule = normalizeRule({
      ...rule,
      reason: evaluation.reason,
    });

    if (!normalizedRule.id || !normalizedRule.name) {
      continue;
    }

    if (evaluation.applies) {
      if (normalizedRule.action) {
        structuredApplied.push({
          ...normalizedRule,
          reason: evaluation.reason,
        });
      } else {
        structuredNotApplied.push({
          id: normalizedRule.id,
          name: normalizedRule.name,
          priority: normalizedRule.priority,
          reason:
            evaluation.reason +
            '. Conditions matched, but no valid action was found.',
          description: normalizedRule.description,
        });
      }
    } else {
      structuredNotApplied.push({
        id: normalizedRule.id,
        name: normalizedRule.name,
        priority: normalizedRule.priority,
        reason: evaluation.reason,
        description: normalizedRule.description,
      });
    }
  }

  const aiResult = await evaluateRulesWithAI(rulesForAI, enrichedQuote);

  return {
    appliedRules: [...structuredApplied, ...aiResult.appliedRules],
    notAppliedRules: [...structuredNotApplied, ...aiResult.notAppliedRules],
  };
}