// backend/src/routes/aiBusinessRules.ts
import { Router, Request, Response } from 'express';
import { evaluateBusinessRulesWithAI } from '../services/aiBusinessRulesService';
import { db } from '../services/databaseService';
import { getRequiredUserIdentifier } from '../utils/requestUser';

const router = Router();

type RuleActionObject = {
  type?: 'apply_discount' | 'apply_markup' | 'set_discount' | 'set_markup';
  value?: number;
  valueType?: 'percentage' | 'amount';
};

type AppliedRule = {
  id?: string;
  name?: string;
  priority?: number;
  reason?: string;
  action?: string | RuleActionObject | null;
  description?: string | null;
  stackable?: boolean;
  canStack?: boolean;
  isStackable?: boolean;
  exclusiveGroup?: string | null;
  exclusive_group?: string | null;
  discountGroup?: string | null;
  discount_group?: string | null;
};

function toNumber(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function normalizeTextAction(rule: AppliedRule): string | null {
  if (typeof rule.action === 'string' && rule.action.trim()) {
    return rule.action.trim();
  }

  if (typeof rule.description === 'string' && rule.description.trim()) {
    return rule.description.trim();
  }

  return null;
}

function parseActionFromText(text: string): RuleActionObject | null {
  const normalized = text.trim();

  let increaseMatch =
    normalized.match(/increase (?:the )?price(?:s)? by (\d+(?:\.\d+)?)%/i) ||
    normalized.match(/apply a (\d+(?:\.\d+)?)% markup/i) ||
    normalized.match(/incrementar (?:el )?precio(?:s)? en un (\d+(?:\.\d+)?)%/i) ||
    normalized.match(/aumentar (?:el )?precio(?:s)? en un (\d+(?:\.\d+)?)%/i) ||
    normalized.match(/aplicar un incremento del (\d+(?:\.\d+)?)%/i) ||
    normalized.match(/aplicar un aumento del (\d+(?:\.\d+)?)%/i);

  if (
    !increaseMatch &&
    (
      /markup/i.test(normalized) ||
      /increase/i.test(normalized) ||
      /incrementar/i.test(normalized) ||
      /aumentar/i.test(normalized)
    )
  ) {
    const percentMatch = normalized.match(/(\d+(?:\.\d+)?)%/);
    if (percentMatch) increaseMatch = percentMatch;
  }

  if (increaseMatch) {
    return {
      type: 'apply_markup',
      value: parseFloat(increaseMatch[1]),
      valueType: 'percentage',
    };
  }

  const discountMatch =
    normalized.match(/apply (\d+(?:\.\d+)?)% discount/i) ||
    normalized.match(/descuento del (\d+(?:\.\d+)?)%/i) ||
    normalized.match(/aplicar un descuento del (\d+(?:\.\d+)?)%/i) ||
    normalized.match(/(\d+(?:\.\d+)?)% discount/i) ||
    normalized.match(/discount of (\d+(?:\.\d+)?)%/i);

  if (discountMatch) {
    return {
      type: 'apply_discount',
      value: parseFloat(discountMatch[1]),
      valueType: 'percentage',
    };
  }

  return null;
}

function normalizeRuleAction(rule: AppliedRule): RuleActionObject | null {
  if (rule.action && typeof rule.action === 'object') {
    const typedAction = rule.action as RuleActionObject;

    if (
      typedAction.type &&
      ['apply_discount', 'apply_markup', 'set_discount', 'set_markup'].includes(typedAction.type) &&
      typeof typedAction.value === 'number' &&
      typedAction.value > 0
    ) {
      return {
        type: typedAction.type,
        value: typedAction.value,
        valueType: typedAction.valueType === 'amount' ? 'amount' : 'percentage',
      };
    }
  }

  const textAction = normalizeTextAction(rule);
  if (!textAction) return null;

  return parseActionFromText(textAction);
}

function calculateActionAmount(
  base: number,
  actionValue: number,
  valueType: 'percentage' | 'amount'
): number {
  if (valueType === 'amount') {
    return round2(actionValue);
  }

  return round2(base * (actionValue / 100));
}

function getRuleStackable(rule: AppliedRule): boolean {
  if (typeof rule.stackable === 'boolean') return rule.stackable;
  if (typeof rule.canStack === 'boolean') return rule.canStack;
  if (typeof rule.isStackable === 'boolean') return rule.isStackable;

  return true;
}

function getRuleExclusiveGroup(rule: AppliedRule): string | null {
  const group =
    rule.exclusiveGroup ||
    rule.exclusive_group ||
    rule.discountGroup ||
    rule.discount_group ||
    null;

  return group ? String(group) : null;
}

function getFilteredRulesForPricing(appliedRules: AppliedRule[]): AppliedRule[] {
  const alwaysApply: AppliedRule[] = [];
  const exclusiveGroups = new Map<string, AppliedRule[]>();

  for (const rule of appliedRules) {
    const action = normalizeRuleAction(rule);

    if (action?.type !== 'apply_discount') {
      alwaysApply.push(rule);
      continue;
    }

    const stackable = getRuleStackable(rule);
    const exclusiveGroup = getRuleExclusiveGroup(rule);

    if (stackable || !exclusiveGroup) {
      alwaysApply.push(rule);
      continue;
    }

    const current = exclusiveGroups.get(exclusiveGroup) || [];
    current.push(rule);
    exclusiveGroups.set(exclusiveGroup, current);
  }

  const bestExclusiveRules: AppliedRule[] = [];

  for (const [, rules] of exclusiveGroups) {
    const bestRule = rules
      .sort((a, b) => {
        const actionA = normalizeRuleAction(a);
        const actionB = normalizeRuleAction(b);

        return toNumber(actionB?.value, 0) - toNumber(actionA?.value, 0);
      })[0];

    if (bestRule) {
      bestExclusiveRules.push(bestRule);
    }
  }

  return [...alwaysApply, ...bestExclusiveRules];
}

function applyRuleActionsToQuote(quote: any, appliedRules: AppliedRule[]) {
  const updatedQuote = { ...quote };

  if (!Array.isArray(appliedRules)) return updatedQuote;

  const filteredRules = getFilteredRulesForPricing(appliedRules);

  const originalSubtotal = toNumber(updatedQuote.subtotal ?? updatedQuote.total, 0);

  updatedQuote.subtotal = round2(originalSubtotal);
  updatedQuote.discount = 0;
  updatedQuote.discountTotal = 0;
  updatedQuote.discountPercentage = 0;
  updatedQuote.increase = 0;
  updatedQuote.increaseTotal = 0;
  updatedQuote.increasePercentage = 0;

  let runningTotal = originalSubtotal;
  let totalDiscounts = 0;
  let totalIncrements = 0;
  let hasPriceAction = false;

  for (const rule of filteredRules) {
    const normalizedAction = normalizeRuleAction(rule);
    if (!normalizedAction) continue;

    const actionType = normalizedAction.type;
    const actionValue = toNumber(normalizedAction.value, 0);
    const valueType = normalizedAction.valueType || 'percentage';

    if (!actionType || actionValue <= 0) continue;

    if (actionType === 'apply_markup') {
      hasPriceAction = true;

      const increaseAmount = calculateActionAmount(
        runningTotal,
        actionValue,
        valueType
      );

      totalIncrements = round2(totalIncrements + increaseAmount);
      runningTotal = round2(runningTotal + increaseAmount);

      updatedQuote.increase = totalIncrements;
      updatedQuote.increaseTotal = totalIncrements;

      if (valueType === 'percentage') {
        updatedQuote.increasePercentage = actionValue;
      }

      updatedQuote.total = runningTotal;
      continue;
    }

    if (actionType === 'apply_discount') {
      hasPriceAction = true;

      const discountAmount = calculateActionAmount(
        runningTotal,
        actionValue,
        valueType
      );

      totalDiscounts = round2(totalDiscounts + discountAmount);
      runningTotal = round2(runningTotal - discountAmount);

      updatedQuote.discount = totalDiscounts;
      updatedQuote.discountTotal = totalDiscounts;

      if (valueType === 'percentage') {
        updatedQuote.discountPercentage = actionValue;
      }

      updatedQuote.total = runningTotal;
      continue;
    }

    if (actionType === 'set_markup') {
      hasPriceAction = true;

      const increaseAmount = calculateActionAmount(
        originalSubtotal,
        actionValue,
        valueType
      );

      totalIncrements = increaseAmount;

      updatedQuote.increase = increaseAmount;
      updatedQuote.increaseTotal = increaseAmount;

      if (valueType === 'percentage') {
        updatedQuote.increasePercentage = actionValue;
      }

      runningTotal = round2(originalSubtotal + increaseAmount - totalDiscounts);
      updatedQuote.total = runningTotal;
      continue;
    }

    if (actionType === 'set_discount') {
      hasPriceAction = true;

      const discountAmount = calculateActionAmount(
        originalSubtotal,
        actionValue,
        valueType
      );

      totalDiscounts = discountAmount;

      updatedQuote.discount = discountAmount;
      updatedQuote.discountTotal = discountAmount;

      if (valueType === 'percentage') {
        updatedQuote.discountPercentage = actionValue;
      }

      runningTotal = round2(originalSubtotal + totalIncrements - discountAmount);
      updatedQuote.total = runningTotal;
      continue;
    }
  }

  if (!hasPriceAction) {
    // Manual line discounts already exist. With no price action, preserve them.
    return { ...quote };
  }

  updatedQuote.discount = round2(totalDiscounts);
  updatedQuote.discountTotal = round2(totalDiscounts);
  updatedQuote.increase = round2(totalIncrements);
  updatedQuote.increaseTotal = round2(totalIncrements);
  updatedQuote.total = round2(runningTotal);

  return updatedQuote;
}

router.post('/evaluate-business-rules', async (req: Request, res: Response) => {
  try {
    const userId = getRequiredUserIdentifier(req);
    const { quote } = req.body;

    if (!userId) {
      return res.status(400).json({
        success: false,
        error: 'Missing user-id',
      });
    }

    if (!quote) {
      return res.status(400).json({
        success: false,
        error: 'Missing quote in request body',
      });
    }

    const businessRules = await db.getBusinessRulesQuote(userId);

    const result = await evaluateBusinessRulesWithAI(
      Array.isArray(businessRules) ? businessRules : [],
      quote
    );

    const appliedRulesSorted = Array.isArray(result.appliedRules)
      ? [...result.appliedRules].sort(
          (a, b) => toNumber(b.priority, 0) - toNumber(a.priority, 0)
        )
      : [];

    const updatedQuote = applyRuleActionsToQuote(quote, appliedRulesSorted);

    return res.json({
      success: true,
      data: {
        ...result,
        appliedRules: appliedRulesSorted,
        updatedQuote,
      },
    });
  } catch (error) {
    console.error('EVALUATE_BUSINESS_RULES_ERROR:', error);

    return res.status(500).json({
      success: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
});

export default router;
