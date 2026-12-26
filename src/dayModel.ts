import type {ConnectionPoint} from './outingTransport';
import {needsOwnDay,sideTrip,travelLabel} from './outingPlan';
import type {Activity} from './dayActivities';
import {coveredPlace,eveningOnly,indoors,localStops,nearby} from './dayLocal';
import {distance,points,ride,taxiCost,type Location} from './dayTravel';
export {distance} from './dayTravel';
import {cities,cityIds,places,type CityId,type Place} from './catalog';
import {cityFactors,rates,rideBand,visitBand,type Band} from './estimate';
import {toChinese,type Language} from './language';
import {hotelFor,staysAt,hotelStays} from './overnights';
import {isNightSight,rank} from './signatures';
import {openOn,type Trip} from './planner';
import {corridorHours,flightOnly,isShortRail,train} from './rail';
import {indoorChoice} from './rainPlans';
import {fullyClosed,noticesFor} from './notices';
import {accessFor,possibleClosure,regionalClosure} from './regionAccess';
import {arrival,rideNote,routeHubs} from './regionArrival';
import {regionEstimate} from './regionBudget';
import {areaName,baseName,regionalDays,regionalGuide,regionalStays,timeHint,transferMode,type RegionalPreferences} from './regionPlan';
import {addressKey,type LocalAddresses} from './regionStore';
import {readTiming,type DayTimes} from './dayTiming';
import {guideCity,type Guides,type Point,type SightGuide} from './sightGuides';
import {shortDays,suitableStop,type TravelAnswers} from './travelPreferences';
import {destination,regionalKey} from './visit';
import {guideHours} from './visitFit';

// Public outputs keep a computed terminal connection without a free-text address.
export type CitySource={connections?:{arrival:ConnectionPoint;departure:ConnectionPoint};trip:Trip;catalog:Place[];valuePlan?:boolean;areas?:Record<string,string>};
export type RegionSource={helper?:import('./savedSchedule').SavedSchedule;plan:RegionalPreferences;times?:DayTimes;addresses?:LocalAddresses;answers?:TravelAnswers;areas?:Record<string,string>;dayPace?:'Relaxed'|'Balanced'};
export type DaySource=CitySource|RegionSource;
export type Mode='taxi'|'walk'|'metro'|'bus'|'train'|'flight'|'ferry'|'check';
export type Stop={
  id:string;name:string;en:string;zh:string;area:string;pin:string;point?:Point;meeting?:Location['meeting'];
  minutes:number;place?:Place;guide?:SightGuide;regionKey?:string;mode?:Mode;
  access?:string;note?:string;activity?:Activity;closed:boolean;open?:number;close?:number;entry?:number;
  cost?:Band;suggested?:boolean;reserve?:boolean;night?:string;indoor?:boolean;show?:boolean;late?:boolean;url?:string;
};
export type Leg={shortHop?:boolean;sameDayReturn?:boolean;mode:Mode;from:string;fromCity?:CityId;to:string;minutes:number;leaving?:string;arriving?:string;note?:string;cost?:Band};
export type DayModel={
  printing?:boolean;exampleJourney?:boolean;
  kind:'full'|'arrival'|'departure'|'travel'|'free';date:string;index:number;count:number;
  base:string;area:string;areaPin:string;hotel?:string;point?:Point;endPoint?:Point;city?:CityId;currency:string;food?:string;
  stops:Stop[];options:Stop[];leg?:Leg;answers:TravelAnswers;pace:Trip['preferences']['pace'];
  slow:boolean;direct?:boolean;preferMetro?:boolean;timing:ReturnType<typeof readTiming>;rain?:string;evening?:string;
  firstVisit?:boolean;change?:Location;nightSight?:Stop;lintong?:Stop;
  auto?:boolean;keepMorning?:number;walks?:Stop[];indoor?:Stop[];all?:Stop[];
  costs?:{local:Band;meals:Band};arrival?:boolean;departure?:boolean;start?:string;airport?:string;
};
export function cityForDay(source:DaySource,index:number){
  if ('trip' in source) return source.trip.days[index]?.city;
  // One regional itinerary can cover several catalogue cities, e.g. Suzhou and Nanjing.
  const {plan}=source;
  const {stops}=regionalGuide(plan.id);
  const day=regionalDays(plan)[index];
  return day?.picks.map(pick=>stops[pick]?.partner?.city).find(Boolean)??guideCity(plan.id);
}
export const scale=([lo,hi]:Band,k:number):Band=>[Math.round(lo*k),Math.round(hi*k)];
export function rideBudget(day:DayModel,trip:ReturnType<typeof ride>,length=trip.minutes):Band|undefined{
  if(trip.km===undefined)return;
  if(trip.mode==='walk')return [0,0];
  if(trip.mode==='taxi'){
    if(day.currency==='CNY')return taxiCost(trip.km);
    // Regional plans budgeted in HKD, MOP or TWD have no exchange rate.
    // Apportion their existing local allowance by road distance (75 min at 20 km/h).
    return day.costs&&scale(day.costs.local,Math.max(.2,trip.km*1.35/25));
  }
  // Access and waiting add time to the day, not to the fare allowance.
  const budgetMinutes=length===trip.minutes?trip.budgetMinutes??length:length;
  return day.costs&&scale(day.costs.local,Math.max(.2,budgetMinutes/75));
}
const coords=(p:{lon:number;lat:number}):Point=>[p.lon,p.lat];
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
  const regional=key?regionalGuide(key.slice(0,2) as RegionalPreferences['id']).stops[Number(key[2])]:undefined;
  const point=regional?.pointPending?undefined:guide?.wgs84??points[place.city].sights[id]??(regional&&coords(regional.location));
  const pin=destination(id,address);
  // The visit includes both shuttles. Road journeys begin and end at the centre.
  const meeting=id==='mogao'?{name:lang==='zh'?'莫高窟数字展示中心':'Mogao Digital Exhibition Center'}:undefined;
  return {id,place,guide,en:name,zh:toChinese(name),name:tr(name,lang),area:tr(zone,lang),minutes,point,meeting,
    mode:id==='ice-snow-world'?'metro':id==='gulangyu'||id==='sy-wuzhizhou'?'ferry':undefined,pin,cost:visitBand(place),closed:!openOn(place,date)||!!key&&possibleClosure(key,date),
    note:tr(place.note,lang),url:place.url,...limits(place,date)};
}

export function stayDistrict(trip:Trip,index:number,areas?:Record<string,string>){
  const day=trip.days[index]!;
  // Use local distances for an outing, never the coordinates of the
  // hotel in the other city. The journeys start and finish at its station.
  if(day.rail?.sameDayReturn)return cities[day.city].hotels[0]!.area;
  const area=areas?.[day.date];
  if(area)return area;
  const stay=hotelStays(trip).find(v=>v.first<=index&&v.last>=index)!;
  return hotelFor(trip,stay).area;
}
// Reserve every original stop across the trip before suggesting anything.
// Keep the selected order for edited days and saved plans.
function cityStops({trip,catalog,areas,valuePlan}:CitySource,index:number,lang:Language,guides:Guides,used:Set<string>){
  const pref=trip.preferences,day=trip.days[index]!,city=day.city;
  const local=catalog.filter(p=>!needsOwnDay(p)&&p.city===city&&!pref.excluded?.includes(p.id)&&suitableStop(p,pref)&&
    !(pref.cities.includes('dali')&&['erhai','dali-old-town'].includes(p.id)));
  const stops=day.stops.flatMap(id=>{
    const p=catalog.find(place=>place.id===id);
    return p?[sight(p,day.date,lang,guides)]:[];
  });
  const district=stayDistrict(trip,index,areas);
  const point=points[city].hotels[district];
  if(stops.some(s=>needsOwnDay(s.place))||sideTrip(trip.days,index)){
    const plannedStart=day.agent?.startTime??pref.startTime??
      (day.agent&&day.agent.hour!==9?String(day.agent.hour).padStart(2,'0')+':00':undefined);
    const away=sideTrip(trip.days,index);
    const localDay=!away||away.stage==='back';
    return {stops,options:[],walks:localDay?localStops(city,lang):[],indoor:[],point:localDay?point:undefined,district,auto:false,all:stops,
      nightSight:undefined,plannedStart};
  }
  const walks=localStops(city,lang);
  // Save the last described walk for a short, otherwise solitary visit.
  // It can still be chosen by hand in an earlier gap.
  const remainingWalks=walks.filter(s=>s.note&&!used.has(s.id));
  const needsWalk=trip.firstVisit&&remainingWalks.length===1&&trip.days.slice(index+1).some(d=>
    d.city===city&&d.kind==='explore'&&d.stops.length===1&&(catalog.find(p=>p.id===d.stops[0])?.minutes??0)<330);
  if(needsWalk)remainingWalks[0]!.reserve=true;
  // A lower budget affects optional detours only. Keep explicit outings and every saved sight.
  const all=local.filter(p=>!fullyClosed(p.id,day.date)&&(!valuePlan||p.free||day.stops.includes(p.id)||
    Object.keys(day.timing??{}).some(k=>k.endsWith(':'+p.id)))).map(p=>sight(p,day.date,lang,guides));
  const options=all.filter(s=>!used.has(s.id));
  // A time edit to a paired stop must keep that stop in the itinerary.
  // A helper duration can shorten an automatic companion before dusk.
  // Rebuild the same pairing so its saved time still has a visit to apply to.
  const keepsRoute=(key:string)=>key.startsWith('extra:')||
    key.startsWith('visit:')&&!!day.timing?.[key]?.minutes&&!day.stops.includes(key.slice(6))||
    /^(move|visit):(army|huaqing|sc3|js3|food-chengdu|bj3|hk3|shenzhen-museum|m-plus|hs-museum|small-pagoda|dunhuang-museum|chengdu-museum|ls-museum)$/.test(key);
  const auto=trip.fillGaps===true&&!day.editedStops&&!day.custom?.length&&Object.keys(day.timing??{}).every(keepsRoute)&&!day.agent?.note;
  const profile={slow:shortDays(pref)||!!pref.childAges?.length,answers:pref};
  let nightSight=trip.firstVisit&&day.kind!=='departure'?stops.find(s=>isNightSight(s.id)):undefined;
  // The railway plan keeps a long journey clear of appointments. If this
  // is the only evening, use an unbooked waterfront instead of a side street.
  if(!nightSight&&auto&&trip.firstVisit&&day.rail?.long&&day.kind!=='departure'&&
    (corridorHours(day.rail.from,day.rail.to)??Infinity)<=8){
    nightSight=options.find(s=>isNightSight(s.id)&&rank(city,s.id)===0&&!s.closed&&!s.place?.reservation&&
      ride({name:district,point},s,profile).minutes<=25);
    if(nightSight){nightSight={...nightSight,suggested:true};stops.push(nightSight)}
  }
  if(nightSight?.id==='gy-jiaxiu'&&!fullyClosed(nightSight.id,day.date)){
    // The evening stop is on the public bridge, outside the pavilion.
    nightSight.open=nightSight.close=nightSight.entry=undefined;
    nightSight.closed=false;
    nightSight.place={...nightSight.place!,hours:undefined,closure:undefined};
    nightSight.name=lang==='zh'?'甲秀楼桥边夜景':'Jiaxiu Pavilion from the bridge';
    nightSight.night=lang==='zh'?'在桥边看亮灯的甲秀楼外观，楼内参观须另查白天开放时间。':
      'See the lit pavilion from the bridge. Check daytime hours separately for entry.';
  }
  const anchor=stops.find(s=>s!==nightSight&&!s.closed);
  const at=day.agent?.startTime??pref.startTime??(day.agent?String(day.agent.hour).padStart(2,'0')+':00':undefined);
  const full=day.kind==='explore'&&!day.rail&&!(pref.days===1&&(pref.arrivalTime||pref.departureTime));
  // If the evening is beside the daytime sight, keep the two neighbours
  // together. Use a real, open sight earlier in the day if there is room.
  const adjacent=nightSight&&anchor&&anchor.minutes<180&&ride(anchor,nightSight,profile).mode==='walk';
  if(auto&&full&&anchor&&anchor.id!=='army'&&(stops.length===1||stops.length===2&&adjacent)&&anchor.minutes<330){
    const earliest=at?Number(at.slice(0,2))*60+Number(at.slice(3)):540;
    const described=walks.filter(s=>s.note&&!s.night&&!used.has(s.id));
    const moving=!!index&&trip.days[index-1]?.city===city&&stayDistrict(trip,index-1,areas)!==district;
    // Keep optional, timed visits in the day editor, never auto-book one.
    const extra=nearby(anchor,[...options,...described].filter(s=>!s.place?.outing),profile,35)
      .filter(({s,trip})=>trip.minutes<=30||s.id==='shenzhen-museum')
      .filter(({trip})=>!moving||trip.mode==='walk')
      .filter(({s})=>(s.note||s.guide)&&!eveningOnly(s)&&(!trip.firstVisit||!isNightSight(s.id)))
      .filter(({s,trip})=>s.minutes<=(shortDays(pref)?120:240)&&
        Math.max(s.open??0,earliest+ride({name:district,point},anchor,profile).minutes+anchor.minutes+trip.minutes+105)
          <=Math.min(s.entry??1440,(s.close??1320)-s.minutes))
      .sort((a,b)=>(trip.firstVisit?rank(city,a.s.id)-rank(city,b.s.id):0)||Number(!a.s.place)-Number(!b.s.place)||Number(!!a.s.place?.reservation)-Number(!!b.s.place?.reservation))[0]?.s;
    const nearHotel=nearby({name:district,point},described,profile)[0]?.s;
    const west=trip.firstVisit&&anchor.id==='yulong-river'?options.find(o=>o.id==='west-street'&&!o.closed):undefined;
    const choice=adjacent?(extra?.place&&extra.minutes+anchor.minutes<=330?extra:undefined):west??extra??nearHotel;
    if(choice){
      const suggested={...choice,suggested:true};
      if(adjacent||trip.firstVisit&&((anchor.open??0)>=840||anchor.id==='ice-snow-world'))stops.unshift(suggested);
      else stops.push(suggested);
    }
  }
  // The day-trip sequence has already been checked from the arrival terminal
  // back to the same terminal. A hotel-based sort can break that window.
  if(stops.length>1&&!day.editedStops&&!day.rail?.sameDayReturn){
    const latest=(s:Stop)=>Math.min(s.entry??1440,(s.close??1800)-s.minutes);
    const urgent=stops.some((s,i)=>i>0&&!s.suggested&&(!trip.firstVisit||(s.open??0)<840)&&latest(s)<1000&&
      (stops.length>2||!stops[i-1]?.close&&!stops[i-1]?.entry));
    if(urgent&&!adjacent)stops.sort((a,b)=>latest(a)-latest(b));
  }
  // Finish the old-city walk where dinner is served. Preserve a saved
  // or explicitly timed order, including its ride back to the quarter.
  if(auto&&trip.firstVisit&&!day.rail?.sameDayReturn&&stops.some(s=>s.id==='muslim-quarter'))
    stops.sort((a,b)=>Number(a.id==='muslim-quarter')-Number(b.id==='muslim-quarter'));
  // Stop for tea before Wuhou. The shrine and Jinli share an entrance
  // area, so a trip across town between those two would undo the walk.
  if(auto&&full&&adjacent&&anchor?.id==='wuhou'&&stops[0]?.id==='chengdu-museum'&&
    !profile.slow&&pref.pace!=='Relaxed'&&(!at||at<='09:00')){
    const alleys=walks.find(s=>s.id==='food-chengdu'&&!used.has(s.id));
    if(alleys)stops.splice(1,0,{...alleys,minutes:90,activity:'street',note:lang==='zh'?
      '从宽巷子走到窄巷子，看看院门的不同，再坐下喝一杯茶。':
      'Walk from the wide alley to the narrow one, compare the courtyard entrances and sit down for tea.'});
  }
  for(const stop of stops){
    if(trip.firstVisit&&['ice-snow-world','cs-xiejiaping','sy-bay'].includes(stop.id))stop.late=true;
    used.add(stop.id);
  }
  const available=options.filter(s=>!used.has(s.id));
  const covered=coveredPlace(city,district,lang);
  // A rainy-day fallback needs reliable indoor access during the phased reopening.
  const indoor=all.filter(s=>s.place&&indoors(s.place)&&!s.closed&&
    !(s.id==='qd-beer'&&noticesFor(s.id,day.date).length)).concat(walks.filter(s=>s.indoor||city==='guilin'&&s.show));
  if(covered)indoor.unshift(covered);
  // The regional catalogue has several indoor venues absent from the
  // shorter city menus. Keep the partner ID for same-day exclusions.
  const region=({beijing:'bj',xian:'sn',suzhou:'js',hangzhou:'zj',chengdu:'sc',guilin:'gx',xiamen:'fj',hongkong:'hk'} as const);
  if(Object.hasOwn(region,city)){
    const museum=regionalGuide(region[city as keyof typeof region]).stops[3]!;
    const id=city==='xian'?'small-pagoda':museum.key;
    const partner=all.find(s=>s.id===id);
    if(!possibleClosure(museum.key,day.date)&&!partner?.closed&&!pref.excluded?.includes(id)){
      const venue:Stop={id,name:lang==='zh'?museum.chinese:museum.name,en:museum.name,zh:museum.chinese,
        pin:museum.pin,area:district,minutes:90,indoor:true,closed:false,point:coords(museum.location),
        note:museum[lang],access:accessFor(id,day.date,lang)?.detail};
      indoor.push(venue);
      // Use regional museums with an access record on a suitable day.
      // Keep the timed admission visible and never assume a slot is held.
      const cottage=id==='sc3'&&anchor?.id==='dufu'&&stops.length===2&&stops[1]!.suggested;
      const garden=id==='js3'&&anchor?.id==='lingering'&&stops.length===2&&nightSight?.id==='shantang';
      if((cottage||garden)&&auto&&full&&!used.has(id)&&!profile.slow&&pref.pace!=='Relaxed'&&
        (!at||at<='09:30')&&ride(anchor,venue,profile).minutes<=25){
        stops.splice(1,0,{...venue,activity:'museum',area:cottage?anchor.area:venue.name,suggested:true,minutes:cottage?110:120,
          note:museum[lang],access:accessFor(id,day.date,lang)?.detail});
        used.add(id);
      }
    }
  }
  let plannedStart=at;
  // A timed museum only fits before the last admission and with the
  // full visit available. Check this before giving a street the slot.
  if(auto&&trip.firstVisit&&full&&anchor&&!profile.slow){
    const beforeDinner=stops.filter(s=>s!==nightSight);
    const start=at?Number(at.slice(0,2))*60+Number(at.slice(3)):pref.pace==='Full'?480:pref.pace==='Relaxed'?600:540;
    const museum=available.find(s=>!s.closed&&(
      (s.id==='ls-museum'&&anchor.id==='ls-potala')||
      (s.id==='chengdu-museum'&&anchor.id==='panda-base'&&!trip.days.some(d=>d.city===city&&d.stops.includes('wuhou')))));
    if(museum&&beforeDinner.every(s=>s===anchor||s.suggested&&!s.place)){
      const ready=start+5+ride({name:district,point},anchor,profile).minutes+anchor.minutes+
        (pref.pace==='Full'?55:pref.pace==='Relaxed'?95:70)+ride(anchor,museum,profile).minutes;
      const until=Math.min(museum.entry??1440,(museum.close??1050)-museum.minutes);
      if(ready<=until+(at?0:30)){
        const other=beforeDinner[1];
        if(other){stops.splice(stops.indexOf(other),1);used.delete(other.id)}
        stops.splice(1,0,{...museum,suggested:true});used.add(museum.id);
        if(ready>until){
          const earlier=start-(ready-until);
          plannedStart=String(Math.floor(earlier/60)).padStart(2,'0')+':'+String(earlier%60).padStart(2,'0');
        }
      }
    }
  }
  const galleries=all.find(s=>s.id==='798');
  if(galleries&&!galleries.closed&&new Date(day.date+'T00:00Z').getUTCDay()!==1){
    indoor.push({...galleries,place:undefined,indoor:true,name:lang==='zh'?'798 艺术区画廊':'Galleries at 798',
      pin:'北京 798 艺术区画廊'});
  }
  // Replay a rain outing from the same dated list the day page offers.
  // The saved key contains an inventory ID only, never a venue description.
  for(const rain of indoor.filter(s=>day.timing?.['extra:rain:'+s.id]&&!s.closed&&!s.show)){
    if(rain.place){
      const stop=stops.find(s=>s.id===rain.id);
      if(stop)stop.indoor=true;
    }else if(!stops.some(s=>s.id===rain.id)){
      const museum=/^[a-z]{2}3$/.test(rain.id);
      // A covered shopping stop follows the main visit, before any night sight.
      stops.splice(rain.night?1:0,0,{...rain,suggested:false,indoor:true,note:rain.note??rain.night,
        ...(museum?{activity:'museum',close:rain.close??1020}:{})});
      used.add(rain.id);
    }
  }
  return {stops,options:available.filter(s=>!used.has(s.id)),walks,indoor,point,district,auto,all,nightSight,plannedStart};
}
function cityModel(source:CitySource,index:number,lang:Language,guides:Guides,used:Set<string>):DayModel{
  const {trip}=source,p=trip.preferences,day=trip.days[index]!;
  const {date,city,rail}=day,base=cities[city],z=lang==='zh';
  const away=travelLabel(trip.days,index,z);
  const {stops,options,walks,indoor,point,district,auto,all,nightSight,plannedStart}=cityStops(source,index,lang,guides,used);
  const arrive=day.kind==='arrival'||index===0&&!!p.arrivalTime;
  const depart=day.kind==='departure'||index===trip.days.length-1&&!!p.departureTime;
  const tier=rates[p.budget],factor=cityFactors(city);
  const kind=rail?'travel':depart?'departure':arrive?'arrival':!day.stops.length&&!stops.length?'free':'full';
  let leg:Leg|undefined;
  if(rail){
    // Recompute the timeline with today's corridor, without editing the
    // stored rail row, station names or explicit journey times.
    const current=train(rail.from,rail.to);
    const hours=corridorHours(rail.from,rail.to);
    const air=flightOnly(rail)||!!rail.compareFlights&&!hours;
    const mode=air?'flight':rail.ferry?'ferry':'train';
    leg={mode,shortHop:isShortRail(rail.from,rail.to),sameDayReturn:rail.sameDayReturn,fromCity:rail.from,from:tr(cities[rail.from].name,lang),to:tr(base.name,lang),
      minutes:air?240:rail.ferry?120:Math.round((hours??8)*60),cost:rideBand(rail),
      leaving:mode!=='flight'?current.leaving:undefined,arriving:mode!=='flight'?current.arriving:undefined,
      note:tr(current.estimate,lang)};
  }
  const previous=index&&trip.days[index-1]?.city===city?stayDistrict(trip,index-1,source.areas):undefined;
  const change=previous&&previous!==district?{name:tr(previous,lang),point:points[city].hotels[previous],hotel:true}:undefined;
  const last=trip.days.at(-1)!;
  const protectMorning=trip.firstVisit&&index<trip.days.length-1&&last.city===city&&last.kind==='departure'&&
    !last.rail&&!last.stops.length&&(!p.departureTime||p.departureTime>='15:00');
  const keepMorning=protectMorning?1+trip.days.slice(index+1,-1).filter(d=>d.city===city&&
    d.kind==='explore'&&d.stops.length===1).length:0;
  const palace=auto&&kind==='full'&&stops[0]?.id==='army'?all.find(s=>s.id==='huaqing'):undefined;
  // Helper's general sightseeing hour is not a train appointment.
  const start=leg?.shortHop?day.agent?.startTime??p.startTime:stops[0]?.id==='yj-market'?'06:30':plannedStart??(trip.firstVisit&&stops[0]?.id==='tp-jiufen'?'09:30':undefined);
  return {date,kind,index,count:trip.days.length,exampleJourney:!!away||stops.some(s=>needsOwnDay(s.place)),base:away??(z?base.chinese:base.name),point,walks,indoor,auto,keepMorning,all,
    firstVisit:trip.firstVisit,change,nightSight,
    lintong:palace&&{...palace,reserve:used.has(palace.id)},
    area:away??tr(district,lang),areaPin:away?'':toChinese(district).startsWith(base.chinese)?toChinese(district):base.chinese+' '+toChinese(district),airport:tr(base.airport,lang),hotel:away||rail?.sameDayReturn?undefined:staysAt(trip,index),city,currency:'CNY',
    // Only use metro estimates in cities with in-town routes in the guide.
    preferMetro:source.valuePlan&&['beijing','shanghai','chengdu','guangzhou','chongqing','nanjing','suzhou','hangzhou'].includes(city),
    stops,options,leg,answers:p,pace:p.pace,slow:shortDays(p)||!!p.childAges?.length,
    timing:readTiming(day.timing),arrival:arrive,departure:depart,
    start,
    costs:{local:scale(tier.local,factor.ride),meals:scale(tier.meals,factor.meal)},
  };
}
function regionalModel({plan,times,addresses,answers={},areas,dayPace}:RegionSource,index:number,lang:Language,guides:Guides):DayModel{
  const relaxed=dayPace?dayPace==='Relaxed':plan.relaxed;
  const days=regionalDays(plan),d=days[index]!,{date}=d,z=lang==='zh';
  const {data,stops:all,region}=regionalGuide(plan.id);
  const start=data.bases[d.base]!,end=data.bases[d.end]!,base=baseName(end,lang);
  const city=cityIds.find(id=>cities[id].chinese===end.zh);
  const district=areas?.[date];
  const area=district&&district!==end.area?tr(district,lang):areaName(end,lang);
  const areaPin=district&&district!==end.area?toChinese(district):end.areaZh;
  const stay=regionalStays(days).find(s=>s.checkIn<=date&&date<s.checkOut);
  const option=(i:number):Stop=>{
    const s=all[i]!,p=s.partner??(s.key==='sn3'?placesBySmallPagoda:undefined);
    const record=p?sight(p,date,lang,guides):undefined;
    const guide=record?.guide??guides[s.key],access=accessFor(s.key,date,lang);
    const mode=s.mode==='k'?'train':s.mode==='s'?'bus':s.mode==='b'?'ferry':s.mode==='r'?'taxi':undefined;
    return {...record,id:s.key,regionKey:s.key,en:s.name,zh:s.chinese,name:z?s.chinese:s.name,guide,area:record?.area??area,
      minutes:record?.minutes??guide?.steps.reduce((n,v)=>n+v.minutes,0)??(s.type==='m'?360:s.type==='w'?100:180),
      point:s.pointPending?undefined:record?.meeting?record.point:coords(s.location),
      pin:record?.meeting?record.pin:s.pin,late:timeHint(s,0)==='Late afternoon',closed:!!record?.closed||possibleClosure(s.key,date),mode,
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
  const anchor=stops.find(s=>!s.closed);
  const palace=anchor?.place?.id==='army'&&stops.length===1&&!timing.local?.omitted?places.find(p=>p.id==='huaqing'):undefined;
  if(anchor&&anchor.place?.id!=='army'&&stops.length===1&&anchor.minutes<330&&!timing.local?.omitted){
    const ordinal=days.slice(0,index).filter(x=>x.end===d.end&&x.kind==='visit').length;
    const candidates=places.filter(p=>p.city===city&&p.free&&p.minutes<=125&&!p.reservation&&
      !all.some(s=>s.partner?.id===p.id)&&openOn(p,date)).map(p=>sight(p,date,lang,guides))
      .filter(p=>!p.closed&&!p.close&&ride(anchor,p,relaxed,p.mode).minutes<=30);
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
    index,count:days.length,base,area,areaPin:end.zh+' '+areaPin,point:coords(start),endPoint:coords(end),
    airport:arrival(plan.id,d.end,lang).ride,hotel:stay?addresses?.[addressKey(stay)]:undefined,city,currency,
    food:tr(region.signatureFood,lang),stops,options:all.flatMap((s,i)=>plan.order.includes(i)||regionalClosure(s.key,date)?[]:[option(i)]),
    lintong:palace?sight(palace,date,lang,guides):undefined,
    walks:city?localStops(city,lang):[],leg,answers,pace:relaxed?'Relaxed':'Balanced',slow:relaxed||!!answers.mobility||!!answers.childAges?.length,timing,start:anchor?.place?.id==='yj-market'?'06:30':undefined,
    arrival:d.kind==='arrive',departure:d.kind==='leave',evening:firstInBase&&d.kind!=='visit'?arrival(plan.id,d.end,lang).walk:undefined,
    costs:costs.requiresQuote?undefined:{local:scale(budget('Local rides & day trips'),fraction),meals:scale(budget('Food'),fraction)},
    rain:rain&&!rain.closed&&!d.picks.includes(3)&&!stops.some(s=>s.pin===rain.pin)?rain.title+' · '+rain.pin:undefined};
}
const placesBySmallPagoda=places.find(p=>p.id==='small-pagoda');
export function dayModel(source:DaySource,index:number,lang:Language,guides:Guides,used=new Set('trip' in source?source.trip.days.flatMap(d=>d.stops):[])){
  return 'trip' in source?cityModel(source,index,lang,guides,used):regionalModel(source,index,lang,guides);
}
