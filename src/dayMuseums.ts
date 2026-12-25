import type {DayModel,Stop} from './dayModel';
import {ride,type Location} from './dayTravel';
import {rank} from './signatures';

// Use the actual arrival after a connection, or the time left once the
// morning visits are complete. Only insert a complete, open visit, never
// displace the scheduled attraction, a closure or the transfer to dinner.
export function insertMuseum(day:DayModel,used:Set<string>,stops:Stop[],index:number,from:Location,cursor:number,rest:number){
  // Visit the Small Pagoda on the way north. Keep the Bell Tower and
  // Muslim Quarter together so dinner is a short walk from the tower.
  const next=stops[index];
  const lanes=next?.id==='bell'&&stops[index+1]?.id==='muslim-quarter'?stops[index+1]:undefined;
  if(next&&!lanes&&next.id!=='muslim-quarter'&&next.id!=='lianhuashan')return;
  if(!day.firstVisit||!day.auto||!day.city||day.slow||day.pace==='Relaxed'||cursor<(lanes?645:660)||
    stops.some(s=>s.activity==='museum'||s.id.endsWith('-museum')||s.id==='m-plus'))return;
  const city=day.city;
  const options=[...day.options,...(day.indoor??[]).filter(s=>['bj3','hk3'].includes(s.id)&&s.access&&s.note)]
    .filter(s=>!used.has(s.id)&&!s.closed&&!s.reserve&&s.point&&(
      s.id==='bj3'||s.id==='hk3'||s.id==='small-pagoda'&&(lanes||next?.id==='muslim-quarter')||
      s.id==='m-plus'||s.id.endsWith('-museum')&&Number.isFinite(rank(city,s.id))))
    .sort((a,b)=>rank(city,a.id)-rank(city,b.id));
  for(const s of options){
    // A higher-ranked landmark can still use the remaining daylight
    // through the ordinary gap planner, e.g. the pagoda before Tang City.
    if(day.options.some(other=>!used.has(other.id)&&!other.closed&&rank(city,other.id)<rank(city,s.id)&&
      !other.place?.reservation&&ride(from,other,day).minutes<=30))continue;
    const travel=ride(from,s,day);
    // A named shuttle return (Mogao) has a route allowance even while
    // the meeting point awaits coordinates. Keep that full allowance.
    if((travel.km===undefined&&!from.meeting)||travel.minutes>35)continue;
    const start=cursor+rest+travel.minutes;
    const end=start+s.minutes;
    // A regional museum without a precise hours record gets an
    // afternoon window only. Show the existing access check with it.
    if(start<(s.open??0)||start>(s.entry??1440)||end>(s.close??1020))continue;
    const onward=next?ride(s,next,day).minutes+next.minutes:0;
    const toDinner=next&&lanes?ride(next,lanes,day).minutes+lanes.minutes:0;
    if(end+onward+toDinner>(next?1090:1050)||next&&(end+rest+onward>(next.close??1440)||
      end+rest+onward-next.minutes>(next.entry??1440)))continue;
    const visit:Stop={...s,suggested:true,...(!s.place?{activity:'museum' as const,area:s.name}:{})};
    stops.splice(index,0,visit);
    day.stops.splice(index,0,visit);
    used.add(s.id);
    break;
  }
}
