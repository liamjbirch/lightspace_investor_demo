// Match the original customer-copy renderer. Display saved values without recalculation.
export const nativeQuoteMoney = (value: number, currency: string) => new Intl.NumberFormat('en-US', {
  style: 'currency', currency, minimumFractionDigits: 2, maximumFractionDigits: 20,
}).format(value === 0 ? 0 : value);
export const nativeQuoteQuantity = (value: number) => new Intl.NumberFormat('en-US', { maximumFractionDigits: 20 }).format(value);

export const nativeDate = (value: string) => new Date(value).toLocaleString('en-US', { timeZone: 'UTC', timeZoneName: 'short' });
