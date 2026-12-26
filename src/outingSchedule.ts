import type {Place} from './catalog';
import {clock} from './dayDetails';
import {dayTimeline,tripTimelines,type Timeline} from './dayTimeline';
import type {Language} from './language';
import {publicConnections} from './outingTransport';
import {outingFor,sideTrip} from './outingPlan';
import type {Trip} from './planner';

// Rebuild from the same stop IDs and timing edits as the day page. Never
// serialize a hotel, custom note, booking, personal request or driver card.
export function outingSchedule(trip:Trip,catalog:Place[],lang:Language,includeBase=false){
  if(!trip.days.some(d=>d.stops.some(outingFor)))return [];
  const preferences={...trip.preferences,arrivalPoint:undefined,departurePoint:undefined};
  const safe={...trip,preferences,stays:undefined};
  const views=tripTimelines({trip:safe,catalog,connections:publicConnections(trip.preferences)},trip.days.length-1,lang,{},true);
  if(includeBase)return views;
  return views.map((view,index)=>trip.days[index]!.stops.some(outingFor)||sideTrip(trip.days,index)?view:undefined);
}
export function outingPreview(trip:Trip,catalog:Place[],lang:Language,index:number){
  if(!trip.days[index]?.stops.some(outingFor)&&!sideTrip(trip.days,index))return;
  const view=dayTimeline({trip,catalog},index,lang);
  const times=new Map<string,string>();
  for(const r of view.items)if(r.stop){
    const finish=view.items.find(v=>v.id==='resume:'+r.stop!.id)??r;
    times.set(r.stop.id,clock(r.start)+' – '+clock(finish.end));
  }
  const train=view.items.find(r=>r.id==='train');
  const journey=train&&(view.day.arrival||view.day.departure?view.items.filter(r=>
    ['arrival','bags','train','out','pickup','checkin'].includes(r.id)||r.kind==='station'&&r.id!=='station')
    .map(r=>clock(r.start)+'–'+clock(r.end)+' · '+r.title+(r===train?' · '+r.context:'')).join('\n'):
    train.title+' · '+train.context);
  return {times,journey};
}

export function exampleRows(view:Timeline,lang:Language){
  return [lang==='zh'?'建议时段，请核对开放时间和交通。':'Suggested times. Check hours and connections.',
    ...view.items.map(r=>clock(r.start)+'–'+clock(r.end)+' · '+r.title+' · '+r.context)];
}
