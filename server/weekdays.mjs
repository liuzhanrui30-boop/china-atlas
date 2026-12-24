import {TripConflict} from './knowledge.mjs';
import {daysOf} from './trip-view.mjs';

const names=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
// A bare sun, sat, mon or wed can be part of a perfectly ordinary sentence.
const weekday=/\b(?:sunday|monday|tue(?:s(?:day)?)?|wednesday|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|saturday)\b|(?:周|星期|礼拜)[一二三四五六日天]/gi;
const numbered=/\b(?:days?\s*#?\s*(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty)|(?:\d+(?:st|nd|rd|th)|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth)\s+day|d\d{1,2})\b|第\s*[一二三四五六七八九十两零〇\d]+\s*[天日]/i;
const month='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const writtenDate=new RegExp('\\b(?:'+month+'\\.?\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?'+month+'|\\d{1,2}(?:st|nd|rd|th))\\b','i');
const numericDate=/(?:^|[^\d])(?:\d{4}[-/.])?\d{1,2}[-/.]\d{1,2}(?!\d)|[一二三四五六七八九十廿零〇\d]+\s*(?:月\s*[一二三四五六七八九十廿零〇\d]+|日|号)/;
export function weekReferences(t,question){
  const dates=daysOf(t).map(d=>d.date);
  return Array.from(question.matchAll(weekday),([word])=>{
    const value=word.toLowerCase();
    const n=/[a-z]/.test(value)?names.findIndex(name=>name.startsWith(value.slice(0,3))):'日一二三四五六'.indexOf(value.at(-1).replace('天','日'));
    const days=dates.flatMap((date,i)=>new Date(date+'T00:00Z').getUTCDay()===n?[{date,day:i+1}]:[]);
    return {word,days};
  });
}

// Keep the full reference table in the prompt. Correct a guessed day only
// for one unqualified weekday. In a move that weekday names the destination.
export function resolveDays(name,args,refs,lang,question='',trip){
  if(refs.length!==1||!('day' in args)||numbered.test(question)||writtenDate.test(question)||numericDate.test(question))return args;
  const [{word,days}]=refs;
  // A source sight identifies its day. An incidental arrival weekday must
  // not override that evidence. A move still needs its destination resolved.
  if(trip&&args.id&&name!=='move_stop'){
    const route=daysOf(trip),id=args.id.replace(/^(?:move|visit|resume):/,'');
    if(route[args.day-1]?.stops.includes(id)&&!days.some(d=>route[d.day-1].stops.includes(id)))return args;
  }
  if(days.length!==1)throw new TripConflict(lang==='zh'?
    word+'在行程中'+(days.length?'不止一次':'没有对应日期')+'。请指定具体日期。':
    (days.length?'There is more than one '+word:word+' is outside this trip')+'. Which date do you mean?');
  return {...args,[name==='move_stop'?'toDay':'day']:days[0].day};
}
