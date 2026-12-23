// Local only. The public regional route stays an eight-field record.
export type Timing = Record<string,{at?:number;minutes?:number;omitted?:boolean;first?:boolean}>;
export type DayTimes = Record<string,Timing>;
export function readTiming(raw:unknown):Timing {
  if(!raw||typeof raw!=='object')return {};
  const result:Timing={};
  for(const [id,v] of Object.entries(raw).slice(0,40)){
    if(!/^[a-z0-9:-]{1,80}$/i.test(id)||!v||typeof v!=='object')continue;
    const {at,minutes}=v;
    if(at!==undefined&&(!Number.isInteger(at)||at<0||at>=1440))continue;
    if(minutes!==undefined&&(!Number.isInteger(minutes)||minutes<5||minutes>720))continue;
    result[id]={at,minutes,...(v.omitted===true?{omitted:true}:{}),...(typeof v.first==='boolean'?{first:v.first}:{})};
  }
  return result;
}
export function readDayTimes(raw:unknown,dates:string[]):DayTimes|undefined{
  if(!raw||typeof raw!=='object')return;
  const entries=Object.entries(raw).filter(([date])=>dates.includes(date)).map(([date,values])=>[date,readTiming(values)]);
  return entries.length?Object.fromEntries(entries):undefined;
}
