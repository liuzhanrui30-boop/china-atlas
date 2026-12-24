import {cities} from '../src/catalog.ts';
import {rainOptions} from '../src/dayLocal.ts';
import {isNightSight,signatures} from '../src/signatures.ts';
import {daysOf,protectedDate} from './trip-view.mjs';
import {schedule,shortDay,tryDay,visitMinutes,withStop} from './full-days.mjs';
import {rainSight} from './rain-sights.mjs';

const needsView=id=>rainSight.get(id)==='view';
const covered=(view,id)=>rainSight.has(id)?rainSight.get(id)==='covered'||needsView(id):view.day.indoor.some(s=>s.id===id);
const replacements=view=>rainOptions(view.day,[],new Map()).filter(s=>!needsView(s.id)&&covered(view,s.id));
const scheduled=(view,id)=>view.items.some(r=>r.stop?.id===id);
const avoid=id=>rainSight.get(id)==='avoid';

// A venue must be on the dated menu. Reserve actual choices, including
// outings, across the stay. Do not borrow a museum from a different date.
export async function planRain(t,day,lang,notes,protect,prior){
  const days=daysOf(t),zh=lang==='zh',slow=shortDay(t);
  const initial=prior??await schedule(t,lang);
  let views=initial;
  const eligible=days.flatMap((d,i)=>(!day||day===i+1)&&!protectedDate(t,d.date)?[i]:[]);
  const reserved=new Set(days.flatMap(d=>d.stops));
  for(const v of views)for(const r of v.items)if(r.outing&&r.stop&&!r.stop.suggested)reserved.add(r.stop.id);
  const full=i=>days[i].kind==='explore';
  const outdoors=[];
  for(const city of new Set(eligible.map(i=>days[i].city))){
    const slots=eligible.filter(i=>days[i].city===city);
    const landmarks=signatures[city].slice(0,2);
    const hasOptions=slots.some(i=>views[i].day.indoor.some(s=>!s.show&&!s.closed));
    const fixed=(i,k)=>k==='li-river'||t.mustSee.includes(k)||protect.has(k)||
      covered(views[i],k)||landmarks.includes(k)&&!avoid(k);
    const indoor=i=>views[i].items.some(r=>r.stop&&!r.stop.suggested&&covered(views[i],r.stop.id));
    // Use scarce indoor visits on exposed excursions and short full days
    // before arrivals, departures or dates already spent under cover.
    const score=i=>Number(full(i))*2+Number(days[i].stops.some(avoid))*4-Number(indoor(i))+
      Number(full(i)&&visitMinutes(initial[i])<150);
    let changed=false;
    for(const i of slots.slice().sort((a,b)=>score(b)-score(a))){
      const {date,stops}=days[i],old=t.times[date],view=views[i];
      if(!hasOptions||stops.includes('li-river')||Object.keys(old??{}).some(k=>k.startsWith('extra:')))continue;
      const keep=stops.filter(k=>fixed(i,k)||old?.['visit:'+k]||old?.['move:'+k]);
      const optional=stops.filter(k=>!keep.includes(k)).sort((a,b)=>Number(avoid(a))-Number(avoid(b)));
      const outdoorExtra=view.items.some(r=>r.stop?.suggested&&!covered(view,r.stop.id));
      if(indoor(i)&&!optional.length&&(day||!outdoorExtra))continue;
      const options=replacements(view).filter(s=>!reserved.has(s.id)&&!s.show&&
        !isNightSight(s.id)&&!views.some((v,j)=>i!==j&&scheduled(v,s.id)&&
          (day||protectedDate(t,v.day.date))));
      const venues=options.filter(s=>!s.night),shops=options.filter(s=>s.night);
      const target=full(i)&&!slow?150:0;
      // A second cultural stop can complete a short museum visit. A
      // shopping centre can only follow a real visit, never stand alone.
      const attempt=async(base,choices,minimum=target)=>{
        const ids=choices.reduce((ids,s)=>s.place?withStop(ids,s.id):ids,base);
        const times={...old};
        for(const s of choices)times['extra:rain:'+s.id]={};
        const next=await tryDay(t,views,i,ids,lang,{times,edited:true,keepOthers:false,accept:(v,all)=>{
          if(visitMinutes(v)<minimum)return false;
          const visits=v.items.filter(r=>r.kind==='visit'&&!r.continuation);
          if(!visits.length||slow&&visits.length>2)return false;
          for(const s of choices){
            const visit=visits.find(r=>r.outing==='extra:rain:'+s.id);
            if(!visit?.stop.indoor||visit.stop.suggested||visit.end-visit.start<30||
              s.id==='798'&&visit.end>1050||s.night&&visits.indexOf(visit)!==1||
              all.some((other,j)=>j!==i&&scheduled(other,s.id)))return false;
          }
          return all.every((other,j)=>j===i||!full(j)||visitMinutes(other)>=Math.min(150,visitMinutes(initial[j])));
        }});
        if(!next)return false;
        views=next;
        for(const s of choices)reserved.add(s.id);
        changed=true;
        return true;
      };
      // Prefer replacement to a detour. If there is too little time
      // indoors, retain the saved visit and flag the weather exposure.
      if(indoor(i)&&!optional.length){
        // A full museum visit needs no automatic outdoor detour in rain.
        // Leave the schedule alone if that would lose a second covered stop.
        if(!view.items.some(r=>r.stop?.suggested&&covered(view,r.stop.id)))await attempt(stops,[]);
        continue;
      }
      let done=false;
      for(let count=0;count<=optional.length&&!done;count++){
        const base=stops.filter(k=>keep.includes(k)||optional.slice(0,count).includes(k));
        for(const venue of venues){
          if(await attempt(base,[venue])){done=true;break}
        }
        if(!done&&target&&!base.some(k=>!isNightSight(k))){
          for(const [j,a] of venues.entries()){
            for(const b of venues.slice(j+1))if(await attempt(base,[a,b])){done=true;break}
            if(done)break;
          }
        }
        if(!done&&!indoor(i)&&!slow&&(!slots.some(indoor)||target&&visitMinutes(view)<target)){
          for(const shop of shops){
            const first=base.some(k=>!isNightSight(k))?[[]]:venues.map(s=>[s]);
            for(const pair of first)if(await attempt(base,[...pair,shop])){done=true;break}
            if(done)break;
          }
        }
      }
      // An already short day may have no complete indoor route. Keep
      // every saved sight and accept only a genuine increase in time.
      if(!done&&target&&visitMinutes(view)<target){
        for(const venue of venues)if(await attempt(stops,[venue],visitMinutes(view)+1))break;
      }
    }
    if(day&&!changed){
      const view=views[day-1],options=replacements(view);
      const visit=options.find(s=>scheduled(view,s.id))??options.find(s=>views.some(v=>scheduled(v,s.id)));
      if(visit){
        const at=views.findIndex(v=>scheduled(v,visit.id))+1;
        notes.push(zh?visit.name+'是室内景点，已安排在第 '+at+' 天。':
          visit.name+' is indoors and already on day '+at+'.');
      }else if(options.length)notes.push(zh?'可以考虑'+options[0].name+'。要换到哪一天？':
        'Consider '+options[0].name+' for rain. Which other day would work?');
    }
    const outside=slots.filter(i=>views[i].items.some(r=>r.stop&&!covered(views[i],r.stop.id)));
    if(outside.length||!slots.some(indoor)){
      const label=zh?cities[city].chinese:cities[city].name;
      outdoors.push(label+(outside.length?' '+(zh?'第 ':'day'+(outside.length>1?'s':'')+' ')+
        outside.map(i=>i+1).join(zh?'、':', ')+(zh?' 天':''):''));
    }
  }
  const towers=new Set();
  for(const [i,v] of views.entries())if(!day||day===i+1){
    for(const s of v.day.stops)if(needsView(s.id)&&days[i].stops.includes(s.id))towers.add(s.name);
  }
  if(towers.size)notes.push(zh?'云层较高时再去'+[...towers].join('、')+'。':
    'Go to '+[...towers].join(', ')+' only if the cloud is high.');
  if(outdoors.length){
    const exposed=eligible.some(i=>views[i].items.some(r=>r.stop&&avoid(r.stop.id)));
    const advice=exposed?(zh?'带上雨衣，出发前确认天气和运营情况，条件不合适就改期。':
      'Bring a rain jacket. Check conditions and service before leaving, and postpone if unsafe.'):
      (zh?'带上雨衣，出发前确认开放情况。':'Bring a rain jacket and check access before leaving.');
    notes.push((zh?outdoors.join('、')+'仍有户外行程。':'Outdoor stops remain in '+outdoors.join(' · ')+'. ')+advice);
  }
}
