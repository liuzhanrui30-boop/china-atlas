import {cities,places} from '../src/catalog.ts';
import {localStops} from '../src/dayLocal.ts';
import {cityForDay,dayModel} from '../src/dayModel.ts';
import {tripTimelines} from '../src/dayTimeline.ts';
import {cityPreferences,helperAnswers,helperAreas} from '../src/helperTrip.ts';
import {toChinese} from '../src/language.ts';
import {regionalNoticeId} from '../src/notices.ts';
import {chinaDate,itineraryDays} from '../src/planner.ts';
import {regionalDays,regionalGuide} from '../src/regionPlan.ts';
import {byId,loadGuides,notices,TripConflict} from './knowledge.mjs';
import {walkingKm} from './walking.mjs';

export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const protectedDate=(t,date)=>date<chinaDate()||t.lockedDates.includes(date);
export const hhmm=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

export function sourceFor(t){
  const {plan,times,areas,firstVisit,fillGaps,mustSee}=t;
  if(t.kind==='region')return {plan,times,areas,dayPace:t.dayPace,answers:helperAnswers(t)};
  const preferences=cityPreferences(t);
  const days=itineraryDays(preferences).map((d,i)=>{
    const {stops,hour,startTime,edited}=t.days[i];
    return {...d,stops,timing:times[d.date],editedStops:edited,
      agent:hour!==undefined?{hour,startTime,original:stops}:undefined};
  });
  return {valuePlan:plan.budget==='Value',trip:{preferences,days,firstVisit,fillGaps,mustSee,checked:[]},catalog:places,areas};
}
export async function timelines(t,last){
  const source=sourceFor(t);
  const ids=new Set(Array.from({length:last+1},(_,i)=>cityForDay(source,i)));
  const guides=Object.assign({},...await Promise.all([...ids].map(loadGuides)));
  return lang=>{
    const views=tripTimelines(source,last,lang,guides);
    if(!t.baseline)return views;
    // A new stop can take an automatic suggestion away from a different
    // day, even with the old pace. Replay the unmodified public itinerary.
    const original=sourceFor(t.baseline),dates=daysOf(t.baseline).map(d=>d.date);
    const prior=tripTimelines(original,dates.length-1,lang,guides);
    return views.map(view=>{
      const date=view.day.date,index=dates.indexOf(date);
      return index>=0&&protectedDate(t,date)?prior[index]:view;
    });
  };
}

export function daysOf(t){
  if(t.kind==='city')return sourceFor(t).trip.days.map(({date,kind,city,rail,stops},i)=>({
    date,kind,city,from:rail?.from,stops,hour:t.days[i].hour,startTime:t.days[i].startTime,edited:t.days[i].edited
  }));
  const {id}=t.plan;
  return regionalDays(t.plan).map(({date,kind,base,end,picks})=>({
    date,kind,city:id+':'+end,from:id+':'+base,stops:picks.map(n=>id+n)
  }));
}

export function readTrip(t,lang){
  const region=t.kind==='region'&&regionalGuide(t.plan.id);
  const days=daysOf(t).map((d,i)=>({day:i+1,...d,locked:protectedDate(t,d.date),
    hotelArea:t.areas[d.date],areaChoices:helperAreas(t,i),times:t.times[d.date],
    notices:d.stops.flatMap(id=>notices(region?regionalNoticeId(region.stops[Number(id[2])]):id,d.date,lang))}));
  return {kind:t.kind,plan:t.plan,needs:t.needs,mustSee:t.mustSee,days,
    ...(region?{cities:region.data.bases.map((base,i)=>({id:t.plan.id+':'+i,name:base.en,chinese:base.zh})),
      choices:region.stops.map(s=>({id:s.key,city:t.plan.id+':'+s.base,name:s.name,chinese:s.chinese}))}:{})};
}

export async function readDay(t,i,lang){
  const day=daysOf(t)[i];
  if(!day)throw Error('Check the day number.');
  const view=(await timelines(t,i))(lang)[i];
  return {date:day.date,locked:protectedDate(t,day.date),area:view.day.area,areaChoices:helperAreas(t,i),
    stops:day.stops,choices:view.day.options.map(s=>({id:s.id,name:s.name,closed:s.closed})),
    timeline:view.items.map(r=>({id:r.id,start:hhmm(r.start),end:hhmm(r.end),title:r.title,kind:r.kind,
      detail:r.context,fixed:r.fixed,
      ...(r.outing?.startsWith('extra:rain:')?{access:r.stop.access,booking:r.stop.note}:{}),minutes:r.visitMinutes??r.end-r.start,stop:r.stop?.id,
      dishes:r.dishes?.map(d=>({name:d.name,chinese:d.chinese,ask:d.onRequest,usual:d.usual}))})),
    conflicts:view.conflicts.map(c=>c.message),rain:view.rainStop?.name??view.day.rain,
    walkingKm:Math.round(walkingKm(view)*10)/10,notices:readTrip(t,lang).days[i].notices};
}

const labels={
  Relaxed:'轻松',Balanced:'适中',Full:'紧凑',Value:'经济',Comfort:'舒适',Premium:'高端',
  Food:'美食',History:'历史',Nature:'自然','Modern city':'现代都市',
  halal:'清真',vegetarian:'素食',allergies:'食物过敏',noSpice:'不辣'
};
export function changes(before,after,lang){
  const zh=lang==='zh',tr=(en,cn)=>zh?cn:en;
  const route=t=>daysOf(t).map(d=>({...d,timing:t.times[d.date],area:t.areas[d.date]}));
  const a=route(before),b=route(after),result=[];
  const region=after.kind==='region'&&regionalGuide(after.plan.id);
  const city=id=>region?region.data.bases[Number(id.split(':')[1])][zh?'zh':'en']:cities[id][zh?'chinese':'name'];
  const name=id=>{
    const place=byId.get(id);
    if(place)return zh?toChinese(place.name):place.name;
    if(/^[a-z]{2}[0-3]$/.test(id))return regionalGuide(id.slice(0,2)).stops[Number(id[2])][zh?'chinese':'name'];
    return tr('Local visit','当地活动');
  };
  const value=v=>Array.isArray(v)?v.map(value).join(' / ')||tr('None','无'):typeof v==='boolean'?
    (v?tr('Yes','是'):tr('No','否')):zh?labels[v]??v:v;
  function field(label,old,next){
    if(!same(old,next))result.push(label+' · '+value(old)+' → '+value(next));
  }
  field(tr('Days','天数'),a.length,b.length);
  field(tr('Start','出发日期'),before.plan.start,after.plan.start);
  const pace=t=>region?t.dayPace??(t.plan.relaxed?'Relaxed':'Balanced'):t.plan.pace;
  field(tr('Pace','节奏'),pace(before),pace(after));
  field(tr('Budget','预算'),before.plan.budget,after.plan.budget);
  if(!region)field(tr('Leave out','不再安排'),before.plan.excluded.map(name),after.plan.excluded.map(name));
  for(const [key,en,cn] of [['interests','Interests','兴趣'],['children','Children','儿童'],['foodNeeds','Food','饮食需求'],
    ['lessWalking','Less walking','少走路'],['rain','Rain plan','雨天方案']])field(tr(en,cn),before.needs[key],after.needs[key]);
  const describe=d=>d?[city(d.city),...d.stops.map(name)].join(' · '):tr('No day','无');
  for(let i=0;i<Math.max(a.length,b.length);i++){
    const x=a[i],y=b[i],day=tr('Day '+(i+1),'第 '+(i+1)+' 天');
    field(day,describe(x),describe(y));
    if(!y)continue;
    if(x?.area!==y.area)field(day+tr(' hotel area','住宿区域'),x?.area??tr('Suggested','推荐'),y.area??tr('Suggested','推荐'));
    if(!same(x?.timing,y.timing)){
      const diff=[];
      for(const id of new Set([...Object.keys(x?.timing??{}),...Object.keys(y.timing??{})])){
        const t=y.timing?.[id];
        if(same(x?.timing?.[id],t))continue;
        if(id.startsWith('extra:rain:')&&t){
          const venue=dayModel(sourceFor(after),i,lang,{}).indoor.find(s=>s.id===id.slice(11));
          if(venue){diff.push(venue.name);continue}
        }
        const lane=/^extra:.*:((?:lane|walk|food)-([a-z]+)(?:-\d+)?)$/.exec(id);
        const outing=lane&&localStops(lane[2],lang).find(s=>s.id===lane[1]);
        const target=id.startsWith('visit:')?name(id.slice(6)):outing?.name??tr('Schedule','日程');
        diff.push([target,t?.at!==undefined&&hhmm(t.at),t?.minutes&&t.minutes+tr(' min',' 分钟'),
          !t&&tr('Reset','重置'),t?.omitted&&tr('Omitted','略过')].filter(Boolean).join(' '));
      }
      result.push(day+' · '+diff.join(' / '));
    }
  }
  if(!result.length)throw new TripConflict(tr('That is already in your trip. What else would you like to change?','行程已经这样安排了。还想调整哪里？'));
  return result;
}
