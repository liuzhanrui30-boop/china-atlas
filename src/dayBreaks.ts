import type {Language} from './language';
import {rideBudget,type DayModel,type Stop} from './dayModel';
import {nearby} from './dayLocal';
import {estimateText,line,min,modes,visitDetails} from './dayDetails';
import {ride,type Location} from './dayTravel';
import type {Idea,TimelineItem} from './dayTimeline';

function ideas(origin:Location,start:number,end:number,day:DayModel,used:Set<string>,key:string){
  const local=[...day.all??[],...day.walks??[]];
  const options=nearby(origin,local.filter(s=>!used.has(s.id)&&!s.place?.reservation&&s.minutes<=180&&
    !s.show&&!s.closed&&!day.rain?.includes(s.pin)),day.slow);
  return options.flatMap(({s,trip}):Idea[]=>{
    const at=start+trip.minutes;
    const duration=Math.min(s.minutes,end-at-trip.minutes,(s.close??1320)-at);
    if(at<(s.open??0)||at>(s.entry??1440)||duration<(s.place&&!s.place.free?Math.min(60,s.minutes):s.place?20:10))return [];
    if(s.place&&!s.open&&(/daylight|daytime|sunset/i.test(s.place.hours??'')&&at+duration>1050||
      /night market|at night/i.test(s.en)&&at<1020))return [];
    return [{stop:s,minutes:trip.minutes,mode:trip.mode,duration,key:key+':'+s.id}];
  }).sort((a,b)=>Number(!a.stop.place)-Number(!b.stop.place)||b.duration-a.duration||a.minutes-b.minutes);
}

// Excursions include both transfers. Leave the next appointment untouched,
// even when the traveller explicitly adds a walk to a saved itinerary.
export function fillBreaks(items:TimelineItem[],day:DayModel,lang:Language,used:Set<string>,visited:Stop[]){
  const z=lang==='zh',t=(en:string,zh:string)=>z?zh:en;
  const pending=items.filter(i=>i.kind==='free');
  for(const gap of pending){
    const anchor=gap.anchor!;
    const key='extra:'+gap.id.slice(5);
    const end=gap.end;
    const options=ideas(anchor,gap.start,end,day,used,key);
    const selected=options.filter(o=>day.timing[o.key]?.at!==undefined)
      .sort((a,b)=>day.timing[a.key]!.at!-day.timing[b.key]!.at!)[0];
    const auto=day.auto&&day.pace!=='Relaxed'&&!Object.keys(day.timing).some(k=>k.startsWith(key+':'));
    const chosen=selected??(auto?options.find(o=>o.duration>=Math.min(45,o.stop.minutes)&&
      (!!o.stop.place||options.length>=3||gap.end-gap.start<90)):undefined);
    const replacement:TimelineItem[]=[];
    let at=gap.start;
    if(chosen){
      const {stop,minutes,mode,duration,key:outing}=chosen;
      const place={...stop,suggested:!selected,minutes:duration};
      function transfer(from:Location,to:Location,back:boolean){
        const trip=ride(from,to,day.slow,mode);
        const {km}=trip,cost=rideBudget(day,trip,minutes);
        const label=modes[mode][z?1:0];
        replacement.push({id:(back?'resume-route:':'move:')+stop.id,kind:back?'return':'move',start:at,end:at+minutes,
          title:back&&to.hotel?t('Back to the hotel','返回酒店'):(back?t('Back to ','返回'):t('To ','前往'))+to.name,context:label+' · '+min(minutes,z)+t(' · est.',' · 估算'),
          to:to.name,pin:to.pin,privatePin:to.hotel&&!!day.hotel,mode,km,cost,walk:mode==='walk'?(km??0)*1.25:0,fixed:true,
          details:[...line(label,estimateText(minutes,cost,day.currency,z)),...line(t('Route','路线'),from.name+' → '+to.name)]});
        at+=minutes;
      }
      transfer(anchor,stop,false);
      replacement.push({id:'visit:'+stop.id,kind:'visit',stop:place,outing,fixed:true,start:at,end:at+duration,
        title:stop.name,context:[!selected?t('Suggested','建议'):'',stop.area,min(duration,z)].filter(Boolean).join(' · '),
        cost:stop.cost,walk:duration*(day.answers.mobility?.005:day.slow?.008:.012),pin:stop.pin,
        details:visitDetails(place,lang,duration)});
      at+=duration;
      transfer(stop,anchor,true);
      used.add(stop.id);
    }
    if(end-at>=45){
      const remaining={...gap,start:at,end,context:[min(end-at,z),...gap.context.split(' · ').slice(1)].join(' · ')};
      replacement.push(remaining);
      if(chosen&&Object.keys(day.timing).some(k=>k.startsWith(key+':')&&day.timing[k]?.at!==undefined&&
        !used.has(k.slice(key.length+1))))pending.push(remaining);
    }
    items.splice(items.indexOf(gap),1,...replacement);
  }
  // A later gap may have used a place that also fit before lunch. Offer
  // choices only after the entire day's selected visits have been reserved.
  for(const gap of items){
    if(gap.kind!=='free')continue;
    gap.ideas=ideas(gap.anchor!,gap.start,gap.end,day,used,'extra:'+gap.id.slice(5)).slice(0,3);
    gap.details=gap.details.concat(gap.ideas.map(o=>({label:o.stop.name,
      value:modes[o.mode][+z]+t(' · about ',' · 单程约 ')+min(o.minutes,z)+t(' each way · ',' · 游览 ')+min(o.duration,z)+t(' there','')})));
  }
  visited.splice(0,visited.length,...items.flatMap(r=>r.stop&&!r.continuation?[r.stop]:[]));
}
