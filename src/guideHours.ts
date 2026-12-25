import type {Place} from './catalog';

export const minutes=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
export const clock=(m:number)=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');

// Read only unambiguous ranges in the bundled guide. No range is evidence
// of available tickets. Entry slots, split sessions and seasonal texts
// without a known selector are left to the visitor and the official link.
export function guideHours(place:Place,date:string){
  const text=place.hours??'';
  // A cable-car cutoff, boat timetable or historic example is not a park closing time.
  if(place.outing){
    const md=date.slice(5);
    if(place.id==='jiuzhaigou'){
      if(md>'03-31'&&md<'11-16')return;
      return {open:510,entry:840,close:1080,label:'08:30 – 18:00'};
    }
    if(place.id==='dujiangyan'){
      if(md==='02-29')return;
      return md<'03-01'?{open:480,close:1020,entry:undefined,label:'08:00 – 17:00'}:
        {open:480,close:1080,entry:1050,label:'08:00 – 18:00'};
    }
    if(place.id==='chimelong-safari'&&date.startsWith('2026-12-'))return {open:570,close:1080,entry:undefined,label:'09:30 – 18:00'};
    if(place.id==='chimelong-ocean-kingdom'&&date==='2026-12-26')return {open:600,close:1200,entry:undefined,label:'10:00 – 20:00'};
    if(!['badaling','tiananmen-square','zhouzhuang'].includes(place.id))return;
  }
  if(/entry \d\d:\d\d.* or /.test(text))return;
  const ranges=[...text.matchAll(/\b(\d\d:\d\d)\s*[–-]\s*(\d\d:\d\d)\b/g)];
  if(!ranges.length)return;
  const month=Number(date.slice(5,7)),day=new Date(date+'T00:00Z').getUTCDay();
  let index=0;
  if(ranges.length>1){
    if(ranges.length!==2)return;
    if(/Nov–Apr/.test(text)&&/May–Oct/.test(text))index=Number(month>=5&&month<=10);
    else if(/Through 31 March 2027/.test(text))index=Number(date>'2027-03-31');
    else if(/Apr–Oct/.test(text)&&/Nov–Mar/.test(text))index=Number(month<4||month>10);
    else if(/Mar–Oct/.test(text)&&/Nov–Feb/.test(text))index=Number(month<3||month>10);
    else if(/Apr–Nov/.test(text)&&/Dec–Mar/.test(text))index=Number(month<4||month>11);
    else if(/Tue–Thu and Sun/.test(text)&&/Fri–Sat/.test(text))index=Number(day===5||day===6);
    else return;
  }
  const selected=ranges[index]!;
  const open=minutes(selected[1]!),close=minutes(selected[2]!);
  const after=text.slice(selected.index!+selected[0].length,ranges[index+1]?.index);
  const last=after.match(/last (?:entry|admission|tickets)(?: usually)? (\d\d:\d\d)|entry at (\d\d:\d\d)/i);
  const entry=last?minutes((last[1]??last[2])!):undefined;
  if(open>=close||close>1440)return;
  return {open,close,entry,label:clock(open)+' – '+clock(close)};
}

// Only the guide's daytime wording implies this fallback. An explicit
// opening range takes precedence, including a later closing time.
export function daylightEnd(stop:{place?:Place;open?:number;close?:number}){
  if(stop.place&&!stop.open&&!stop.close&&/daylight|daytime|sunset/i.test(stop.place.hours??''))return 1050;
}
