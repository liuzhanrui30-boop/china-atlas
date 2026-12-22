export type PassportGroup = 'visa-free' | 'transit' | 'other';
export type EntryOption = '30-day-visa-free' | '240-hour-transit' | 'tourist-visa';

export function checkEntryOption(group: PassportGroup, days: number, onward: boolean): EntryOption {
  if (!Number.isInteger(days) || days < 1) return 'tourist-visa';
  if (group === 'visa-free' && days <= 30) return '30-day-visa-free';
  if (group === 'transit' && onward && days <= 10) return '240-hour-transit';
  return 'tourist-visa';
}

// Backward-compatible offline converter for other consumers of this module.
// UI amounts use the saved preference and refreshed table in moneyStore.
import rates from './referenceRates.json';
export type Currency=keyof typeof rates.units;
export const currencyRates=Object.fromEntries(Object.entries(rates.units).map(([code,n])=>[code,rates.units.CNY/n])) as Record<Currency,number>;

export function convertCurrency(amount: number, from: Currency, to: Currency): number {
  return amount * currencyRates[from] / currencyRates[to];
}
