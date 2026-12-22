import initial from './referenceRates.json';

// These values are units of a currency for ONE euro. Cross-rates and
// estimates are computed by China Atlas. Reference only, never a bank quote.
export const ecbPage='https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html';
export const publishedCodes=Object.keys(initial.units) as (keyof typeof initial.units)[];
export type PublishedCode=keyof typeof initial.units;
export type RateSheet={date:string;units:Partial<Record<PublishedCode,number>>};
export const includedRates:RateSheet=initial;
export const dayMs=86400000;
export function validateRates(value:unknown,now=Date.now()):RateSheet|undefined{
  if(!value||typeof value!=='object')return;
  const {date,units}=value as RateSheet;
  if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$/.test(date)||!units||typeof units!=='object'||Array.isArray(units))return;
  const timestamp=Date.parse(date+'T00:00:00Z');
  if(!Number.isFinite(timestamp)||timestamp>now||new Date(timestamp).toISOString().slice(0,10)!==date)return;
  const result:RateSheet={date,units:{}};
  for(const code of publishedCodes){
    const n=units[code];
    if(n===undefined)continue;
    if(typeof n!=='number'||!Number.isFinite(n)||n<=0||n>1000000||
      n/initial.units[code]<.05||n/initial.units[code]>20)return;
    result.units[code]=n;
  }
  if(units.EUR!==1||!units.USD||!units.HKD||!units.CNY||!units.JPY||Object.keys(result.units).length<20)return;
  return result;
}
export function rateAge(sheet:RateSheet,now=Date.now()){
  return Math.floor((now-Date.parse(sheet.date+'T00:00:00Z'))/dayMs);
}
