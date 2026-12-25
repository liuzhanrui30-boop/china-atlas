import {displayDate} from './dateText';
import {regionalDays,regionalStays,type RegionalPreferences} from './regionPlan';
import {regionEstimate} from './regionBudget';

export function compareRegions(pair:RegionalPreferences[],names:string[],zh:boolean){
  if(pair.length!==2||names.length!==2)return [];
  const rows=pair.map(p=>{
    const days=regionalDays(p);
    return {length:days.length,moves:Math.max(0,regionalStays(days).length-1),cost:regionEstimate(p,days)};
  });
  const a=rows[0]!,b=rows[1]!,result:string[]=[];
  const days=Math.abs(a.length-b.length);
  const shorter=names[a.length<b.length?0:1];
  if(days)result.push(zh?shorter+' 少用 '+days+' 天':shorter+(days===1?' takes one day less':' takes '+days+' fewer days'));
  const moves=Math.abs(a.moves-b.moves);
  const simpler=names[a.moves<b.moves?0:1];
  if(moves)result.push(zh?simpler+' 少换 '+moves+' 次酒店':simpler+(moves===1?' has one fewer hotel change':' has '+moves+' fewer hotel changes'));
  if(!days&&!moves)result.push(zh?'天数与换酒店次数相同':'Same length and hotel changes');
  // Never rank two overlapping price bands, unsupported estimates or different currencies.
  if(!a.cost.requiresQuote&&!b.cost.requiresQuote&&a.cost.currency===b.cost.currency&&pair[0]!.people===pair[1]!.people){
    const lower=a.cost.total[1]<b.cost.total[0]?0:b.cost.total[1]<a.cost.total[0]?1:-1;
    if(lower>=0)result.push(zh?names[lower]+' 预估总价较低':names[lower]+' has the lower estimated total');
  }
  return result;
}

export function changeSummary(before:RegionalPreferences,after:RegionalPreferences,zh:boolean){
  const was=regionalDays(before),now=regionalDays(after);
  const changes:string[]=[];
  if(before.id!==after.id)return [zh?'目的地更改':'Destination changed'];
  if(before.start!==after.start)changes.push((zh?'出发日期改为 ':'Starts ')+displayDate(after.start,zh?'zh':'en'));
  if(was.length!==now.length)changes.push(was.length+(zh?' 改为 ':' to ')+now.length+(zh?' 天':' days'));
  if(before.people!==after.people)changes.push(before.people+(zh?' 改为 ':' to ')+after.people+(zh?' 人':after.people===1?' traveller':' travellers'));
  if(before.order.join()!==after.order.join())changes.push(zh?'站点或顺序有变':'Stops or order changed');
  if(before.budget!==after.budget)changes.push(zh?'预算档次更改':'Budget tier changed');
  if(!changes.length&&before.relaxed!==after.relaxed)changes.push(zh?'节奏更改':'Pace changed');
  if(!changes.length&&before.edges!==after.edges)changes.push(zh?'抵达或离开安排调整':'Travel days changed');
  const booked=regionalStays(was),next=regionalStays(now);
  const recheck=booked.filter(a=>before.people!==after.people||!next.some(b=>
    b.base===a.base&&b.checkIn===a.checkIn&&b.checkOut===a.checkOut)).length;
  if(recheck)changes.push(zh?recheck+' 段住宿需复核':'Recheck '+recheck+(recheck===1?' stay':' stays'));
  return changes;
}
