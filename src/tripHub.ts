import type {SavedTrip, TripsStore} from './tripsStore';
import type {RegionRecord,RegionPlans} from './regionStore';
import {regionalDays,regionalGuide,baseName,routeBases,visitName,type RegionalPreferences} from './regionPlan';
import {projectRegion} from './regionProjection';
import {cities} from './catalog';
import {tripRoute} from './planner';
import {read} from './storage';
import {automaticSuffix,citySuffix} from './tripNames';

export const focusKey='trip-focus-v1';
export type Selection={key:string;date:string};
export type TripSource={kind:'city';item:SavedTrip}|{kind:'region';item:RegionRecord};
export type HubTrip=TripSource&{key:string;start:string;end:string;updated:number;phase:'now'|'next'|'previous'};

export function loadFocus():Selection|undefined{
  try{
    const v=JSON.parse(read(focusKey)??'null');
    if(typeof v?.key==='string'&&v.key.length<=110&&typeof v.date==='string'&&/^\d{4}-\d\d-\d\d$/.test(v.date))return v;
  }catch{/* Device storage may be blocked. */}
}

// Respect an intentional choice, including viewing an older trip. On another
// China calendar day a live trip takes precedence over a stale selection.
export function tripHub(store:TripsStore,regions:RegionPlans,date:string,selection?:Selection){
  const list:HubTrip[]=[];
  function add(item:TripSource,start:string,end:string,updated:number){
    const key=item.kind==='city'?'city/'+item.item.id:'region/'+item.item.plan.id;
    list.push({...item,key,start,end,updated,phase:date<start?'next':date>end?'previous':'now'});
  }
  for(const item of store.items){
    const end=item.trip.days.at(-1)?.date;
    if(end)add({kind:'city',item},item.trip.preferences.start,end,Date.parse(item.updatedAt)||0);
  }
  for(const item of Object.values(regions))if(item){
    const end=regionalDays(item.plan).at(-1)?.date;
    if(end)add({kind:'region',item},item.plan.start,end,item.updated);
  }
  const rank={now:0,next:1,previous:2};
  const legacy='city/'+store.activeId;
  list.sort((a,b)=>rank[a.phase]-rank[b.phase]||
    (a.phase==='next'?a.start.localeCompare(b.start):a.phase==='previous'?b.end.localeCompare(a.end):0)||
    Number(b.key===legacy)-Number(a.key===legacy)||b.updated-a.updated||a.key.localeCompare(b.key));
  const chosen=list.find(row=>row.key===selection?.key);
  const first=list[0];
  const focused=chosen&&(selection?.date===date||chosen.phase==='now'||chosen.phase==='next'&&first?.phase!=='now')?chosen:first;
  return {list,focused};
}

function suffixFor(row:TripSource){
  if(row.kind==='city')return citySuffix(row.item);
  const region=regionalGuide(row.item.plan.id).region;
  return automaticSuffix(row.item,region.name,region.chinese);
}

// A single-city title can contain both spellings in an older library. Only
// shorten that exact label for display. Explicit edits and stored names survive.
function displayTitle(row:TripSource,zh:boolean){
  const {name,customName}=row.item;
  if(zh&&row.kind==='city'&&!customName){
    const {cities:stops}=row.item.trip.preferences;
    if(stops.length===1){
      const city=cities[stops[0]!];
      if(name===city.name+' · '+city.chinese)return city.chinese;
    }
  }
  return name;
}

export function personalTitle(row:TripSource,zh=false){
  if(row.item.name&&suffixFor(row)===undefined)return displayTitle(row,zh);
}

export function hubTitle(row:TripSource,zh:boolean,translate:(v:string)=>string){
  const suffix=suffixFor(row);
  if(suffix===undefined)return displayTitle(row,zh)!;
  if(row.kind==='region'){
    const region=regionalGuide(row.item.plan.id).region;
    return (zh?region.chinese:region.name)+suffix;
  }
  return tripRoute(row.item.trip.preferences).map(id=>zh?translate(cities[id].name):cities[id].name).join(' → ')+suffix;
}

export function regionalFeature(plan:RegionalPreferences,lang:'en'|'zh',date:string){
  const guide=regionalGuide(plan.id),days=regionalDays(plan);
  const index=days.findIndex(day=>day.date===date);
  const end=days.at(-1)!.date;
  const active=days[index];
  const photoIndex=active?.picks[0]??(active&&plan.order.find(i=>guide.stops[i]!.base===active.end))??plan.order[0]!;
  const bases=routeBases(days).map(i=>baseName(guide.data.bases[i]!,lang));
  const stops=plan.order.map((i,n)=>{
    const stop=guide.stops[i]!,p=projectRegion(stop.location);
    return {id:'regional-'+plan.id+'-'+i, name:lang==='zh'?stop.mapLabelZh:stop.location.label,
      point:[p.x,p.y] as [number,number], rank:n+1, index:i, title:visitName(stop,lang)};
  });
  return {id:plan.id,days:days.length,start:plan.start,end,active:index,photoIndex,stops,bases,
    title:lang==='zh'?guide.region.chinese:guide.region.name,
    subtitle:active?baseName(guide.data.bases[active.end]!,lang):bases.join(' → ')};
}

// Only count a stop on the trip in hand. A matching place on a different trip
// must not prevent the traveller from adding it to this one.
export function plannedVisit(row: TripSource | undefined, placeId: string) {
  if (!row) return;
  if (row.kind === 'city') return row.item.trip.days.find(day => day.stops.includes(placeId))?.date;
  const {plan} = row.item;
  const {stops} = regionalGuide(plan.id);
  return regionalDays(plan).find(day => day.picks.some(i => stops[i]?.partner?.id === placeId))?.date;
}
