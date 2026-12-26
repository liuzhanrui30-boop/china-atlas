import {cities,type CityId} from './catalog';
import {toChinese,type Language} from './language';
import {type Trip} from './planner';
import {type PlanSpec} from './agent';
import {baseName,regionalDays,regionalGuide,type RegionalPreferences} from './regionPlan';
import {hotelStays,staysFor} from './overnights';
import {tripRange} from './dates';

export type DraftStop={
  name:string;first:number;last:number;inDate:string;outDate:string;nights:number;
  city?:CityId;photo?:string;
};

export function cityStops(trip:Trip,lang:Language):DraftStop[]{
  const stays=hotelStays(trip);
  const stops=stays.some(s=>s.away)?stays:staysFor(trip.days);
  return stops.map(s=>({
    name:s.away?(lang==='zh'?toChinese(s.area!):s.area!):lang==='zh'?cities[s.city].chinese:cities[s.city].name,
    first:s.first,last:s.last,inDate:s.checkIn,outDate:s.checkOut,nights:s.nights,city:s.away?undefined:s.city,
  }));
}

// Use the overnight destination, including a one-way cruise. Never label
// a transfer-only overnight with a photo taken in a different city.
export function areaStops(plan:RegionalPreferences,lang:Language):DraftStop[]{
  const guide=regionalGuide(plan.id);
  const days=regionalDays(plan);
  const stops:DraftStop[]=[];
  for(let i=0;i<days.length;){
    const base=days[i]!.end;
    let last=i;
    while(last+1<days.length&&days[last+1]!.end===base)last++;
    const photo=days.slice(i,last+1).flatMap(d=>d.picks).map(k=>guide.stops[k]!).find(s=>s.base===base)?.key;
    const checkout=Math.min(last+1,days.length-1);
    stops.push({first:i,last,name:baseName(guide.data.bases[base]!,lang),inDate:days[i]!.date,
      outDate:days[checkout]!.date,nights:checkout-i,photo});
    i=last+1;
  }
  return stops;
}

export function draftChanges(a:PlanSpec,b:PlanSpec,lang:Language){
  const zh=lang==='zh';
  const changes:string[]=[];
  if(a.start!==b.start)changes.push((zh?'新出发日 ':'Starts ')+tripRange(b.start,b.start,lang));
  if(a.days!==b.days)changes.push(a.days+(zh?' 改为 ':' to ')+b.days+(zh?' 天':' days'));
  if((a.people??1)!==(b.people??1))changes.push((a.people??1)+(zh?' 改为 ':' to ')+(b.people??1)+(zh?' 人':b.people===1?' traveller':' travellers'));
  else if(a.children!==b.children||a.seniors!==b.seniors)changes.push(zh?'同行成员已调整':'Travel party updated');
  if(a.cities.join()!==b.cities.join()||a.roundTrip!==b.roundTrip)changes.push(zh?'城市顺序已变':'Route updated');
  if(a.budget!==b.budget)changes.push(zh?'预算档次已变':'Budget tier changed');
  if(a.pace!==b.pace)changes.push(zh?'节奏已变':'Pace changed');
  if(a.start!==b.start||a.days!==b.days||a.allocation?.join()!==b.allocation?.join()||a.roundTrip!==b.roundTrip)
    changes.push(zh?'请复核住宿和交通':'Recheck stays and transfers');
  if(!changes.length){
    const edited=b.details.find(r=>{
      const before=a.details.find(d=>d.day===r.day);
      return before?JSON.stringify(before)!==JSON.stringify(r):r.startTime||r.note||r.stops?.length===0;
    });
    if(edited)changes.push(zh?'已调整第 '+edited.day+' 天':'Day '+edited.day+' updated');
    else changes.push(zh?'已更新草稿':'Draft updated');
  }
  return changes;
}
