import {cities,places} from '../src/catalog.ts';
import {toChinese} from '../src/language.ts';
import {addStopToDay,availableStopsForDay,openOn} from '../src/planner.ts';
import {rank,isNightSight,signatures} from '../src/signatures.ts';
import {suitableStop} from '../src/travelPreferences.ts';
import {hasInterest} from './second-interests.mjs';
import {byId,TripConflict} from './knowledge.mjs';
import {sourceFor,daysOf,timelines} from './trip-view.mjs';
import {shortenVisits,walkingOptions} from './walking.mjs';

// Match the local outing rule in dayBreaks. A stated closing time wins.
const afterDaylight=r=>r.kind==='visit'&&r.end>1050&&r.stop?.place&&!r.stop.open&&!r.stop.close&&
  /daylight|daytime|sunset/i.test(r.stop.place.hours??'');
export function fitDaylight(t,view){
  for(const row of view.items.filter(afterDaylight)){
    const visit=row.continuation?view.items.find(r=>r.id==='visit:'+row.stop.id):row;
    if(!visit?.visitMinutes||visit.fixed||row.stop.suggested)return false;
    // A lunch break splits a visit into two rows. Shorten the visit once,
    // never the intervening meal or its fixed continuation row.
    const minutes=visit.visitMinutes-(row.end-1050);
    if(minutes<Math.max(30,visit.visitMinutes/2))return false;
    const times=t.times[view.day.date]??={};
    times[visit.id]={...times[visit.id],minutes};
  }
  return true;
}

const labels={'Modern city':'现代都市',Food:'美食',History:'历史',Nature:'自然'};
const priority=p=>rank(p.city,p.id);
const daytime=d=>d.stops.filter(id=>!isNightSight(id));
const matches=(p,needs)=>needs.interests.some(v=>hasInterest(p,v));

export function savedPriorities(selected,n){
  // Count the whole stay, including protected days. A saved match can
  // change dates, so reserve its old slot only if allocation would lose it.
  const anchors=new Map(),retain=new Set();
  for(const city of new Set(selected.map(d=>d.city))){
    const stay=selected.filter(d=>d.city===city);
    const landmarks=signatures[city].slice(0,stay.length>=4?2:1);
    const saved=stay.flatMap(d=>d.stops);
    anchors.set(city,landmarks.filter(k=>saved.includes(k)));
    for(const k of saved)if(landmarks.includes(k)||matches(byId.get(k),n))retain.add(k);
  }
  return {anchors,retain};
}

// If the saved sights already cover the whole stay, give the requested
// interest the first full sightseeing day. Keep timed visits and pins put.
async function leadWithInterest(t,slots,selected,lang){
  const full=slots.filter(i=>selected[i].kind==='explore');
  const movable=i=>!t.times[selected[i].date]&&!t.days[i].hour&&
    !t.days[i].stops.some(k=>t.mustSee.includes(k)||k==='li-river');
  const primary=i=>daytime(t.days[i]).filter(id=>t.needs.interests.includes(byId.get(id).interest));
  const first=full[0];
  if(full.length<2||!movable(first)||daytime(t.days[first]).some(id=>matches(byId.get(id),t.needs)))return;
  const options=full.slice(1).filter(i=>movable(i)&&primary(i).length);
  for(const i of options){
    const a=t.days[first],b=t.days[i];
    const trial=structuredClone(t);
    trial.days[first].stops=b.stops;
    trial.days[i].stops=a.stops;
    let {trip}=sourceFor(trial);
    let fits=true;
    for(const j of [first,i]){
      trip.days[j].stops=[];
      for(const k of trial.days[j].stops){
        const next=addStopToDay(trip,j,k,places);
        if(next===trip)fits=false;
        trip=next;
      }
    }
    if(!fits)continue;
    const views=(await timelines(trial,slots.at(-1)))(lang);
    if(slots.some(j=>views[j].conflicts.length||!fitDaylight(trial,views[j])))continue;
    [a.stops,b.stops]=[b.stops,a.stops];
    return;
  }
}

// Only the saved-trip tools use this allocation. New itineraries continue to
// use the first-visit planner. Preserve required visits on their existing date.
export async function planCityDays(t,indices,lang,notes,short,{single=false,extension=false,interests=[],gaps=[]}={}){
  const zh=lang==='zh',n=t.needs,light=n.lessWalking||n.wheelchair;
  const selected=daysOf(t),wanted=new Set(t.mustSee);
  const preserve=interests.length&&!single&&!extension;
  const {anchors,retain}=savedPriorities(preserve?selected:[],n);
  for(const i of indices){
    const d=t.days[i];
    // The cruise is also the hotel transfer. For shorter outings, put
    // existing landmarks on their short routes before changing other slots.
    if(!single)for(const id of d.stops){
      if(id==='li-river'||(light||n.children)&&Number.isFinite(rank(d.city,id)))wanted.add(id);
    }
    d.stops=d.stops.filter(id=>wanted.has(id));
    d.edited=true;
  }
  for(const city of new Set(indices.map(i=>t.days[i].city))){
    const slots=indices.filter(i=>t.days[i].city===city);
    const pref=sourceFor(t).trip.preferences;
    const effort=light?await walkingOptions(city):undefined;
    const options=new Map(),shortRoutes=new Set();
    if(light&&!n.wheelchair)for(const p of places)if(p.city===city&&effort(p).alternate)shortRoutes.add(p.id);
    const pool=places.filter(p=>p.city===city&&!pref.excluded.includes(p.id)&&
      !(pref.cities.includes('dali')&&['dali-old-town','erhai'].includes(p.id))&&
      slots.some(i=>openOn(p,selected[i].date))&&
      (!light||!isNightSight(p.id)&&!effort(p).hard)&&(suitableStop(p,pref)||shortRoutes.has(p.id)));
    if(light)for(const p of places.filter(p=>p.city===city))options.set(p.id,{...effort(p),name:zh?toChinese(p.name):p.name});
    if(light)for(const i of slots){
      short.set(i,options);
      // A demanding landmark without a verified shortcut keeps its existing
      // day. Do not present a rebuilt route through it as a short option.
      if(!single&&t.days[i].stops.some(k=>options.get(k)?.hard))t.days[i].stops=selected[i].stops.slice();
    }
    const matching=pool.filter(p=>matches(p,n));

    if(!extension)for(const interest of interests){
      const count=pool.filter(p=>hasInterest(p,interest)).length;
      if(count<(single?1:3))notes.push(zh?
        cities[city].chinese+'的攻略里，'+(count?'只有 '+count+' 处':'没有')+'适合这几天的'+labels[interest]+'景点。':
        cities[city].name+' has '+(count?'only '+count:'no')+' suitable '+interest.toLowerCase()+' '+(count===1?'stop':'stops')+' in the guide for these dates.');
    }
    // With no match at all, leave a working itinerary in place and explain
    // the gap. Changing the order of unrelated stops would be misleading.
    if(!matching.length&&interests.length&&!single&&!extension&&!light&&
      slots.every(i=>selected[i].stops.every(k=>openOn(byId.get(k),selected[i].date)))){
      for(const i of slots){
        t.days[i].stops=selected[i].stops;
        t.days[i].edited=selected[i].edited;
      }
      if(interests.includes('Food'))gaps.push(...slots);
      notes.push(zh?'保留了原来的景点。':'I kept the original stops.');
      continue;
    }
    const saved=new Set(slots.flatMap(i=>selected[i].stops));
    const order=(a,b)=>Number(matches(b,n))-Number(matches(a,n))||
      (single?Number(n.interests.includes(b.interest))-Number(n.interests.includes(a.interest)):0)||priority(a)-priority(b)||
      (!matches(a,n)?Number(saved.has(b.id))-Number(saved.has(a.id)):0)||
      (light?effort(a).score-effort(b).score:0)||
      Number(pref.budget==='Value'&&!!b.free)-Number(pref.budget==='Value'&&!!a.free)||a.minutes-b.minutes;
    // Place evening stops after the daytime anchors so a non-priority night
    // can share a neighbourhood with the visit already on the plan.
    const candidates=pool.sort((a,b)=>Number(isNightSight(a.id))-Number(isNightSight(b.id))||order(a,b));
    // The planner checks the same day windows, zones, exclusions and transfers
    // as a manual addition. Use short-route durations only for suitable visits.
    const catalog=light?places.map(p=>options.has(p.id)?{...p,minutes:options.get(p.id).minutes}:p):places;
    const covered=i=>daytime(t.days[i]).length>0;
    const full=i=>selected[i].kind==='explore';
    const needsSight=i=>full(i)&&selected[i].stops.length>0;
    const fits=(i,p)=>{
      const d=t.days[i],day=selected[i];
      if((light||extension&&isNightSight(p.id))&&d.stops.length)return false;
      if(isNightSight(p.id)&&!t.firstVisit)return false;
      if(!matches(p,n)&&interests.length&&!extension){
        if(single&&matching.length)return false;
        // Do not crowd out matches with unrelated second visits. A
        // shortage of matches never limits the number of landmark days.
        if(!isNightSight(p.id)&&covered(i))return false;
        if(!isNightSight(p.id)&&matching.length>=3&&!needsSight(i)&&
          slots.filter(covered).length+slots.filter(j=>needsSight(j)&&!covered(j)).length>=
          2*matching.filter(s=>!isNightSight(s.id)).length)return false;
        if(isNightSight(p.id)&&!Number.isFinite(priority(p)))return false;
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
    async function allocate(){
      for(const p of candidates){
        if(t.days.some(d=>d.stops.includes(p.id)))continue;
        const weight=i=>{
          const d=selected[i];
          const load=daytime(t.days[i]).length;
          // Give short trips to the arrival and departure windows first.
          if(isNightSight(p.id)){
            // With only an evening match, give it the first full evening
            // away from a long excursion or an arrival delay.
            if(n.interests.includes(p.interest)&&!matching.some(s=>!isNightSight(s.id))){
              if(candidates.filter(s=>isNightSight(s.id)).length>1)return i;
              const excursion=t.days[i].stops.some(k=>byId.get(k).minutes>=300||k==='army');
              return (excursion?20:full(i)?0:10)+i;
            }
            if(!load&&d.kind==='arrival'&&!matches(p,n))return -1;
            const close=t.days[i].stops.some(k=>byId.get(k).zone===p.zone);
            return (close?0:10)+(load?0:5)+Number(!full(i)&&matches(p,n));
          }
          const night=matching.some(s=>isNightSight(s.id)&&s.zone===p.zone);
          // A sight on a full day matters more than a short transfer-day
          // outing. Keep the original date as the tie-breaker for landmarks.
          const original=d.stops.includes(p.id);
          const reserve=slots.filter(j=>needsSight(j)&&!covered(j)).length;
          const remaining=candidates.filter(s=>!isNightSight(s.id)&&!t.days.some(x=>x.stops.includes(s.id))).length;
          return load*20+(reserve>=remaining&&!needsSight(i)?12:0)+(night&&d.kind==='departure'?15:0)+
            (matches(p,n)?Number(!full(i))*3:Number(!original)*2+Number(full(i)));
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
          if(!remote&&assigned.every(j=>!views[j].conflicts.length&&fitDaylight(trial,views[j]))&&
            views[i].items.some(r=>r.stop?.id===p.id))break;
          d.stops=previous;
        }
      }
    }
    await allocate();
    const missing=()=>[...saved].some(k=>retain.has(k)&&!slots.some(i=>t.days[i].stops.includes(k)));
    if(preserve&&missing()){
      // Give retained sights first choice of suitable dates. For an
      // excursion or a market on a transfer day only the original slot
      // may work, so reserve those dates if free allocation still fails.
      for(const i of slots)t.days[i].stops=selected[i].stops.filter(k=>wanted.has(k));
      candidates.sort((a,b)=>Number(retain.has(b.id))-Number(retain.has(a.id)));
      await allocate();
    }
    if(preserve&&missing()){
      for(const i of slots)t.days[i].stops=selected[i].stops.filter(k=>retain.has(k)||wanted.has(k));
      await allocate();
    }
    // Greedy placement can strand the last suitable visit on a different
    // date (closures, an evening-only sight or a hotel change). Fall back to
    // the known working stay rather than replacing an occupied day with a walk.
    if(!extension&&!single&&slots.some(i=>needsSight(i)&&!covered(i))){
      for(const i of slots){
        t.days[i].stops=selected[i].stops;
        t.days[i].edited=selected[i].edited;
      }
      notes.push(zh?'为保留每天的景点，沿用原来的游览安排。':'The original visits fit best without leaving a sightseeing day empty.');
    }
    if(preserve){
      if(!light&&!n.children)await leadWithInterest(t,slots,selected,lang);
      const kept=anchors.get(city).filter(id=>!matches(byId.get(id),n)&&slots.some(i=>t.days[i].stops.includes(id)));
      const actual=slots.flatMap(i=>t.days[i].stops).filter(k=>matches(byId.get(k),n));
      if(kept.length&&actual.length<slots.length){
        const names=kept.map(k=>zh?toChinese(byId.get(k).name):byId.get(k).name).join(zh?'和':' and ');
        const preference=interests.map(k=>zh?labels[k]:k==='Food'?'food stops':k.toLowerCase()).join(zh?'和':' and ');
        if(kept.some(id=>t.mustSee.includes(id)||id==='li-river')){
          notes.push(zh?'保留了'+names+'，其余时间有限。':'I kept '+names+'. There is little time for more stops.');
        }else notes.push(zh?'保留了'+names+'。想多安排一些'+preference+'相关的去处，可以先移除'+(kept.length>1?'这两站':'这一站')+'。':
          'I kept '+names+'. Remove '+(kept.length>1?'them':'it')+' if you prefer more '+preference+'.');
      }
    }
    if(!light&&!extension&&interests.includes('Food'))gaps.push(...slots);
    if(single&&!extension&&slots.every(i=>!t.days[i].stops.length)&&slots.some(i=>selected[i].stops.length))
      throw new TripConflict(zh?'没有合适的景点。可以换一天吗？':'No suitable visit fits. Could you choose another day?');
    if(light&&!extension&&slots.every(i=>!t.days[i].stops.length))
      throw new TripConflict(zh?'攻略里没有符合这些条件的短线。可以换个城市或保留原计划吗？':
        'No short route in the guide fits these needs. Would you like to keep this plan or try another city?');
  }
}

// Named dining points and food streets already described in the local guides.
// Keep pottery markets, tea bowls and private kitchens out of food suggestions.
const foodStreets=new Set(['lane-shanghai-1','lane-shanghai-13','lane-xian-5','lane-xian-10','lane-xian-11',
  'lane-guilin-7','lane-guangzhou-1','lane-nanjing-3','lane-dali-6']);
export function localInterest(stop){
  return stop.id.startsWith('food-')||foodStreets.has(stop.id);
}
