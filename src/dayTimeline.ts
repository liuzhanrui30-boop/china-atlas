import {needsOwnDay,sideTrip} from './outingPlan';
import {sightTitle} from './sightTitle';
import {morningArrival,outingStart,outingVisit,returnBy} from './dayTripFit';
import {railDuration} from './durationText';
import {displayDate} from './dateText';
import {regionalDays} from './regionPlan';
import {daylightEnd} from './guideHours';
import {scheduleSources} from './savedSchedule';
import {clock,dishInfo,estimateText,line,mealDetails,min,minute,modes,shortRideNote,visitDetails,type Info,type Meal} from './dayDetails';
import {dayModel,stayDistrict,rideBudget,type DaySource,type Mode,type Stop} from './dayModel';
import {isNightSight,rank} from './signatures';
import {formatDate,nextDate} from './planner';
import {distance,points,ride,taxiCost,terminal,type Location} from './dayTravel';
import {insertMuseum} from './dayMuseums';
import {airportConnection,dayTripNote,excursionStart} from './dayTransfers';
import {railDetails} from './dayRail';
import {fillBreak,offerIdeas} from './dayBreaks';
import {nearby,rainOptions} from './dayLocal';
import {beginMeals,choices,mealLog,type Choice,type MealLog} from './dayMeals';
import {money} from './regionBudget';
import type {Band} from './estimate';
import {toChinese,type Language} from './language';
import type {Guides} from './sightGuides';
import {gateOptions,wayfinding} from './wayfinding';

export type ItemKind=Meal|'free'|'leave'|'move'|'visit'|'rest'|'evening'|'return'|'pack'|'luggage'|'station'|'journey'|'checkin'|'arrival';
export type TimelineItem={
  id:string;kind:ItemKind;start:number;end:number;title:string;context:string;details:Info[];
  untimed?:boolean;stop?:Stop;mode?:Mode;pin?:string;from?:string;privatePin?:boolean;cost?:Band;walk?:number;
  ideas?:Idea[];onward?:boolean;bags?:{hotel:Location;minutes:number};outing?:string;anchor?:Location;km?:number;dishes?:Choice[];
  waiter?:string;order?:string;packed?:boolean;fixed?:boolean;continuation?:boolean;visitMinutes?:number;daylightTrimmed?:boolean;to?:string;
};
type Extra=Partial<Omit<TimelineItem,'id'|'kind'|'start'|'end'|'title'|'context'>>;
export type Conflict={id:string;message:string;stop?:Stop;window?:{available:number;deadline:number}};
type PointOfInterest=Location&{place?:Stop['place'];guide?:Stop['guide']};
export type Idea={stop:Stop;mode:Mode;minutes:number;returnMinutes:number;duration:number;key:string};
const bookedDate=(date:string,z:boolean)=>{
  const d=new Date(date+'T00:00Z');
  return z?displayDate(date,'zh')+'起查票':
    'Check tickets from '+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getUTCDay()]+', '+formatDate(date);
};
type Stay={used:Set<string>;rain:Map<string,number>;previousRain?:string;meals:MealLog};
// All times are minutes on a single local clock. Early overnight departures
// and late hotel arrivals can cross midnight without wrapping the sequence.
export function dayTimeline(source:DaySource,index:number,lang:Language='en',guides:Guides={},printing=false){
  return tripTimelines(source,index,lang,guides,printing)[index]!;
}
export function tripTimelines(source:DaySource,last:number,lang:Language='en',guides:Guides={},printing=false){
  const {current,previous,dates}=scheduleSources(source);
  const views=replay(current,last,lang,guides,printing);
  if(!previous||!dates)return views;
  const prior=replay(previous,previous.trip?previous.trip.days.length-1:regionalDays(previous.plan).length-1,lang,guides,printing);
  return views.map(view=>dates.includes(view.day.date)?prior.find(v=>v.day.date===view.day.date)??view:view);
}
function replay(source:DaySource,last:number,lang:Language,guides:Guides,printing:boolean){
  // Replay earlier days with a private ledger. Opening day four first,
  // switching languages and printing all make the same choices.
  const used=new Set('trip' in source?source.trip.days.flatMap(d=>d.stops):[]);
  if('trip' in source)for(const day of source.trip.days)for(const key of Object.keys(day.timing??{})){
    if(key.startsWith('extra:rain:'))used.add(key.slice(11));
  }
  const stay:Stay={rain:new Map(),used,meals:mealLog()};
  return Array.from({length:last+1},(_,i)=>schedule(source,i,lang,guides,stay,printing));
}
function schedule(source:DaySource,index:number,lang:Language,guides:Guides,stay:Stay,printing:boolean){
  const day=dayModel(source,index,lang,guides,stay.used);
  if(printing)day.printing=true;
  else for(const stop of [...day.stops,...day.options,...day.indoor??[]]){
    if(stop.id==='palace'||stop.id==='bj0')stop.name=sightTitle(stop.name);
  }
  const {base,area,answers,pace,slow,leg,timing,date,arrival,departure,change}=day;
  const nightSight=day.nightSight?.closed?undefined:day.nightSight;
  const stops=day.stops.filter(s=>!s.closed&&s!==nightSight);
  const z=lang==='zh',t=(en:string,zh:string)=>z?zh:en;
  const hotel:PointOfInterest={name:area,point:day.endPoint??day.point,pin:day.hotel??day.areaPin,hotel:true};
  const items:TimelineItem[]=[],conflicts:Conflict[]=[],book:Info[]=[];
  const n=(m:number)=>min(m,z,printing);
  const preferred=day.start?minute(day.start):pace==='Relaxed'?600:pace==='Full'?480:540;
  // A venue point is not a verified connection. Reserve the day without
  // routing from the planning base or inventing transfer times.
  const away='trip' in source&&sideTrip(source.trip.days,index);
  const visit=day.stops.find(s=>needsOwnDay(s.place));
  if(away||visit){
    const check=t('Check opening times and arrange transport separately.','请核对开放时间，另行安排交通。');
    const notes:Info[]=line(t('Before you go','出发前'),check);
    if(away&&away.stage!=='visit'){
      const bags=t('Check out, take your bags and confirm the next check-in.','退房后带上行李，确认下一处住宿的入住安排。');
      const tip=away.stage==='out'?away.place.note:undefined;
      items.push({id:'outing-journey',kind:'luggage',start:0,end:1440,untimed:true,fixed:true,title:base,
        context:bags,details:[...line(t('Travel day','交通日'),t('Keep the whole day free for the journey. Check departures and connections.','全天留给交通，请核对班次和接驳。')),
          ...line(t('Travel tip','出行提示'),tip&&z?toChinese(tip):tip)]});
    }else if(visit){
      const id='visit:'+visit.id,edit=timing[id];
      const start=edit?.at??Math.max(preferred,visit.open??0);
      const length=edit?.minutes??visit.minutes,end=start+length;
      if(visit.closed||start<(visit.open??0)||start>(visit.entry??1440)||end>Math.min(1440,visit.close??1440)){
        conflicts.push({id,stop:visit,message:visit.closed?t('Closed on this date. Choose another day.','当天不开放，请改选日期。'):
          t('This visit falls outside the available hours. Change the time or date.','游览超出可用时间，请更改时间或日期。')});
      }
      if(!visit.closed){
        items.push({id,kind:'visit',title:visit.name,start,end,stop:visit,pin:visit.pin,cost:visit.cost,visitMinutes:length,
          context:t('Suggested visit time. ','建议游览时段。')+check,details:[...visitDetails(visit,lang,length,date,printing),...line(t('Travel tip','出行提示'),visit.note)]});
        if(visit.place?.reservation)book.push(...line(visit.name,z?toChinese(visit.place.reservation):visit.place.reservation));
      }
    }
    return {day,items,conflicts,summary:visit?base+' · '+visit.name:base,rainStop:undefined,walking:0,
      cost:day.costs?visit?.cost:undefined,notes,book,visited:stops};
  }
  const restTime=slow?35:pace==='Relaxed'?30:pace==='Full'?15:20;
  const mealtime=slow||pace==='Relaxed'?65:pace==='Full'?40:50;
  const entry=terminal(day.city,answers.arrivalPoint,!/station|rail|站/i.test(answers.arrivalPoint??''));
  const entryHub={point:entry.point,id:entry.code,name:entry.code??answers.arrivalPoint??base};
  const inbound=arrival&&answers.arrivalTime?
    airportConnection(day,hotel,stops[0],entryHub,minute(answers.arrivalTime),true):entryHub;
  const arrivalMinute=arrival&&answers.arrivalTime?minute(answers.arrivalTime):arrival?
    Math.min(780,...stops.map(s=>Math.min(s.entry??1440,(s.close??1500)-(s.id.endsWith('-museum')||s.id==='m-plus'||s.id==='yellow-dragon-cave'?s.minutes:Math.min(90,s.minutes)))-
      ride(inbound,hotel,day,'taxi',50).minutes-
      ride(hotel,s,day,s.mode).minutes-(slow?95:85))):undefined;
  const departing=departure&&answers.departureTime?minute(answers.departureTime):
    departure&&leg?.shortHop&&stops.length?1290:Math.max(1080,preferred+510);
  const departureMode=/station|rail|train|火车|高铁|站/i.test(answers.departurePoint??'')?'train':'flight';
  const wait=(mode:Mode)=>mode==='flight'?(slow?180:150):slow?90:75;
  const airport=terminal(day.city,answers.departurePoint,departureMode==='flight');
  const exitHub={point:airport.point,id:airport.code,name:''};
  const outbound=departure&&answers.departureTime?
    airportConnection(day,hotel,stops.at(-1),exitHub,departing-wait(departureMode),false):exitHub;
  const arriving=leg&&terminal(day.city,leg.arriving,leg.mode==='flight');
  const destinationHub=leg&&arriving?{name:leg.arriving??arriving.code??leg.to,point:arriving.point,id:arriving.code}:undefined;
  const travelOut=ride(departure&&destinationHub?destinationHub:hotel,outbound,day,'taxi',departureMode==='flight'?60:35);
  const reservedDrive=departure&&travelOut.mode==='taxi'?travelOut.minutes:0;
  const leaveFor=timing.out?.minutes??travelOut.minutes;
  const buffer=wait(departureMode);
  const cutoff=departing-buffer-leaveFor;
  const prep=slow?50:35;
  const first=stops[0];
  const villageLights=day.firstVisit&&first?.id==='gy-xijiang'&&!departure;
  const hillLights=day.firstVisit&&first?.id==='tp-jiufen'&&!departure;
  const excursion=first&&first.minutes>=300&&(ride(hotel,first,day,first.mode).minutes>60||
    ['great-wall','cd-jinshanling','li-river','hs-mountain','wulingyuan','tianmen','jade-dragon','sy-wuzhizhou'].includes(first.place?.id??''));
  const leave=excursionStart(day,hotel,stops,excursion?Math.min(preferred,pace==='Full'&&!hillLights?450:475):preferred,mealtime,restTime);
  const packForDay=excursion||first?.place?.id==='army';
  const transferPrep=change&&excursion&&first?.id!=='li-river'?ride(change,hotel,day,'taxi').minutes+(slow?40:30):0;
  // A short checkout morning with no appointments needn't start at
  // the full sightseeing pace just to wait at the hotel until lunch.
  const checkoutStart=departure&&day.auto&&!day.start&&!first&&cutoff>=765?
    Math.max(preferred,540):preferred;
  const start=arrivalMinute??(leg?.shortHop?(day.start?preferred:
    leg.sameDayReturn&&'trip' in source?outingStart(leg.minutes,source.trip.preferences):420):leg?Math.min(preferred-45,leg.minutes>540?330:450):
    departure?Math.min(checkoutStart-45,cutoff-prep):leave-(slow?45:35)-(packForDay?10:0)-(change?prep:0)-transferPrep);
  let originHotel:PointOfInterest|undefined;
  let cursor=start,here:PointOfInterest=change??(day.endPoint?{...hotel,point:day.point}:hotel);
  if(day.endPoint&&day.point&&distance(day.endPoint,day.point)===0)here=hotel;
  let roomAvailable=!arrival;
  const originLog=stay.meals;
  stay.meals=beginMeals(originLog,source,day);
  const used=stay.used;
  const walks=day.walks??[];
  const backup=rainOptions(day,day.stops,stay.rain,stay.previousRain)[0];
  if(backup)day.rain=backup.pin;
  function conflict(id:string,message:string,stop?:Stop,window?:Conflict['window']){
    if(!conflicts.some(c=>c.id===id))conflicts.push({id,message,stop,...window&&{window}});
  }
  // Keep saved choices available for repair, but never route to a closed stop.
  for(const stop of day.stops)if(stop.closed)
    conflict('visit:'+stop.id,t(stop.name+' is usually closed on this date.',stop.name+'在这一天通常不开放。'),stop);
  let lunchReturn:number|undefined;
  function put(id:string,kind:ItemKind,minutes:number,title:string,context:string,extra:Extra={},earliest=cursor){
    const edit=extra.fixed?undefined:timing[id];
    const at=edit?.at??earliest;
    const floor=items.length?Math.max(cursor,earliest):edit?.at!==undefined?0:earliest;
    if(at<floor)conflict(id,t(title+' can start at '+clock(floor)+' after the previous stop.',title+'需等上一项结束，最早从 '+clock(floor)+' 开始。'));
    const begin=Math.max(floor,at),end=begin+(edit?.minutes??minutes);
    // Use the last actual end, even when a checkout, opening time or saved
    // appointment advanced the cursor. Free time never shifts a booking.
    const previous=items.at(-1);
    if(previous&&begin-previous.end>=45){
      const gap=begin-previous.end;
      const suggestion=here.hotel&&roomAvailable&&previous.kind!=='leave'?t('Rest at the hotel','在酒店休息'):
        here.place?.free&&here.place.hours?.startsWith('Public outdoor route;')?
          t('Walk around ','逛逛')+here.name:undefined;
      const onward=!(kind==='dinner'&&stay.meals.quarter)&&!edit&&!day.timing.night&&!day.timing.evening&&
        (kind==='dinner'||kind==='lunch'&&lunchReturn!==undefined);
      here=fillBreak(items,{id:'free:'+id,kind:'free',fixed:true,start:previous.end,end:begin,onward,
        bags:kind==='lunch'&&lunchReturn!==undefined?{hotel,minutes:lunchReturn}:undefined,
        anchor:here,title:t('Free time','自由时间'),context:[n(gap),suggestion].filter(Boolean).join(' · '),
        details:line(t('Next','下一项'),clock(begin)+' · '+title)},day,lang,used,undefined,reservedDrive);
    }
    if(kind==='pack')roomAvailable=false;
    if(kind==='checkin')roomAvailable=true;
    const row:TimelineItem={id,kind,start:begin,end,title,context,details:[],...extra};
    items.push(row);cursor=end;
    return row;
  }
  const origin=leg?{...day,city:leg.fromCity}:day;
  function meal(kind:Meal,where:string,earliest=cursor){
    const title=kind==='breakfast'?t('Breakfast','早餐'):kind==='lunch'?t('Lunch','午餐'):t('Dinner','晚餐');
    const from=leg&&(kind==='breakfast'||leg.sameDayReturn&&kind==='dinner'&&items.some(i=>i.id==='back-journey'));
    const anchor=here;
    // The connection from the rail hub has already brought us to the sight.
    if(here.id==='gy-xijiang'||here.id==='gy-huangguoshu'||here.id==='gz0')where=here.name;
    const row=put(kind,kind,kind==='breakfast'?(slow?45:35):mealtime,title,where,{},earliest);
    if(here!==anchor)row.context=here.area??here.name;
    const packed=kind==='breakfast'&&(!!leg||row.start<360||(departure||!!change)&&row.start<420);
    if(packed)row.title=t('Breakfast to go','打包早餐');
    Object.assign(row,mealDetails(from?origin:day,kind,row.context,lang,packed,from?originLog:stay.meals));
  }
  function move(id:string,to:PointOfInterest,title:string,preferred?:Mode,minutes?:number,back=false){
    const trip=ride(here,to,day,preferred,minutes);
    const origin=here.meeting?.name??here.name,destination=to.meeting?.name??to.name;
    const mode=trip.mode,label=mode==='ferry'&&[here.id,to.id].some(id=>id==='sy-wuzhizhou'||id==='gulangyu')?
      t('Transfer and ferry','接驳及渡船'):mode==='bus'&&(here.id==='army'||to.id==='army')?
      t('Metro and bus','地铁及巴士'):modes[mode][z?1:0];
    const length=timing[id]?.minutes??trip.minutes;
    const cost=rideBudget(day,trip,length);
    const context=mode==='check'?label+' · '+t('allow ','预留 ')+n(length):label+' · '+n(length)+' · '+t('est.','估算');
    const km=trip.km===undefined?undefined:trip.km.toFixed(1)+t(' km · straight line',' 公里 · 直线');
    const gates=id.startsWith('move:')?gateOptions(id.slice(5),z):undefined;
    const approach=to.pin&&to.guide&&!gates&&(!day.firstVisit||to.id!=='bund')?wayfinding(to.pin,z)?.tip:undefined;
    const row=put(id,back?'return':'move',trip.minutes,title,context,{
      mode,cost,km:trip.km,from:here.hotel?undefined:here.pin,pin:to.pin,privatePin:to.hotel&&!!day.hotel,to:destination,
      walk:mode==='walk'?(trip.km??0)*1.25:0,
      details:[...line(label,estimateText(length,cost,day.currency,z,printing)),...shortRideNote(trip.reason,z),...line(t('Route','路线'),(here.hotel&&origin===destination?t('Hotel','酒店'):origin)+(printing?' → ':t(' to ',' 至 '))+destination),
        ...line(t('Taxi alternative','出租车备选'),trip.taxiMinutes!==undefined&&trip.km!==undefined?
          estimateText(trip.taxiMinutes,day.currency==='CNY'?taxiCost(trip.km):undefined,day.currency,z,printing):undefined),
        ...(trip.rail?railDetails(trip.rail,z,printing):line(t('Transfer time','换乘时间'),trip.taxiMinutes!==undefined?
          t('Includes access and waiting','含接驳和候车时间'):undefined)),
        ...line(t('Return train','返程火车'),trip.rail&&!trip.rail.back?
          t('Check the last train from '+trip.rail.to[0]+' and the transfer to the station.',
            '出发前查好'+trip.rail.to[1]+'的返程末班车和到站接驳时间。'):undefined),
        ...line(t('Taxi','出租车'),trip.directReason==='schedule'?t('Allow time for the visit and the return trip','为游览和返程留出时间'):undefined),
        ...line(t('Taxi','出租车'),trip.directReason==='children'?t('Fewer changes with young children','带小朋友出行，减少换乘'):undefined).map(l=>({...l,personal:true})),
        ...line(t('Approximate distance','估计距离'),km),...line(gates?t('Match your ticket','核对入口'):to.hotel&&!day.hotel?t('Area only','仅住宿区域'):t('Destination','目的地'),gates??to.pin),
        ...line(t('On arrival','到达后'),approach),
        ...line(t('Metro','地铁'),id==='move:ice-snow-world'||id==='move:hl1'?t('Line 2 · Ice and Snow World','2 号线 · 冰雪大世界站'):undefined),
        ...line(t('Nearby metro','附近地铁'),id==='move:jingan'?t('Jing’an Temple','静安寺站'):undefined)]});
    here=to;
    return row;
  }
  function station(mode:Mode,hub?:string){
    const air=mode==='flight';
    const title=air?t('Airport check-in','机场值机'):mode==='train'?t('At the station','到站候车'):
      mode==='ferry'?t('At the pier','码头候船'):t('Before boarding','候车');
    const minutes=wait(mode);
    put('station:'+items.length,'station',minutes,title,hub??n(minutes),{fixed:true,mode,
      details:[...line(t('Before departure','出发前'),n(minutes)+' · '+t('ID, security and boarding','证件、安检与登乘')),
        ...line(t('Match the ticket','对照票面'),hub),...line(t('Departure','出发'),departure&&items.at(-1)?.id==='out'?clock(departing):undefined)]});
  }
  function pack(){
    put('pack','pack',prep-15,t('Pack and check out','收拾行李并退房'),change?.name??leg?.from??area,
      {details:line(t('Room check','离房检查'),t('Safe, chargers, room keys','保险箱、充电器、房卡'))});
    put('bags','luggage',15,t('Luggage','行李'),change?.name??leg?.from??area,
      {details:line(t('Keep with you','随身携带'),t('Passport, tickets, medication','护照、车票和常用药'))});
    if(change)items.at(-1)!.details.push(...line(t('Bags for the next hotel','换酒店行李'),
      first?.id==='li-river'?t('Confirm luggage arrangements with the cruise operator before leaving.','出发前向游船公司确认行李如何送到阳朔。'):
        t('Take all bags to the next hotel.','带齐行李前往下一家酒店。')));
  }
  function checkIn(){
    move('hotel',hotel,t('To the hotel','前往酒店'),'taxi',arrival?50:30);
    put('checkin','checkin',slow?40:30,t('Check in','办理入住'),area,{pin:day.hotel,privatePin:true,
      details:[...line(t('Hotel area','住宿区域'),area),...line(t('Hotel','酒店'),day.hotel),
        ...line(t('At reception','前台确认'),change&&cursor<720?
          t('Ask to leave your bags if the room is not ready.','房间未备好时，先向前台寄存行李。'):
          t('Passport, luggage storage and pickup point','护照、行李寄存与接车点'))]});
  }
  if(arrivalMinute!==undefined){
    const where=answers.arrivalPoint??base;
    put('arrival','arrival',30,t('Arrive in ','抵达')+base,where,{fixed:true,details:[
      ...line(t('Arrival','抵达'),where),...line(t('Into town','进城交通'),day.airport)]});
    put('bags','luggage',25,t('Collect luggage','提取行李'),where,{details:line(t('Baggage claim','行李提取'),where)});
    here=inbound;
    checkIn();
    if(day.start)cursor=Math.max(cursor,preferred);
  }else if(leg){
    if(leg.minutes<660)meal('breakfast',leg.from);
    if(leg.sameDayReturn)put('day-bag','luggage',10,t('Leave luggage at the hotel','行李留在酒店'),leg.from,
      {details:line(t('Day trip','当日往返'),t('Take a day bag and your return ticket.','带好随身背包和返程票。'))});
    else pack();
    const district=leg.fromCity&&'trip' in source?stayDistrict(source.trip,index-1,source.areas):undefined;
    here={name:leg.from,point:leg.fromCity&&district?points[leg.fromCity].hotels[district]:day.point};
    originHotel={...here,hotel:true};
    const air=leg.mode==='flight',originHub=terminal(leg.fromCity,leg.leaving,air);
    move('terminal',{name:leg.leaving??originHub.code??leg.from,point:originHub.point,id:originHub.code,pin:leg.leaving?.split(' · ').at(-1)},
      air?t('To the airport','前往机场'):leg.mode==='ferry'?t('To the pier','前往码头'):t('To the station','前往车站'),'taxi',air?60:35);
    station(leg.mode,leg.leaving);
    const journey=leg.from+' → '+leg.to;
    const onboard=cursor<=780&&cursor+leg.minutes>=780?mealDetails(origin,'lunch',leg.from,lang,true,originLog):undefined;
    const cost=leg.cost&&onboard?.cost?[leg.cost[0]+onboard.cost[0],leg.cost[1]+onboard.cost[1]] as const:leg.cost;
    put('journey','journey',leg.minutes,journey,modes[leg.mode][+z]+' · '+n(leg.minutes)+' · '+t('est.','估算'),{
      mode:leg.mode,cost,dishes:onboard?.dishes,waiter:onboard?.waiter,order:onboard?.order,details:[...line(t('Travel estimate','交通估算'),leg.note?(printing?leg.note:railDuration(leg.note,z)):n(leg.minutes)),
        ...line(t('Station examples · check your ticket','车站示例 · 请对照车票'),[leg.leaving,leg.arriving].filter(Boolean).join(' → ')),
        ...line(t('Travel budget','交通预算'),leg.cost&&money(day.currency,leg.cost,z,printing)),
        ...line(t('Packed lunch','自备午餐'),onboard&&leg.from),...onboard?.details??[]]});
    book.push(...line(t('Check transport','核对交通'),bookedDate(nextDate(date,'trip' in source?-15:-14),z)+' · '+journey));
    here=destinationHub!;
    if(leg.sameDayReturn){
      book.push(...line(t('Check the return service','核对返程班次'),leg.to+' → '+leg.from+' · '+t('Return the same day','当天返回')));
    }else if(!departure)checkIn();
    else if(stops.length)put('store','luggage',15,t('Leave bags at the terminal','在到达站寄存行李'),here.name,
      {details:line(t('Before booking','预订前'),t('Confirm storage and pickup hours first.','先确认行李寄存及取件时间。'))});
  }else{
    if(!departure||cursor+prep+45<=cutoff)meal('breakfast',change?.name??area);
    if(change||departure&&cursor+prep<=cutoff)pack();
    if(packForDay&&!departure)put('day-bag','pack',10,t('Pack a day bag','整理随身背包'),change?.name??area,{
      details:line(t('Bring','随身物品'),change?t('Water, a snack and your next hotel address','水、零食和下一家酒店地址'):t('Water, a snack and your return details','水、零食和返程信息'))});
    if(change&&first?.id!=='li-river')checkIn();
    if(!departure&&stops.length)put('leave','leave',5,t('Leave the hotel','离开酒店'),here.name,
      {details:line(t('First destination','第一站'),stops[0]?.pin)});
  }
  let lunch=items.some(i=>i.kind==='journey'&&i.waiter);
  // With no hotel, lunch would otherwise wait for both the visit and
  // the trip back to collect the bags. Protect fixed times and the exit.
  if(departure&&leg?.shortHop&&first&&!lunch&&!timing.lunch&&!timing['visit:'+first.id]){
    const there=ride(here,first,day,first.mode).minutes;
    const back=ride(first,here,day).minutes+15;
    const pickup=Math.max(cursor+there,first.open??0)+first.minutes+back;
    const eatAt=Math.max(cursor,690);
    const begin=Math.max(eatAt+mealtime+there,first.open??0);
    if(pickup>840&&begin<=(first.entry??1440)&&begin+Math.min(45,first.minutes)<=Math.min(cutoff-back,first.close??1440)){
      meal('lunch',here.name,eatAt);lunch=true;
    }
  }
  const morningVisit=leg?.sameDayReturn&&first&&morningArrival(cursor)&&!timing.lunch;
  if((arrival||leg)&&(cursor<=810||leg?.shortHop)&&!lunch&&!departure&&!morningVisit){
    meal('lunch',leg?.sameDayReturn?here.name:area,Math.max(cursor,690));lunch=true;
  }
  function rest(tea=false){
    const duration=tea?60:restTime;
    const dishes=choices(day.city,'break',answers.foodNeeds??[],stay.meals);
    const where=here.meeting?.name??(here.place?.id==='army'&&lunch?here.area??here.name:here.name);
    put('rest','rest',duration,tea?t('Tea in Jiufen','在九份喝茶'):slow?t('Seated break','坐下休息'):t('Coffee or rest','咖啡或小憩'),where,
      {dishes,details:[...line(t('Break','休息'),where+' · '+n(duration)),...dishes.flatMap(d=>dishInfo(d,z))]});
  }
  const visited:Stop[]=[];
  if(leg&&!departure&&!leg.sameDayReturn)insertMuseum(day,used,stops,0,here,cursor,0);
  for(const [position,stop] of stops.entries()){
    const id='visit:'+stop.id;
    if(day.firstVisit&&isNightSight(stop.id)){
      conflict(id,t(stop.name+' needs a free evening.',stop.name+'需要一个空闲的晚上。'),stop);continue;
    }
    const stored=timing[id];
    const army=stop.place?.id==='army';
    const shorter=slow&&stops.length>1&&!army&&stop.id!=='huaqing'&&stop.id!=='yulong-river';
    const minutes=stored?.minutes??(leg?.sameDayReturn&&!army?outingVisit(stop.minutes,stops.length,leg.minutes,slow):
      shorter?Math.min(stop.minutes,120):stop.minutes);
    const before=items.length,prior=here,previous=cursor,hadLunch=lunch;
    const arriveBy=departure?cutoff-15:1320;
    if(day.firstVisit&&!lunch&&visited.length===1&&cursor>=810&&!departure){
      meal('lunch',here.area??here.name);lunch=true;
    }
    if(visited.length===1&&!items.some(i=>i.kind==='rest'))rest();
    const afterLunch=cursor+mealtime+ride(here,stop,day,stop.mode).minutes;
    const lunchFits=afterLunch<=Math.min(stop.entry??1440,(stop.close??1440)-45);
    if(!lunch&&visited.length&&(cursor>=645||(stop.open??0)>=840)&&lunchFits){
      // For an afternoon-only stop, wait in the current neighbourhood
      // until lunch rather than spending the morning outside a closed gate.
      const lastLunch=(stop.open??0)-ride(here,stop,day,stop.mode).minutes-mealtime;
      meal('lunch',here.area??here.name,Math.max(cursor,675,Math.min(800,lastLunch)));lunch=true;
    }
    const go='move:'+stop.id;
    const transfer=move(go,stop,t('To ','前往')+(stop.meeting?.name??stop.name),stop.mode);
    // Break before a late-morning mountain visit to keep the walk together.
    const trainOut=transfer.mode==='train'&&excursion&&cursor>=630;
    if((villageLights||hillLights||trainOut)&&position===0&&!lunch&&!stored){
      // On the early bus, there is time for tea before walking Jiufen.
      rest(!!hillLights&&cursor<=600);
      meal('lunch',stop.area,Math.max(cursor,hillLights?645:660));lunch=true;
    }
    const afternoon=stop.late&&!stops[position+1]&&!timing.local&&!stored?960:0;
    let begin=Math.max(cursor,stop.open??0,stored?.at??afternoon);
    const outlying=stop.minutes>=300&&(ride(hotel,stop,day,stop.mode).minutes>60||stop.place?.id==='great-wall');
    const outing=!!excursion&&position===0;
    if(outing&&!lunch&&begin>=720){
      meal('lunch',stop.area);lunch=true;begin=Math.max(begin,cursor);
    }
    const long=!army&&!outing&&!lunch&&minutes>=300&&begin<870;
    const next=stops[position+1];
    const nextDeadline=next?Math.min(next.entry??1440,(next.close??1600)-45):Infinity;
    const tight=!!next&&begin+minutes+mealtime+restTime+ride(stop,next,day,next.mode).minutes>nextDeadline;
    if(!arrival&&!leg&&!lunch&&!long&&!tight&&lunchFits&&begin>=750&&begin+minutes>870&&!departure){
      meal('lunch',stop.area,Math.max(cursor,675));lunch=true;begin=Math.max(begin,cursor);
    }
    const gap=long?(timing.lunch?.minutes??mealtime)+(timing.rest?.minutes??restTime):0;
    const back=ride(stop,departure&&destinationHub?destinationHub:hotel,day,stop.mode).minutes;
    const reserve=departure?back:villageLights?back+mealtime+25:day.kind==='full'?back+mealtime+restTime+(back>=300?30:105):back;
    const limit=next&&tight&&!stored?nextDeadline-restTime-ride(stop,next,day,next.mode).minutes:Infinity;
    const limitOut=outing&&!villageLights&&!hillLights?Math.min(stop.close!==undefined?stop.close-60:990,1440-back-mealtime-restTime-60):1440;
    // A dusk visit still needs the shuttle to the train and a ride home.
    const railLimit=villageLights&&trainOut?1350-back-mealtime-25:
      trainOut&&position===0?begin+300:1440;
    const daylight=daylightEnd(stop);
    const latest=Math.min(railLimit,limitOut,stop.close??1440,arriveBy-(departure?reserve:0),1440-reserve,limit);
    // With a late start, use a shorter route through the same stops. Never
    // shorten an explicit edit silently, or schedule after the last entry.
    let length=minutes;
    if(outing&&!stored&&begin<720&&!lunch)length=Math.min(minutes,Math.max(150,(stops.length>1?750:810)-begin));
    if(!stored&&begin+length+gap>latest)length=Math.max(0,latest-begin-gap);
    // Preserve explicit timings for review. On an automatic route, use
    // the daylight left after transfers and any mid-visit meal.
    const remaining=daylight===undefined?Infinity:daylight-begin-gap;
    const daylightTrimmed=!stored&&length>remaining;
    if(daylightTrimmed&&remaining>=30)length=remaining;
    if(daylightTrimmed&&remaining<30&&stop.suggested){
      items.length=before;cursor=previous;here=prior;lunch=hadLunch;
      continue;
    }
    if((outlying&&position>0)||begin>(stop.entry??1440)||length<Math.min(daylight?30:45,minutes)||begin+length+gap>latest){
      const deadline=begin>(stop.entry??1440)?stop.entry:
        stop.close!==undefined&&begin+minutes+gap>stop.close?stop.close:undefined;
      items.length=before;cursor=previous;here=prior;lunch=hadLunch;
      conflict(id,departure?t(stop.name+' leaves too little time to reach your departure.',stop.name+'会挤占离程交通时间。'):
        t(stop.name+' won’t fit before '+clock(Math.min(latest,stop.entry??latest))+'.',stop.name+'无法安排在 '+clock(Math.min(latest,stop.entry??latest))+' 之前。'),stop,
        deadline===undefined?undefined:{deadline,available:deadline-begin-gap});
      continue;
    }
    if(stored?.at!==undefined&&stored.at<begin)conflict(id,t(stop.name+' can start at '+clock(begin)+' after travel and opening time.',stop.name+'考虑交通与开放时间，最早从 '+clock(begin)+' 开始。'),stop);
    const first=long?Math.min(length-15,Math.max(90,750-begin)):length;
    const details=visitDetails(stop,lang,length,date,printing);
    if(leg?.sameDayReturn&&length<stop.minutes&&!stored)details.unshift(...line(t('Short visit','短时游览'),
      t('Choose the highlights to leave time for the return journey.','为返程留出时间，建议只看重点。')));
    if(stop.place?.outing?.cityVisit&&stop.guide){
      const tip=stop.place.insiderTip;
      details.push(...line(t('Travel tip','出行提示'),stop.note),
        ...line(t('Booking exceptions','免约条件'),tip&&z?toChinese(tip):tip));
    }
    if(long)details.splice(1,0,...line(t('Total visit time','游览总时长'),n(length)));
    const subtitle=[stop.suggested?t('Suggested','建议'):undefined,stop.name===stop.area?undefined:stop.area,n(first)].filter(Boolean).join(' · ');
    const rainKey='extra:rain:'+stop.id;
    const row=put(id,'visit',length,stop.name,subtitle,{stop,visitMinutes:length,pin:stop.pin,details,cost:stop.cost,
      ...(daylightTrimmed&&remaining>=30?{daylightTrimmed:true}:{}),
      ...(timing[rainKey]?{outing:rainKey}:{}),
      walk:length*(answers.mobility?0.005:slow?.008:.012)},begin);
    // Decide in Lintong, after the actual arrival and visit. Leave time
    // for a full palace circuit and the journey back before the evening.
    const palace=army&&stops.length===1?day.lintong:undefined;
    if(palace){
      const transfer=ride(stop,palace,day).minutes;
      const at=Math.max(palace.open??0,cursor+(lunch?0:mealtime)+restTime+transfer);
      const finish=at+palace.minutes;
      if(!palace.reserve&&!palace.closed&&at<=(palace.entry??1440)&&finish<=(palace.close??1440)&&
        finish+ride(palace,hotel,day).minutes<=19*60){
        const suggested={...palace,suggested:true};
        stops.push(suggested);
        day.stops.splice(1,0,suggested);
        used.add(palace.id);
      }else{
        const note=palace.reserve?t('Head back to Xi’an after the pits. Huaqing Palace is on another day.',
          '看完兵马俑就返回西安市区，华清宫已安排在另一天。'):
          t('Skip Huaqing Palace today to leave time for the ride back to Xi’an.',
          '今天不去华清宫，留足返回西安市区的时间。');
        details.push(...line(t('Return to town','返程'),note));
      }
    }
    if(stop.id==='li-river'&&day.firstVisit){
      // The stored coordinate is the departure pier, not the disembarkation
      // point. Don't quote a taxi back from the other end of the river.
      here={name:t('Yangshuo landing','阳朔下船处'),area:t('Yangshuo','阳朔'),point:undefined};
      if(!lunch){meal('lunch',here.area!);lunch=true}
      if(change)checkIn();
      else if(area!==here.area)here.point=points.guilin.hotels.Yangshuo;
    }
    if((outing||army&&cursor>=720)&&!lunch){meal('lunch',stop.area);lunch=true;}
    if(long){
      cursor=row.end=row.start+first;
      meal('lunch',stop.area);lunch=true;rest();
      put('resume:'+stop.id,'visit',length-first,t('Continue · ','继续 · ')+stop.name,n(length-first),{
        stop,pin:stop.pin,continuation:true,fixed:true,details:line(t('Continue at','继续游览'),stop.name+' · '+stop.pin)});
    }
    visited.push(stop);
    if(!departure&&!leg&&!arrival){
      const pause=visited.length===1&&!items.some(r=>r.kind==='rest')?restTime:0;
      const ready=lunch?cursor+pause:Math.max(cursor+pause,675)+mealtime;
      insertMuseum(day,used,stops,position+1,here,cursor,ready-cursor);
    }
    const reviewDays=stop.guide?.ahead??(stop.place?.id==='palace'||stop.id==='tiananmen-square'?7:14);
    if(stop.place?.reservation||stop.access||stop.guide?.ahead){
      const rule=stop.place?.outing?.cityVisit&&stop.place.reservation;
      const reminder=rule?' · '+(z?toChinese(rule):rule):
        stop.guide?.ahead?t(' · up to '+stop.guide.ahead+' days ahead',' · 最多提前 '+stop.guide.ahead+' 天'):'';
      book.push(...line(stop.name,bookedDate(nextDate(date,-reviewDays),z)+reminder));
    }
  }
  if(leg?.sameDayReturn&&destinationHub&&originHotel){
    if(!lunch)meal('lunch',here.area??here.name,Math.max(cursor,690));
    const boarding=ride(here,destinationHub,day).minutes+wait(leg.mode);
    const home=boarding+leg.minutes+(slow?45:35);
    const dinnerAt=Math.max(cursor,Math.min(1020,returnBy-home-mealtime));
    const eatHere=!timing.dinner&&!timing['back-terminal']&&!timing['back-journey']&&
      cursor+home>1170&&dinnerAt>=990&&dinnerAt+mealtime+home<=returnBy;
    if(eatHere)meal('dinner',here.area??here.name,dinnerAt);
    // Keep the remaining time in town rather than waiting at the station.
    if(!timing['back-journey']&&!timing['back-terminal']&&here!==destinationHub&&cursor+boarding<1020){
      put('free:back-terminal','free',1020-boarding-cursor,t('Free time','自由时间'),here.area??here.name,{fixed:true,anchor:here});
    }
    if(here!==destinationHub)move('back-terminal',destinationHub,leg.mode==='ferry'?t('Back to the pier','返回码头'):t('Back to the station','返回车站'));
    station(leg.mode,leg.arriving);
    put('back-journey','journey',leg.minutes,leg.to+' → '+leg.from,modes[leg.mode][+z]+' · '+n(leg.minutes),
      {mode:leg.mode,cost:leg.cost,details:line(t('Check your return ticket','核对返程票'),[leg.arriving,leg.leaving].filter(Boolean).join(' → '))});
    here={name:leg.leaving??leg.from};
    move('return',originHotel,t('Back to the same hotel','返回原酒店'),'taxi',35,true);
    if(cursor>returnBy)conflict('end',t('Choose an earlier return to reach the hotel by 22:30.','请选择更早的返程班次，确保 22:30 前回到酒店。'));
    else if(!eatHere&&cursor+mealtime<=1440)meal('dinner',leg.from,Math.max(cursor,1050));
  }else if(departure){
    if(destinationHub&&stops.length){
      if(here!==destinationHub)move('bags-return',destinationHub,t('Back for luggage','返回取行李'));
      put('pickup','luggage',15,t('Pick up stored bags','取回寄存行李'),destinationHub.name,{fixed:true});
    }
    // On a new plan, eat near the last sight and route any extra stop
    // straight to the stored luggage. Preserve fixed meals and saved times.
    const back=ride(here,hotel,day).minutes;
    const stayOut=day.auto&&!leg&&!arrival&&here!==hotel&&back<=30&&
      (lunch||Math.max(cursor,675)+mealtime+back+15<=cutoff);
    if(here!==hotel&&!leg&&!stayOut)move('return',hotel,t('Back to the hotel','返回酒店'),undefined,undefined,true);
    const bags=items.find(r=>r.id==='bags'&&r.kind==='luggage');
    const storage=!!bags&&!leg&&!arrival&&(!!stops.length||cutoff-cursor>=90)&&cursor+15<=cutoff;
    const available=cutoff-(storage?15:0);
    if(arrival&&cursor+prep<=cutoff)put('checkout','pack',prep,t('Check out','办理退房'),area);
    if(cursor>cutoff)conflict('departure',t('This plan reaches the terminal too late for '+clock(departing)+'.','按当前安排，来不及赶上 '+clock(departing)+' 的班次。'));
    // Bring lunch forward a little when a long airport transfer needs
    // the usual meal slot. Keep the full break and the bag pickup.
    const lunchAt=Math.max(cursor,Math.min(stayOut?675:690,available-mealtime));
    if(!lunch&&lunchAt>=660&&lunchAt+mealtime<=available){
      // Leave enough time to reach the stored luggage from the lunch area.
      const flexible=storage&&day.auto&&lunchAt-cursor>=75;
      const margin=available-mealtime-lunchAt;
      const at=flexible&&margin>=45&&margin<=75?available-mealtime-30:
        flexible?Math.max(660,Math.min(lunchAt,available-mealtime-30)):lunchAt;
      if(storage&&(here===hotel||stayOut)&&available-mealtime-at>=5)lunchReturn=available-mealtime-at;
      meal('lunch',here.area??here.name,at);
    }
    if((stayOut||lunchReturn!==undefined)&&here!==hotel){
      if(storage&&available-cursor>=45){
        here=fillBreak(items,{id:'free:bags-return',kind:'free',fixed:true,start:cursor,end:available,anchor:here,
          title:t('Free time','自由时间'),context:n(available-cursor),details:[]},day,lang,used,hotel,reservedDrive);
        cursor=items.at(-1)!.end;
      }
      if(here!==hotel)move(stayOut?'return':'bags-return',hotel,t('Back for luggage','返回酒店取行李'),undefined,undefined,true);
    }
    if(storage){
      if(!printing)bags.title=t('Leave bags at the hotel','寄存行李');
      bags.details.push(...line(t('At reception','前台确认'),t('Confirm storage until you return','确认可寄存到返回酒店时')));
      put('pickup','luggage',15,t('Pick up stored bags','取回寄存行李'),area,
        {fixed:true,details:line(t('Leave by','最迟出发'),clock(cutoff))},available);
    }
    cursor=Math.max(cursor,cutoff);
    const point=answers.departurePoint;
    const title=departureMode==='train'?t('To the station','前往车站'):t('To the airport','前往机场');
    const moveOut=move('out',{...outbound,name:point??airport.code??(departureMode==='train'?t('Station','车站'):t('Airport','机场')),pin:point},title,'taxi',departureMode==='flight'?60:35);
    moveOut.privatePin=true;
    station(departureMode,point);
  }else{
    if(!lunch&&(day.kind==='full'||day.kind==='free'||cursor<845))meal('lunch',here.area??here.name,Math.max(cursor,705));
    if(!items.some(i=>i.kind==='rest')&&(day.kind==='full'||day.kind==='free'||cursor<1000))rest();
    const stayUntilDusk=(villageLights||hillLights)&&here===first&&!nightSight;
    // The river walk is near Qingyun, outside the museum's walk radius.
    // Make the planned trip to the market district before a long break.
    const earlyArrival=here.id==='gy-museum'&&nightSight?.id==='gy-qingyun'&&day.auto&&day.kind==='full'&&
      pace!=='Relaxed'&&cursor+180<=1050&&ride(here,nightSight,day).minutes<=30?
      move('dinner-area',nightSight,t('To the Qingyun Market area','前往青云市集附近'),nightSight.mode):undefined;
    const closeToEvening=stayUntilDusk||nightSight&&(here.id==='huaqing'||ride(here,nightSight,day).minutes<=30);
    const quarter=visited.find(s=>s.id==='muslim-quarter');
    stay.meals.quarter=!!quarter;
    if(quarter&&here!==quarter)move('dinner-area',quarter,t('To the Muslim Quarter','前往回民街'));
    const home=here!==hotel?ride(here,hotel,day,visited.at(-1)?.mode):undefined;
    const longReturn=home&&!stayUntilDusk&&!nightSight&&
      (home.minutes>=300||home.rail&&cursor>=990&&cursor+home.minutes>1200);
    const far=!longReturn&&!quarter&&here!==hotel&&!closeToEvening&&(ride(here,hotel,day,visited.at(-1)?.mode).minutes>30||
      cursor<=1005&&nearby(here,[...day.options,...walks].filter(s=>!s.place?.outing&&!used.has(s.id)),day)
        .filter(o=>o.trip.minutes*(day.auto&&items.at(-1)?.stop?.suggested?1:2)+15<=1050-cursor).length<3);
    // Check the district before taking a long ride home. One nearby
    // activity can share the return journey, with no second round trip.
    if(far&&day.auto&&day.firstVisit&&day.kind==='full'&&here.point&&cursor+145+ride(here,hotel,day).minutes<=1050){
      here=fillBreak(items,{id:'free:home',kind:'free',fixed:true,start:cursor,end:1050,anchor:here,
        title:t('Free time','自由时间'),context:'',details:[]},day,lang,used,hotel);
      cursor=items.at(-1)!.end;
    }
    if(far&&here!==hotel)move('return',hotel,t('Back to the hotel','返回酒店'),visited.at(-1)?.mode,undefined,true);
    // With a shorter meal, finish at the same time as a Balanced day
    // so there isn't a second long wait at the evening entrance.
    const dinnerAt=longReturn?1020:nightSight&&day.auto&&day.kind==='full'?Math.max(1050,1100-mealtime):1050;
    if(cursor<1320||day.kind==='full')meal('dinner',quarter?t('Muslim Quarter','回民街'):here.area??here.name,Math.max(cursor,dinnerAt));
    if(longReturn){
      move('return',hotel,t('Back to the hotel','返回酒店'),visited.at(-1)?.mode,undefined,true);
      put('evening','evening',20,t('Rest at the hotel','在酒店休息'),area,{details:line(t('Hotel area','住宿区域'),area)});
    }else if(stayUntilDusk){
      const note=villageLights?t('Stay for the lights only if the last shuttle connects with your ride back.','先确认末班接驳车能赶上返程，再留下看寨子亮灯。'):
        t('Look for lanterns outside the teahouses and check the last bus before you stay.','沿茶楼看灯笼，先确认末班公交时间。');
      put('evening','evening',25,villageLights?t('Village lights','苗寨灯火'):t('Teahouse lanterns','茶楼灯笼'),here.name,
        {to:'dusk:'+first!.id,pin:here.pin,walk:.3,details:line(t('Evening','晚上'),note)});
    }else if(nightSight){
      const s=nightSight,id='visit:'+s.id;
      // If no outing took us away, the earlier ride is the visit's only transfer.
      if(earlyArrival&&here===s)earlyArrival.id='move:'+s.id;
      else move('move:'+s.id,s,t('To ','前往')+s.name,s.mode);
      const begin=Math.max(cursor,19*60,s.open??0);
      const endBy=Math.min(s.close??1350,1410-ride(s,hotel,day).minutes);
      const duration=timing[id]?.minutes??Math.max(20,Math.min(s.minutes,endBy-begin));
      if(begin>(s.entry??1440)||begin+duration>endBy)conflict(id,t(s.name+' leaves too little time to get home.',s.name+'游览结束后，返程时间不足。'),s);
      put(id,'evening',duration,s.name,s.area+' · '+n(duration),{stop:s,pin:s.pin,to:s.id,cost:s.cost,
        walk:duration*(answers.mobility?0.005:slow?.008:.012),visitMinutes:duration,details:visitDetails(s,lang,duration,date,printing)},begin);
      if(s.place?.reservation||s.guide?.ahead)book.push(...line(s.name,bookedDate(nextDate(date,-(s.guide?.ahead??14)),z)));
    }else if(cursor<1360||day.kind==='full'){
      const easy=arrival||!!leg||slow;
      const length=easy||cursor>1380?25:45;
      const planned=items.flatMap(r=>r.stop?[r.stop]:[]);
      const sheltered=rainOptions(day,planned,stay.rain,stay.previousRain);
      const onlyRain=sheltered.length===1?sheltered[0]?.id:undefined;
      // Include a slightly longer transfer on active days. The return
      // must still fit, and the only indoor fallback stays available.
      const limit=pace==='Relaxed'?30:45;
      const driven=items.reduce((sum,r)=>sum+(r.mode==='taxi'?r.end-r.start:0),0);
      const option=nearby(here,walks.filter(s=>s.night&&(!day.firstVisit||!s.indoor)&&!used.has(s.id)&&s.id!==onlyRain),day,limit)
        .sort((a,b)=>a.trip.km!-b.trip.km!)
        .find(({s,trip})=>{
          const back=ride(s,hotel,day),home=back.minutes;
          const car=(trip.mode==='taxi'?trip.minutes:0)+(back.mode==='taxi'?home:0);
          const direct=here===hotel?0:ride(here,hotel,day);
          if(day.firstVisit&&driven+car>120&&car>(direct&&direct.mode==='taxi'?direct.minutes:0))return false;
          return cursor+trip.minutes+length+home<1350&&home<=Math.max(35,limit);
        })?.s;
      if(option){
        used.add(option.id);
        const extension=day.firstVisit?undefined:nearby(option,walks.filter(s=>s.id.startsWith('lane-')&&!used.has(s.id)),day)
          .find(o=>o.trip.mode==='walk'&&o.trip.minutes<=15);
        move('night',option,t('To ','前往')+option.name);
        put('evening','evening',length,option.name,option.area,{pin:option.pin,to:option.id,
          details:[...line(option.en,option.zh),...line(t('Evening','晚上'),option.night),
            ...line(t('Nearby on foot','附近步行可达'),extension&&extension.s.name+' · '+n(extension.trip.minutes))],walk:easy?.4:1});
      }else{
        if(here!==hotel)move('return',hotel,t('Back to the hotel','返回酒店'),visited.at(-1)?.mode,undefined,true);
        put('evening','evening',length,t('Rest at the hotel','在酒店休息'),area,{details:line(t('Hotel area','住宿区域'),area)});
      }
    }
    if(here!==hotel)move(far?'after-night':'return',hotel,t('Back to the hotel','返回酒店'),undefined,undefined,true);
    if(cursor>1440&&!arrival&&!(leg&&leg.minutes>=1200))conflict('end',t('The last stop runs past midnight.','最后一项会跨到第二天。'));
  }
  for(const row of items){
    const stop=row.stop;
    if(stop?.close!==undefined&&row.end>stop.close)
      conflict('visit:'+stop.id,t(stop.name+' closes at '+clock(stop.close)+'.',stop.name+' 于 '+clock(stop.close)+' 关闭。'),stop);
  }
  visited.splice(0,visited.length,...items.flatMap(r=>r.stop&&!r.continuation?[r.stop]:[]));
  day.options=day.options.filter(s=>!used.has(s.id));
  const available=(s:Stop)=>!s.closed&&!visited.some(v=>v.id===s.id)&&!items.some(r=>r.kind==='evening'&&r.to===s.id);
  const indoor=rainOptions(day,visited,stay.rain,stay.previousRain).find(available);
  const rainStop=indoor??(!day.rain||visited.some(s=>s.pin===day.rain)?walks.find(s=>available(s)&&(s.indoor||s.show)):undefined);
  // Use the same reserved indoor venue as the scheduler, before its
  // address is formatted for display. Never offer the rain plan itself.
  offerIdeas(items,day,lang,rainStop?new Set([...used,rainStop.id]):used);
  if(rainStop){
    const {name,area,pin,place,id}=rainStop;
    const label=rainStop.night?name+' · '+area:z?pin:name+' · '+pin;
    day.rain=label+(rainStop.show?t(' · check performance times',' · 先确认演出场次'):place?.hours?'':t(' · check opening times',' · 先确认开放时间'));
    stay.rain.set(id,(stay.rain.get(id)??0)+1);
    stay.previousRain=id;
  }
  const sum=items.reduce<Band>((a,i)=>[a[0]+(i.cost?.[0]??0),a[1]+(i.cost?.[1]??0)],[0,0]);
  const walking=Math.round(items.reduce((v,i)=>v+(i.walk??0),0)*10)/10;
  const summary=leg?leg.from+' → '+leg.to+(leg.sameDayReturn?' → '+leg.from:''):[base,...visited.filter(s=>!day.firstVisit||s.place).map(s=>s.name)].join(' · ');
  if(departure&&items.at(-1)!.end>departing)conflict('departure',t('This plan reaches the terminal too late for '+clock(departing)+'.','按当前安排，来不及赶上 '+clock(departing)+' 的班次。'));
  const easier=day.firstVisit&&day.city?[...visited].reverse().find(s=>!Number.isFinite(rank(day.city!,s.id))):undefined;
  const drop=visited.length>1?(easier??visited.at(-1))?.name:items.find(i=>i.kind==='evening'&&i.to)?.title??visited[0]?.guide?.steps.at(-1)?.name[+z];
  const byTrain=items.some(i=>i.kind==='move'&&i.mode==='train');
  const bring=[arrival||departure||leg||byTrain||visited.some(s=>s.guide?.passport||s.place?.reservation)?t('Original passport','护照原件'):undefined,
    leg||departure||byTrain?t('Ticket','车票或机票'):undefined,visited.length?t('Water','饮用水'):undefined,
  ].filter(Boolean).join(' · ');
  const personal=[answers.childAges?.length?t('Snacks for children','儿童零食'):undefined,
    answers.mobility?t('Step-free entrance details','无障碍入口信息'):undefined].filter(Boolean).join(' · ');
  const advice=dayTripNote(day,items,z);
  // Keep the overnight suggestion in one place. The original village
  // description already includes it, even on trips without a long ride.
  if(advice.length){
    const village=items.find(r=>r.stop?.id==='gy-xijiang');
    const highlight=village?.details.find(l=>l.value===village.stop?.note);
    if(highlight)highlight.value=t('The lights at night are the highlight.','夜晚灯火最美。');
  }
  const notes:Info[]=[...advice,...line(t('Bring','随身物品'),bring),...line(t('For your group','同行准备'),personal).map(l=>({...l,personal:true})),...line(t('Rain alternative','雨天备选'),day.rain),...line(t('If tired, skip','累了可略过'),drop),...book];
  return {day,items,conflicts,summary,rainStop,walking,cost:day.costs?sum:undefined,notes,book,visited};
}
export type Timeline=ReturnType<typeof dayTimeline>;
