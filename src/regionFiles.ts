import {displayDate,tripRange} from './dateText';
import {arrival,rideNote,routeHubs} from './regionArrival';
import {nextDate} from './planner';
import {escapeText as html,escapeCalendar as ics,shortDate,foldCalendar,futureReminders} from './tripFiles';
import {type Language,toChinese} from './language';
import {regionEstimate,money} from './regionBudget';
import {areaName,baseName,dayLabel,modeText,regionalDays,regionalGuide,regionalStays,transferMode,visitIssues,type RegionalPreferences,type RegionGuide,type RegionalDay} from './regionPlan';
import {gateOptions,gateKey} from './wayfinding';
import {noticesFor,regionalNoticeId} from './notices';
import {accessFor} from './regionAccess';
import {regionalTasks} from './regionTasks';

export function dayNotes(guide:RegionGuide,d:RegionalDay,lang:Language,plan:RegionalPreferences) {
  const {data,stops}=guide;
  const zh=lang==='zh';
  const tr=(s:string)=>zh?toChinese(s):s;
  const local=baseName(data.bases[d.end]!,lang);
  const base=arrival(plan.id,d.end,lang);
  const hubs=routeHubs(plan,d).join(' → ');
  if(d.kind==='transfer')return [tr(modeText[transferMode(guide.id,d.base,d.end)]!),hubs,rideNote(plan,lang,d),base.walk].filter(Boolean);
  if(d.kind==='arrive')return [hubs,base.ride,base.walk].filter(Boolean);
  if(d.kind==='leave')return [rideNote(plan,lang,d),hubs].filter(Boolean);
  if(d.kind==='free')return [zh?'自由休息，或为天气变化留出余地。':'Keep this day open for rest or weather changes.',base.walk];
  return [
    ...d.picks.map(i=>{
      const s=stops[i]!;
      const closure=noticesFor(regionalNoticeId(s),d.date).find(n=>n.closed);
      if(closure)return closure.text[zh?1:0]!;
      return [tr(modeText[s.mode]!),gateOptions(s.key,zh)??s.pin,zh?s.zh:s.en,accessFor(s.key,d.date,lang)?.detail].filter(Boolean).join(' · ');
    }),
    ...(d.end!==d.base?[zh?'行李另行确认，今晚住'+local+'。':'Arrange luggage and finish in '+local+'.']:[]),
  ];
}

export function regionReminders(p:RegionalPreferences,done:string[],lang:Language,now=new Date()){
  const days=regionalDays(p);
  const {region}=regionalGuide(p.id);
  const entries=regionalTasks(p,lang,true).filter(t=>!done.includes(t.id)).map(t=>{
    const visit=t.pick===undefined?undefined:days.find(d=>d.picks.includes(t.pick!))?.date;
    const date=t.checkIn??visit;
    return {date:t.due,text:t.name+(date?' · '+displayDate(date,lang):'')};
  });
  return futureReminders('area-'+p.id+'-'+p.start,lang==='zh'?region.chinese:region.name,entries,lang,now);
}

export function regionCalendar(p:RegionalPreferences,lang:Language,now=new Date()){
  const guide=regionalGuide(p.id);
  const days=regionalDays(p);
  const issues=visitIssues(p,days);
  const stamp=now.toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//China Atlas//Regional trips 1.0//EN','CALSCALE:GREGORIAN'];
  for(const [i,d] of days.entries()){
    const title=(lang==='zh'?'第 '+(i+1)+' 天':'Day '+(i+1))+' · '+dayLabel(guide,d,lang,true);
    const note=[
      ...(issues.some(x=>x.date===d.date)?[lang==='zh'?'可能闭馆或不在开放季，请调整。':'Possible closure or seasonal restriction. Check before going.']:[]),
      ...dayNotes(guide,d,lang,p),
      lang==='zh'?'仅供规划，请核实开放与预约。':'Tentative plan. Check opening and reservations.',
    ].join('\n');
    const stop=d.kind==='visit'?guide.stops[d.picks[0]!]:undefined;
    const pin=stop?(gateKey(stop.key)?stop.chinese:stop.pin):guide.data.bases[d.end]!.zh;
    lines.push('BEGIN:VEVENT','UID:area-'+[p.id,p.start,i,d.kind,...d.picks].join('-')+'@chinaatlas.travel','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+shortDate(d.date),'DTEND;VALUE=DATE:'+shortDate(nextDate(d.date,1)),
      'SUMMARY:'+ics(title),'DESCRIPTION:'+ics(note),'LOCATION:'+ics(pin),'STATUS:TENTATIVE','TRANSP:TRANSPARENT','END:VEVENT');
  }
  return lines.concat('END:VCALENDAR','').map(foldCalendar).join('\r\n');
}

// All styles are inline. The card still works in airplane mode after download.
export function regionTravelCard(p:RegionalPreferences,lang:Language,timeline?:string) {
  const t=(en:string,zh:string)=>lang==='zh'?zh:en;
  const guide=regionalGuide(p.id);
  const {region,data}=guide;
  const days=regionalDays(p);
  const issues=visitIssues(p,days);
  const cost=regionEstimate(p,days);
  const title=html(t(region.name,region.chinese));
  const sections=timeline??days.map((day,i)=>{
    const stay=data.bases[day.end]!;
    const warn=issues.some(x=>x.date===day.date)?'<strong>'+t('Check possible closure before traveling.','出行前核实闭馆或季节限制。')+'</strong>':'';
    const night=i===days.length-1?'':'<small>'+t('Stay in ','今晚住')+html(baseName(stay,lang)+' · '+areaName(stay,lang)+(lang==='en'?' / '+stay.zh+' '+stay.areaZh:''))+'</small>';
    return '<section><b>'+t('Day '+(i+1),'第 '+(i+1)+' 天')+' · '+displayDate(day.date,lang)+'</b><h3>'+html(dayLabel(guide,day,lang,true))+'</h3>'+
      warn+dayNotes(guide,day,lang,p).map(v=>'<p>'+html(v)+'</p>').join('')+night+'</section>';
  }).join('');
  const stays=regionalStays(days).map(s=>{
    const base=data.bases[s.base]!;
    return '<p>'+tripRange(s.checkIn,s.checkOut,lang,true)+' · '+html(base.en+' '+base.zh+' · '+areaName(base,lang)+' · '+base.areaZh)+'</p>';
  }).join('');
  const tasks=regionalTasks(p,lang,true).map(task=>{
    const link=task.url?.startsWith('https://')
      ? ' <a rel="noopener noreferrer" target="_blank" href="'+html(task.url)+'">'+html(task.label??t('Local guide','当地资料'))+' ↗</a>':'';
    return '<li><details><summary>'+displayDate(task.due,lang)+' · '+html(task.name)+'</summary><p>'+html(task.detail)+link+'</p></details></li>';
  }).join('');
  const costLine=cost.requiresQuote?t('Confirm a quote with your tour operator.','请先向旅行社确认报价。'):
    t('Estimated group costs','全组预算')+' · '+money(cost.currency,cost.total,lang==='zh',true)+' · '+t('Excludes travel to and from the region.','不含抵达和离开当地的大交通。');
  return '<!doctype html><html lang="'+lang+'"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'+
    '<title>China Atlas · '+title+'</title><style>body{font:16px/1.5 -apple-system,system-ui,sans-serif;color:#17233a;margin:32px auto;padding:0 22px;max-width:680px;overflow-wrap:anywhere}'+
    'h1{font-size:36px;letter-spacing:-1px}h1,h3,p{margin:4px 0 10px}b,small{color:#075ac5;font-weight:600}strong{color:#943500}section{padding:16px 0;border-top:1px solid #dee5ef}article{break-inside:avoid}h3{break-after:avoid}li{margin-bottom:8px}'+
    'summary{padding:10px 0;cursor:pointer}details p{white-space:pre-line}a{color:#075ac5}h2{break-after:avoid}@media print{body{font-size:11pt;margin:0}}</style><body><b>China Atlas</b><h1>'+title+
    '</h1><p>'+tripRange(p.start,days.at(-1)!.date,lang,true)+' · '+t('Travelers','人数')+' '+p.people+'</p><p>'+html(costLine)+'</p>'+
    '<p><strong>'+html(t(data.tip,data.tipZh))+'</strong></p><p>'+html(routeHubs(p).join(' · '))+'</p>'+sections+
    (stays?'<h2>'+t('Overnight areas','住宿区域')+'</h2>'+stays:'')+'<h2>'+t('When to check','建议核对日期')+'</h2><ul>'+tasks+
    '</ul><small>'+t('Planning guide only. Check current requirements, services and reservations.','仅供规划，请核实实时要求、班次与预约。')+'</small></body></html>';
}
