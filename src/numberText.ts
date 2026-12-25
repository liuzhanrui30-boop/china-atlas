// Group displayed amounts. Keep editable digits, saved values and store prices intact.
export function numberText(value:number,zh:boolean,options?:Intl.NumberFormatOptions){
  return value.toLocaleString(zh?'zh-CN':'en-US',options);
}
export function amountRange([low,high]:readonly [number,number],zh:boolean){
  return numberText(low,zh)+(low===high?'':'–'+numberText(high,zh));
}
