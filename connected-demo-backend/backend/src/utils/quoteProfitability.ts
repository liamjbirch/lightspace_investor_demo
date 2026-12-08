// Match PostgreSQL NUMERIC(12,2): decimal midpoint rounding, away from zero.
// Number.EPSILON cannot repair binary midpoint errors such as 10.075.
function divideRounded(value: bigint, divisor: bigint): bigint {
  const sign = value < 0n ? -1n : 1n;
  return sign * (((value < 0n ? -value : value) + divisor / 2n) / divisor);
}

function scaledDecimal(value: unknown): bigint | null {
  if (typeof value !== 'number' && typeof value !== 'string') return null;
  if (typeof value === 'number' && !Number.isFinite(value)) return null;
  const match = String(value).match(/^(-?)(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i);
  if (!match) return null;
  const fraction = match[3] || '';
  const coefficient = BigInt(match[2] + fraction) * (match[1] ? -1n : 1n);
  const shift = 2 - fraction.length + Number(match[4] || 0);
  return shift >= 0 ? coefficient * 10n ** BigInt(shift)
    : divideRounded(coefficient, 10n ** BigInt(-shift));
}

function decimalNumber(value: bigint): number | null {
  if (value > BigInt(Number.MAX_SAFE_INTEGER) || value < BigInt(Number.MIN_SAFE_INTEGER)) return null;
  const result = Number(value) / 100;
  // Do not invent a cent when converting an unusually large amount to JSON.
  return scaledDecimal(result) === value ? result : null;
}

export function storedDecimal(value: number): number | null {
  const scaled = scaledDecimal(value);
  return scaled === null ? null : decimalNumber(scaled);
}

export function unitCost(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? storedDecimal(value) : null;
}

export function snapshotCost(items: { costBasis?: number | null; quantity: number }[]): number | null {
  if (!items.length) return null;
  let extendedCost = 0n;
  for (const item of items) {
    const cost = unitCost(item.costBasis);
    const quantity = scaledDecimal(item.quantity);
    if (cost === null || quantity === null || quantity <= 0n) return null;
    // Unit costs are cents; stored quantities are hundredths of a unit.
    extendedCost += scaledDecimal(cost)! * quantity;
  }
  return decimalNumber(divideRounded(extendedCost, 100n));
}

export function quoteProfitability(
  quote: { total: number; taxTotal: number; feesTotal: number },
  cost: number | string | null,
): { margin: number | null; marginPercent: number | null } {
  const total = scaledDecimal(quote.total);
  const tax = scaledDecimal(quote.taxTotal);
  const fees = scaledDecimal(quote.feesTotal);
  const costCents = scaledDecimal(cost);
  if (total === null || tax === null || fees === null || costCents === null || costCents < 0n) {
    return { margin: null, marginPercent: null };
  }
  // Use saved selling amounts after discounts. Exclude separately recorded
  // tax and fees without changing their rates or recalculating quote prices.
  const revenue = total - tax - fees;
  const profit = revenue - costCents;
  const margin = decimalNumber(profit);
  return {
    margin,
    marginPercent: revenue > 0n && margin !== null
      ? decimalNumber(divideRounded(profit * 10000n, revenue)) : null,
  };
}
