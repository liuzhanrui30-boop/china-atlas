import {cities,places} from '../src/catalog.ts';
import {indoors} from '../src/dayLocal.ts';
import {toChinese} from '../src/language.ts';
import {availableStopsForDay,openOn} from '../src/planner.ts';
import {rank,isNightSight} from '../src/signatures.ts';
import {suitableStop} from '../src/travelPreferences.ts';
import {byId,loadGuides,TripConflict} from './knowledge.mjs';
import {sourceFor,daysOf,timelines} from './trip-view.mjs';
import {shortenVisits,walkingOptions} from './walking.mjs';

const labels={'Modern city':'现代都市',Food:'美食',History:'历史',Nature:'自然'};
const priority=p=>rank(p.city,p.id);
const daytime=d=>d.stops.filter(id=>!isNightSight(id));
const matches=(p,needs)=>needs.interests.includes(p.interest);
// When the catalogue is sparse, prefer a related route described by the
// guide over another famous sight. Never count this as a category match.
const related={
  Nature:/\b(?:lakes?|gardens?|rivers?|ponds?|trees?|parks?|shores?|forests?|hills?|waterfront|riverside|riverbank|lakeside)\b/i,
  Food:/tea\b|snack|market|food|bread|restaurant|café|dining|noodle|kitchen|distillery/i,
  History:/dynasty|shrine|historic|imperial|ancient|relic|temple|museum|old town|city gate/i,
  'Modern city':/\b(?:modern|metro|skyscrapers?|stadium|industrial|contemporary|shopping|design district|art street)\b/i
};

// Only the saved-trip tools use this allocation. New itineraries continue to
// use the first-visit planner. Preserve required visits on their existing date.
export async function planCityDays(t,indices,lang,notes,short,{single=false,extension=false,interests=[],gaps=[]}={}){
  const zh=lang==='zh',n=t.needs,light=n.lessWalking||n.wheelchair;
  const selected=daysOf(t),wanted=new Set(t.mustSee);
  for(const i of indices){
    const d=t.days[i];
    d.stops=d.stops.filter(id=>wanted.has(id));
    d.edited=true;
  }
  for(const city of new Set(indices.map(i=>t.days[i].city))){
    const slots=indices.filter(i=>t.days[i].city===city);
    const pref=sourceFor(t).trip.preferences;
    const guides=await loadGuides(city);
    const effort=light?await walkingOptions(city):undefined;
    const options=new Map(),shortRoutes=new Set();
    if(light&&!n.wheelchair)for(const p of places)if(p.city===city&&effort(p).alternate)shortRoutes.add(p.id);
    const pool=places.filter(p=>p.city===city&&!pref.excluded.includes(p.id)&&
      !(pref.cities.includes('dali')&&['dali-old-town','erhai'].includes(p.id))&&
      (!n.rain||indoors(p))&&slots.some(i=>openOn(p,selected[i].date))&&
      (!light||!isNightSight(p.id)&&!effort(p).hard)&&(suitableStop(p,pref)||shortRoutes.has(p.id)));
    for(const p of pool)if(light)options.set(p.id,{...effort(p),name:zh?toChinese(p.name):p.name});
    if(light)for(const i of slots)short.set(i,options);
    const matching=pool.filter(p=>matches(p,n));
    const context=p=>{
      const g=guides[p.id];
      return n.interests.some(interest=>related[interest].test([p.name,g?.why[0],...g?.steps.map(s=>s.name[0])??[]].join(' ')));
    };
    if(!extension)for(const interest of interests){
      const count=pool.filter(p=>p.interest===interest).length;
      if(count<(single?1:3))notes.push(zh?
        cities[city].chinese+'的攻略里，'+(count?'只有 '+count+' 处':'没有')+'适合这几天的'+labels[interest]+'景点。':
        cities[city].name+' has '+(count?'only '+count:'no')+' suitable '+interest.toLowerCase()+' '+(count===1?'stop':'stops')+' in the guide for these dates.');
    }
    // With no match at all, leave a working itinerary in place and explain
    // the gap. Changing the order of unrelated stops would be misleading.
    if(!matching.length&&interests.length&&!single&&!extension&&!light&&!n.rain&&
      slots.every(i=>selected[i].stops.every(k=>openOn(byId.get(k),selected[i].date)))){
      for(const i of slots){
        t.days[i].stops=selected[i].stops;
        t.days[i].edited=selected[i].edited;
      }
      notes.push(zh?'保留了原来的景点。':'I kept the original stops.');
      continue;
    }
    const order=(a,b)=>Number(matches(b,n))-Number(matches(a,n))||
      (light?effort(a).score-effort(b).score:0)||
      (!matches(a,n)&&matching.length<3?Number(context(b))-Number(context(a)):0)||priority(a)-priority(b)||
      Number(pref.budget==='Value'&&!!b.free)-Number(pref.budget==='Value'&&!!a.free)||a.minutes-b.minutes;
    // Place evening stops after the daytime anchors so a non-priority night
    // can share a neighbourhood with the visit already on the plan.
    const candidates=pool.sort((a,b)=>Number(isNightSight(a.id))-Number(isNightSight(b.id))||order(a,b));
    // The planner checks the same day windows, zones, exclusions and transfers
    // as a manual addition. Use short-route durations only for suitable visits.
    const catalog=light?places.map(p=>options.has(p.id)?{...p,minutes:options.get(p.id).minutes}:p):places;
    const count=()=>slots.flatMap(i=>daytime(t.days[i])).filter(id=>!wanted.has(id));
    const enough=matching.length>=3;
    const fits=(i,p)=>{
      const d=t.days[i],day=selected[i];
      if((light||extension&&isNightSight(p.id))&&d.stops.length)return false;
      if(isNightSight(p.id)&&!t.firstVisit)return false;
      if(!matches(p,n)&&interests.length&&!extension){
        if(single&&matching.length)return false;
        const others=slots.flatMap(i=>t.days[i].stops).filter(k=>!wanted.has(k)&&!matches(byId.get(k),n)).map(k=>byId.get(k));
        if(isNightSight(p.id)&&(priority(p)>=2||matching.length===1&&!context(p)))return false;
        if(Number.isFinite(priority(p))&&others.filter(s=>Number.isFinite(priority(s))).length>=2)return false;
        if(!context(p)&&others.filter(s=>!context(s)).length>=2)return false;
        if(!isNightSight(p.id)){
          const used=count(),hits=used.filter(k=>matches(byId.get(k),n)).length;
          if(enough&&used.length-hits>=Math.min(2,hits))return false;
          if(daytime(d).length||enough&&priority(p)>=2&&p.minutes>150)return false;
        }
      }
      if(day.kind==='departure'&&['mo-coloane','west-street'].includes(p.id))return false;
      if(city==='guilin'){
        const sail=t.days.findIndex(d=>d.stops.includes('li-river'));
        if(sail>=0&&(i<sail)!==['elephant-hill','reed-flute'].includes(p.id))return false;
        if(p.id==='li-river'&&t.days.some((d,j)=>d.city===city&&d.stops.some(k=>(j<i)!==['elephant-hill','reed-flute'].includes(k))))return false;
      }
      const trip=sourceFor(t).trip;
      return availableStopsForDay(trip,i,catalog,shortRoutes).some(s=>s.id===p.id&&s.fits&&!s.closed);
    };
    for(const p of candidates){
      if(t.days.some(d=>d.stops.includes(p.id)))continue;
      const weight=i=>{
        const d=selected[i],full=d.kind==='explore';
        const load=daytime(t.days[i]).length;
        // Give short trips to the arrival and departure windows first.
        if(isNightSight(p.id)){
          const close=t.days[i].stops.some(k=>byId.get(k).zone===p.zone);
          return (close?0:10)+(load?0:5)+Number(!full&&matches(p,n));
        }
        const night=matching.some(s=>isNightSight(s.id)&&s.zone===p.zone);
        return load*10+Number(full)+(night&&d.kind==='departure'?15:0);
      };
      const eligible=slots.filter(i=>fits(i,p)).sort((a,b)=>weight(a)-weight(b));
      for(const i of eligible){
        const d=t.days[i];
        const previous=d.stops;
        d.stops=isNightSight(p.id)?[...previous,p.id]:[...daytime(d),p.id,...previous.filter(isNightSight)];
        // Check actual transfers and last entry. Do not let the checks
        // mutate the user's time edits or earlier days.
        const trial={...t,times:structuredClone(t.times)};
        if(light)shortenVisits(trial,daysOf(trial),short,lang);
        // A later hotel change or luggage collection can invalidate an
        // already allocated departure visit. Check the affected stay.
        const assigned=slots.filter(j=>j>=i&&t.days[j].stops.length);
        const views=(await timelines(trial,assigned.at(-1)))(lang);
        const remote=light&&selected[i].kind!=='explore'&&views[i].items.some(r=>r.id==='move:'+p.id&&r.end-r.start>50);
        if(!remote&&assigned.every(j=>!views[j].conflicts.length)&&views[i].items.some(r=>r.stop?.id===p.id))break;
        d.stops=previous;
      }
    }
    // A local walk can give a sparse category a real place on the day,
    // without promoting a side street to a catalogue attraction.
    if(!light&&!single&&!extension&&!n.rain&&interests.length&&matching.length<3){
      for(const i of slots)if(!t.days[i].stops.length)gaps.push(i);
    }
    if(single&&!extension&&slots.every(i=>!t.days[i].stops.length)&&slots.some(i=>selected[i].stops.length))
      throw new TripConflict(zh?'没有合适的景点。可以换一天吗？':'No suitable visit fits. Could you choose another day?');
    if(light&&!extension&&slots.every(i=>!t.days[i].stops.length))
      throw new TripConflict(zh?'攻略里没有符合这些条件的短线。可以换个城市或保留原计划吗？':
        'No short route in the guide fits these needs. Would you like to keep this plan or try another city?');
    if(n.rain&&!slots.some(i=>t.days[i].stops.some(id=>indoors(byId.get(id)))))
      throw new TripConflict(zh?'当天没有合适的室内景点。可以留作自由活动吗？':'No indoor visit fits these dates. Could you keep a free day?');
  }
}

export function localInterest(stop,interests){
  return interests.some(v=>related[v].test(stop.en+' '+(stop.note??'')));
}
