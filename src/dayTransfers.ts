import {ride,type Location} from './dayTravel';
import type {DayModel,Stop} from './dayModel';

// A fixed flight can constrain either end of a museum visit. Change only
// the airport leg, and only when the taxi actually recovers the lost slot.
export function airportConnection(day:DayModel,hotel:Location,stop:Stop|undefined,hub:Location,
  clock:number,inbound:boolean){
  if(!stop||!hub.point||day.leg||day.timing[inbound?'hotel':'out']?.minutes)return hub;
  const leg=ride(hotel,hub,day);
  if(!leg.taxiMinutes)return hub;
  const saved=day.timing['visit:'+stop.id];
  const duration=saved?.minutes??stop.minutes;
  const lastStart=Math.min(stop.entry??1440,(stop.close??1440)-duration,saved?.at??1440);
  const slack=inbound?lastStart-clock-(day.slow?95:85)-ride(hotel,stop,day,stop.mode).minutes:
    clock-((saved?.at??stop.open??0)+duration+ride(stop,hotel,day).minutes+15);
  return slack<leg.minutes&&slack>=leg.taxiMinutes?{...hub,direct:true}:hub;
}

// Pick a mode before laying out the day. The same profile is then used
// for the return, admission checks, free time, costs and displayed rides.
export function excursionStart(day:DayModel,hotel:Location,stops:Stop[],preferred:number,meal:number,rest:number){
  const first=stops[0];
  if(!first||day.leg||day.arrival||day.departure)return preferred;
  const leg=ride(hotel,first,day,first.mode);
  const palace=day.lintong;
  const pair=palace&&!palace.reserve&&!palace.closed;
  // Leave the city early enough for the pits and the palace. Keep a
  // traveller's departure time, even if only the pits fit that day.
  let leave=preferred;
  const departure=()=>day.timing['move:'+first.id]?.at??(day.timing.leave?.at??leave)+(day.timing.leave?.minutes??5);
  if(pair){
    const transfer=ride(first,palace,day).minutes;
    const latest=Math.min(palace.entry??1440,(palace.close??1440)-palace.minutes,
      1140-palace.minutes-ride(palace,hotel,day).minutes)-transfer-rest-meal-first.minutes;
    if(!day.start)leave=Math.min(leave,Math.max(420,Math.min(570,latest)-leg.minutes-5));
    else leave-=5; // The five-minute hotel exit precedes the requested ride.
    if(departure()+leg.minutes>latest&&leg.taxiMinutes)day.direct=true;
  }
  if(leg.taxiMinutes===undefined)return leave;
  const target=day.timing['visit:'+first.id]?.at;
  const latest=Math.min(first.entry??1440,(first.close??1440)-Math.min(first.minutes,150),target??1440);
  const next=stops[1];
  const onward=next&&ride(first,next,day,next.mode);
  const deadline=next&&Math.min(day.timing['visit:'+next.id]?.at??1440,next.entry??1440,(next.close??1440)-45);
  const at=departure()+leg.minutes;
  const back=ride(first,hotel,day,first.mode);
  // A single mountain day at Full pace can use the early train in
  // both directions if there is time for the walk and dinner on site.
  if(day.pace==='Full'&&!day.start&&!next&&!day.nightSight&&first.minutes>=330&&
    leg.minutes>=300&&leg.minutes<=360&&back.minutes<=360&&
    390+leg.minutes+meal+150+rest<=Math.min(first.close??990,990)&&390+leg.minutes<=latest)return 385;
  if(at>latest||
    (onward&&deadline&&at+Math.min(first.minutes,150)+rest+meal+onward.minutes>deadline)||
    at+Math.min(180,first.minutes)+meal+rest+back.minutes>1230){
    day.direct=true;
    if(!day.start&&!next)leave=Math.min(leave,450);
    if(next&&leg.minutes>240&&!day.start)leave=Math.min(leave,420);
  }
  return leave;
}
