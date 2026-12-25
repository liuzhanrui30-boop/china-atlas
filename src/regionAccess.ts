import {fullyClosed,regionalNoticeId} from './notices';
import {related} from './visit';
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

export function regionalClosure(key:string,date:string,closed=fullyClosed){
  return closed(related[key]??regionalNoticeId({key}),date);
}

export function possibleClosure(key:string,date:string){
  if(regionalClosure(key,date))return true;
  const weekday=guidance(key,date)?.weekday;
  return weekday!==undefined&&new Date(date+'T00:00:00Z').getUTCDay()===weekday;
}

const weekdays=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function accessFor(key:string,date:string,lang:Language){
  if(regionalClosure(key,date))return;
  const rule=guidance(key,date);
  if(!rule)return;
  const {weekday:w,url}=rule;
  const regular=w===undefined?'':lang==='zh'
    ? '通常周'+'日一二三四五六'[w]+'闭馆，节假日可能调整。'
    : 'Usually closed on '+weekdays[w]+'s. Holiday hours can vary. ';
  return {detail:regular+(lang==='zh'?rule.zh:rule.en),url};
}
