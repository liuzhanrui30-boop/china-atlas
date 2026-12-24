import {toChinese} from '../src/language.ts';
import {rank,isNightSight} from '../src/signatures.ts';
import {byId} from './knowledge.mjs';
import {daysOf,protectedDate,timelines} from './trip-view.mjs';

const sum=items=>items.reduce((n,r)=>n+(r.visitMinutes??(r.kind==='visit'?r.end-r.start:0)),0);
const limit=300;

export async function relax(t,lang,notes,keepVisits=false){
  if(t.kind==='city'?t.plan.pace!=='Relaxed':t.dayPace?t.dayPace!=='Relaxed':!t.plan.relaxed)return;
  const days=daysOf(t),views=(await timelines(t,days.length-1))(lang);
  for(const [i,d] of days.entries()){
    if(protectedDate(t,d.date))continue;
    let view=views[i];
    const refresh=async()=>view=(await timelines(t,i))(lang)[i];
    if(t.kind==='city'){
      const day=t.days[i];
      const minutes=id=>t.times[d.date]?.['visit:'+id]?.minutes??byId.get(id).minutes;
      const tooLong=()=>day.stops.filter(id=>!isNightSight(id)).reduce((n,id)=>n+minutes(id),0)>limit;
      if(sum(view.items)>limit&&view.items.some(r=>r.stop?.suggested)){
        day.edited=true;
        await refresh();
      }
      while(!keepVisits&&day.stops.length>1&&(tooLong()||sum(view.items)>limit)){
        const drop=day.stops.filter(id=>!t.mustSee.includes(id))
          .sort((a,b)=>rank(d.city,b)-rank(d.city,a)||minutes(b)-minutes(a))[0];
        if(!drop)break;
        day.stops=day.stops.filter(k=>k!==drop);
        day.edited=true;
        const times=t.times[d.date];
        if(times){
          for(const key of Object.keys(times))if(key.split(':')[1]===drop)delete times[key];
          if(!Object.keys(times).length)delete t.times[d.date];
        }
        await refresh();
      }
    }else if(sum(view.items)>limit&&view.items.some(r=>r.stop?.suggested)){
      (t.times[d.date]??={}).local={omitted:true};
      await refresh();
    }
    // A long excursion may already have a short on-site visit after the
    // journey. Cap actual visits only, never a train, lunch or transfer.
    for(const visit of view.items.filter(r=>r.kind==='visit'&&r.visitMinutes).sort((a,b)=>b.visitMinutes-a.visitMinutes)){
      const excess=sum(view.items)-limit;
      if(excess<=0)break;
      const length=Math.max(45,visit.visitMinutes-excess);
      if(visit.fixed||keepVisits&&visit.stop?.id==='li-river'||length>=visit.visitMinutes)continue;
      const times=t.times[d.date]??={};
      times[visit.id]={...times[visit.id],minutes:length};
      await refresh();
    }
    if(sum(view.items)>limit){
      const sight=byId.get(d.stops[0])?.name;
      notes.push(lang==='zh'?'第 '+(i+1)+' 天保留了'+(sight?toChinese(sight):'原有安排')+'，游览时间仍超过五小时。':
        'Day '+(i+1)+' still takes over five hours of visits to keep '+(sight??'the route')+'.');
    }
  }
}

// Replay only the single light outing the traveller could already see.
// The day page will recompute the outward and return journeys at the new
// pace. Never create an extra visit on an intentionally empty day.
export async function keepFreeOutings(before,t,lang,question){
  const free=daysOf(before).flatMap((d,i)=>d.kind==='explore'&&!d.stops.length&&!t.days[i].stops.length&&
    !protectedDate(t,d.date)?[i]:[]);
  const rest=new Set(free.filter(i=>before.days[i].edited));
  if(!free.length)return rest;
  const off=/\b(?:rest day|day off|day of rest|rest on day|day\s*\d+\s+(?:off|free|empty|to rest))\b|休息一天|休息日|留空|不安排|第\s*[\d一二三四五六七八九十]+\s*天休息/i;
  for(const part of question.split(/[,.!，。！]/).filter(s=>off.test(s))){
    const numbers=[...part.matchAll(/day\s*(\d+)|第\s*([\d一二三四五六七八九十]+)\s*天/gi)].map(m=>{
      if(m[1]||Number(m[2]))return Number(m[1]??m[2]);
      const [a,b]=m[2].split('十'),digits='零一二三四五六七八九';
      return b===undefined?digits.indexOf(a):10*(a?digits.indexOf(a):1)+digits.indexOf(b);
    });
    for(const i of free)if(!numbers.length||numbers.includes(i+1))rest.add(i);
  }
  if(t.needs.rain||t.needs.wheelchair||t.needs.lessWalking)return rest;
  const prior=(await timelines(before,before.days.length-1))(lang);
  const saved=[];
  for(const i of free){
    const view=prior[i],date=view.day.date;
    if(rest.has(i)||view.day.kind!=='free'||t.times[date])continue;
    const rows=view.items.filter(r=>r.kind==='visit'&&r.stop);
    const row=rows[0];
    if(rows.length!==1||!row.outing||!row.stop.suggested||row.end-row.start>70||row.end-row.start<30)continue;
    t.times[date]={[row.outing]:{at:row.start}};
    saved.push({i,date,key:row.outing});
  }
  if(saved.length){
    const next=(await timelines(t,t.days.length-1))(lang);
    for(const {i,date,key} of saved){
      const row=next[i].items.find(r=>r.outing===key);
      if(row&&row.end-row.start>=30&&row.end-row.start<=70&&!next[i].conflicts.length)
        t.times[date][key].at=row.start;
      else delete t.times[date];
    }
  }
  return rest;
}
