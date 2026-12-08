export const knownNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

export const knownUnitCost = (value: unknown): number | null => {
  const cost = knownNumber(value);
  return cost !== null && cost >= 0 ? cost : null;
};

export const formatMargin = (value: number | null | undefined, digits = 1) =>
  knownNumber(value) === null ? 'Unknown' : `${value!.toFixed(digits)}%`;

export const formatGrossProfit = (value: number | null | undefined) =>
  knownNumber(value) === null ? 'Unknown' : `$${value!.toFixed(2)}`;
