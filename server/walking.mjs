import {places} from '../src/catalog.ts';
import {loadGuides} from './knowledge.mjs';
import {localStops} from '../src/dayLocal.ts';
import {rank} from '../src/signatures.ts';
import {toChinese} from '../src/language.ts';

// Short versions follow the named route, access and family notes in the
// sight guides. Less walking still allows steps. These are not wheelchair routes.
const routes={
  palace:['Follow the central axis to the north exit. Ask about ramps and skip the side courts.','沿中轴线走到北门，先问清坡道位置，略过侧院。'],
  'great-wall':['Use the cable car and turn back at the first watchtower. Steep, uneven steps remain.','乘缆车上下，到第一座敌楼就折返，仍有陡坡和高低不平的台阶。'],
  'temple-heaven':['Stay on the park avenues below the marble platforms.','走公园大路，避开汉白玉台基。'],
  'summer-palace':['Follow the lake and a short stretch of the Long Corridor. Skip the hill.','沿湖走一小段长廊，不登万寿山。'],
  'old-summer-palace':['Start on the east side for the ruins. Turn back before the lakeside loop. Expect uneven stones.','从东侧看遗址，原路返回，不绕湖，留意不平的石路。'],
  'drum-tower':['See both towers from the square.','在广场看钟鼓楼外观。'],
  army:['Focus on Pit 1 and ask about ramps at the entrance.','重点看一号坑，在入口问清坡道位置。'],
  wall:['Stay in the Yongning Gate courtyard to avoid the rampart stairs.','在永宁门门内广场参观，不登城墙。'],
  pagoda:['See the pagoda from the square.','在广场看大雁塔外观。'],
  'shaanxi-museum':['Take the lift to one period gallery.','乘电梯，选一个时期的展厅参观。'],
  'chen-clan':['See the roof carvings from the first courtyard. There are steps at the halls.','在第一进院子看屋脊雕刻，厅堂门前有台阶。'],
  'canton-tower':['Use the lift to an indoor viewing level.','乘电梯到室内观景层。'],
  'panda-base':['Ask about the shuttle and visit two nearby yards.','问清接驳车站点，只看相邻的两处园舍。'],
  yuyuan:['Choose the pond and covered walk. Watch for high sills.','只走池边和廊道，留意高门槛。'],
  bund:['Take a ramp onto the promenade for one skyline view.','从坡道上滨江步道，选一处看天际线。'],
  'humble-garden':['Focus on the central pond and ask how to avoid the steep bridges.','只逛中部水池，先问清怎么绕过陡桥。'],
  'sun-yat-sen':['Stop on the shaded avenue below the long flight of steps.','走到长台阶下方的林荫道就折返。'],
  longmenhao:['Turn back from the upper lookout before the stairs.','在上层观景点折返，避开下行长阶。'],
  'li-river':['Keep the full cruise. Stay in the cabin and ask about boarding assistance.','保留整段船程，在船舱看景，上船前询问协助。'],
  'yulong-river':['Stay beside the bridge and skip the field paths.','留在桥边看景，不走田间小路。'],
  'golden-whip':['Walk a short stretch by the stream and turn back. The paving is uneven.','沿溪走一小段就折返，留意不平的路面。'],
  'black-dragon':['Stay on the bank and skip the bridge steps.','沿岸走，避开石桥台阶。']
};

// Read the route advice, not just the category or the length of a transfer.
// An optional lift isn't proof that the rest of a route is step-free.
export async function walkingOptions(city){
  const guides=await loadGuides(city);
  return place=>{
    const guide=guides[place.id],access=guide?.access[0]??'';
    const bypass=/avoid(?:s|ing)? (?:the )?(?:stairs|steps|climb)|skips the climb|gentler|lower path|mostly level|fairly flat|flat path|short route|accessible route|paved|outdoor lanes|wheelchair route/i.test(access);
    const alternate=!!routes[place.id]||/bypass the steps|at the foot .*skips|little sustained climbing|cuts out|single bank|walk avoids|shore paths are easier|lower .*avoid|view from below|view it from the pond|shorter option|street view avoids|shore path is smoother|street-level .*avoid|avoids the interior|beside the bridge avoids/i.test(access);
    const ride=/cable car|shuttle|cart\b|buggy service|sightseeing bus|gondola|elevator|escalator/i.test(access)&&
      !/still leave|still separate|irregular treads|steep descent|flight[s]? of .*stairs/i.test(access);
    const difficult=/steep|irregular|spread out|long flights|long walk|uneven|stone terraces|marble platforms|long distances|many steps|strenuous|rough steps/i.test(access);
    const stairs=/steps|stairs|climb|slopes/i.test(access);
    const hard=!alternate&&(!ride&&(difficult||stairs&&!bypass||place.minutes>180)||place.minutes>300&&/steep/i.test(access));
    const minutes=Math.min(place.minutes,place.minutes>110?90:60);
    const score=(hard?1000:0)+(bypass||ride||alternate?0:100)+place.minutes;
    return {hard,minutes,score,access:routes[place.id]??guide?.access,rank:rank(city,place.id),bypass:bypass||alternate,ride,alternate};
  };
}

export async function keepShortVisits(t,slots,short,lang){
  for(const city of new Set(slots.map(i=>t.days[i].city))){
    const effort=await walkingOptions(city);
    const options=new Map(places.filter(p=>p.city===city).map(p=>[p.id,{
      ...effort(p),name:lang==='zh'?toChinese(p.name):p.name
    }]));
    for(const i of slots){
      const d=t.days[i];
      if(d.city!==city)continue;
      // Suppress optional detours, never remove a saved visit to get a shorter day.
      if(d.stops.length)d.edited=true;
      short.set(i,options);
    }
  }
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
      if(!option)continue;
      if(option.access)suggestions.push(option);
      // Never compress a boat journey or a fixed route just to reduce the estimate.
      if(id==='li-river'||option.hard&&!option.alternate||t.mustSee.includes(id))continue;
      const row=(t.times[date]??={})['visit:'+id]??={};
      row.minutes=Math.min(row.minutes??Infinity,option.minutes);
    }
  }
  if(!short.size)return;
  suggestions.sort((a,b)=>a.rank-b.rank||Number(b.alternate||b.ride)-Number(a.alternate||a.ride));
  return [(lang==='zh'?'安排短线游览。':'Take short routes.'),
    ...suggestions.slice(0,2).map(s=>s.name+' · '+s.access[lang==='zh'?1:0])].join(' ');
}

// Use the same named, timed local outings offered on the day page. Reserve
// a short option for departure before using the rest on free days. Trial
// the whole stay again to protect bag collection and any earlier choice.
export async function nearbyBreaks(t,days,indices,viewsFor,match){
  const open=indices.filter(i=>match||!days[i].stops.length);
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
      const nearby=localStops(days[i].city,'en').filter(s=>match(s));
      for(const gap of views[i].items.filter(r=>r.kind==='free')){
        for(const stop of nearby)ideas.push({gap,idea:{stop,key:'extra:'+gap.id.slice(5)+':'+stop.id}});
      }
    }
    if(match)ideas.sort((a,b)=>Number(b.idea.stop.id.startsWith('food-'))-Number(a.idea.stop.id.startsWith('food-')));
    for(const {gap,idea} of ideas){
      if(idea.stop.place||!/^lane-|^food-/.test(idea.stop.id))continue;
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
