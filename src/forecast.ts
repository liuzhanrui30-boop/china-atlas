import {type ForecastId} from './forecastPoints';
import {forecastUrl} from './services';

export type WindowReading={from:number;to:number;mm:number};
export type DayReading=WindowReading&{date:string;low:number;high:number;periods?:WindowReading[]};
export type WeatherReport={day:DayReading;checked:number;stale:boolean};
const hour=3600000;

function validWindow(v:WindowReading){
  return v&&Number.isInteger(v.from)&&Number.isInteger(v.to)&&v.from>=8&&v.to<=20&&v.from<v.to&&
    Number.isFinite(v.mm)&&v.mm>=0&&v.mm<=24000;
}
export function readWeather(value:unknown,date:string,now=Date.now()):WeatherReport|undefined{
  if(!value||typeof value!=='object')return;
  const {days,checked,stale}=value as {days:DayReading[];checked:number;stale:boolean};
  if(!Array.isArray(days)||days.length>14||!Number.isFinite(checked)||checked>now+300000||now-checked>24*hour)return;
  const day=days.find(d=>d?.date===date);
  if(!day||!validWindow(day)||!Number.isFinite(day.low)||!Number.isFinite(day.high)||day.low< -80||day.high>65||day.low>day.high)return;
  if(day.periods!==undefined){
    if(!Array.isArray(day.periods)||!day.periods.length||day.periods.length>12)return;
    let end=day.from,mm=0;
    for(const v of day.periods){
      if(!validWindow(v)||v.from!==end)return;
      end=v.to;mm+=v.mm;
    }
    if(end!==day.to||Math.abs(mm-day.mm)>day.periods.length*.051+.051)return;
  }
  return {day,checked,stale:stale!==false||now-checked>6*hour};
}

// A wet morning should not move an afternoon visit indoors. Only count
// forecast intervals that still overlap the remaining local touring hours.
export function wetWindow(report:WeatherReport|undefined,now=Date.now()){
  if(!report||report.stale||now-report.checked>6*hour||report.checked-now>300000)return false;
  const {day}=report;
  const midnight=Date.parse(day.date+'T00:00:00+08:00');
  return (day.periods??[day]).reduce((mm,v)=>mm+(now<midnight+v.to*hour?v.mm:0),0)>=1;
}

export function displayPeriods(day:DayReading){
  const periods=day.periods??[];
  if(periods.length<=4)return periods;
  const groups:WindowReading[]=[];
  for(const slot of periods){
    const last=groups[groups.length-1];
    if(last&&last.to===slot.from&&Math.floor((last.from-8)/3)===Math.floor((slot.to-9)/3)){
      last.to=slot.to;
      last.mm=Math.round((last.mm+slot.mm)*10)/10;
    }else groups.push({...slot});
  }
  return groups;
}

export function temperature(c:number,fahrenheit:boolean){return Math.round(fahrenheit?c*9/5+32:c)}

// A forecast is a short-lived public response. A second day for the same
// point can reuse it. Never persist the query history on the device.
const cache=new Map<string,{received:number;data:unknown}>();
export async function fetchWeather(id:ForecastId,date:string,endpoint:string,signal:AbortSignal,provider:typeof fetch=fetch){
  const url=forecastUrl(id,endpoint);
  const existing=cache.get(url);
  if(existing&&Date.now()-existing.received<15*60000){
    const match=readWeather(existing.data,date);
    if(match&&!match.stale)return match;
  }
  try{
    const res=await provider(url,{referrerPolicy:'no-referrer',signal,credentials:'omit'});
    if(!res.ok)throw Error('Unavailable');
    const data=await res.json();
    if(signal.aborted)return;
    const report=readWeather(data,date);
    if(report&&!report.stale){
      if(cache.size>=40)cache.delete(cache.keys().next().value!);
      cache.set(url,{received:Date.now(),data});
    }
    return report;
  }catch{
    const earlier=existing&&readWeather(existing.data,date);
    if(earlier)return {...earlier,stale:true};
  }
}
