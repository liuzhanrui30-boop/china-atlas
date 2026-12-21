import access from './regionAccess.json';
import type {Language} from './language';

type Guidance={en:string;zh:string;url?:string;weekday?:number;from?:string;until?:string};
const byKey:Record<string,Guidance>=access;

// Rules belong to a venue and branch. Absence of a rule does not imply open.
function guidance(key:string,date:string){
  const rule=Object.hasOwn(byKey,key)?byKey[key]:undefined;
  if(!rule||(rule.from&&date<rule.from)||(rule.until&&date>rule.until))return;
  return rule;
}

export function possibleClosure(key:string,date:string){
  const weekday=guidance(key,date)?.weekday;
  return weekday!==undefined&&new Date(date+'T00:00:00Z').getUTCDay()===weekday;
}

const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function accessFor(key:string,date:string,lang:Language){
  const rule=guidance(key,date);
  if(!rule)return;
  const {weekday:w,url}=rule;
  const regular=w===undefined?'':lang==='zh'
    ? '通常周'+'日一二三四五六'[w]+'闭馆，节假日可能调整。'
    : 'Usually closed on '+weekdays[w]+'s. Holiday hours can vary. ';
  return {detail:regular+(lang==='zh'?rule.zh:rule.en),url};
}
