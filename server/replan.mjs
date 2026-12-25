import {sideTrip} from '../src/outingPlan.ts';
import {cities,places} from '../src/catalog.ts';
import {toChinese} from '../src/language.ts';
import {availableStopsForDay,openOn} from '../src/planner.ts';
import {rank,isNightSight,signatures} from '../src/signatures.ts';
import {suitableStop} from '../src/travelPreferences.ts';
import {hasInterest} from './second-interests.mjs';
import {rainSight} from './rain-sights.mjs';
import {byId,TripConflict} from './knowledge.mjs';
import {sourceFor,daysOf,timelines} from './trip-view.mjs';
import {keepShortVisits,shortenVisits,walkingOptions} from './walking.mjs';
import {afterDaylight,fillNearby,fitDaylight,schedule,shortDay,tryDay,visitMinutes,withStop} from './full-days.mjs';

const labels={'Modern city':'现代都市',Food:'美食',History:'历史',Nature:'自然'};
const priority=p=>rank(p.city,p.id);
const daytime=d=>d.stops.filter(id=>!isNightSight(id));
const matches=(p,needs)=>needs.interests.some(v=>hasInterest(p,v));

export function savedPriorities(selected,n){
  // Count the whole stay, including protected dates.
  const anchors=new Map(),retain=new Set();
  for(const city of new Set(selected.map(d=>d.city))){
    const stay=selected.filter(d=>d.city===city);
    const landmarks=signatures[city].slice(0,stay.length>=4?2:1);
    const saved=stay.flatMap(d=>d.stops);
    anchors.set(city,landmarks.filter(k=>saved.includes(k)));
    for(const k of saved){
      const rain=rainSight.get(k);
      if(landmarks.includes(k)||matches(byId.get(k),n)||n.rain&&
        (rain==='covered'||rain==='view'||rain!=='avoid'&&signatures[city].slice(0,2).includes(k)))retain.add(k);
    }
  }
  return {anchors,retain};
}

// Whole-trip preferences edit the saved plan in place. A replacement has
// to earn its own slot. A shortage of matches never clears the other days.
async function planInterests(t,indices,selected,lang,notes,gaps,interests){
  // A general interest is not a request for a separate, unpriced
  // journey. Keep named outings and their travel days for explicit edits.
  const n=t.needs,zh=lang==='zh',pref=sourceFor(t).trip.preferences,short=shortDay(t);
  const {anchors,retain}=savedPriorities(selected,n);
  const initial=await schedule(t,lang);
  let views=initial;
  const used=id=>t.days.some(d=>d.stops.includes(id));
  for(const [city,landmarks] of anchors){
    const slots=indices.filter(i=>selected[i].city===city);
    if(!slots.length)continue;
    const full=i=>selected[i].kind==='explore';
    const movable=i=>!t.times[selected[i].date]&&t.days[i].hour===undefined;
    const usable=slots.filter(movable);
    const effort=n.lessWalking||n.wheelchair?await walkingOptions(city):undefined;
    const matching=places.filter(p=>!p.outing&&p.city===city&&matches(p,n)&&!pref.excluded.includes(p.id)&&
      !(n.rain&&rainSight.get(p.id)==='view')&&
      !(pref.cities.includes('dali')&&['dali-old-town','erhai'].includes(p.id))&&
      (!effort||!effort(p).hard&&!isNightSight(p.id))&&
      suitableStop(p,pref)&&(!isNightSight(p.id)||t.firstVisit)&&slots.some(i=>openOn(p,selected[i].date)))
      .sort((a,b)=>priority(a)-priority(b)||b.minutes-a.minutes);
    for(const interest of interests){
      const count=matching.filter(p=>hasInterest(p,interest)).length;
      if(count<3)notes.push(zh?
        cities[city].chinese+'的攻略里，'+(count?'只有 '+count+' 处':'没有')+'适合这几天的'+labels[interest]+'景点。':
        cities[city].name+' has '+(count?'only '+count:'no')+' suitable '+interest.toLowerCase()+' '+(count===1?'stop':'stops')+' in the guide for these dates.');
    }
    for(const i of usable)if(views[i].items.some(afterDaylight)){
      views=await tryDay(t,views,i,t.days[i].stops,lang)??views;
    }
    const removed=[];
    const target=i=>Math.max(180,visitMinutes(initial[i])*.8);
    const allowed=(i,id)=>{
      if(!openOn(byId.get(id),selected[i].date))return false;
      if(selected[i].kind==='departure'&&['mo-coloane','west-street'].includes(id))return false;
      if(city!=='guilin')return true;
      const sail=t.days.findIndex(d=>d.stops.includes('li-river'));
      return sail<0||(i<sail)===['elephant-hill','reed-flute'].includes(id);
    };
    const replaceable=k=>!retain.has(k)&&!t.mustSee.includes(k)&&k!=='li-river'&&(!short||!signatures[city].includes(k));
    const weaker=(a,b)=>rank(city,b)-rank(city,a)||byId.get(a).minutes-byId.get(b).minutes;
    // Test a short replacement with its feasible companions before
    // rejecting it. The same order applies in the final pass over all dates.
    const fill=async(i,current,displaced)=>{
      const extra=displaced.slice().sort((a,b)=>rank(city,a)-rank(city,b));
      for(const id of [...matching.map(p=>p.id),...extra]){
        if(visitMinutes(current[i])>=target(i))break;
        if(used(id)||!allowed(i,id))continue;
        const next=await tryDay(t,current,i,withStop(t.days[i].stops,id),lang,{
          accept:v=>visitMinutes(v)>visitMinutes(current[i])
        });
        if(next)current=next;
      }
      return fillNearby(t,current,i,target(i),lang);
    };
    const tryStop=async(i,id,drop)=>{
      if(!allowed(i,id))return false;
      // A matching suggestion already on this route adds no new visit
      // in exchange for the saved sight it would displace.
      if(drop&&views[i].items.some(r=>r.stop?.id===id))return false;
      const ids=withStop(t.days[i].stops.filter(k=>k!==drop),id);
      if(full(i)&&!ids.some(k=>!isNightSight(k)))return false;
      const original={...t.days[i]},date=selected[i].date,old=t.times[date];
      const accept=v=>!!drop||visitMinutes(v)>=visitMinutes(views[i]);
      let next=await tryDay(t,views,i,ids,lang,{accept});
      if(!next&&drop&&!original.edited)next=await tryDay(t,views,i,ids,lang,{accept,edited:true});
      if(!next)return false;
      const minimum=Math.min(target(i),visitMinutes(initial[i]));
      if(!short&&full(i)&&drop&&visitMinutes(next[i])<minimum){
        if(!n.rain)next=await fill(i,next,[...removed,drop]);
        if(visitMinutes(next[i])<minimum){
          Object.assign(t.days[i],original,{edited:original.edited});
          if(old)t.times[date]=old;else delete t.times[date];
          return false;
        }
      }
      if(drop)removed.push(drop);
      views=next;
      return true;
    };
    for(const p of matching){
      if(used(p.id))continue;
      const ordered=usable.slice().sort((a,b)=>Number(full(b))-Number(full(a))||visitMinutes(views[a])-visitMinutes(views[b]));
      // A match can displace just one less important sight, on the same
      // date. Try a spare slot if the saved route has no suitable swap.
      const choices=ordered.flatMap(i=>t.days[i].stops.filter(replaceable).map(k=>({i,k})))
        .sort((a,b)=>weaker(a.k,b.k));
      for(const {i,k} of choices)if(await tryStop(i,p.id,k))break;
      if(!short&&!used(p.id))for(const i of ordered)if(await tryStop(i,p.id))break;
    }
    if(!short&&!n.rain){
      for(const i of slots.filter(full)){
        if(visitMinutes(views[i])>=target(i))continue;
        // Keep manual start times and timed visits in place. The page
        // may still offer a usable gap around those appointments.
        views=usable.includes(i)?await fill(i,views,removed):await fillNearby(t,views,i,target(i),lang);
      }
      if(interests.includes('Food'))gaps.push(...usable.filter(i=>!full(i)));
    }
    const kept=landmarks.filter(id=>!matches(byId.get(id),n)&&slots.some(i=>t.days[i].stops.includes(id)));
    const actual=slots.flatMap(i=>t.days[i].stops).filter(k=>matches(byId.get(k),n));
    if(!matching.length)notes.push(zh?'保留了原来的景点。':'The original stops are unchanged.');
    else if(kept.length&&actual.length<slots.length){
      const names=kept.map(k=>zh?toChinese(byId.get(k).name):byId.get(k).name).join(zh?'和':' and ');
      const preference=interests.map(k=>zh?labels[k]:k==='Food'?'food stops':k.toLowerCase()).join(zh?'和':' and ');
      if(kept.some(id=>t.mustSee.includes(id)||id==='li-river')){
        notes.push(zh?'保留了'+names+'，其余时间有限。':'Your route still includes '+names+'. There is little time for more stops.');
      }else notes.push(zh?'保留了'+names+'。想多安排一些'+preference+'相关的去处，可以先移除'+(kept.length>1?'这两站':'这一站')+'。':
        'Your route still includes '+names+'. Remove '+(kept.length>1?'them':'it')+' if you prefer more '+preference+'.');
    }
  }
}

// Only the saved-trip tools use this allocation. New itineraries continue to
// use the first-visit planner. Preserve required visits on their existing date.
export async function planCityDays(t,indices,lang,notes,short,{single=false,extension=false,interests=[],gaps=[]}={}){
  const zh=lang==='zh',n=t.needs,light=n.lessWalking||n.wheelchair;
  const selected=daysOf(t),wanted=new Set(t.mustSee);
  indices=indices.filter(i=>!sideTrip(selected,i)&&!selected[i].stops.some(id=>byId.get(id)?.outing));
  if(!single&&!extension){
    await planInterests(t,indices,selected,lang,notes,gaps,interests);
    if(light||n.children)await keepShortVisits(t,indices,short,lang);
    return;
  }
  // Single-date replacements and added nights have one allocation slot.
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
    const pool=places.filter(p=>!p.outing&&p.city===city&&!pref.excluded.includes(p.id)&&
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
    const fits=(i,p)=>{
      const d=t.days[i],day=selected[i];
      if((light||extension&&isNightSight(p.id))&&d.stops.length)return false;
      if(isNightSight(p.id)&&!t.firstVisit)return false;
      if(!matches(p,n)&&interests.length&&!extension){
        if(single&&matching.length)return false;
        if(!isNightSight(p.id)&&covered(i))return false;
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
    for(const p of candidates){
      if(t.days.some(d=>d.stops.includes(p.id)))continue;
      const eligible=slots.filter(i=>fits(i,p));
      for(const i of eligible){
        const d=t.days[i];
        const previous=d.stops;
        d.stops=withStop(previous,p.id);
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
