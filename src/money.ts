import {amountRange,amountText} from './numberText';
import {publishedCodes,includedRates,validateRates,type RateSheet,type PublishedCode} from './rates';
import type {Band} from './estimate';

export const manualCodes=['MOP','TWD','VND','AED','RUB','PKR','SAR','BDT','EGP','KZT','LKR','NPR'] as const;
export type MoneyCode=PublishedCode|typeof manualCodes[number];
export const currencies:MoneyCode[]=Array.from(new Set<MoneyCode>([...publishedCodes,...manualCodes])).sort();
export const favorites:MoneyCode[]=['USD','EUR','GBP','AUD','CAD','SGD','JPY','KRW','HKD','CNY'];
export const localCurrencies=['CNY','HKD','MOP','TWD'] as const;
export type LocalCurrency=typeof localCurrencies[number];
export type MoneyState={currency?:MoneyCode;custom:Record<string,number>;table:RateSheet;checked?:number;stale?:boolean};
export const defaultMoney:MoneyState={custom:{},table:includedRates};

export function isCurrency(v:unknown):v is MoneyCode{
  return typeof v==='string'&&currencies.includes(v as MoneyCode);
}
export function currencyName(code:MoneyCode,lang:'en'|'zh'){
  try{
    return new Intl.DisplayNames([lang==='zh'?'zh-CN':'en'],{type:'currency'}).of(code)??code;
  }catch{return code}
}

export function readMoney(value:unknown,now=Date.now()):MoneyState{
  const v=(value&&typeof value==='object'?value:{}) as MoneyState;
  const parsed=validateRates(v.table,now);
  const useTable=parsed&&parsed.date>=includedRates.date;
  const checked=Number.isSafeInteger(v.checked)&&v.checked!>0&&v.checked!<=now&&useTable?v.checked:undefined;
  const currency=isCurrency(v.currency)?v.currency:undefined;
  const custom:Record<string,number>={};
  if(v.custom&&typeof v.custom==='object'&&!Array.isArray(v.custom)){
    for(const [k,n] of Object.entries(v.custom)){
      const [source,target]=k.split('/');
      if(isCurrency(source)&&isCurrency(target)&&source!==target&&k===source+'/'+target&&typeof n==='number'&&validRate(n))custom[k]=n;
    }
  }
  return {currency,table:useTable?parsed:includedRates,custom,checked,stale:!!checked&&v.stale===true};
}

export function validRate(n:number){return Number.isFinite(n)&&n>=.0000001&&n<=10000000}
export function parseRate(value:string){
  const normalized=value.normalize('NFKC').trim().replace(',','.');
  if(!/^(?:\d{1,8}(?:\.\d{1,8})?|\.\d{1,8})$/.test(normalized))return;
  const n=Number(normalized);
  if(validRate(n))return n;
}
export function rateValue(n:number){
  return n.toFixed(8).replace(/\.?0+$/,'');
}

// Stored as "1 home unit = n local". Reversing the two fields never
// creates a second, contradictory manual rate. No assumed pegs.
export function withManual(state:MoneyState,local:MoneyCode,home:MoneyCode,rate?:number){
  if(local===home||rate!==undefined&&!validRate(rate))return state;
  const custom={...state.custom};
  delete custom[home+'/'+local];delete custom[local+'/'+home];
  if(rate!==undefined)custom[home+'/'+local]=rate;
  return {...state,custom};
}
export function quote(state:MoneyState,from:MoneyCode,to:MoneyCode){
  if(from===to)return {factor:1,source:'same' as const};
  const forward=state.custom[from+'/'+to],reverse=state.custom[to+'/'+from];
  if(forward&&validRate(forward))return {factor:forward,source:'manual' as const};
  if(reverse&&validRate(reverse))return {factor:1/reverse,source:'manual' as const};
  const a=state.table.units[from as PublishedCode],b=state.table.units[to as PublishedCode];
  if(a&&b)return {factor:b/a,source:'ecb' as const};
}
export function convertedBand(state:MoneyState,currency:string,band:Band,home=state.currency):Band|undefined{
  if(!home||!isCurrency(currency)||currency===home)return;
  const rate=quote(state,currency,home);
  if(!rate)return;
  return [Math.floor(band[0]*rate.factor+1e-8),Math.ceil(band[1]*rate.factor-1e-8)];
}
export function dailyRange(band:Band,days:number,people:number):Band{
  const divisor=Math.max(1,days)*Math.max(1,people);
  return [Math.floor(band[0]/divisor),Math.ceil(band[1]/divisor)];
}
export function dailyText(state:MoneyState,currency:string,band:Band,days:number,people:number,zh=false){
  const count=Math.max(1,days)*Math.max(1,people);
  return convertedText(state,currency,[band[0]/count,band[1]/count],zh);
}

export function convertedText(state:MoneyState,currency:string,band:Band,zh=false){
  const numbers=convertedBand(state,currency,band);
  if(!numbers)return;
  return '≈ '+amountText(state.currency!,amountRange(numbers,zh));
}
export function capsByCurrency(state:MoneyState,home:MoneyCode,amount:number){
  const caps:Partial<Record<LocalCurrency,number>>={};
  if(!Number.isSafeInteger(amount)||amount<1||amount>99999999999)return caps;
  for(const local of localCurrencies){
    const rate=quote(state,home,local);
    if(rate)caps[local]=Math.floor(amount*rate.factor+1e-8);
  }
  return caps;
}
