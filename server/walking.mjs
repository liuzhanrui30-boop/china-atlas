import {loadGuides} from './knowledge.mjs';
import {localStops} from '../src/dayLocal.ts';
import {isNightSight} from '../src/signatures.ts';

// Read the route advice, not just the category or the length of a transfer.
// An optional lift isn't proof that the rest of a route is step-free.
export async function walkingOptions(city){
  const guides=await loadGuides(city);
  return place=>{
    const guide=guides[place.id],access=guide?.access[0]??'';
    const bypass=/avoid(?:s|ing)? (?:the )?(?:stairs|steps|climb)|skips the climb|gentler|lower path|mostly level|fairly flat|flat path|short route|accessible route|paved|outdoor lanes|wheelchair route/i.test(access);
    const alternate=/bypass the steps|at the foot .*skips|little sustained climbing|cuts out|single bank|walk avoids|shore paths are easier|lower .*avoid|view from below|view it from the pond|shorter option|street view avoids|shore path is smoother|street-level .*avoid|avoids the interior|beside the bridge avoids/i.test(access);
    const ride=/cable car|shuttle|cart\b|buggy service|sightseeing bus|gondola|elevator|escalator/i.test(access)&&
      !/still leave|still separate|irregular treads|steep descent|flight[s]? of .*stairs/i.test(access);
    const difficult=/steep|irregular|spread out|long flights|long walk|uneven|stone terraces|marble platforms|long distances|many steps|strenuous|rough steps/i.test(access);
    const stairs=/steps|stairs|climb|slopes/i.test(access);
    const hard=!alternate&&(!ride&&(difficult||stairs&&!bypass||place.minutes>180)||place.minutes>300&&/steep/i.test(access));
    const minutes=Math.min(place.minutes,place.minutes>110?90:70);
    const score=(hard?1000:0)+(bypass||ride||alternate?0:100)+place.minutes;
    return {hard,minutes,score,access:guide?.access,bypass:bypass||alternate,ride,alternate};
  };
}

// Hold the estimate per minute constant on both sides. Walking transfers
// already carry route distance, so keep them unchanged.
export function walkingKm(view){
  return view.items.reduce((km,r)=>{
    const visit=r.stop&&r.walk!==undefined&&(r.kind==='visit'||r.kind==='evening');
    return km+(visit?(r.visitMinutes??r.end-r.start)*.012:r.walk??0);
  },0);
}
export function walkingComparison(previous,next,lang){
  const total=views=>views.reduce((s,v)=>s+walkingKm(v),0).toFixed(1);
  return lang==='zh'?'预计步行（同一标准） · '+total(previous)+' 公里 → '+total(next)+' 公里':
    'Walking estimate at the same pace · '+total(previous)+' km → '+total(next)+' km';
}

// Apply durations only after aligning the saved timing rows to their new
// dates. A shorter outing should never silently replace an explicit time.
export function shortenVisits(t,days,short,lang){
  const suggestions=[];
  for(const [i,options] of short){
    const {date,stops}=days[i];
    for(const id of stops){
      const option=options.get(id);
      if(!option||isNightSight(id)||t.mustSee.includes(id))continue;
      const row=(t.times[date]??={})['visit:'+id]??={};
      row.minutes=Math.min(row.minutes??Infinity,option.minutes);
      if(option.access&&(option.bypass||option.ride))suggestions.push(option);
    }
  }
  if(!short.size)return;
  suggestions.sort((a,b)=>Number(b.alternate||b.ride)-Number(a.alternate||a.ride));
  return [(lang==='zh'?'安排短线游览。':'Take short routes.'),
    ...suggestions.slice(0,2).map(s=>s.name+' · '+s.access[lang==='zh'?1:0])].join(' ');
}

// Use the same named, timed local outings offered on the day page. Reserve
// a short option for departure before using the rest on free days. Trial
// the whole stay again to protect bag collection and any earlier choice.
export async function nearbyBreaks(t,days,indices,viewsFor,match){
  const open=indices.filter(i=>!days[i].stops.length);
  if(t.needs.rain||t.needs.wheelchair)return open;
  const chosen=new Map();
  for(const i of open.sort((a,b)=>Number(days[a].kind==='explore')-Number(days[b].kind==='explore'))){
    const {date}=days[i],views=await viewsFor();
    const old=t.times[date];
    if(Object.keys(old??{}).some(k=>k.startsWith('extra:')))continue;
    const ideas=views[i].items.flatMap(gap=>(gap.ideas??[]).map(idea=>({gap,idea})));
    if(match){
      // The day page displays at most three suggestions. Try the other
      // matching public walks through the same scheduler and travel rules.
      const nearby=localStops(days[i].city,'en').filter(s=>s.id.startsWith('lane-')&&match(s));
      for(const gap of views[i].items.filter(r=>r.kind==='free')){
        for(const stop of nearby)ideas.push({gap,idea:{stop,key:'extra:'+gap.id.slice(5)+':'+stop.id}});
      }
    }
    for(const {gap,idea} of ideas){
      if(idea.stop.place||!idea.stop.id.startsWith('lane-'))continue;
      if(match?!match(idea.stop):idea.duration>70||idea.minutes>25||idea.mode==='walk'&&idea.minutes>12||
        /stairs|steep|climb|台阶|爬坡|陡坡/i.test(idea.stop.note??''))continue;
      t.times[date]={...old,[idea.key]:{at:gap.start}};
      const result=await viewsFor();
      const present=(j,key)=>result[j].items.some(r=>r.outing===key&&r.end-r.start>=30)&&!result[j].conflicts.length;
      if(present(i,idea.key)&&[...chosen].every(([j,k])=>present(j,k))){
        chosen.set(i,idea.key);
        break;
      }
      if(old)t.times[date]=old;else delete t.times[date];
    }
  }
  return open.filter(i=>!chosen.has(i)).sort((a,b)=>a-b);
}
