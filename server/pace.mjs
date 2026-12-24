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
