// Group displayed amounts. Keep editable digits, saved values and store prices intact.
export function numberText(value:number,zh:boolean,options?:Intl.NumberFormatOptions){
  return value.toLocaleString(zh?'zh-CN':'en-US',options);
}
export function amountRange([low,high]:readonly [number,number],zh:boolean){
  return numberText(low,zh)+(low===high?'':'–'+numberText(high,zh));
}

// Local price signs belong to the display layer. Keep ISO codes in all records.
const signs:Readonly<Record<string,string>>={CNY:'¥',HKD:'HK$',MOP:'MOP$',TWD:'NT$'};
export function currencySign(code:string){
  return Object.hasOwn(signs,code)?signs[code]!:code;
}
export function amountText(code:string,amount:string){
  const sign=currencySign(code);
  return sign+(sign===code?' ':'')+amount;
}
