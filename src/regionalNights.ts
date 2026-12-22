import {regionalDays,regionalStays,regionalGuide,type RegionId,type RegionalPreferences} from './regionPlan';
import {matchStays,type StayRequest} from './stayRequest';

const aliases:Record<string,string[]>={
  'Xi’an':["Xi'an",'Xian','Xi An'],'Tai’an':["Tai'an",'Taian','Tai An'],
  'Ürümqi':['Urumqi','Urumchi'],'Hong Kong':['HK'],'Macao':['Macau'],
};
export const nightsConflict='Those stays leave too little time for the visits or transfers. Try changing a night or a stop. Your dates are unchanged.';
export function regionalNights(text:string,region:RegionId){
  const entries=regionalGuide(region).data.bases.flatMap((base,id)=>
    [base.en,base.zh,...(aliases[base.en]??[])].map(label=>({id,label})));
  return matchStays(text,entries);
}

export function nightsFit(p:RegionalPreferences,request:StayRequest<number>[]){
  if(!request.length)return true;
  const stays=regionalStays(regionalDays(p));
  return request.length===stays.length&&stays.every((row,i)=>
    row.base===request[i]!.city&&row.nights===request[i]!.nights);
}

// Attach extra days to the final visit at each requested overnight base.
// This preserves same-day pairs, long transfers and departure buffers.
export function fitNights(p:RegionalPreferences,request:StayRequest<number>[]){
  const target=request.reduce((n,stay)=>n+stay.nights,1);
  const base={...p,extra:[] as number[]};
  const days=regionalDays(base);
  if(target>30||days.length>target||new Set(request.map(r=>r.city)).size!==request.length)return;
  for(const row of request){
    const current=days.slice(0,-1).filter(d=>d.end===row.city).length;
    if(current>row.nights)return;
    if(current===row.nights)continue;
    const anchor=[...days].reverse().find(d=>d.kind==='visit'&&d.end===row.city)?.picks.at(-1);
    if(anchor===undefined)return;
    for(let n=current;n<row.nights;n++)base.extra.push(anchor);
  }
  return nightsFit(base,request)?base:undefined;
}
