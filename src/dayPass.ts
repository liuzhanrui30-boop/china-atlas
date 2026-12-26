import {outingSchedule} from './outingSchedule';
import {travelLabel} from './outingPlan';
import {clock} from './dayDetails';
import {cities,type Place} from './catalog';
import {schedule} from './agent';
import {openOn,type Trip} from './planner';
import {guideHours} from './visitFit';
import {gateKey,ticketGates} from './wayfinding';
import {destination} from './visit';
import {modeText,regionalDays,regionalGuide,transferMode,visitIssues,type RegionalPreferences} from './regionPlan';

export type ExportSource={trip:Trip;catalog:Place[]}|{plan:RegionalPreferences;done:string[];times?:import('./dayTiming').DayTimes};
type Phrase='ticket'|'place'|'local'|'hotel'|'depart'|'match';
export type PassRow={name:string;pin:string;hint:string;review?:boolean;gate?:string};
export type PassDay={
  date:string;title:string;local:string;rows:PassRow[];phrase:Phrase;
  scene:'hill'|'lake'|'city';
};
export const questions:Record<Phrase,[string,string]>={
  match:['Is this the right place for my ticket?','请帮我核对票上的地点。'],
  place:['How do I get there?','请问去这里怎么走？'],
  hotel:['Where is the taxi stand?','请问出租车乘车点在哪儿？'],
  depart:['Where do I go for departures?','请问从哪里出发？'],
  ticket:['Can you check where I board?','请帮我看看在哪里乘车。'],
  local:['Where can I find a local map?','请问哪里有本地地图？']
};
const cardHints:Record<string,string>={
  'Use the stops on your ticket':'以票面站点为准',
  'Arrival · confirm your pickup':'抵达 · 确认接车安排',
  'Departure · check your ticket':'出发 · 核对票面信息',
  'Open day · no public stops':'自由活动 · 未安排景点',
  'Check for closure':'请确认当天是否开放',
  'Recheck visit time':'请核对参观时间',
  'Check your onward ride':'请确认下一程交通',
  'Confirm branch and hours':'请核对场馆和开放时间',
  'Match the pier on your ticket':'请核对船票上的码头',
  'Match your ticket':'请核对票面信息',
};

// The card has two place names for showing to a driver. Its prompts and
// screen-reader text follow the app language, including regional transfers.
export function localizeCard(page:PassPage,translate:(s:string)=>string):PassPage{
  return {...page,rows:page.rows.map(row=>({...row,hint:cardHints[row.hint]??translate(row.hint)}))};
}

const scene=(n:string):PassDay['scene']=>/Shanghai|Hong Kong|Tianjin|Chongqing|Shenzhen|Guangzhou|Mac(?:au|ao)|Harbin|Taipei|Wuhan|Nanjing/i.test(n)?'city':
  /Beijing|Xi.?an|Suzhou|Hangzhou|Guilin|Xiamen|Fuzhou|Qingdao|Sanya/i.test(n)?'lake':'hill';
function transit(name:string,pin:string,hint='Use the stops on your ticket'):PassRow{
  return {name,pin,hint};
}
function dayOff(kind:string,name:string,pin:string):Pick<PassDay,'phrase'|'rows'>{
  const arrive=kind==='arrive'||kind==='arrival',leave=kind==='leave'||kind==='departure';
  return {
    phrase:arrive?'hotel':leave?'depart':'local',
    rows:[transit(name,pin,arrive?'Arrival · confirm your pickup':leave?'Departure · check your ticket':'Open day · no public stops')]
  };
}

// Produce a new, small public view. Do not include custom items, agents’ notes,
// expenses, hotel addresses, ticket records or any contact details.
export function passDays(source:ExportSource):PassDay[]{
  if('trip' in source){
    const {trip,catalog}=source;
    const scheduleDays=outingSchedule(trip,catalog,'en');
    return trip.days.map((d,index)=>{
      const view=scheduleDays[index];
      const city=cities[d.city],from=d.rail?cities[d.rail.from]:undefined;
      const base={title:city.name,local:city.chinese,scene:scene(city.name),date:d.date};
      const rows:PassRow[]=from?[transit(from.name+' → '+city.name,from.chinese+' → '+city.chinese)]:[];
      if(view&&!d.stops.length){
        const title=travelLabel(trip.days,index,false)!,local=travelLabel(trip.days,index,true)!;
        const train=view.items.find(r=>r.id==='train')!;
        const leave=view.items.find(r=>r.id==='out'),boarding=view.items.at(-1)!;
        const connection:PassRow[]=[];
        if(d.kind==='arrival')connection.push(transit(view.items[0]!.title,city.chinese,clock(view.items[0]!.start)),
          transit(view.items[1]!.title,'提取行李',clock(view.items[1]!.start)));
        connection.push(transit(train.title,local,'Use the stops on your ticket'));
        if(leave){
          connection.push(transit(leave.title,boarding.mode==='train'?'车站':'机场',clock(leave.start)+' – '+clock(leave.end)),
            transit(boarding.title,boarding.mode==='train'?'到站候车':'机场值机',clock(boarding.start)+' – '+clock(boarding.end)));
        }
        return {...base,title,local,phrase:'ticket',rows:connection};
      }
      const times=schedule(d,catalog,d.agent?.hour??(trip.preferences.pace==='Relaxed'?10:9));
      for(const {place,when,end} of times){
        const hours=guideHours(place,d.date);
        const start=end-place.minutes;
        const visit=view?.items.find(r=>r.stop?.id===place.id);
        const resume=view?.items.find(r=>r.id==='resume:'+place.id);
        const mismatch=view?!!view.conflicts.length:end>=1440||!!(hours&&when!=='After arrival'&&
          (start<hours.open||start>(hours.entry??hours.close)||end>hours.close));
        const closed=!openOn(place,d.date);
        rows.push({name:place.name,pin:destination(place.id,place.address),gate:gateKey(place.id),
          hint:closed?'Check for closure':mismatch?'Recheck visit time':visit?clock(visit.start)+' – '+clock((resume??visit).end):when,
          review:closed||mismatch});
      }
      if(!rows.length)return {...base,...dayOff(d.kind,city.name,city.chinese)};
      return {...base,rows,phrase:times.length?'place':'ticket'};
    });
  }
  const {plan}=source;
  const {data,stops}=regionalGuide(plan.id),days=regionalDays(plan);
  const issues=visitIssues(plan,days);
  return days.map(d=>{
    const first=data.bases[d.base]!,last=data.bases[d.end]!;
    const point=d.kind==='transfer'?last:first;
    const base={date:d.date,title:point.en,local:point.zh,scene:scene(point.en)};
    if(d.kind==='transfer'){
      const name=first.en+' → '+last.en,pin=first.zh+' → '+last.zh;
      const mode=transferMode(plan.id,d.base,d.end);
      return {...base,phrase:'ticket',rows:[transit(name,pin,modeText[mode])]};
    }
    if(!d.picks.length)return {...base,...dayOff(d.kind,first.en,first.zh)};
    const rows=d.picks.map(i=>{
      const stop=stops[i]!,review=issues.some(v=>v.index===i&&v.date===d.date);
      return {name:stop.name,pin:stop.pin,gate:gateKey(stop.key),hint:review?'Check for closure':modeText[stop.mode]!,review};
    });
    if(d.base!==d.end)rows.push({name:'Finish in '+last.en,pin:last.zh,gate:undefined,hint:'Check your onward ride',review:false});
    return {...base,rows,phrase:'place'};
  });
}

export type PassPage=PassDay&{day:number,total:number,page:number,pages:number,offset:number};
export function passPages(days:PassDay[]):PassPage[]{
  return days.flatMap((d,index)=>{
    const pages=Math.ceil(d.rows.length/3);
    return Array.from({length:pages},(_,i)=>({
      ...d,day:index+1,total:days.length,page:i+1,pages,offset:i*3,rows:d.rows.slice(i*3,i*3+3)
    }));
  });
}

export function ticketPage(p:PassPage,choices:Record<string,string>):PassPage{
  let matched=true;
  const rows=p.rows.map(r=>{
    if(!r.gate)return r;
    const selected=ticketGates[r.gate]?.list.find(g=>g.pin===choices[r.gate!]);
    const name=r.gate==='sh3'?'Shanghai Museum':r.name;
    if(selected)return {...r,name,pin:selected.pin,hint:r.review?r.hint:r.gate==='sh3'?'Confirm branch and hours':r.hint};
    matched=false;
    const pier=r.gate==='fj0'||r.gate==='gx0';
    const pin=pier?'请核对船票上的码头':r.gate==='sh3'?'请核对展览所在的场馆':'请核对门票上的入口';
    return {...r,name,pin,hint:r.review?r.hint:pier?'Match the pier on your ticket':'Match your ticket'};
  });
  return {...p,rows,phrase:matched?p.phrase:'match'};
}

// SVG text does not reflow on the device. Leave wide characters and street
// numbers intact wherever possible and never replace a long address with “…”.
export function wrapPassText(text:string,units:number){
  let line='',size=0;
  const lines:string[]=[];
  for(const token of text.trim().match(/[a-zA-Z0-9’.'-]+|./gu)??[]){
    const width=[...token].reduce((n,c)=>n+(/^[\x20-\x7e’]$/.test(c)?/[MW@]/.test(c)?.94:/[a-z0-9]/.test(c)?.57:/[A-Z]/.test(c)?.72:.36:1.02),0);
    if(line&&size+width>units){lines.push(line.trim());line='';size=0}
    if(!line&&!token.trim())continue;
    line+=token;size+=width;
  }
  if(line.trim())lines.push(line.trim());
  return lines;
}
