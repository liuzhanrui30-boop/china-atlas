export type PassportGroup = 'visa-free' | 'transit' | 'other';
export type EntryOption = '30-day-visa-free' | '240-hour-transit' | 'tourist-visa';

export function checkEntryOption(group: PassportGroup, days: number, onward: boolean): EntryOption {
  if (!Number.isInteger(days) || days < 1) return 'tourist-visa';
  if (group === 'visa-free' && days <= 30) return '30-day-visa-free';
  if (group === 'transit' && onward && days <= 10) return '240-hour-transit';
  return 'tourist-visa';
}

// Rounded offline planning references, in CNY per unit of foreign currency.
export const currencyRates = { CNY: 1, USD: 7.0, EUR: 8.2, GBP: 9.4, AUD: 4.6, CAD: 5.1, JPY: .045, KRW: .0048, SGD: 5.5 } as const;
export type Currency = keyof typeof currencyRates;

export function convertCurrency(amount: number, from: Currency, to: Currency): number {
  return amount * currencyRates[from] / currencyRates[to];
}
