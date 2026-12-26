import {daytime} from './dayActivities';
import {daylightEnd} from './guideHours';
import {isNightSight,rank} from './signatures';
import type {Language} from './language';
import {rideBudget,type DayModel,type Stop} from './dayModel';
import {eveningOnly,nearby} from './dayLocal';
import {estimateText,line,min,modes,shortRideNote,visitDetails} from './dayDetails';
import {ride,type Location} from './dayTravel';
import type {Idea,TimelineItem} from './dayTimeline';

const street=(s:Stop)=>s.activity?s.activity==='street':!s.place||/\b(streets?|road|alleys?|hutongs?|lanes?)\b/i.test(s.en);

function ideas(gap:TimelineItem,day:DayModel,used:Set<string>,lang:Language,destination?:Location){
  const {start,end}=gap,origin=gap.anchor!;
  const local=[...day.all??[],...day.walks??[]];
  const explore=day.firstVisit&&start>=480&&end<=1060&&end-start>=75;
  const spareIndoor=explore&&day.indoor?.some(s=>!day.rain?.includes(s.pin)&&!s.closed&&!used.has(s.id));
  const key=(id:string)=>'extra:'+gap.id.slice(5)+':'+id;
  // Preserve a saved choice, but never send someone shopping to fill time.
  const options=nearby(origin,local.filter(s=>!used.has(s.id)&&!s.place?.reservation&&s.minutes<=180&&
    !s.show&&!s.closed&&(!s.indoor&&s.en!=='Quanyechang'||day.timing[key(s.id)]?.at!==undefined)&&
    (spareIndoor||!day.rain?.includes(s.pin))),day);
  return options.flatMap(({s:localStop,trip}):Idea[]=>{
    const s=explore?daytime(localStop,lang):localStop;
    const at=start+trip.minutes;
    const back=ride(s,destination??gap.bags?.hotel??origin,day,s.mode).minutes;
    if(gap.bags&&back>gap.bags.minutes)return [];
    const returnMinutes=gap.onward?0:back;
    const duration=Math.min(s.minutes,end-at-returnMinutes,(s.close??daylightEnd(s)??1320)-at);
    if(at<(s.open??0)||at>(s.entry??1440)||duration<(s.place&&!s.place.free?Math.min(60,s.minutes):s.place?20:10))return [];
    if(s.id==='food-tianjin'&&at>=660)return [];
    if(day.firstVisit&&s.id==='cs-xiejiaping'&&at<960)return [];
    if(eveningOnly(s)&&at<1020||day.firstVisit&&isNightSight(s.id)&&at<1140)return [];
    return [{stop:s,minutes:trip.minutes,mode:trip.mode,duration,returnMinutes,key:key(s.id)}];
  }).sort((a,b)=>(day.firstVisit&&day.city?rank(day.city,a.stop.id)-rank(day.city,b.stop.id):0)||
    Number(!a.stop.place)-Number(!b.stop.place)||Number(!a.stop.activity)-Number(!b.stop.activity)||
    Number(!a.stop.note)-Number(!b.stop.note)||
    b.duration-a.duration||a.minutes-b.minutes);
}

// Schedule before choosing the next meal or evening. An appointment at a
// specific place (including stored bags) needs the return journey as well.
export function fillBreak(items:TimelineItem[],gap:TimelineItem,day:DayModel,lang:Language,used:Set<string>,destination?:Location,reservedDrive=0){
  const z=lang==='zh',t=(en:string,zh:string)=>z?zh:en;
  // An outing edit stores every existing suggestion. Replay those choices
  // without generating another detour in a different gap.
  // A longer, unbooked afternoon can fit a second stop. Keep the last
  // stretch free when another visit would squeeze the next appointment.
  const atBags=gap.id==='free:pickup'&&items.some(r=>r.kind==='return');
  const dinnerHere=gap.id==='free:dinner'&&gap.anchor?.id==='muslim-quarter';
  const bagsInHand=day.leg?.shortHop&&day.departure&&items.some(r=>r.id==='pickup');
  const auto=!bagsInHand&&!day.leg?.sameDayReturn&&!dinnerHere&&!atBags&&day.auto&&day.pace!=='Relaxed'&&!Object.keys(day.timing).some(k=>k.startsWith('extra:'));
  let added=0;
  while(gap.end-gap.start>=45){
    const anchor=gap.anchor!;
    const options=ideas(gap,day,used,lang,destination);
    const selected=options.filter(o=>day.timing[o.key]?.at!==undefined)
      .sort((a,b)=>day.timing[a.key]!.at!-day.timing[b.key]!.at!)[0];
    const room=added===0||added===1&&gap.id==='free:dinner'&&gap.onward&&gap.end-gap.start>=120;
    const previous=items.at(-1)?.stop;
    const chosen=selected??(auto&&room?options.find(o=>{
      // An on-foot route can link the two different rivers in Chongqing.
      const connected=previous?.id==='lane-chongqing-5'&&o.stop.id==='lane-chongqing-2'&&o.mode==='walk'&&o.minutes<=20;
      if(previous?.activity&&previous.activity===o.stop.activity&&!connected)return false;
      if(o.stop.activity==='waterfront'&&o.stop.night&&day.kind==='travel')return false;
      // Don't revisit the wall or cross the Songhua just for a walk.
      if(o.stop.id==='walk-pingyao-3'&&day.stops.some(s=>s.id==='py-wall'))return false;
      if(o.stop.id==='lane-harbin-7'&&anchor.id!=='harbin-opera')return false;
      if(o.stop.reserve)return false;
      // Do not exhaust the walks near the hotel when tomorrow starts
      // with an empty departure morning and today already has two visits.
      if(day.keepMorning&&(day.pace==='Full'||gap.end-gap.start<145)&&!o.stop.place&&items.filter(r=>r.stop&&!r.continuation).length>=2){
        const home={name:day.area,point:day.point};
        const morning=nearby(home,(day.walks??[]).filter(s=>s.note&&!s.night&&!used.has(s.id)),day,25);
        if(morning.length<=day.keepMorning&&morning.some(v=>v.s.id===o.stop.id))return false;
      }
      if(o.stop.activity&&(o.duration<o.stop.minutes||o.minutes>25))return false;
      if(o.stop.activity&&day.nightSight&&ride(o.stop,day.nightSight,day).minutes>25)return false;
      // Spend more time at the destination than on the return journey.
      if(o.stop.activity&&(!gap.onward&&o.minutes+o.returnMinutes>o.duration||o.stop.indoor))return false;
      if(gap.id==='free:home'&&(!o.stop.activity||o.minutes>20||!destination||
        o.minutes+o.returnMinutes>ride(anchor,destination,day).minutes+20))return false;
      if(day.firstVisit){
        const rideOut=ride(anchor,o.stop,day,o.stop.mode);
        const hotel={name:day.area,point:day.point};
        const target=gap.onward?(day.nightSight??hotel):destination??anchor;
        const drive=(from:Location,to:Location)=>{const leg=ride(from,to,day);return leg.mode==='taxi'?leg.minutes:0};
        const direct=drive(anchor,target);
        // A nearby evening stop can be reached on foot. Don't insert a
        // return taxi trip to a side street between the two.
        if(gap.onward&&day.nightSight&&!o.stop.place&&ride(anchor,target,day).mode==='walk'&&rideOut.mode==='taxi'&&
          (!o.stop.activity||ride(o.stop,target,day).mode!=='walk'))return false;
        if(o.stop.activity&&gap.onward&&ride(o.stop,target,day).minutes>30)return false;
        const detour=(rideOut.mode==='taxi'?rideOut.minutes:0)+drive(o.stop,target);
        const driven=items.reduce((n,r)=>n+(r.mode==='taxi'?r.end-r.start:0),0);
        if(detour>direct&&driven+detour+reservedDrive>120)return false;
      }
      if(day.firstVisit&&street(o.stop)&&(day.stops.some(s=>s.suggested&&street(s))||
        items.some(i=>i.stop?.suggested&&street(i.stop))))return false;
      if(!o.stop.note&&!o.stop.guide||o.duration<Math.min(45,o.stop.minutes))return false;
      const start=gap.start+o.minutes+o.duration+o.returnMinutes;
      if(destination||gap.end-start<45)return true;
      const rest={...gap,start,anchor:gap.onward?o.stop:anchor};
      const remaining=ideas(rest,day,used,lang).filter(i=>i.stop.id!==o.stop.id);
      // If the evening choice still has to be made, it may use one
      // of these options. Two independent daytime ideas are enough.
      return remaining.length>=3||remaining.length>=2&&(!!day.nightSight||remaining.every(i=>!i.stop.night&&!i.stop.indoor));
    }):undefined);
    if(!chosen){
      // A direct journey to the bags is still possible. Leave it to the
      // caller to place that ride and any time left at the hotel.
      if(!destination)items.push(gap);
      break;
    }
    added++;
    const {stop,duration,key:outing}=chosen;
    const place={...stop,suggested:!selected,minutes:duration};
    let at=gap.start;
    function transfer(from:Location,to:Location,back:boolean){
      const trip=ride(from,to,day,stop.mode);
      const origin=from.meeting?.name??from.name,target=to.meeting?.name??to.name;
      const {km,mode,minutes}=trip,cost=rideBudget(day,trip);
      const label=modes[mode][z?1:0];
      items.push({id:(back?'resume-route:':'move:')+stop.id,kind:back?'return':'move',start:at,end:at+minutes,
        title:back&&to.hotel?t('Back to the hotel','返回酒店'):(back?t('Back to ','返回'):t('To ','前往'))+target,
        context:label+' · '+min(minutes,z,day.printing)+t(' · est.',' · 估算'),
        from:from.hotel?undefined:from.pin,to:target,pin:to.pin,privatePin:to.hotel&&!!day.hotel,mode,km,cost,
        walk:mode==='walk'?(km??0)*1.25:0,fixed:true,
        details:[...line(label,estimateText(minutes,cost,day.currency,z,day.printing)),...shortRideNote(trip.reason,z),
          ...line(t('Route','路线'),(from.hotel&&origin===target?t('Hotel','酒店'):origin)+(day.printing?' → ':t(' to ',' 至 '))+target)]});
      at+=minutes;
    }
    transfer(anchor,stop,false);
    items.push({id:'visit:'+stop.id,kind:'visit',stop:place,outing,fixed:true,start:at,end:at+duration,
      title:stop.name,context:[!selected?t('Suggested','建议'):'',stop.name===stop.area?'':stop.area,min(duration,z,day.printing)].filter(Boolean).join(' · '),
      cost:stop.cost,walk:duration*(day.answers.mobility?.005:day.slow?.008:.012),pin:stop.pin,
      details:visitDetails(place,lang,duration,day.date,day.printing)});
    at+=duration;
    if(!gap.onward)transfer(stop,destination??anchor,true);
    used.add(stop.id);
    if(destination)return destination;
    gap={...gap,start:at,anchor:gap.onward?stop:anchor,context:min(gap.end-at,z,day.printing)};
  }
  return gap.anchor!;
}

export function offerIdeas(items:TimelineItem[],day:DayModel,lang:Language,used:Set<string>){
  const z=lang==='zh';
  // Wait for all the day's visits before offering the remaining places.
  for(const gap of items){
    if(gap.kind!=='free')continue;
    const options=ideas(gap,day,used,lang);
    const close=options.filter(o=>o.minutes+o.returnMinutes<=o.duration);
    gap.ideas=(close.length>=2?close:options).slice(0,3);
    gap.details=gap.details.concat(gap.ideas.map(o=>{
      const ride=modes[o.mode][+z]+(z?' · 约 ':' · about ')+min(o.minutes,z,day.printing);
      const back=o.returnMinutes?(z?' · 返程 ':' · return ')+min(o.returnMinutes,z,day.printing):'';
      return {label:o.stop.name,value:ride+(z?' · 游览 ':' · ')+min(o.duration,z,day.printing)+(z?'':' there')+back};
    }));
  }
  // Show one of the existing choices before the traveller expands Free time.
  // Only a tap adds it to the itinerary.
  const family=day.answers.childAges?.some(age=>age!==null&&age<7);
  if(!day.departure||day.index!==day.count-1||day.leg||day.arrival||day.stops.length||
    (day.pace!=='Relaxed'&&!family)||day.answers.departureTime&&day.answers.departureTime<='13:00'||
    items.some(row=>row.kind==='visit'))return;
  // Prefer after lunch. A pre-lunch outing can also finish at the lunch
  // area when the scheduler has reserved its ride back to the hotel.
  for(const gap of [...items].reverse()){
    if(!gap.anchor?.hotel||!gap.ideas||gap.id!=='free:pickup'&&gap.id!=='free:lunch')continue;
    const easy=gap.ideas.filter(o=>!day.timing[o.key]?.omitted&&!o.stop.reserve&&
      (!o.stop.place||o.stop.place.free)&&o.duration<=90&&o.minutes<=20&&
      (o.mode==='walk'&&o.duration>=15||o.mode==='taxi'&&o.duration>=Math.max(30,o.minutes+o.returnMinutes)));
    const choice=easy.sort((a,b)=>a.minutes-b.minutes||Number(a.mode!=='walk')-Number(b.mode!=='walk'))[0];
    if(!choice)continue;
    gap.context+=(z?' · 可选 · ':' · Optional · ')+choice.stop.name;
    break;
  }
}
