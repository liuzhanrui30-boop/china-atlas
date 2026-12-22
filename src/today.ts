import {bookingAgenda,type BookingContext,type BookingKind,type BookingRow} from './bookings';

const minute=60000;
export function chinaClock(now:number){
  const local=new Date(now+480*minute).toISOString();
  const h=Number(local.slice(11,13));
  const period=h<5||h>=20?'night':h<8?'dawn':h<17?'day':'sunset';
  return {date:local.slice(0,10),time:local.slice(11,16),period} as const;
}
export type TimeOfDay=ReturnType<typeof chinaClock>['period'];

// These are the end times of the user's itinerary blocks. They are not
// published closing times. Keep earlier stops available for manual review.
export function plannedTarget<T extends {untilMinute?:number}>(rows:T[],date:string,now:number){
  const clock=chinaClock(now);
  if(date!==clock.date)return {next:rows[0],earlier:[] as T[]};
  const minuteOfDay=Number(clock.time.slice(0,2))*60+Number(clock.time.slice(-2));
  const earlier=rows.filter(r=>r.untilMinute!==undefined&&r.untilMinute<=minuteOfDay);
  return {next:rows.find(r=>!earlier.includes(r)),earlier};
}

// Used to prioritize cards, never presented as travel times or check-in rules.
const attention:Record<BookingKind,number>={flight:180,train:90,entry:45,stay:30,meal:30,other:45};
export function dayFocus(context:BookingContext|undefined,date:string,now:number,duration=0){
  const agenda=bookingAgenda(context?.items??[],context?.days??[],now);
  const active=chinaClock(now).date===date;
  const start=Date.parse(date+'T00:00:00+08:00');
  const rows=agenda.rows.filter(r=>!r.review&&(r.item.date===date||r.start<start&&r.end>start));
  // A hotel stay should not conceal a time-sensitive train the next morning.
  const live=(r:BookingRow)=>r.current&&r.item.kind!=='stay';
  const relevant=rows.filter(r=>!r.item.done&&!r.past);
  const ongoing=active?relevant.filter(live):[];
  const upcoming=relevant.find(r=>r.start>now);
  const urgent=upcoming&&upcoming.start-now<=attention[upcoming.item.kind]*minute;
  const booking=urgent?upcoming:ongoing[0]??upcoming;
  const minutes=booking?Math.max(0,Math.ceil((booking.start-now)/minute)):undefined;
  const clash=!!booking?.conflicts.length;
  const tight=!!(duration&&minutes&&duration>=minutes);
  const priority=active&&!!booking&&(!!urgent||booking.current||tight||clash);
  const review=agenda.needsReview.some(r=>r.item.date===date);
  return {booking,minutes,clash,tight,priority,review,rows,active,upcoming};
}

export function relativeTime(n:number,zh:boolean){
  const hrs=Math.floor(n/60),minutes=n%60;
  if(zh)return (hrs?hrs+' 小时':'')+(minutes||!hrs?(hrs?' ':'')+minutes+' 分钟':'')+'后';
  return 'In '+(hrs?hrs+'h':'')+(minutes||!hrs?(hrs?' ':'')+minutes+' min':'');
}
