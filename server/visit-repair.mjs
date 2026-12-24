import {daylightEnd} from '../src/guideHours.ts';
import {afterDaylight,schedule,tryDay,withStop} from './full-days.mjs';
import {hhmm,protectedDate} from './trip-view.mjs';

// Only a missed guide window or a daylight overrun can trigger repair.
// Other conflicts (closures, reservations, overlapping edits) still fail
// the usual validation. A split visit includes its break in the deadline.
function missed(view){
  const late=view.conflicts.filter(c=>c.window).map(c=>({stop:c.stop,...c.window}));
  for(const row of view.items.filter(afterDaylight)){
    const first=row.continuation?view.items.find(r=>r.id==='visit:'+row.stop.id):row;
    const deadline=daylightEnd(row.stop);
    late.push({stop:row.stop,deadline,available:first.visitMinutes-(row.end-deadline)});
  }
  return late;
}

function clearVisit(t,i,date,id){
  const day=t.days[i],times=t.times[date];
  day.stops=day.stops.filter(k=>k!==id);
  day.edited=true;
  if(!times)return;
  for(const key of ['visit:'+id,'move:'+id,'extra:rain:'+id])delete times[key];
  if(!Object.keys(times).length)delete t.times[date];
}

// Work on the proposal only. Retry after each change because moving one
// visit can free the time needed by the next one on the same day.
export async function repairVisits(before,t,lang,notes){
  const checked=new Set(),removed=new Set(),handled=new Set(),cleared=new Map(),zh=lang==='zh';
  if(t.lockedDates.length)t.baseline??=before;
  let views=await schedule(t,lang);
  for(const [i,d] of t.days.entries()){
    const date=views[i].day.date,locked=protectedDate(t,date);
    const held=id=>locked||t.mustSee.includes(id);
    while(true){
      const problem=missed(views[i]).find(({stop})=>!handled.has(stop.id)&&
        before.days[i].stops.includes(stop.id)&&d.stops.includes(stop.id));
      // A booked visit may already use the shorter automatic timeline.
      // Keep its stored record intact and still flag the original deadline.
      const trimmed=views[i].items.find(r=>r.daylightTrimmed&&held(r.stop.id)&&
        before.days[i].stops.includes(r.stop.id)&&!handled.has(r.stop.id));
      if(!problem&&!trimmed)break;
      const {stop:{id,name},deadline,available}=problem??{stop:trimmed.stop,deadline:daylightEnd(trimmed.stop)};
      handled.add(id);
      const key='visit:'+id,when=hhmm(deadline);
      if(held(id)){
        checked.add(id);
        notes.push(zh?'第 '+(i+1)+' 天保留'+name+'，请确认 '+when+' 前能否游览。':
          'Day '+(i+1)+' · Check whether you can visit '+name+' before '+when+'.');
        continue;
      }
      const old=t.times[date]?.[key];
      if(available>=30){
        const times={...t.times[date],[key]:{...old,minutes:available}};
        const next=await tryDay(t,views,i,d.stops,lang,{times,keepOthers:false});
        if(next){views=next;continue}
      }
      clearVisit(t,i,date,id);
      if(!cleared.has(i))cleared.set(i,new Set());
      cleared.get(i).add(id);
      views=await schedule(t,lang);
      const slots=t.days.flatMap((other,j)=>i!==j&&d.city===other.city&&!protectedDate(t,views[j].day.date)&&
        !(other.edited&&!other.stops.length)?[j]:[]).sort((a,b)=>Math.abs(i-a)-Math.abs(i-b));
      let moved;
      for(const j of slots){
        const dest=views[j].day.date,times={...t.times[dest]};
        if(old?.minutes)times[key]={minutes:old.minutes};
        const next=await tryDay(t,views,j,withStop(t.days[j].stops,id),lang,{
          times,edited:true,keepOthers:false,
          accept:(v,all)=>v.items.some(r=>r.id===key&&r.visitMinutes>=30)&&
            !all.some((other,k)=>j!==k&&other.items.some(r=>r.stop?.id===id))
        });
        if(next){views=next;moved=j;break}
      }
      if(moved!==undefined){
        notes.push(zh?name+'改到第 '+(moved+1)+' 天，原定当天赶不上 '+when+'。':
          'Moved '+name+' to day '+(moved+1)+'. There wasn’t time before '+when+'.');
      }else{
        removed.add(id);
        notes.push(zh?name+'在 '+when+' 前来不及游览，其他日期也排不开，已从方案中移除。':
          'Left out '+name+'. No visit fits before '+when+' or on another day.');
      }
    }
  }
  return {checked,removed,cleared,views};
}
