import {diningGuide} from './diningGuide';
import {cities,cityIds,places,type CityId,type Place} from './catalog';
import {cityFactors,rates,rideBand,visitBand,type Band} from './estimate';
import {toChinese,type Language} from './language';
import {preferredHotel,staysAt} from './overnights';
import {openOn,type Trip} from './planner';
import {corridorHours,flightOnly} from './rail';
import {indoorChoice} from './rainPlans';
import {accessFor,possibleClosure} from './regionAccess';
import {arrival,rideNote,routeHubs} from './regionArrival';
import {regionEstimate} from './regionBudget';
import {areaName,baseName,regionalDays,regionalGuide,regionalIds,regionalStays,timeHint,transferMode,type RegionalPreferences} from './regionPlan';
import {addressKey,type LocalAddresses} from './regionStore';
import {readTiming,type DayTimes} from './dayTiming';
import {guideCity,type Guides,type Point,type SightGuide} from './sightGuides';
import {shortDays,suitableStop,type TravelAnswers} from './travelPreferences';
import {destination,regionalKey} from './visit';
import {guideHours} from './visitFit';

export type CitySource={trip:Trip;catalog:Place[]};
export type RegionSource={plan:RegionalPreferences;times?:DayTimes;addresses?:LocalAddresses};
export type DaySource=CitySource|RegionSource;
export type Mode='taxi'|'walk'|'metro'|'bus'|'train'|'flight'|'ferry';
export type Stop={
  id:string;name:string;en:string;zh:string;area:string;pin:string;point?:Point;
  minutes:number;place?:Place;guide?:SightGuide;regionKey?:string;mode?:Mode;
  access?:string;note?:string;closed:boolean;open?:number;close?:number;entry?:number;
  cost?:Band;suggested?:boolean;revisit?:boolean;late?:boolean;url?:string;
};
export type Leg={mode:Mode;from:string;fromCity?:CityId;to:string;minutes:number;leaving?:string;arriving?:string;note?:string;cost?:Band};
export type DayModel={
  kind:'full'|'arrival'|'departure'|'travel'|'free';date:string;index:number;count:number;
  base:string;area:string;areaPin:string;hotel?:string;point?:Point;endPoint?:Point;city?:CityId;currency:string;food?:string;
  stops:Stop[];options:Stop[];leg?:Leg;answers:TravelAnswers;pace:Trip['preferences']['pace'];
  slow:boolean;timing:ReturnType<typeof readTiming>;rain?:string;evening?:string;
  costs?:{local:Band;meals:Band};arrival?:boolean;departure?:boolean;start?:string;airport?:string;
};
export function cityForDay(source:DaySource,index:number){
  return 'trip' in source?source.trip.days[index]?.city:guideCity(source.plan.id);
}
export const scale=([lo,hi]:Band,k:number):Band=>[Math.round(lo*k),Math.round(hi*k)];
export function distance(a:Point,b:Point){
  const r=Math.PI/180;
  const x=Math.sin((b[1]-a[1])*r/2)**2+Math.cos(a[1]*r)*Math.cos(b[1]*r)*Math.sin((b[0]-a[0])*r/2)**2;
  return 12742*Math.asin(Math.sqrt(Math.min(x,1)));
}
const coords=(p:{lon:number;lat:number}):Point=>[p.lon,p.lat];
function baseFor(city:CityId){
  for(const id of regionalIds){
    const b=regionalGuide(id).data.bases.find(base=>base.zh===cities[city].chinese);
    if(b)return coords(b);
  }
}
const tr=(s:string,lang:Language)=>lang==='zh'?toChinese(s):s;
function limits(p:Place,date:string){
  // This is a range of last-entry times, not a twenty-minute opening.
  if(p.id==='ls-potala'&&p.hours?.startsWith('Last entry'))return {entry:920};
  const range=guideHours(p,date);
  if(range)return {open:range.open,close:range.close,entry:range.entry};
  // Conservative shared season window. Ticket cutoffs are not closing times.
  if(p.id==='bell'||p.id==='drum')return {open:510,close:1080};
  if(p.id==='army')return {open:510,entry:990};
  if(p.id==='drum-tower')return {open:570};
  if(p.id==='old-summer-palace')return {open:420};
  if(p.id==='panda-base')return {open:480,entry:990};
  if(p.id==='yj-market')return {close:540};
  if(p.id==='sy-wuzhizhou')return {open:480,close:1050};
  return {};
}
function sight(place:Place,date:string,lang:Language,guides:Guides):Stop{
  const {id,name,address,minutes,zone}=place;
  const guide=guides[id],key=regionalKey(id);
  const location=key?regionalGuide(key.slice(0,2) as RegionalPreferences['id']).stops[Number(key[2])]!.location:undefined;
  const point=guide?.wgs84??(location&&coords(location));
  return {id,place,guide,en:name,zh:toChinese(name),name:tr(name,lang),area:tr(zone,lang),minutes,point,
    mode:id==='ice-snow-world'?'metro':undefined,pin:destination(id,address),cost:visitBand(place),closed:!openOn(place,date)||!!key&&possibleClosure(key,date),
    note:tr(place.note,lang),url:place.url,...limits(place,date)};
}

// A short single sight gets a second, explicitly suggested stop. Reserve every
// original choice first. Never put a removed stop back or overwrite a free note.
function cityStops({trip,catalog}:CitySource,index:number,lang:Language,guides:Guides){
  const used=new Set(trip.days.flatMap(d=>d.stops));
  const pref=trip.preferences,day=trip.days[index]!;
  const local=catalog.filter(p=>p.city===day.city&&!pref.excluded?.includes(p.id)&&suitableStop(p,pref));
  const planned=(ids:string[],date:string)=>ids.flatMap(id=>{
    const place=catalog.find(p=>p.id===id);
    return place?[sight(place,date,lang,guides)]:[];
  });
  const stops=planned(day.stops,day.date);
  const returns=new Map<string,number>();
  for(const d of trip.days.slice(0,index+1)){
    if(d.city!==day.city||d.kind!=='explore'||d.rail||d.editedStops||d.custom?.length||
      d.stops.length>=2||pref.days===1&&(pref.arrivalTime||pref.departureTime))continue;
    const existing=d===day?stops:planned(d.stops,d.date);
    if(existing[0]&&existing[0].minutes>=330)continue;
    const options=local.filter(p=>!used.has(p.id)&&p.minutes<=(shortDays(pref)?120:240)&&openOn(p,d.date))
      .map(p=>sight(p,d.date,lang,guides)).filter(s=>!s.closed);
    while(existing.length<2&&options.length){
      const first=existing[0];
      const score=(s:Stop)=>s.minutes+(s.area===first?.area?-120:0)+(s.close?45:0)+(s.place?.reservation?60:0);
      const next=options.sort((a,b)=>score(a)-score(b)).shift()!;
      used.add(next.id);
      existing.push({...next,suggested:true});
    }
    // On a long stay, a second walk can have a different subject. Only use
    // public routes with an authored alternative, never a second paid ticket.
    while(existing.length<2){
      const available=local.filter(p=>p.free&&openOn(p,d.date)&&!existing.some(s=>s.id===p.id)&&
        (guides[p.id]?.again?.length??0)>(returns.get(p.id)??0));
      const count=(p:Place)=>returns.get(p.id)??0;
      const p=available.sort((a,b)=>count(a)-count(b)||
        Number(b.zone===existing[0]?.place?.zone)-Number(a.zone===existing[0]?.place?.zone))[0];
      if(!p)break;
      const s=sight(p,d.date,lang,guides),guide=s.guide!;
      const variant=guide.again![count(p)]!,photo=guide.steps[variant.focus]!.name;
      returns.set(p.id,count(p)+1);
      existing.push({...s,guide:{...guide,why:variant.why,avoid:variant.avoid,photo},minutes:65,
        name:s.name+' · '+photo[lang==='zh'?1:0],suggested:true,revisit:true});
    }
  }
  // Give a timed interior priority over an unrestricted walk on a busy day.
  if(stops.length>1&&!day.editedStops){
    const latest=(s:Stop)=>Math.min(s.entry??1440,(s.close??1800)-s.minutes);
    const urgent=stops.some((s,i)=>i>0&&!s.suggested&&latest(s)<1000&&
      (stops.length>2||!stops[i-1]?.close&&!stops[i-1]?.entry));
    if(urgent)stops.sort((a,b)=>latest(a)-latest(b));
  }
  return {stops,options:local.filter(p=>!used.has(p.id)).map(p=>sight(p,day.date,lang,guides))};
}
function cityModel(source:CitySource,index:number,lang:Language,guides:Guides):DayModel{
  const {trip,catalog}=source,p=trip.preferences,day=trip.days[index]!;
  const {date,city,rail}=day,base=cities[city],z=lang==='zh';
  const {stops,options}=cityStops(source,index,lang,guides);
  const dining=diningGuide[city];
  if(day.kind==='explore'&&!day.editedStops&&!day.custom?.length&&!(p.days===1&&(p.arrivalTime||p.departureTime))&&
      stops.length===1&&stops[0]!.minutes<330&&!dining.name.includes('Restaurant')){
    const en=dining.name,zh=dining.zh;
    stops.push({name:z?zh:en,en,zh,area:z?dining.district:dining.area,minutes:55,closed:false,
      pin:dining.address,id:'food-'+city,suggested:true,note:(z?'在这里找找':'Look for ')+(z?dining.chinese:dining.dish+' · '+dining.chinese)});
  }
  const arrive=day.kind==='arrival'||index===0&&!!p.arrivalTime;
  const depart=day.kind==='departure'||index===trip.days.length-1&&!!p.departureTime;
  const tier=rates[p.budget],factor=cityFactors(city);
  const kind=rail?'travel':depart?'departure':arrive?'arrival':'full';
  let leg:Leg|undefined;
  if(rail){
    const hours=corridorHours(rail.from,rail.to);
    const air=flightOnly(rail)||!!rail.compareFlights&&!hours;
    const mode=air?'flight':rail.ferry?'ferry':'train';
    leg={mode,fromCity:rail.from,from:tr(cities[rail.from].name,lang),to:tr(base.name,lang),
      minutes:air?240:rail.ferry?120:Math.round((hours??8)*60),cost:rideBand(rail),
      leaving:mode==='train'?rail.leaving:undefined,arriving:mode==='train'?rail.arriving:undefined,
      note:tr(rail.estimate,lang)};
  }
  const indoor=catalog.find(p=>p.city===city&&!stops.some(s=>s.id===p.id)&&openOn(p,date)&&
    !trip.preferences.excluded?.includes(p.id)&&suitableStop(p,trip.preferences)&&/museum|gallery|aquarium/i.test(p.name));
  const district=preferredHotel(city,p.hotel??p.budget,day.stops).area;
  return {date,kind,index,count:trip.days.length,base:z?base.chinese:base.name,point:baseFor(city),
    area:tr(district,lang),areaPin:base.chinese+' '+toChinese(district),airport:tr(base.airport,lang),hotel:staysAt(trip,index),city,currency:'CNY',
    stops,options,leg,answers:p,pace:p.pace,slow:shortDays(p)||!!p.childAges?.length,
    timing:readTiming(day.timing),arrival:arrive,departure:depart,
    start:day.agent?.startTime??p.startTime??(day.agent?String(day.agent.hour).padStart(2,'0')+':00':undefined),
    costs:{local:scale(tier.local,factor.ride),meals:scale(tier.meals,factor.meal)},
    rain:indoor?tr(indoor.name,lang)+' · '+indoor.address:undefined};
}
function regionalModel({plan,times,addresses}:RegionSource,index:number,lang:Language,guides:Guides):DayModel{
  const days=regionalDays(plan),d=days[index]!,{date}=d,z=lang==='zh';
  const {data,stops:all,region}=regionalGuide(plan.id);
  const start=data.bases[d.base]!,end=data.bases[d.end]!,base=baseName(end,lang);
  const city=cityIds.find(id=>cities[id].chinese===end.zh);
  const area=areaName(end,lang);
  const stay=regionalStays(days).find(s=>s.checkIn<=date&&date<s.checkOut);
  const option=(i:number):Stop=>{
    const s=all[i]!,p=s.partner??(s.key==='sn3'?placesBySmallPagoda:undefined);
    const record=p?sight(p,date,lang,guides):undefined;
    const guide=record?.guide??guides[s.key],access=accessFor(s.key,date,lang);
    const mode=s.mode==='k'?'train':s.mode==='s'?'bus':s.mode==='b'?'ferry':s.mode==='r'?'taxi':undefined;
    return {...record,id:s.key,regionKey:s.key,en:s.name,zh:s.chinese,name:z?s.chinese:s.name,guide,area:record?.area??area,
      minutes:p?.minutes??guide?.steps.reduce((n,v)=>n+v.minutes,0)??(s.type==='m'?360:s.type==='w'?100:180),
      point:coords(s.location),pin:s.pin,late:timeHint(s,0)==='Late afternoon',closed:!!record?.closed||possibleClosure(s.key,date),mode,
      access:access?.detail,note:s[lang],url:access?.url??p?.url??s.location.url};
  };
  const costs=regionEstimate(plan,days),currency=costs.currency;
  const budget=(name:string)=>costs.breakdown.find(v=>v.name===name)?.band??[0,0] as const;
  const fraction=1/(days.length*plan.people);
  const mode=transferMode(plan.id,d.base,d.end),hubs=routeHubs(plan,d);
  const travel:Mode=mode==='flight'?'flight':mode==='road'?'bus':'train';
  const leg:Leg|undefined=d.kind!=='transfer'?undefined:{mode:travel,from:baseName(start,lang),fromCity:cityIds.find(id=>cities[id].chinese===start.zh),to:base,
    minutes:Math.max(60,Math.ceil((distance(coords(start),coords(end))/(travel==='flight'?550:travel==='bus'?45:120)*60+45)/5)*5),
    leaving:travel==='train'?hubs[0]:undefined,arriving:travel==='train'?hubs[1]:undefined,
    note:rideNote(plan,lang,d),cost:scale(budget('Between bases'),1/(days.filter(dd=>dd.kind==='transfer').length*plan.people))};
  const rain=indoorChoice(plan.id,d.end,date,lang);
  const stops=d.picks.map(option),timing=readTiming(times?.[date]);
  const firstInBase=days.findIndex(day=>day.end===d.end)===index;
  // A light regional visit leaves time to explore the named overnight area.
  // Use a different nearby catalog walk when one exists. Keep the base order,
  // hotel nights and shared route unchanged by these optional local stops.
  const anchor=stops[0];
  if(anchor&&stops.length===1&&anchor.minutes<330&&!timing.local?.omitted){
    const ordinal=days.slice(0,index).filter(x=>x.end===d.end&&x.kind==='visit').length;
    const candidates=places.filter(p=>p.city===city&&p.free&&p.minutes<=125&&!p.reservation&&
      !all.some(s=>s.partner?.id===p.id)&&openOn(p,date)).map(p=>sight(p,date,lang,guides))
      .filter(p=>!p.closed&&!p.close);
    let extra=candidates[ordinal];
    if(!extra&&ordinal>0&&rain&&!rain.closed&&rain.order===undefined){
      extra={id:'indoor-'+plan.id+d.base,name:rain.title,en:indoorChoice(plan.id,d.end,date,'en')!.title,zh:rain.pin,
        area,minutes:75,pin:rain.pin,closed:false,note:rain.note,url:rain.url};
    }
    const local:Stop=extra??{id:'area-'+plan.id+d.end,name:area,en:end.area,zh:end.areaZh,
      area:base,minutes:50,pin:end.zh+' '+end.areaZh,point:coords(end),closed:false,
      note:firstInBase?arrival(plan.id,d.end,lang).walk:undefined};
    const suggested={...local,suggested:true};
    if(timing.local?.first??anchor.late)stops.unshift(suggested);
    else stops.push(suggested);
  }
  return {date,kind:({visit:'full',arrive:'arrival',transfer:'travel',leave:'departure',free:'free'} as const)[d.kind],
    index,count:days.length,base,area,areaPin:end.zh+' '+end.areaZh,point:coords(start),endPoint:coords(end),
    airport:arrival(plan.id,d.end,lang).ride,hotel:stay?addresses?.[addressKey(stay)]:undefined,city,currency,
    food:tr(region.signatureFood,lang),stops,options:all.flatMap((_,i)=>plan.order.includes(i)?[]:[option(i)]),
    leg,answers:{},pace:plan.relaxed?'Relaxed':'Balanced',slow:plan.relaxed,timing,start:anchor?.place?.id==='yj-market'?'06:30':undefined,
    arrival:d.kind==='arrive',departure:d.kind==='leave',evening:firstInBase&&d.kind!=='visit'?arrival(plan.id,d.end,lang).walk:undefined,
    costs:costs.requiresQuote?undefined:{local:scale(budget('Local rides & day trips'),fraction),meals:scale(budget('Food'),fraction)},
    rain:rain&&!rain.closed&&!d.picks.includes(3)&&!stops.some(s=>s.pin===rain.pin)?rain.title+' · '+rain.pin:undefined};
}
const placesBySmallPagoda=places.find(p=>p.id==='small-pagoda');
export function dayModel(source:DaySource,index:number,lang:Language,guides:Guides){
  return 'trip' in source?cityModel(source,index,lang,guides):regionalModel(source,index,lang,guides);
}
