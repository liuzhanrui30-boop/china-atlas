import {publicConnections} from './outingTransport';
import {clock,type Info} from './dayDetails';
import {cityForDay,type DaySource} from './dayModel';
import {dayTimeline,type Timeline} from './dayTimeline';
import type {Language} from './language';
import {noticeRows,noticePeriod,timelineVisits} from './notices';
import {money} from './regionBudget';
import {regionTravelCard} from './regionFiles';
import {formatDayTitle} from './planner';
import {regionalDays} from './regionPlan';
import {loadSightGuides,type Guides} from './sightGuides';
import {escapeText as html,travelCardFile} from './tripFiles';
import {gateOptions} from './wayfinding';

export function totals(view:Timeline,lang:Language){
  const zh=lang==='zh';
  if(view.items.some(r=>r.untimed)||view.day.exampleJourney){
    return zh?'请另行核对交通和步行距离。':'Check transport and walking distances separately.';
  }
  return [zh?'预计步行 '+view.walking+' 公里':'Est. '+view.walking+' km on foot',
    view.cost&&money(view.day.currency,view.cost,zh,view.day.printing)+(zh?' / 人':' per person')].filter(Boolean).join(' · ');
}

export function printedNotices(view:Timeline,lang:Language):Info[]{
  const k=lang==='zh'?1:0;
  return noticeRows(timelineVisits(view)).map(({notice,visit})=>({
    label:visit.name+' · '+noticePeriod(notice,lang==='zh',true),
    value:[notice.text[k],notice.detail?.[k],notice.caution?.[k]].filter(Boolean).join('\n'),
  }));
}

// Produce a fresh public timeline. A saved hotel or free-text terminal must
// never appear in an export, even indirectly in a transfer's route description.
export function publicDay(source:DaySource,index:number,lang:Language,guides:Guides){
  const publicSource=():DaySource=>{
    if('plan' in source)return {plan:source.plan,times:source.times,helper:source.helper,
      areas:source.areas,dayPace:source.dayPace,answers:source.answers&&{...source.answers,arrivalPoint:undefined,departurePoint:undefined}};
    const {trip,catalog}=source,p=trip.preferences;
    const rail=/station|rail|train|火车|高铁|站/i.test(p.departurePoint??'');
    const preferences={...p,arrivalPoint:undefined,departurePoint:rail?(lang==='zh'?'车站':'Station'):undefined};
    return {catalog,trip:{...trip,stays:undefined,preferences},connections:publicConnections(p)};
  };
  const view=dayTimeline(publicSource(),index,lang,guides,true);
  // Keep the same meal filtering and timing, but omit health and family notes.
  return {...view,notes:printedNotices(view,lang).concat(view.notes.filter(n=>!n.personal)),items:view.items.map(r=>({
    ...r,waiter:undefined,details:r.details.filter(n=>!n.personal).concat(r.order?
      [{label:lang==='zh'?'出示给服务员':'Show to waiter',value:r.order}]:[]),
  }))};
}
export function printSection(view:Timeline,lang:Language){
  const zh=lang==='zh';
  const info=(lines:Info[])=>lines.map(l=>'<p><b>'+html(l.label)+'</b> · '+html(l.value).replaceAll('\n','<br>')+'</p>').join('');
  const rows=view.items.map(item=>{
    const gates=item.stop&&gateOptions(item.stop.id,zh);
    const local=item.stop&&!gates?'<p lang="zh-CN">请带我去 '+html(item.stop.pin)+'</p>':gates?
      '<p lang="zh-CN">请帮我核对票上的地点。</p>':'';
    return '<article><h3>'+(item.untimed?'':clock(item.start)+'–'+clock(item.end)+' · ')+html(item.title)+'</h3><small>'+
      html(item.context)+'</small>'+info(item.details)+local+'</article>';
  }).join('');
  return '<section><h2>'+formatDayTitle(view.day.index,view.day.date,lang)+
    '</h2><p>'+html(view.summary)+'</p><p>'+html(totals(view,lang))+'</p>'+info(view.notes)+
    view.conflicts.map(c=>'<p><strong>'+html(c.message)+'</strong></p>').join('')+rows+'</section>';
}
export async function printableTimeline(source:DaySource,lang:Language,only?:number){
  const count='trip' in source?source.trip.days.length:regionalDays(source.plan).length;
  const days=only===undefined?Array.from({length:count},(_,i)=>i):[only];
  const guides=new Map<string,Promise<Guides>>();
  const sections=await Promise.all(days.map(async i=>{
    const city=cityForDay(source,i),key=city??'';
    if(!guides.has(key))guides.set(key,loadSightGuides(city));
    return printSection(publicDay(source,i,lang,await guides.get(key)!),lang);
  }));
  const body=sections.join('');
  if(only!==undefined)return '<!doctype html><html lang="'+lang+'"><meta charset="utf-8">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>China Atlas</title>'+
    '<style>body{font-family:system-ui,sans-serif;max-width:44em;margin:auto;padding:1em;overflow-wrap:anywhere}'+
    'article{break-inside:avoid;border-top:thin solid;padding-block:.6em}p{margin-block:.35em}h2,h3{break-after:avoid}</style>'+
    '<body>'+body+'</body></html>';
  return 'trip' in source?travelCardFile(source.trip,source.catalog,lang,body):regionTravelCard(source.plan,lang,body);
}
