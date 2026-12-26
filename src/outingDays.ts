import {line,min,minute,modes,visitDetails,type Info} from './dayDetails';
import type {DayModel,Stop} from './dayModel';
import type {Conflict,TimelineItem} from './dayTimeline';
import {nearby} from './dayLocal';
import {ride} from './dayTravel';
import {toChinese,type Language} from './language';
import {commonHours,outingLunch,type sideTrip} from './outingPlan';
import {allowances,transferDay,type Append} from './outingTransport';

export const outingNotes=(zh:boolean)=>line(zh?'行程示例':'Example day',zh?
  '以下为建议时段。预订前请核实开放时间、接驳和末班返程。':
  'Suggested times only. Check opening hours, connections and the last return before booking.');

// A visit keeps its saved ID, its full editable duration and a single ticket.
// Lunch can split the visible interval without creating a second admission.
export function outingDay(day:DayModel,away:ReturnType<typeof sideTrip>,lang:Language,used:Set<string>){
  const z=lang==='zh',t=(en:string,zh:string)=>z?zh:en;
  const items:TimelineItem[]=[],conflicts:Conflict[]=[],book:Info[]=[];
  const notes=outingNotes(z);
  const {base,stops,timing}=day,first=stops[0],pair=stops.length===2;
  const hotel={name:day.area,hotel:true,point:day.point};
  let cursor=0;
  const put:Append=(id,kind,minutes,title,context,extra)=>{
    items.push({id,kind,start:cursor,end:cursor+minutes,title,context,details:[],fixed:true,...extra});
    cursor+=minutes;
  };
  const free=(until:number,where:string)=>{
    if(cursor<until)put('free-'+cursor,'free',until-cursor,t('Free time','自由活动'),where);
  };
  const dinner=(where:string)=>{
    free(1080,where);
    put('dinner','dinner',60,t('Dinner','晚餐'),where);
  };
  const flexible=t('Flexible time for the connection. Confirm the route with the operator.','接驳预留时段可调整，请向运营方核实路线。');
  function connection(s:Stop,returning=false){
    const minutes=allowances[s.id];
    if(minutes){
      const check=['badaling','mount-qingcheng','dujiangyan','wuzhen'].includes(s.id)?
        t('Check trains on 12306 and confirm the connection.','请在 12306 查车次并确认接驳。'):t('Check the connection with the operator.','请向运营方核实接驳。');
      const duration=min(minutes,z);
      return {minutes,context:t('Our allowance is about '+duration+' each way. ','建议单程预留约 '+duration+'。')+check};
    }
    if(s.id==='chimelong-ocean-kingdom'&&returning)return {minutes:40,context:t(
      'Check the bus and train back to Zhuhai station, or arrange a taxi.','请查回珠海站的公交和火车，或预约出租车。')};
    if(s.id==='chimelong-ocean-kingdom')return {minutes:40,context:t(
      'From Zhuhai station, allow about 30 min by taxi or about 20 min by train to Zhuhai Changlong, then a bus. Check the return.',
      '从珠海站乘出租车约 30 分钟，或乘火车约 20 分钟至珠海长隆站再转公交。请核对返程。')};
    // Never measure a ride from Chengdu to a mountain or from Guangzhou to
    // a Zhuhai park. Only local, confirmed door-to-district legs use ride().
    if(!away&&s.point&&hotel.point){
      const leg=ride(hotel,s,day,s.mode);
      return {minutes:leg.minutes,mode:leg.mode,km:leg.km,context:modes[leg.mode][+z]+' · '+
        t('Estimate · ','预估 · ')+min(leg.minutes,z)+t('. Check traffic.','，请核对路况。')};
    }
    if(returning)return {minutes:60,context:t('Check the last return and pickup point. ','请确认末班返程和上车点。')+flexible};
    const hint=s.id==='ocean-park'?t('South Island Line · Ocean Park. ','南港岛线海洋公园站。'):
      s.id==='mount-emei'?t('Check your mountain bus slot at Baoguo. ','在报国寺片区确认上山车次和时段。'):
      s.id==='huanglong'?t('Check the bus to Huanglong. ','核实黄龙景区班车。'):t('Confirm the pickup point with your hotel. ','请向住宿处确认上车点。');
    return {minutes:60,context:hint+flexible};
  }
  const lunch=(where:string,duration=50)=>put('lunch','lunch',duration,t('Lunch','午餐'),where);
  function visit(s:Stop){
    const id='visit:'+s.id,edit=timing[id],length=edit?.minutes??s.minutes;
    const start=edit?.at??Math.max(cursor,s.open??0);
    if(start<cursor)conflicts.push({id,stop:s,message:t('The connection needs more time. Move this visit later.','接驳时间不足，请推迟游览。')});
    free(start,s.area);
    const park=s.place?.outing?.park;
    const meal=pair?0:outingLunch(cursor,length,!!park);
    const before=meal?Math.max(30,750-cursor):length;
    const context=t('Suggested visit. ','建议游览时段。')+(park?t('Check today’s opening and closing times with the park.','请向园方核对当天开园和闭园时间。'):
      t('Check admission and hours.','请核对入场要求和开放时间。'));
    if(s.closed){
      conflicts.push({id,stop:s,message:t('Closed on this date. Choose another day.','当天不开放，请改选日期。')});
      return;
    }
    put(id,'visit',before,s.name,context,{stop:s,pin:s.pin,cost:s.cost,fixed:false,visitMinutes:length,
      details:[...visitDetails(s,lang,length,day.date,!!day.printing),...line(t('Travel tip','出行提示'),s.note)]});
    if(s.place?.reservation)book.push(...line(s.name,z?toChinese(s.place.reservation):s.place.reservation));
    if(before<length){
      lunch(park?t('Inside the park','园内用餐'):t('At the sight or bring a packed lunch.','就地用餐或自备午餐。'),meal);
      put('resume:'+s.id,'visit',length-before,t('Continue · ','继续游览 · ')+s.name,context,{continuation:true});
    }
    const window=commonHours(s.id);
    if(start<(s.open??window?.open??0)||start>(s.entry??1440)||cursor>(s.close??window?.close??1440))
      conflicts.push({id,stop:s,message:t('This visit falls outside the available hours. Change the time or date.','游览超出可用时间，请更改时间或日期。')});
  }
  if(away&&away.stage!=='visit'){
    const out=away.stage==='out',stay=away.place.outing!.stay;
    cursor=stay==='zhangye'||!out&&stay==='aba'?390:450;
    const {area,altitude}=transferDay(away.place,out,z,put);
    if(stay==='emei'||stay==='zhuhai'){
      free(870,area);
      const walk=!out&&nearby(hotel,(day.walks??[]).filter(s=>s.note&&!used.has(s.id)),day,30)[0];
      if(walk){
        used.add(walk.s.id);
        put('afternoon-out','move',walk.trip.minutes,t('To ','前往')+walk.s.name,t('Estimated journey','预计路程'),{mode:walk.trip.mode});
        put('afternoon','free',walk.s.minutes,walk.s.name,walk.s.note!,{pin:walk.s.pin,to:walk.s.id});
        put('afternoon-back','return',walk.trip.minutes,t('Back for your bags','返回取行李'),t('Estimated journey','预计路程'),{mode:walk.trip.mode});
      }else put('afternoon','free',120,out?t('Easy afternoon','轻松的下午'):t('Afternoon in ','下午游览')+area,
        out?t('Settle in and take a short walk near your stay.','安顿好后在住处附近走走。'):
        t('Leave bags first. Choose a neighbourhood walk or a café.','先安顿行李，在附近街区散步或找家咖啡馆休息。'));
    }
    dinner(area);
    put('evening','evening',60,altitude?t('Early rest at altitude','高海拔地区，早点休息'):t('Free evening','晚上自由活动'),area);
  }else if(first){
    const outward=connection(first),last=stops.at(-1)!;
    const preferred=day.start?minute(day.start):day.pace==='Relaxed'?600:540;
    const target=pair?510:first.place?.outing?.park?585:first.id==='badaling'?540:preferred;
    const requested=timing['visit:'+first.id]?.at;
    const start=requested??Math.max(first.open??commonHours(first.id)?.open??0,day.start?preferred:target);
    // Respect a booked afternoon entry and eat before it. Keep breakfast
    // and a named free morning instead of moving breakfast into the afternoon.
    const late=start>=750&&!pair;
    const leave=start-outward.minutes-(late?50:0);
    cursor=Math.min(leave-40,540);
    put('breakfast','breakfast',40,t('Breakfast','早餐'),day.area);
    free(leave,day.area);
    const {minutes,context,...leg}=outward;
    put('out','move',minutes,t('To ','前往')+first.name,context,leg);
    if(late)lunch(first.area);
    visit(first);
    if(pair){
      lunch(first.area,45);
      put('change','move',45,t('To ','前往')+last.name,flexible);
      visit(last);
    }else if(!items.some(r=>r.kind==='lunch')){
      free(690,first.area);
      lunch(first.area);
    }
    const {minutes:back,context:tip,...returnLeg}=connection(last,true);
    const disney=first.id==='shanghai-disneyland'||first.id==='hong-kong-disneyland';
    // This is flexible park time, never a performance time. Keep edited
    // late visits and the entire return ride within the usual 22:30 limit.
    const stayLate=disney&&Math.max(1080,cursor)+150+back<=1350;
    if(stayLate){
      dinner(t('Inside the park','园内用餐'));
      put('evening','evening',90,t('Free time in the park','园内自由活动'),
        t('Stay for the evening show if it runs today. Check closing time and the last ride back.',
          '如果当天有夜间演出，可以留下来看。请确认闭园时间和返程末班车。'));
    }
    put('return','return',back,away?t('Back to your stay','返回住宿处'):t('Back to ','返回')+base,tip,returnLeg);
    if(!stayLate)dinner(away?day.area:base);
    const option=!stayLate&&!away&&cursor<=1200&&nearby(hotel,(day.walks??[]).filter(s=>s.night&&!used.has(s.id)),day,30)[0];
    if(option){
      const {s,trip}=option;
      used.add(s.id);
      put('night','move',trip.minutes,t('To ','前往')+s.name,t('Estimated journey','预计路程'),{mode:trip.mode});
      put('evening','evening',40,s.name,s.night!,{pin:s.pin,to:s.id});
      put('after-night','return',trip.minutes,t('Back to the hotel','返回酒店'),t('Estimated journey','预计路程'),{mode:trip.mode});
    }else if(!stayLate)put('evening','evening',45,t('Rest at the hotel','在酒店休息'),day.area);
  }
  if(cursor>1440||items[0]&&items[0].start<0)conflicts.push({id:'end',message:t('The plan crosses midnight. Check the visit time.','行程跨日，请调整游览时间。')});
  const paid=stops.flatMap(s=>s.cost?[s.cost]:[]);
  const cost=paid.length===stops.length&&paid.length?paid.reduce<[number,number]>((sum,b)=>[sum[0]+b[0],sum[1]+b[1]],[0,0]):undefined;
  notes.push(...book);
  return {day,items,conflicts,summary:[...new Set([base,...stops.map(s=>s.name)])].join(' · '),rainStop:undefined,walking:0,
    cost:day.costs?cost:undefined,notes,book,visited:stops.filter(s=>!s.closed)};
}
