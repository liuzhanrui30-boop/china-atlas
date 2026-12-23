import words from './conversation.json';
import labels from './talkLabels.json';
import {quickPairs} from './quickTranslate';
import {phrases} from './phrases';
import {read,write} from './storage';

const prompts=['price','waitFor','ticket','checkout','roomReady','menu','exit','book','lift','charge','today','taxi','together','receipt'] as const;
const answers=['yes','no','wait','unsure','left','right','straight','back','up','down','follow','here',
  'counter','show','ready','later','sold','closed','cash','received','unpaid','full','true','false','required','walkin'] as const;
const digits=['platform','gate','floor','minutes','amount','clock'] as const;
export type Reply=typeof answers[number];
export type Field=typeof digits[number];
type Key=keyof typeof words;
export const say=(key:Key,lang:string)=>words[key][lang as keyof typeof words.yes]??words[key].en;
const py=[
  'Qǐngwèn rùkǒu zài nǎlǐ?','Kěyǐ yòng hùzhào yùyuē ma?','Qǐngwèn zài nǎge zhàntái?','Kěyǐ shuākǎ ma?',
  'Qǐng dài wǒ qù zhège dìzhǐ.','Qǐngwèn xǐshǒujiān zài nǎlǐ?','Qǐng bāng wǒ xiě xiàlái.','Wǒ bú huì shuō Zhōngwén.',
  'Qǐngwèn dìtiě rùkǒu zài nǎlǐ?','Qǐng zài dìtú shàng zhǐ gěi wǒ kàn.','Wǒ yùdìng le fángjiān.','Wǒ kěyǐ bǎ xíngli jìcún zài zhèlǐ ma?',
  'Kěyǐ fù xiànjīn ma?','Qǐngwèn shōudào fùkuǎn le ma?','Qǐng bú yào fàng làjiāo.','Qǐng gěi wǒ yì bēi shuǐ.',
  'Wǒ xūyào bāngzhù.','Qǐng bāng wǒ jiào jiùhùchē!',
];

export function talkLabels(lang:string,zh=false){
  const language=(zh?'zh':lang) as keyof typeof labels.ask;
  return (key:keyof typeof labels)=>labels[key][language]??labels[key].en;
}
export const categories=[
  {label:'essentials',ids:[7,5,0,6,18,19,26,27]},
  {label:'transport',ids:[4,2,8,9,24,29]},
  {label:'hotel',ids:[10,11,14,15,21,22,23,30]},
  {label:'pay',ids:[3,12,13,31]},
  {label:'tickets',ids:[1,20,25,28]},
  {label:'help',ids:[16,17]},
] as const;
export type Question={id:number;visitor:string;chinese:string;py:string};
export function questions(lang:string):Question[]{
  const basic=quickPairs(lang,false).map(([visitor,chinese],id)=>({visitor,chinese,id,py:py[id]!}));
  return [...basic,...prompts.map((key,i)=>({id:i+basic.length,visitor:say(key,lang),chinese:say(key,'zh'),py:say(key,'py')}))];
}
const norm=(s:string)=>s.normalize('NFKC').trim().toLowerCase().replace(/[？?¿。.!！؟।\s’']/g,'');
export function offlineMatch(lang:string,reverse:boolean,q:string){
  const text=norm(q);
  if(!text)return;
  const field=reverse?'chinese':'visitor';
  const known=questions(lang).find(row=>norm(row[field])===text);
  if(known)return known;
  if(reverse){
    const reply=answers.find(k=>norm(say(k,'zh'))===text);
    if(reply)return {id:-1,visitor:say(reply,lang),chinese:say(reply,'zh'),py:say(reply,'py')};
  }
  if(lang==='en'){
    const pair=Object.values(phrases).flat().find(item=>norm(item[reverse?1:0])===text);
    if(pair)return {id:-1,visitor:pair[0],chinese:pair[1],py:pair[2]};
  }
}

const directions:Reply[]=['straight','left','right','back','up','down','here','follow'];
const basic:Reply[]=['yes','no','wait','unsure'];
const commonAnswers:Partial<Record<number,Reply[]>>={
  0:directions,1:['yes','no','counter','sold'],2:['counter','follow','unsure','wait'],
  3:['yes','no','cash','unsure'],4:['yes','no','wait','unsure'],5:directions,8:directions,9:['yes','no','here','wait'],
  10:['show','ready','later','counter'],11:basic,12:['yes','no','cash','unsure'],13:['received','unpaid','wait','unsure'],
  14:basic,15:basic,16:['follow','counter','wait','unsure'],17:['yes','no','wait','unsure'],
  18:['wait','counter','sold','unsure'],19:['wait','full','closed','unsure'],20:['counter','show','here','follow'],
  21:['counter','wait','unsure','show'],22:['ready','later','show','wait'],23:['yes','no','here','wait'],
  24:directions,25:['required','walkin','sold','unsure'],26:directions,28:['true','false','counter','show'],
  29:directions,30:['yes','no','full','wait'],
};
const fields:Partial<Record<number,Field[]>>={
  0:['floor'],1:['clock'],2:['platform','gate'],3:['amount'],4:['minutes','amount'],5:['floor'],8:['minutes'],
  10:['clock','minutes'],11:['clock','amount'],12:['amount'],13:['amount'],15:['amount'],
  18:['amount'],19:['minutes','clock'],20:['gate'],21:['clock'],22:['minutes','clock'],24:['floor'],
  25:['clock'],26:['floor'],28:['clock'],29:['minutes'],30:['minutes'],31:['amount'],
};
export const replyChoices=(index:number)=>({options:commonAnswers[index]??basic,numbers:fields[index]??[]});

export const cashCodes=['CNY','HKD','MOP','TWD'] as const;
export function answerNumber(kind:Field,input:string,currency:string='CNY'){
  const value=input.normalize('NFKC').trim().toUpperCase().replace(/٫/g,'.').replace(/[٠-٩۰-۹०-९๐-๙]/g,digit=>{
    const n=digit.charCodeAt(0);
    return String(n-(n>=0x0e50?0x0e50:n>=0x0966?0x0966:n>=0x06f0?0x06f0:0x0660));
  });
  switch(kind){
    case 'minutes':return /^(?:0|[1-9]\d{0,2})$/.test(value)?value:undefined;
    case 'clock':{
      const t=/^([01]?\d|2[0-3]):?([0-5]\d)$/.exec(value);
      return t?t[1]!.padStart(2,'0')+':'+t[2]:undefined;
    }
    case 'floor':return /^(?:B[1-9]\d?|[1-9]\d{0,2}|G|L[1-9]\d?)$/.test(value)?value:undefined;
    case 'gate':
    case 'platform':return /^(?:[A-Z]?\d{1,3}[A-Z]?|[A-Z])$/.test(value)?value:undefined;
    case 'amount':
      if(!cashCodes.some(code=>code===currency))return;
      if(!/^(?:0|[1-9]\d{0,5})(?:[.,]\d{1,2})?$/.test(value))return;
      return currency+' '+value.replace(',','.');
  }
}

export {phraseKey} from './phraseKey';
import {phraseKey} from './phraseKey';
// Only allowlist indexes are stored. Never persist typed text, photos or replies.
const cleanList=(raw:unknown)=>Array.isArray(raw)?[...new Set(raw.filter((v):v is number=>
  typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<py.length+prompts.length))]:[];
export function starredPhrases(){
  try{return cleanList(JSON.parse(read(phraseKey)??'[]'))}catch{return []}
}
export function savePhrases(choices:number[]){
  try{write(phraseKey,JSON.stringify(cleanList(choices)));return true}catch{return false}
}
