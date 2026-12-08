const { unitCost, snapshotCost, storedDecimal, quoteProfitability } = require('../dist/utils/quoteProfitability');

test('unit cost contract preserves known zero and refuses unknown or invalid evidence', () => {
  expect(unitCost(0)).toBe(0);
  expect(unitCost(20)).toBe(20);
  for (const cost of [null, undefined, '', '20', -1, NaN, Infinity]) expect(unitCost(cost)).toBeNull();
  expect(snapshotCost([{ costBasis: 20, quantity: 2 }, { costBasis: 20, quantity: 3 }])).toBe(100);
  expect(snapshotCost([{ costBasis: 20, quantity: 2 }, { costBasis: null, quantity: 3 }])).toBeNull();
  expect(snapshotCost([])).toBeNull();
  expect(snapshotCost([{ costBasis: 20, quantity: 0.001 }])).toBeNull();
  expect(unitCost(10.075)).toBe(10.08);
  expect(unitCost(19.995)).toBe(20);
  expect(storedDecimal(-10.075)).toBe(-10.08);
  expect(storedDecimal(1e-7)).toBe(0);
  expect(snapshotCost([{ costBasis: 1, quantity: 10.075 }])).toBe(10.08);
  expect(snapshotCost([{ costBasis: 0.25, quantity: 8.54 }])).toBe(2.14);
  expect(snapshotCost([{ costBasis: 10.075, quantity: 10.075 }])).toBe(101.61);
});

test.each([
  [398.5, 0, 0, 100, 298.5, 74.91],
  [358.65, 0, 0, 100, 258.65, 72.12],
  [40, 0, 0, 40, 0, 0],
  [200, 0, 0, 0, 200, 100],
  [200, 0, 0, 300, -100, -50],
  [0, 0, 0, 40, -40, null],
  [0, 0, 0, 0, 0, null],
  [200, 0, 0, null, null, null],
  [443.5, 40, 5, 100, 298.5, 74.91],
  [1, 0, 0, 0.145, 0.85, 85],
  [100, 0, 0, 10.075, 89.92, 89.92],
  [50, 0, 0, 101.6064, -51.61, -103.22],
])('saved total %s, tax %s, fees %s, cost %s produces profit %s and margin %s', (total, taxTotal, feesTotal, cost, margin, marginPercent) => {
  expect(quoteProfitability({ total, taxTotal, feesTotal }, cost)).toEqual({ margin, marginPercent });
});
