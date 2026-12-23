import {clock,estimateText,line,mealDetails,min,minute,modes,visitDetails,type Info,type Meal} from './dayDetails';
import {dayModel,distance,scale,type DaySource,type Mode,type Stop} from './dayModel';
import {nextDate} from './planner';
import {money} from './regionBudget';
import type {Band} from './estimate';
import type {Language} from './language';
import type {Guides,Point} from './sightGuides';
import {gateOptions,wayfinding} from './wayfinding';

export type ItemKind=Meal|'free'|'leave'|'move'|'visit'|'rest'|'evening'|'return'|'pack'|'luggage'|'station'|'journey'|'checkin'|'arrival';
export type TimelineItem={
  id:string;kind:ItemKind;start:number;end:number;title:string;context:string;details:Info[];
  stop?:Stop;mode?:Mode;pin?:string;from?:string;privatePin?:boolean;cost?:Band;walk?:number;
  waiter?:string;order?:string;fixed?:boolean;continuation?:boolean;visitMinutes?:number;to?:string;
};
type Extra=Partial<Omit<TimelineItem,'id'|'kind'|'start'|'end'|'title'|'context'>>;
export type Conflict={id:string;message:string;stop?:Stop};
type PointOfInterest={name:string;point?:Point;pin?:string;hotel?:boolean;area?:string;place?:Stop['place'];guide?:Stop['guide'];revisit?:boolean};
const round=(n:number)=>Math.ceil(n/5)*5;
function ride(from:PointOfInterest,to:PointOfInterest,slow:boolean,preferred?:Mode,minutes?:number){
  const km=from.point&&to.point?distance(from.point,to.point):undefined;
  const mode=preferred??(km!==undefined&&km>0&&km<=(slow?.35:1.25)?'walk':'taxi');
  const speed=mode==='train'?125:mode==='bus'?(km&&km>30?60:35):mode==='walk'?(slow?2.5:4):mode==='ferry'?25:km&&km>18?45:24;
  const time=minutes??(km===undefined?25:round(km*1.25/speed*60+(mode==='walk'?0:mode==='train'?45:12)));
  return {mode,km,minutes:Math.max(5,time)+(slow&&mode!=='walk'?10:0)};
}

// All times are minutes on a single local clock. Early overnight departures
// and late hotel arrivals can cross midnight without wrapping the sequence.
export function dayTimeline(source:DaySource,index:number,lang:Language='en',guides:Guides={}){
  const day=dayModel(source,index,lang,guides);
  const {base,area,answers,pace,slow,stops,leg,timing,date,arrival,departure}=day;
  const z=lang==='zh',t=(en:string,zh:string)=>z?zh:en;
  const hotel:PointOfInterest={name:area,point:day.endPoint??day.point,pin:day.hotel??day.areaPin,hotel:true};
  const items:TimelineItem[]=[],conflicts:Conflict[]=[],book:Info[]=[];
  const n=(m:number)=>min(m,z);
  const preferred=day.start?minute(day.start):pace==='Relaxed'?600:pace==='Full'?480:540;
  const restTime=slow?35:pace==='Relaxed'?30:pace==='Full'?15:20;
  const mealtime=slow||pace==='Relaxed'?65:pace==='Full'?40:50;
  const arrivalMinute=arrival&&answers.arrivalTime?minute(answers.arrivalTime):arrival?780:undefined;
  const departing=departure&&answers.departureTime?minute(answers.departureTime):Math.max(1080,preferred+510);
  const departureMode=/station|rail|train|火车|高铁|站/i.test(answers.departurePoint??'')?'train':'flight';
  const wait=(mode:Mode)=>mode==='flight'?(slow?180:150):slow?90:75;
  const leaveFor=departureMode==='flight'?60:35;
  const buffer=wait(departureMode);
  const cutoff=departing-buffer-leaveFor-(slow?10:0);
  const prep=slow?50:35;
  const start=arrivalMinute??(leg?Math.min(preferred-45,leg.minutes>540?330:450):
    departure?Math.min(preferred-45,cutoff-prep):preferred-(slow?45:35));
  let cursor=start,here=day.endPoint?{...hotel,point:day.point}:hotel;
  if(day.endPoint&&day.point&&distance(day.endPoint,day.point)===0)here=hotel;
  let roomAvailable=!arrival;
  function conflict(id:string,message:string,stop?:Stop){
    if(!conflicts.some(c=>c.id===id))conflicts.push({id,message,stop});
  }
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
      items.push({id:'free:'+id,kind:'free',fixed:true,start:previous.end,end:begin,
        title:t('Free time','自由时间'),context:[n(gap),suggestion].filter(Boolean).join(' · '),
        details:line(t('Next','下一项'),clock(begin)+' · '+title)});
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
    const {cost,waiter,order,details}=mealDetails(leg&&kind==='breakfast'?origin:day,kind,where,lang);
    put(kind,kind,kind==='breakfast'?(slow?45:35):mealtime,title,where,{cost,waiter,order,details},earliest);
  }
  function move(id:string,to:PointOfInterest,title:string,preferred?:Mode,minutes?:number,back=false){
    const trip=ride(here,to,slow,preferred,minutes);
    const mode=trip.mode,label=modes[mode][z?1:0];
    // Allocate part of the existing daily transit reserve by journey length.
    // No tariff, live fare, hotel coordinates or station coordinates assumed.
    const length=timing[id]?.minutes??trip.minutes;
    const cost:Band|undefined=mode==='walk'?[0,0]:day.costs&&scale(day.costs.local,Math.max(.2,length/75));
    const context=label+' · '+n(length)+' · '+t('est.','估算');
    const km=trip.km===undefined?undefined:trip.km.toFixed(1)+t(' km · straight line',' 公里 · 直线');
    const gates=id.startsWith('move:')?gateOptions(id.slice(5),z):undefined;
    const approach=to.pin&&to.guide&&!gates&&!to.revisit?wayfinding(to.pin,z)?.tip:undefined;
    const row=put(id,back?'return':'move',trip.minutes,title,context,{
      mode,cost,from:here.hotel?undefined:here.pin,pin:to.pin,privatePin:to.hotel&&!!day.hotel,to:to.name,
      walk:mode==='walk'?(trip.km??0)*1.25:0,
      details:[...line(label,estimateText(length,cost,day.currency,z)),...line(t('Route','路线'),here.name+' → '+to.name),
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
    put('pack','pack',prep-15,t('Pack and check out','收拾行李并退房'),leg?.from??area,
      {details:line(t('Room check','离房检查'),t('Safe, chargers, room keys','保险箱、充电器、房卡'))});
    put('bags','luggage',15,t('Luggage','行李'),leg?.from??area,
      {details:line(t('Keep with you','随身携带'),t('Passport, tickets, medication','护照、车票和常用药'))});
  }
  function checkIn(){
    move('hotel',hotel,t('To the hotel','前往酒店'),'taxi',arrival?50:30);
    put('checkin','checkin',slow?40:30,t('Check in','办理入住'),area,{pin:day.hotel,privatePin:true,
      details:[...line(t('Hotel area','住宿区域'),area),...line(t('Hotel','酒店'),day.hotel),
        ...line(t('At reception','前台确认'),t('Passport, luggage storage and pickup point','护照、行李寄存与接车点'))]});
  }
  if(arrivalMinute!==undefined){
    const where=answers.arrivalPoint??base;
    put('arrival','arrival',30,t('Arrive in ','抵达')+base,where,{fixed:true,details:[
      ...line(t('Arrival','抵达'),where),...line(t('Into town','进城交通'),day.airport)]});
    put('bags','luggage',25,t('Collect luggage','提取行李'),where,{details:line(t('Baggage claim','行李提取'),where)});
    here={name:where};
    checkIn();
    if(day.start)cursor=Math.max(cursor,preferred);
  }else if(leg){
    if(leg.minutes<660)meal('breakfast',leg.from);
    pack();
    here={name:leg.from};
    const air=leg.mode==='flight';
    move('terminal',{name:leg.leaving??leg.from,pin:leg.leaving?.split(' · ').at(-1)},
      air?t('To the airport','前往机场'):leg.mode==='ferry'?t('To the pier','前往码头'):t('To the station','前往车站'),'taxi',air?60:35);
    station(leg.mode,leg.leaving);
    const journey=leg.from+' → '+leg.to;
    const onboard=cursor<=780&&cursor+leg.minutes>=780?mealDetails(origin,'lunch',leg.from,lang,true):undefined;
    const cost=leg.cost&&onboard?.cost?[leg.cost[0]+onboard.cost[0],leg.cost[1]+onboard.cost[1]] as const:leg.cost;
    put('journey','journey',leg.minutes,journey,modes[leg.mode][+z]+' · '+n(leg.minutes)+' · '+t('est.','估算'),{
      mode:leg.mode,cost,waiter:onboard?.waiter,order:onboard?.order,details:[...line(t('Travel estimate','交通估算'),leg.note??n(leg.minutes)),
        ...line(t('Station examples · check your ticket','车站示例 · 请对照车票'),[leg.leaving,leg.arriving].filter(Boolean).join(' → ')),
        ...line(t('Travel budget','交通预算'),leg.cost&&money(day.currency,leg.cost)),
        ...line(t('Packed lunch','自备午餐'),onboard&&leg.from),...onboard?.details??[]]});
    book.push(...line(t('Check transport','核对交通'),nextDate(date,'trip' in source?-15:-14)+' · '+journey));
    here={name:leg.arriving??leg.to};
    if(!departure)checkIn();
  }else{
    if(!departure||cursor+prep+45<=cutoff)meal('breakfast',area);
    if(!departure&&stops.length)put('leave','leave',5,t('Leave the hotel','离开酒店'),area,
      {details:line(t('First destination','第一站'),stops[0]?.pin)});
  }
  let lunch=items.some(i=>i.kind==='journey'&&i.waiter);
  if((arrival||leg)&&cursor<=810&&!lunch&&!departure){
    meal('lunch',area,Math.max(cursor,690));lunch=true;
  }
  function rest(){
    put('rest','rest',restTime,slow?t('Seated break','坐下休息'):t('Coffee or rest','咖啡或小憩'),here.name,
      {details:line(t('Break','休息'),here.name+' · '+n(restTime))});
  }
  const visited:Stop[]=[];
  for(const [position,stop] of stops.entries()){
    const id='visit:'+stop.id;
    if(stop.closed){
      conflict(id,t(stop.name+' is usually closed on this date.',stop.name+'在这一天通常不开放。'),stop);continue;
    }
    const stored=timing[id];
    const minutes=stored?.minutes??(slow&&stops.length>1?Math.min(stop.minutes,120):stop.minutes);
    const before=items.length,prior=here,previous=cursor,hadLunch=lunch;
    const arriveBy=departure?cutoff-prep:1320;
    if(visited.length===1&&!items.some(i=>i.kind==='rest'))rest();
    const afterLunch=cursor+mealtime+ride(here,stop,slow,stop.mode).minutes;
    const lunchFits=afterLunch<=Math.min(stop.entry??1440,(stop.close??1440)-45);
    if(!lunch&&visited.length&&cursor>=645&&lunchFits){
      meal('lunch',here.area??here.name,Math.max(cursor,675));lunch=true;
    }
    const go='move:'+stop.id;
    move(go,stop,t('To ','前往')+stop.name,stop.mode);
    const afternoon=stop.late&&!stops[position+1]&&!timing.local&&!stored?960:0;
    let begin=Math.max(cursor,stop.open??0,stored?.at??afternoon);
    const long=!lunch&&minutes>=300&&begin<870;
    const next=stops[position+1];
    const nextDeadline=next?Math.min(next.entry??1440,(next.close??1600)-45):Infinity;
    const tight=!!next&&begin+minutes+mealtime+restTime+ride(stop,next,slow,next.mode).minutes>nextDeadline;
    if(!arrival&&!leg&&!lunch&&!long&&!tight&&lunchFits&&begin>=750&&begin+minutes>870&&!departure){
      meal('lunch',stop.area,Math.max(cursor,675));lunch=true;begin=Math.max(begin,cursor);
    }
    const gap=long?(timing.lunch?.minutes??mealtime)+(timing.rest?.minutes??restTime):0;
    const back=ride(stop,hotel,slow,stop.mode).minutes;
    const reserve=departure?back:day.kind==='full'?back+mealtime+restTime+105:back;
    const limit=next&&tight&&!stored?nextDeadline-restTime-ride(stop,next,slow,next.mode).minutes:Infinity;
    const latest=Math.min(stop.close??1440,arriveBy-(departure?reserve:0),1440-reserve,limit);
    // With a late start, use a shorter route through the same stops. Never
    // shorten an explicit edit silently, or schedule after the last entry.
    let length=minutes;
    if(!stored&&begin+length+gap>latest)length=Math.max(0,latest-begin-gap);
    if(begin>(stop.entry??1440)||length<Math.min(45,minutes)||begin+length+gap>latest){
      items.length=before;cursor=previous;here=prior;lunch=hadLunch;
      conflict(id,departure?t(stop.name+' leaves too little time to reach your departure.',stop.name+'会挤占离程交通时间。'):
        t(stop.name+' won’t fit before '+clock(Math.min(latest,stop.entry??latest))+'.',stop.name+'无法安排在 '+clock(Math.min(latest,stop.entry??latest))+' 之前。'),stop);
      continue;
    }
    if(stored?.at!==undefined&&stored.at<begin)conflict(id,t(stop.name+' can start at '+clock(begin)+' after travel and opening time.',stop.name+'考虑交通与开放时间，最早从 '+clock(begin)+' 开始。'),stop);
    const first=long?Math.min(length-15,Math.max(90,750-begin)):length;
    const details=visitDetails(stop,lang,length);
    const subtitle=[stop.revisit?t('Optional return','可选再访'):stop.suggested?t('Suggested','建议'):undefined,stop.area,n(length)].filter(Boolean).join(' · ');
    const row=put(id,'visit',length,stop.name,subtitle,{stop,visitMinutes:length,pin:stop.pin,details,cost:stop.cost,
      walk:length*(answers.mobility?0.005:slow?.008:.012)},begin);
    if(long){
      cursor=row.end=row.start+first;
      meal('lunch',stop.area);lunch=true;rest();
      put('resume:'+stop.id,'visit',length-first,t('Continue · ','继续 · ')+stop.name,n(length-first),{
        stop,pin:stop.pin,continuation:true,fixed:true,details:line(t('Continue at','继续游览'),stop.name+' · '+stop.pin)});
    }
    visited.push(stop);
    const reviewDays=stop.guide?.ahead??(stop.place?.id==='palace'?7:14);
    if(stop.place?.reservation||stop.access||stop.guide?.ahead)book.push(...line(stop.name,nextDate(date,-reviewDays)+
      (stop.guide?.ahead?t(' · up to '+stop.guide.ahead+' days ahead',' · 最多提前 '+stop.guide.ahead+' 天') : t(' · review',' · 建议核对'))));
  }
  if(departure){
    if(here!==hotel&&!leg)move('return',hotel,t('Back to the hotel','返回酒店'),undefined,undefined,true);
    if(!leg&&!arrival&&cursor+prep<=cutoff)pack();
    else if(arrival&&cursor+prep<=cutoff)put('checkout','pack',prep,t('Check out','办理退房'),area);
    if(cursor>cutoff)conflict('departure',t('This plan reaches the terminal too late for '+clock(departing)+'.','按当前安排，来不及赶上 '+clock(departing)+' 的班次。'));
    if(cursor+mealtime<=cutoff&&cursor>=650&&!lunch)meal('lunch',here.area??here.name);
    cursor=Math.max(cursor,cutoff);
    const point=answers.departurePoint;
    const title=departureMode==='train'?t('To the station','前往车站'):t('To the airport','前往机场');
    const moveOut=move('out',{name:point??title,pin:point},title,'taxi',leaveFor);
    moveOut.privatePin=true;
    station(departureMode,point);
  }else{
    if(!lunch&&(day.kind==='full'||day.kind==='free'||cursor<845))meal('lunch',here.area??here.name,Math.max(cursor,705));
    if(!items.some(i=>i.kind==='rest')&&(day.kind==='full'||day.kind==='free'||cursor<1000))rest();
    const far=here!==hotel&&ride(here,hotel,slow,visited.at(-1)?.mode).minutes>=75;
    if(far)move('return',hotel,t('Back to the hotel','返回酒店'),visited.at(-1)?.mode,undefined,true);
    if(cursor<1320||day.kind==='full')meal('dinner',here.area??here.name,Math.max(cursor,1050));
    if(cursor<1360){
      const easy=arrival||!!leg||slow;
      put('evening','evening',easy?25:45,easy?t('Easy evening','晚上放松'):t('Evening walk','傍晚散步'),here.name,
        {details:line(t('Evening','晚上'),here===hotel&&day.evening?day.evening:
          t('Short loop near ','在附近散步 · ')+here.name),walk:easy?.4:1});
    }
    if(here!==hotel)move('return',hotel,t('Back to the hotel','返回酒店'),visited.at(-1)?.mode,undefined,true);
    if(cursor>1440&&!arrival&&!(leg&&leg.minutes>=1200))conflict('end',t('The last stop runs past midnight.','最后一项会跨到第二天。'));
  }
  for(const row of items){
    const stop=row.stop;
    if(stop?.close!==undefined&&row.end>stop.close)
      conflict('visit:'+stop.id,t(stop.name+' closes at '+clock(stop.close)+'.',stop.name+' 于 '+clock(stop.close)+' 关闭。'),stop);
  }
  const sum=items.reduce<Band>((a,i)=>[a[0]+(i.cost?.[0]??0),a[1]+(i.cost?.[1]??0)],[0,0]);
  const walking=Math.round(items.reduce((v,i)=>v+(i.walk??0),0)*10)/10;
  const summary=leg?leg.from+' → '+leg.to:[base,...visited.map(s=>s.name)].join(' · ');
  if(departure&&items.at(-1)!.end>departing)conflict('departure',t('This plan reaches the terminal too late for '+clock(departing)+'.','按当前安排，来不及赶上 '+clock(departing)+' 的班次。'));
  const drop=visited.length>1?visited.at(-1)?.name:visited[0]?.guide?.steps.at(-1)?.name[+z]??items.find(i=>i.kind==='evening')?.title;
  const bring=[arrival||departure||leg||visited.some(s=>s.guide?.passport||s.place?.reservation)?t('Original passport','护照原件'):undefined,
    leg||departure?t('Ticket','车票或机票'):undefined,visited.length?t('Water','饮用水'):undefined,
  ].filter(Boolean).join(' · ');
  const personal=[answers.childAges?.length?t('Snacks for children','儿童零食'):undefined,
    answers.mobility?t('Step-free entrance details','无障碍入口信息'):undefined].filter(Boolean).join(' · ');
  const notes=[...line(t('Bring','随身物品'),bring),...line(t('For your group','同行准备'),personal).map(l=>({...l,personal:true})),...line(t('Rain alternative','雨天备选'),day.rain??(visited.length?
    t('Skip the walk near ','取消户外散步 · ')+visited.at(-1)!.name:undefined)),...line(t('If tired, skip','累了可略过'),drop),...book];
  return {day,items,conflicts,summary,walking,cost:day.costs?sum:undefined,notes,book,visited};
}
export type Timeline=ReturnType<typeof dayTimeline>;
