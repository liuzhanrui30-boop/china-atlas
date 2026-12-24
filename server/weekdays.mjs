import {TripConflict} from './knowledge.mjs';
import {daysOf} from './trip-view.mjs';

const names=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'];
const weekday=/\b(?:sun|mon|tue(?:s)?|wed(?:nes)?|thu(?:rs?)?|fri|sat)(?:day)?\b|(?:周|星期|礼拜)[一二三四五六日天]/gi;
export function weekReferences(t,question){
  const dates=daysOf(t).map(d=>d.date);
  return Array.from(question.matchAll(weekday),([word])=>{
    const value=word.toLowerCase();
    const n=/[a-z]/.test(value)?names.findIndex(name=>name.startsWith(value.slice(0,3))):'日一二三四五六'.indexOf(value.at(-1).replace('天','日'));
    const days=dates.flatMap((date,i)=>new Date(date+'T00:00Z').getUTCDay()===n?[{date,day:i+1}]:[]);
    return {word,days};
  });
}

// Use the traveller's dates even if a recorded or live tool guessed a day
// number. A repeated weekday on a longer journey needs clarification.
export function resolveDays(name,args,refs,lang){
  if(!refs.length||!('day' in args))return args;
  const days=refs.map(({word,days})=>{
    if(days.length!==1)throw new TripConflict(lang==='zh'?
      word+'在行程中'+(days.length?'不止一次':'没有对应日期')+'。请指定具体日期。':
      (days.length?'There is more than one '+word:word+' is outside this trip')+'. Which date do you mean?');
    return days[0].day;
  });
  if(name==='swap_days'&&days.length===2)return {...args,day:days[0],otherDay:days[1]};
  if(name==='move_stop')return {...args,...(days.length===2?{day:days[0]}:{}),toDay:days.at(-1)};
  return days.length===1?{...args,day:days[0]}:args;
}
