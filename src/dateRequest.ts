import {chinaDate,nextDate} from './planner';
import {daysBetween,lastArrival} from './dates';
import {holidaysIn,type HolidayKind} from './holidays';

export const windowMessages={
  unclear:'Which day do you mean? Write the month in words or use YYYY-MM-DD.',
  invalid:'Enter a real date in YYYY-MM-DD format.',
  past:'Choose today or a future arrival date.',
  end:'Check the dates and trip length. Count both arrival and departure days.',
  length:'The new dates would change the length of this draft. Give the arrival date alone or change the trip length first.',
  closed:'Those dates conflict with a stop in this draft. Your dates are unchanged. Try a nearby arrival or move the stop first.',
  many:'Please give one arrival and one departure date for this trip.',
  fit:'These dates do not fit the route. Change the stops or dates to keep the booked travel window.',
  about:'You gave a month or holiday, so I picked an arrival day. Change it any time.',
  inferred:'I used the next occurrence of this date in China. Check the year before saving.',
} as const;
export type DateIssue=keyof Omit<typeof windowMessages,'inferred'|'about'|'length'|'closed'>;
export type TravelWindow={
  start?:string;end?:string;days?:number;issue?:DateIssue;inferred?:boolean;
  // Suppress date tokens while reading number of days or nights.
  rest:string;
};
type Part={m:number;d:number;y?:number};
type Token={start:number;end:number;parts:Part[];issue?:DateIssue};
const months=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
const monthName='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const month=(v:string)=>months.indexOf(v.toLowerCase().slice(0,3))+1;
const span=String.raw`\s*(?:-|–|—|~|至|到|to|through|until)\s*`;
const day=String.raw`(\d{1,2})(?:st|nd|rd|th)?`;
const suffix=String.raw`(?:\s*,?\s+(\d{4}))?(?![\da-z])`;
const part=(m:string|number,d:string,y?:string):Part=>({m:Number(m),d:Number(d),y:y===undefined?undefined:Number(y)});
const iso=(y:number,p:Part)=>String(y).padStart(4,'0')+'-'+String(p.m).padStart(2,'0')+'-'+String(p.d).padStart(2,'0');
function valid(date:string){
  const value=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(value)&&new Date(value).toISOString().slice(0,10)===date;
}

function readTokens(q:string){
  const found:Token[]=[];
  // Longer forms go first. No locale-dependent Date.parse on traveler input.
  function scan(pattern:RegExp,read:(match:RegExpMatchArray)=>Part[]|DateIssue){
    for(const match of q.matchAll(pattern)){
      const start=match.index!,end=start+match[0].length;
      if(found.some(t=>start<t.end&&end>t.start))continue;
      if(start>0&&/\d/.test(q[start-1]!)&&/^\d/.test(match[0]))continue;
      const entry=read(match);
      found.push({start,end,parts:typeof entry==='string'?[]:entry,issue:typeof entry==='string'?entry:undefined});
    }
  }
  scan(/(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?!\d)/g,m=>[part(m[2]!,m[3]!,m[1])]);
  scan(new RegExp(String.raw`(?:(\d{4})年)?(\d{1,2})月(\d{1,2})(?:日|号)?`+span+
    String.raw`(?:(\d{4})年)?(?:(\d{1,2})月)?(\d{1,2})(?:日|号)?(?!\d|月|年)`,'g'),
    m=>[part(m[2]!,m[3]!,m[1]),part(m[5]??m[2]!,m[6]!,m[4])]);
  scan(/(?:(\d{4})年)?(\d{1,2})月(\d{1,2})(?:日|号)?(?!\d)/g,m=>[part(m[2]!,m[3]!,m[1])]);
  const mo='('+monthName+')\\.?';
  // Examples include May 1–5, 2027 and 28 Dec – 2 Jan 2028.
  scan(new RegExp('\\b'+mo+'\\s+'+day+span+'(?:'+mo+'\\s+)?'+day+suffix,'gi'),
    m=>[part(month(m[1]!),m[2]!),part(month(m[3]??m[1]!),m[4]!,m[5])]);
  scan(new RegExp('\\b'+day+'(?:\\s+'+mo+')?'+span+day+'\\s+'+mo+suffix,'gi'),
    m=>[part(month(m[2]??m[4]!),m[1]!),part(month(m[4]!),m[3]!,m[5])]);
  scan(new RegExp('\\b'+mo+'\\s+'+day+suffix,'gi'),m=>[part(month(m[1]!),m[2]!,m[3])]);
  scan(new RegExp('\\b'+day+'\\s+(?:of\\s+)?'+mo+suffix,'gi'),m=>[part(month(m[2]!),m[1]!,m[3])]);
  scan(/\b(\d{1,2})([/-])(\d{1,2})\2(\d{4})\b/g,m=>{
    const a=Number(m[1]),b=Number(m[3]);
    if(a<=12&&b<=12&&a!==b)return 'unclear';
    return [a>12?part(b,m[1]!,m[4]):part(a,m[3]!,m[4])];
  });
  return found.sort((a,b)=>a.start-b.start);
}

export function travelWindow(value:string,today=chinaDate()):TravelWindow{
  const q=value.trim().normalize('NFKC').replace(/,([0-9]{4})\b/g,', $1');
  const tokens=readTokens(q);
  let rest=q;
  for(const token of [...tokens].reverse())rest=rest.slice(0,token.start)+' '+rest.slice(token.end);
  const invalid=(issue:DateIssue):TravelWindow=>({issue,rest});
  const problem=tokens.find(t=>t.issue);
  if(problem?.issue)return invalid(problem.issue);
  const parts=tokens.flatMap(t=>t.parts);
  if(parts.length>2)return invalid('many');
  if(/\d+月|\b\d{1,2}\/\d{1,2}\b/u.test(rest)||new RegExp('\\b'+monthName+'\\.?\\s+(?:\\d{1,4}\\b)','i').test(rest))return invalid('unclear');
  if(!parts.length){
    const start=/\btoday\b|今天/i.test(q)?today:/\btomorrow\b|明天/i.test(q)?nextDate(today,1):undefined;
    if(!start&&/\b(?:next|this) (?:month|weekend|week|year)\b|下个?月|明年|下周|下星期|本周末/iu.test(q))return invalid('unclear');
    if(!start&&new RegExp('(?:\\b(?:in|for|from|around|during|this|next)\\s+'+monthName+'\\b|\\b'+monthName+'\\s*$)','i').test(q))return invalid('unclear');
    return {start,rest};
  }
  const [first,last]=parts as [Part,Part?];
  const rollover=!!last&&first.m>last.m;
  const current=Number(today.slice(0,4));
  const relative=/\bnext year\b|明年/i.test(rest)?current+1:/\bthis year\b|今年/i.test(rest)?current:undefined;
  const implicit=first.y===undefined&&last?.y===undefined&&relative===undefined;
  let year=first.y??(last?.y===undefined?relative??current:last.y-(rollover?1:0));
  let start=iso(year,first);
  if(implicit){
    // Leap day may be four years away. Invalid month/day pairs still fail.
    for(let n=0;n<8&&(start<today||!valid(start));n++)start=iso(++year,first);
  }
  if(!valid(start)||start>lastArrival)return invalid('invalid');
  if(start<today)return invalid('past');
  if(!last)return {start,rest,inferred:implicit};
  const end=iso(last.y??year+(rollover?1:0),last);
  if(!valid(end))return invalid('invalid');
  const days=daysBetween(start,end)+1;
  if(days<1||days>30)return invalid('end');
  return {start,end,days,rest,inferred:implicit};
}

const counts = ['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve',
  'thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen','twenty'];
export function durationDays(duration:string):number|undefined{
  const written = duration.match(/\b([a-z]+|\d+)[\s-]*(days?|weeks?)\b/i);
  if (written) {
    const count = written[1]!.toLowerCase();
    const n = count === 'a' ? 1 : /^\d+$/.test(count) ? Number(count) : counts.indexOf(count);
    if (n >= 0) return n * (/week/i.test(written[2]!) ? 7 : 1);
  }
  const digits = duration.match(/(\d+)\s*[-–]?\s*(?:days?\b|天|日)/iu)?.[1];
  if (digits) return Number(digits);
  const number = duration.match(/([一二两三四五六七八九十]{1,3})\s*(?:天|日)/u)?.[1];
  if (!number) return;
  const digit = (value = '') => value ? (value === '两' ? 2 : '一二三四五六七八九'.indexOf(value) + 1) : 0;
  const [tens, units] = number.split('十');
  return units === undefined ? digit(tens) || 7 : (digit(tens) || 1) * 10 + digit(units);
}

// A single trip-wide night count includes a departure day. When several
// cities have their own stays, leave the allocation to the itinerary editor.
function nightCount(raw:string){
  const nights=Array.from(raw.matchAll(/\b(\d+|[a-z]+)[\s-]*nights?\b|(\d+|[一二两三四五六七八九十]{1,3})\s*晚/gi));
  if(nights.length!==1)return;
  const text=nights[0]![0];
  if(/\b(?:extra|another|additional|more|one more)\s+nights?\b|多住|每晚|再住/iu.test(raw))return;
  if(text.endsWith('晚')&&/晚上|晚餐|晚饭|晚间|晚上好/.test(raw))return;
  return durationDays(text.replace(/nights?/i,'days').replace(/晚/,'天'));
}

export function tripTiming(query:string,today=chinaDate()){
  const span=travelWindow(query,today);
  const count=durationDays(span.rest);
  const nights=nightCount(span.rest);
  const length=span.days??count??(nights===undefined?undefined:nights+1);
  if(!span.issue&&span.days!==undefined&&count!==undefined&&span.days!==count)span.issue='end';
  if(!span.issue&&nights!==undefined&&length!==nights+1&&
    !/(?:nights? (?:in|at|near) |住在)/iu.test(span.rest))span.issue='end';
  return {...span,length};
}

const parts:[RegExp,number][]=[[/early|beginning|start of|初|上旬/iu,5],[/late|end of|底|末|下旬/iu,21],[/mid|中/iu,15]];
const monthOnly=new RegExp('(?:\\b(early|mid|late|(?:the )?(?:beginning|start|end|middle) of)[- ]+)?\\b(?:(?:in|during|for|around|this|next|from)\\s+)?('+monthName+')\\b\\.?(?:,?\\s+(\\d{4}))?(?!\\s*\\d)','giu');
const zhMonth=/(?:(\d{4})年|(明年|今年))?(\d{1,2})月(?:份)?(初|中旬|中|上旬|下旬|底|末)?(?!\d)/u;
const festivals:[RegExp,HolidayKind][]=[[/\b(?:national day|golden week)\b|国庆|十一(?:假期|黄金周|期间)/iu,'national'],
  [/\b(?:chinese new year|lunar new year|spring festival)\b|春节|过年/iu,'spring'],[/\b(?:labou?r day|may day)\b|五一/iu,'labour']];
/** For a new plan, a month or a holiday is enough. Pick a day and say so instead of asking. */
export function looseTiming(query:string,today=chinaDate()):ReturnType<typeof tripTiming>&{about?:boolean}{
  const strict=tripTiming(query,today);
  if(strict.start||strict.issue&&strict.issue!=='unclear')return strict;
  const q=query.normalize('NFKC');
  const place=(index:number,text:string,date:string)=>{
    const timing=tripTiming(q.slice(0,index)+' '+date+' '+q.slice(index+text.length),today);
    return timing.issue?strict:{...timing,inferred:false,about:true};
  };
  const zh=q.match(zhMonth);
  // “may” and “march” are also ordinary words, so ask for a year or a preposition.
  const en=Array.from(q.matchAll(monthOnly)).find(m=>m[1]||m[3]||/^(?:in|during|for|around|this|next|from)\s/i.test(m[0])||!/^(?:may|march|mar)$/i.test(m[2]!));
  const found=en?{index:en.index,text:en[0],m:month(en[2]!),y:en[3],when:en[1]??''}:zh?{index:zh.index!,text:zh[0],m:Number(zh[3]),y:zh[1],when:zh[4]??'',next:zh[2]==='明年'}:undefined;
  if(found&&found.m>=1&&found.m<=12){
    const d=parts.find(([rule])=>rule.test(found.when))?.[1]??10;
    const now=Number(today.slice(0,4));
    let year=found.y?Number(found.y):now+(found.next||/\bnext year\b|明年/iu.test(q)?1:0);
    let date=iso(year,{m:found.m,d});
    // The middle of the current month may already have passed.
    if(date<today&&date.slice(0,7)===today.slice(0,7))date=nextDate(today,3);
    if(date<today&&!found.y)date=iso(++year,{m:found.m,d});
    if(date>=today)return place(found.index,found.text,date);
    return strict;
  }
  if(strict.issue||/\b(?:after|before|avoid(?:ing)?|not (?:in|during|over)|except)\b|避开|之后|以后|过后|之前|不(?:要|在|赶)/iu.test(q))return strict;
  const festival=festivals.find(([rule])=>rule.test(q));
  if(!festival)return strict;
  const now=Number(today.slice(0,4)),match=q.match(festival[0])!;
  const next=[now,now+1].flatMap(holidaysIn).find(h=>h.id.startsWith(festival[1])&&h.from>=today);
  return next?place(match.index!,match[0],next.from):strict;
}

export function requestedDays(query:string){return tripTiming(query).length;}

// Match only explicit draft rescheduling requests. Never interpret a train
// time, a day edit, or a general question about the weather as a new arrival.
export function requestedArrival(q:string){
  const input=q.trim().replace(/[.!。！]+$/u,'');
  const verb=/^(?:(?:please )?(?:start|begin|arrive|move|shift|change|reschedule|from|(?:my |our |the )?trip starts?)(?: (?:my |our |the )?(?:start date|dates?|trip|arrival date|arrival|itinerary))?(?: (?:on|to|from|for))?\s+|(?:请|帮我)?(?:出发日期|出发日|抵达日期|抵达日|日期|行程)?(?:改为|改到|改成|调整到|推迟到|从))/iu;
  const value=input.replace(verb,'').replace(/(?:开始|出发|抵达)$/u,'').trim();
  const span=travelWindow(value);
  if(span.issue==='unclear'&&(verb.test(input)||/^\d{1,2}\/\d{1,2}$/.test(input)))return span;
  if((!span.start&&!span.issue)||span.rest.replace(/(?:\b(?:tomorrow|today|to|through|until|from|this year|next year)\b|明天|今天|明年|今年|到|至|[\s,，~—–-])/giu,''))return;
  return span;
}
