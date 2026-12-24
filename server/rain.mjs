import {cities} from '../src/catalog.ts';
import {rainOptions} from '../src/dayLocal.ts';
import {isNightSight} from '../src/signatures.ts';
import {availableStopsForDay} from '../src/planner.ts';
import {daysOf,protectedDate,sourceFor,timelines} from './trip-view.mjs';

// Pick only records offered by the day page on this date. A regional
// museum or covered route is a saved outing, never a made-up catalogue ID.
export async function planRain(t,day,lang,notes,protect){
  const days=daysOf(t),zh=lang==='zh';
  const viewsFor=async()=>(await timelines(t,days.length-1))(lang);
  let views=await viewsFor();
  const eligible=days.flatMap((d,i)=>(!day||day===i+1)&&!protectedDate(t,d.date)?[i]:[]);
  const reserved=new Set(days.flatMap(d=>d.stops));
  for(const v of views)for(const row of v.items)if(row.outing&&row.stop)reserved.add(row.stop.id);
  for(const city of new Set(eligible.map(i=>days[i].city))){
    const slots=eligible.filter(i=>days[i].city===city);
    const full=i=>days[i].kind==='explore';
    const indoor=i=>views[i].items.some(r=>r.stop&&!r.stop.suggested&&views[i].day.indoor.some(s=>s.id===r.stop.id));
    let covered=slots.some(indoor),changed=false;
    for(const i of slots.sort((a,b)=>Number(full(b))-Number(full(a)))){
      const d=t.days[i],{date}=days[i],old=t.times[date];
      if(indoor(i)||d.stops.some(k=>k==='li-river'||t.mustSee.includes(k)||protect.has(k))||
        Object.keys(old??{}).some(k=>k.startsWith('extra:')))continue;
      const options=rainOptions(views[i].day,[],new Map()).filter(s=>!reserved.has(s.id)&&!s.show&&!isNightSight(s.id));
      for(const s of options){
        if(s.night&&covered)continue;
        t.days[i]={...d,stops:[],edited:true};
        const times=Object.fromEntries(Object.entries(old??{}).filter(([key])=>!d.stops.includes(key.split(':')[1])));
        if(s.place){
          if(!availableStopsForDay(sourceFor(t).trip,i).some(p=>p.id===s.id&&p.fits&&!p.closed)){
            t.days[i]=d;
            continue;
          }
          t.days[i].stops=[s.id];
        }
        // The marker selects the dated indoor entry. Its hours, duration
        // and admission advice all come from the day page on replay.
        times['extra:rain:'+s.id]={};
        t.times[date]=times;
        const trial=await viewsFor();
        const visit=trial[i].items.find(r=>r.kind==='visit'&&r.stop?.id===s.id);
        const fits=trial.every((v,j)=>!v.conflicts.length||j!==i&&v.conflicts.every(c=>
          views[j].conflicts.some(old=>old.id===c.id&&old.message===c.message)));
        // Keep gallery visits in the daytime, even on a late arrival.
        if(visit&&!visit.stop.suggested&&visit.end-visit.start>=30&&(s.id!=='798'||visit.end<=1050)&&fits&&
          trial.flatMap(v=>v.items).filter(r=>r.stop?.id===s.id&&!r.continuation).length===1){
          reserved.add(s.id);
          views=trial;
          covered=changed=true;
          break;
        }
        t.days[i]=d;
        if(old)t.times[date]=old;else delete t.times[date];
      }
    }
    if(day&&!changed){
      // A single-day edit cannot steal the only indoor visit from another
      // date or replace a cruise that also carries the traveller to the hotel.
      const view=views[day-1],options=rainOptions(view.day,[],new Map());
      const visit=options.find(s=>view.items.some(r=>r.stop?.id===s.id))??
        options.find(s=>views.some(v=>v.items.some(r=>r.stop?.id===s.id)));
      if(visit){
        const at=views.findIndex(v=>v.items.some(r=>r.stop?.id===visit.id))+1;
        notes.push(zh?visit.name+'是室内景点，已安排在第 '+at+' 天。':
          visit.name+' is indoors and already on day '+at+'.');
        continue;
      }
      const option=options[0];
      if(option){
        notes.push(zh?'可以考虑'+option.name+'。要换到哪一天？':
          'Consider '+option.name+' for rain. Which other day would work?');
        continue;
      }
    }
    if(!covered)notes.push(zh?cities[city].chinese+'这几天没有合适的室内去处，保留原景点。':
      'No indoor visit fits in '+cities[city].name+' on these dates. I kept the original stops.');
  }
}
