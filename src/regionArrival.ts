import {displayDate} from './dateText';
import tips from './regionArrivals.json';
import {baseName,regionalDays,regionalGuide,routeBases,transferMode,type RegionalDay,type RegionalPreferences,type RegionId} from './regionPlan';
import type {Language} from './language';

export function arrival(id:RegionId,base:number,lang:Language) {
  const info=tips[(id+base) as keyof typeof tips];
  const {data}=regionalGuide(id);
  const zh=lang==='zh';
  return {
    hub:data.gateway.split(' / ')[info.hub],
    name:baseName(data.bases[base]!,lang),
    ride:zh?info.zh:info.en,
    walk:zh?info.ideaZh:info.idea,
  };
}

// These are search candidates, never an instruction to board at a particular
// station. Respect a user's changed order and omit gateways for skipped bases.
export function routeHubs(p:RegionalPreferences,day?:RegionalDay){
  const {data}=regionalGuide(p.id);
  const road=day?.kind==='transfer'&&transferMode(p.id,day.base,day.end)==='road';
  if(road||p.id==='xz'||p.id==='bj')return [];
  const all=data.gateway.split(' / ');
  if(p.id==='mo'||p.id==='hk')return all;
  const bases=day?[day.base,day.end]:routeBases(regionalDays(p));
  const hubs=bases.map(n=>arrival(p.id,n,'en').hub).filter((s):s is string=>!!s);
  if((p.id==='sn'||p.id==='sc')&&(day?.picks??p.order).includes(2)&&all[1])hubs.push(all[1]);
  return [...new Set(hubs)];
}

export function rideNote(p:RegionalPreferences,lang:Language,day?:RegionalDay){
  const bases=routeBases(regionalDays(p));
  const g=regionalGuide(p.id);
  const t=(en:string,zh:string)=>lang==='zh'?zh:en;
  const target=arrival(p.id,day?.end??bases[0]!,lang);
  if(day?.kind==='leave')return t('Check the station or terminal printed on your booking. Ask your hotel how early to leave with bags.',
    '核对订单上的车站或航站楼，带行李时向酒店确认建议出门时间。');
  if(day?.kind==='transfer'){
    const mode=transferMode(p.id,day.base,day.end);
    if(mode==='flight')return t('Allow a full day for a flight and local transfers. For an overnight train, adjust the dates and hotel nights separately.',
      '航班和市区接驳预留一天。若选过夜列车，请另核对日期和住宿晚数。')+' '+target.ride;
    if(mode==='road'){
      const from=arrival(p.id,day.base,lang);
      return t('Confirm a through ride from '+from.name+' to '+target.name+'. Agree on pickup, luggage, tolls and the final drop in writing.',
        '确认从'+from.name+'到'+target.name+'的直达车辆，写清上车点、行李、路桥费和送达位置。');
    }
    return target.ride;
  }
  if(day?.kind==='visit'&&day.picks.some(i=>g.stops[i]!.mode==='k'))return t(g.data.travel,g.data.travelZh);
  if(day?.kind==='visit')return arrival(p.id,day.base,lang).ride;
  if(day||bases.length===1&&g.data.bases.length>1)return target.ride;
  return t(g.data.travel,g.data.travelZh);
}

export function transferList(p:RegionalPreferences,lang:Language,display=true){
  const days=regionalDays(p);
  const g=regionalGuide(p.id);
  return days.filter(d=>d.base!==d.end).map(d=>{
    const start=baseName(g.data.bases[d.base]!,lang),end=baseName(g.data.bases[d.end]!,lang);
    return (display?displayDate(d.date,lang):d.date)+' · '+start+' → '+end+(d.kind==='visit'?(lang==='zh'?' · 顺流游船':' · River cruise'):'');
  });
}
