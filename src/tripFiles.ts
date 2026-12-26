import {exampleRows,outingSchedule} from './outingSchedule';
import {travelLabel} from './outingPlan';
import {displayDate,tripRange} from './dateText';
import { schedule } from './agent';
import { cities, type Place } from './catalog';
import { toChinese, type Language } from './language';
import {hotelFor,hotelStays} from './overnights';
import {noticesFor} from './notices';
import {preparation,taskHeading} from './preparation';
import { chinaDate, nextDate, tripRoute, type Trip } from './planner';
import {gateOptions} from './wayfinding';
import { destination } from './visit';

export const escapeText = (value:string) => value.replace(/[&<>"']/g, c=>({
  '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
}[c]!));
export const escapeCalendar = (value:string) => value.replace(/\\/g,'\\\\').replace(/\r\n|[\r\n]/g,'\\n').replace(/[;,]/g, c=>'\\'+c);
export const shortDate = (day:string) => day.replaceAll('-','');
const tr = (s:string, lang:Language) => lang==='zh'?toChinese(s):s;
// RFC 5545 section 3.1. Fold on code point boundaries and count bytes, not UTF-16 units.
export function foldCalendar(value:string) {
  let size=0, line='';
  for(const ch of value) {
    const cp=ch.codePointAt(0)!;
    const bytes=cp<128?1:cp<2048?2:cp<65536?3:4;
    if(size+bytes>75){line+='\r\n ';size=1;}
    size+=bytes;
    line+=ch;
  }
  return line;
}

// One floating all-day event per day. We cannot assume opening times or a confirmed train.
export function calendarFile(trip:Trip, catalog:Place[], lang:Language, now=new Date()) {
  const byId=new Map(catalog.map(p=>[p.id,p]));
  const outings=outingSchedule(trip,catalog,lang);
  const stamp=now.toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//China Atlas//Itineraries 1.0//EN','CALSCALE:GREGORIAN'];
  trip.days.forEach((day,i)=>{
    const places=day.stops.map(id=>byId.get(id)).filter(p=>!!p);
    const leg=day.rail;
    const name=travelLabel(trip.days,i,lang==='zh')??((leg?tr(cities[leg.from].name,lang)+(leg.sameDayReturn?' ↔ ':' → '):'')+tr(cities[day.city].name,lang));
    const summary=(lang==='zh'?'第'+(i+1)+'天':'Day '+(i+1))+' · '+name;
    const description=[
      ...(leg?[(leg.sameDayReturn?(lang==='zh'?'当天往返 · 单程 ':'Same-day return · Each way '):'')+tr(leg.estimate,lang),(lang==='zh'?'查票参考 · ':'Station examples · ')+leg.leaving+' → '+leg.arriving]:[]),
      ...(outings[i]?exampleRows(outings[i],lang):[]),
      ...places.map(p=>{
        const closure=noticesFor(p.id,day.date).find(n=>n.closed);
        return tr(p.name,lang)+' · '+(closure?.text[lang==='zh'?1:0]??gateOptions(p.id,lang==='zh')??destination(p.id,p.address));
      }),
      lang==='zh'?'仅供规划，请核对开放时间、预约及车票。':'Plan only. Check hours, reservations and tickets.',
    ].join('\n');
    const signature=[trip.preferences.start,...tripRoute(trip.preferences),day.date,...day.stops].join('-');
    lines.push('BEGIN:VEVENT','UID:'+signature+'@chinaatlas.travel','DTSTAMP:'+stamp,
      'DTSTART;VALUE=DATE:'+shortDate(day.date),'DTEND;VALUE=DATE:'+shortDate(nextDate(day.date,1)),
      'SUMMARY:'+escapeCalendar(summary),'DESCRIPTION:'+escapeCalendar(description),
      'LOCATION:'+escapeCalendar(places.length===1&&places[0]?.outing?places[0].address:travelLabel(trip.days,i,true)??cities[day.city].chinese),
      'TRANSP:TRANSPARENT','STATUS:TENTATIVE','END:VEVENT');
  });
  return lines.concat('END:VCALENDAR','').map(foldCalendar).join('\r\n');
}


// A separate opt-in file, one short reminder per future date, at 09:00 in the
// importing calendar's local time. No completed flags, addresses or user notes.
export function preparationCalendar(trip:Trip,catalog:Place[],lang:Language,now=new Date()){
  const copy=(s:string)=>tr(s,lang);
  const entries=preparation(trip,catalog,lang).remaining.flatMap(task=>task.target?[{
    date:task.target,
    text:taskHeading(trip,task,lang==='zh',copy)+(task.forDate?' · '+displayDate(task.forDate,lang):'')
  }]:[]);
  const ids=tripRoute(trip.preferences);
  return futureReminders([trip.preferences.start,...ids].join('-'),tr(cities[ids[0]!].name,lang),entries,lang,now);
}

export function futureReminders(scope:string,place:string,entries:{date:string;text:string}[],lang:Language,now:Date){
  const local=[now.getFullYear(),String(now.getMonth()+1).padStart(2,'0'),String(now.getDate()).padStart(2,'0')].join('-');
  const today=chinaDate(now),zh=lang==='zh';
  const groups=new Map<string,string[]>(),stamp=now.toISOString().slice(0,19).replace(/[-:]/g,'')+'Z';
  for(const {date,text} of [...entries].sort((a,b)=>a.date.localeCompare(b.date))){
    if(date<=today||date<=local)continue;
    groups.set(date,[...(groups.get(date)??[]),text]);
  }
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//China Atlas//Preparation 1.0//EN','CALSCALE:GREGORIAN'];
  for(const [date,items] of groups){
    const subject=items.length===1?items[0]!:(zh?'核对 '+items.length+' 项行前安排':'Review '+items.length+' trip tasks');
    const body=[...items,zh?'建议检查时间。实际放票日期请看官方公告。':'Suggested review only. Verify ticket releases with the provider.'].join('\n');
    const key=[scope,'prep',date].join('-');
    lines.push('BEGIN:VEVENT','UID:'+key+'@chinaatlas.travel','DTSTAMP:'+stamp,
      'DTSTART:'+shortDate(date)+'T090000','DTEND:'+shortDate(date)+'T091500',
      'SUMMARY:'+escapeCalendar('China Atlas · '+place+' · '+subject),'DESCRIPTION:'+escapeCalendar(body),
      'TRANSP:TRANSPARENT','BEGIN:VALARM','TRIGGER:PT0M','ACTION:DISPLAY',
      'DESCRIPTION:'+escapeCalendar(subject),'END:VALARM','END:VEVENT');
  }
  return {count:groups.size,file:lines.concat('END:VCALENDAR','').map(foldCalendar).join('\r\n')};
}

export function travelCardFile(trip:Trip, catalog:Place[], lang:Language, timeline?:string) {
  const zh=lang==='zh', t=(s:string)=>escapeText(tr(s,lang));
  const route=tripRoute(trip.preferences).map(id=>t(cities[id].name)).join(' → ');
  const stays=hotelStays(trip).filter(b=>b.nights>0);
  const bases=stays.map(b=>{
    const area=hotelFor(trip,b).area;
    return '<p><strong>'+t(b.away?area:cities[b.city].name)+'</strong> · '+tripRange(b.checkIn,b.checkOut,lang,true)+(b.away?'':' · '+t(area))+'</p>';
  }).join('');
  const outings=timeline===undefined?outingSchedule(trip,catalog,lang):[];
  const data=timeline??trip.days.map((day,i)=>{
    const travel=travelLabel(trip.days,i,zh);
    const times=schedule(day,catalog,day.agent?.hour??(trip.preferences.pace==='Relaxed'?10:9),!!trip.firstVisit);
    const rail=day.rail;
    const transfer=rail?'<p class="train">'+t(cities[rail.from].name)+(rail.sameDayReturn?' ↔ ':' → ')+t(cities[rail.to].name)+(rail.sameDayReturn?(zh?' · 单程 ':' · Each way '):' · ')+t(rail.estimate)
      +'<br>'+(zh?'查票参考 · ':'Examples · ')+escapeText(rail.leaving)+' → '+escapeText(rail.arriving)
      +'<br>'+(zh?'以车票所列车站为准。':'Use the stations on your ticket.')+'</p>':'';
    const content=outings[i]?exampleRows(outings[i],lang).map(row=>'<p>'+escapeText(row)+'</p>').join(''):times.map(({place:p,when})=>{
      const closure=noticesFor(p.id,day.date).find(n=>n.closed);
      if(closure)return '<article><b>'+t(p.name)+'</b><p>'+escapeText(closure.text[zh?1:0]!)+'</p></article>';
      const address=destination(p.id,p.address);
      const options=gateOptions(p.id,zh);
      const point=options?'<p>'+escapeText(options)+'</p><p class="cn" lang="zh-CN">请帮我核对票上的地点。</p>':
        '<p lang="zh-CN" class="cn">请带我去 '+escapeText(address)+'</p><small>'+escapeText(p.address)+'</small> · ';
      return '<article><b>'+t(when)+' · '+t(p.name)+'</b>'+
        (p.reservation?'<em>'+(zh?'核对预约':'Check reservation')+'</em>':'')+
        (p.ticketCny?'<p><small>'+t(p.ticketCny)+'</small></p>':'')+
        point+'<small>'+t(p.hours??'Check with the venue')+'</small></article>';
    }).join('');
    return '<section><h2>'+(zh?'第 '+(i+1)+' 天':'Day '+(i+1))+' · '+displayDate(day.date,lang)+' · '+
      (travel?escapeText(travel):t(cities[day.city].name)+' <span>'+escapeText(cities[day.city].chinese)+'</span>')+'</h2>'+transfer+
      (content||'<p>'+(zh?'预留自由活动时间。':'Leave time for rest and local walks.')+'</p>')+'</section>';
  }).join('');
  return '<!doctype html><html lang="'+(zh?'zh-CN':'en')+'"><head><meta charset="utf-8">'+
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'">'+
    '<meta name="viewport" content="width=device-width,initial-scale=1"><title>China Atlas · '+route+'</title>'+
    '<style>@page{margin:14mm}*{box-sizing:border-box}body{font:16px/1.5 system-ui,sans-serif;color:#111b2d;max-width:760px;margin:0 auto;padding:22px;overflow-wrap:anywhere}header,h2{color:#0758be}header{font-weight:700}h1{font-size:26px;letter-spacing:-.5px}h2{font-size:18px;margin:24px 0 8px}span{color:#657285}p{margin:5px 0}article{break-inside:avoid}h2,h3{break-after:avoid}section{border-top:1px solid #dde4ee;padding-bottom:12px;margin-top:18px}article{padding:12px 0}small{color:#465469}em{display:inline-block;font-size:13px;color:#953910;margin-left:8px}.cn{font-size:22px;font-weight:600}.train{border-left:4px solid #0775e3;padding-left:12px}@media print{body{padding:0}h2{margin:8px 0}}</style></head>'+
    '<body><header>China Atlas</header><h1>'+route+'</h1><p>'+(zh?'当地时间，仅供参考。请核对开放时间、预约、实际入口与车票。':
    'Suggested local times. Check opening hours, reservations, entrances and tickets.')+'</p>'+
    '<p>'+(zh?'可以向司机出示下方中文目的地。':'Show the Chinese destination to your driver.')+'</p>'+
    (bases?'<section><h2>'+(zh?'建议住宿区域 · 未预订':'Suggested areas · no bookings')+'</h2>'+bases+'</section>':'')+data+'</body></html>';
}
