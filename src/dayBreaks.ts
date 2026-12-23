import {isNightSight,rank} from './signatures';
import type {Language} from './language';
import {rideBudget,type DayModel,type Stop} from './dayModel';
import {eveningOnly,nearby} from './dayLocal';
import {estimateText,line,min,modes,shortRideNote,visitDetails} from './dayDetails';
import {ride,type Location} from './dayTravel';
import type {Idea,TimelineItem} from './dayTimeline';

const street=(s:Stop)=>!s.place||/\b(streets?|road|alleys?|hutongs?|lanes?)\b/i.test(s.en);

function ideas(gap:TimelineItem,day:DayModel,used:Set<string>,destination?:Location){
  const {start,end}=gap,origin=gap.anchor!;
  const local=[...day.all??[],...day.walks??[]];
  const options=nearby(origin,local.filter(s=>!used.has(s.id)&&!s.place?.reservation&&s.minutes<=180&&
    !s.show&&!s.closed&&!day.rain?.includes(s.pin)),day);
  return options.flatMap(({s,trip}):Idea[]=>{
    const at=start+trip.minutes;
    const back=ride(s,destination??gap.bags?.hotel??origin,day,s.mode).minutes;
    if(gap.bags&&back>gap.bags.minutes)return [];
    const returnMinutes=gap.onward?0:back;
    const duration=Math.min(s.minutes,end-at-returnMinutes,(s.close??1320)-at);
    if(at<(s.open??0)||at>(s.entry??1440)||duration<(s.place&&!s.place.free?Math.min(60,s.minutes):s.place?20:10))return [];
    if(day.firstVisit&&s.id==='cs-xiejiaping'&&at<960)return [];
    if(eveningOnly(s)&&at<1020||day.firstVisit&&isNightSight(s.id)&&at<1140)return [];
    if(s.place&&!s.open&&/daylight|daytime|sunset/i.test(s.place.hours??'')&&at+duration>1050)return [];
    return [{stop:s,minutes:trip.minutes,mode:trip.mode,duration,returnMinutes,key:'extra:'+gap.id.slice(5)+':'+s.id}];
  }).sort((a,b)=>(day.firstVisit&&day.city?rank(day.city,a.stop.id)-rank(day.city,b.stop.id):0)||Number(!a.stop.place)-Number(!b.stop.place)||Number(!a.stop.note)-Number(!b.stop.note)||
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
  const auto=!atBags&&day.auto&&day.pace!=='Relaxed'&&!Object.keys(day.timing).some(k=>k.startsWith('extra:'));
  let added=0;
  while(gap.end-gap.start>=45){
    const anchor=gap.anchor!;
    const options=ideas(gap,day,used,destination);
    const selected=options.filter(o=>day.timing[o.key]?.at!==undefined)
      .sort((a,b)=>day.timing[a.key]!.at!-day.timing[b.key]!.at!)[0];
    const room=added===0||added===1&&gap.id==='free:dinner'&&gap.onward&&gap.end-gap.start>=120&&
      items.filter(r=>r.kind==='visit'&&!r.stop?.place).length<2;
    const chosen=selected??(auto&&room?options.find(o=>{
      if(o.stop.reserve)return false;
      if(day.firstVisit){
        const rideOut=ride(anchor,o.stop,day,o.stop.mode);
        const hotel={name:day.area,point:day.point};
        const target=gap.onward?(day.nightSight??hotel):destination??anchor;
        const drive=(from:Location,to:Location)=>{const leg=ride(from,to,day);return leg.mode==='taxi'?leg.minutes:0};
        const direct=drive(anchor,target);
        // A nearby evening stop can be reached on foot. Don't insert a
        // return taxi trip to a side street between the two.
        if(gap.onward&&day.nightSight&&!o.stop.place&&ride(anchor,target,day).mode==='walk'&&rideOut.mode==='taxi')return false;
        const detour=(rideOut.mode==='taxi'?rideOut.minutes:0)+drive(o.stop,target);
        const driven=items.reduce((n,r)=>n+(r.mode==='taxi'?r.end-r.start:0),0);
        if(detour>direct&&driven+detour+reservedDrive>120)return false;
      }
      if(day.firstVisit&&street(o.stop)&&(day.stops.some(s=>s.suggested&&street(s))||
        items.some(i=>i.stop?.suggested&&street(i.stop))))return false;
      if(!o.stop.note&&!o.stop.guide||o.duration<Math.min(45,o.stop.minutes))return false;
      const start=gap.start+o.minutes+o.duration+o.returnMinutes;
      if(gap.end-start<45)return true;
      const rest={...gap,start,anchor:destination??(gap.onward?o.stop:anchor)};
      return ideas(rest,day,used).filter(i=>i.stop.id!==o.stop.id).length>=3;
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
      const {km,mode,minutes}=trip,cost=rideBudget(day,trip);
      const label=modes[mode][z?1:0];
      items.push({id:(back?'resume-route:':'move:')+stop.id,kind:back?'return':'move',start:at,end:at+minutes,
        title:back&&to.hotel?t('Back to the hotel','返回酒店'):(back?t('Back to ','返回'):t('To ','前往'))+to.name,
        context:label+' · '+min(minutes,z)+t(' · est.',' · 估算'),
        from:from.hotel?undefined:from.pin,to:to.name,pin:to.pin,privatePin:to.hotel&&!!day.hotel,mode,km,cost,
        walk:mode==='walk'?(km??0)*1.25:0,fixed:true,
        details:[...line(label,estimateText(minutes,cost,day.currency,z)),...shortRideNote(trip.reason,z),
          ...line(t('Route','路线'),(from.hotel&&from.name===to.name?t('Hotel','酒店'):from.name)+' → '+to.name)]});
      at+=minutes;
    }
    transfer(anchor,stop,false);
    items.push({id:'visit:'+stop.id,kind:'visit',stop:place,outing,fixed:true,start:at,end:at+duration,
      title:stop.name,context:[!selected?t('Suggested','建议'):'',stop.name===stop.area?'':stop.area,min(duration,z)].filter(Boolean).join(' · '),
      cost:stop.cost,walk:duration*(day.answers.mobility?.005:day.slow?.008:.012),pin:stop.pin,
      details:visitDetails(place,lang,duration)});
    at+=duration;
    if(!gap.onward)transfer(stop,destination??anchor,true);
    used.add(stop.id);
    if(destination)return destination;
    gap={...gap,start:at,anchor:gap.onward?stop:anchor,context:min(gap.end-at,z)};
  }
  return gap.anchor!;
}

export function offerIdeas(items:TimelineItem[],day:DayModel,lang:Language,used:Set<string>){
  const z=lang==='zh';
  // Wait for all the day's visits before offering the remaining places.
  for(const gap of items){
    if(gap.kind!=='free')continue;
    gap.ideas=ideas(gap,day,used).slice(0,3);
    gap.details=gap.details.concat(gap.ideas.map(o=>{
      const ride=modes[o.mode][+z]+(z?' · 约 ':' · about ')+min(o.minutes,z);
      const back=o.returnMinutes?(z?' · 返程 ':' · return ')+min(o.returnMinutes,z):'';
      return {label:o.stop.name,value:ride+(z?' · 游览 ':' · ')+min(o.duration,z)+(z?'':' there')+back};
    }));
  }
}
