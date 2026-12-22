import {looksPrivate} from './privacy';

// These notes belong to the local saved record. Never attach them to a
// shareable Trip or RegionalPreferences, even when a date changes.
export const bookingKinds=['train','flight','entry','stay','meal','other'] as const;
export type BookingKind=typeof bookingKinds[number];
export type Booking={
  id:string;
  kind:BookingKind;
  date:string;
  time:string;
  end?:string;
  overnight?:true;
  title:string;
  address?:string;
  dayKey:string;
  done?:true;
};
export type BookingDay={date:string;name:string;key:string;ideas?:{title:string;address?:string;kind:BookingKind}[]};
export type BookingContext={days:BookingDay[];items:Booking[];commit:(items:Booking[])=>boolean};
export const maxBookings=80;
const validTime=/^(?:[01]\d|2[0-3]):[0-5]\d$/;
const sensitive=/(?:[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]|https?:\/\/|www\.|\S+@\S+\.|(?:\d[ \-]?){10,}|(?:passport|booking (?:ref|id|number)|confirmation (?:code|id)|身份证|护照号|订单号)\s*[#：:\d])/i;
function safeText(v:unknown,max:number):v is string{
  return typeof v==='string'&&v.length<=max&&!!v.trim()&&!sensitive.test(v.normalize('NFKC'))&&!looksPrivate(v);
}

// Accept digit-only input from mobile keypads, 24-hour time and explicit
// am/pm. Reject ambiguous short values rather than guessing a time of day.
export function bookingTime(raw:string):string|undefined{
  const value=raw.normalize('NFKC').trim().toLowerCase();
  const parts=/^(\d{1,2})(?::?(\d\d))?(?:\s*([ap])\.?m\.?)?$/.exec(value);
  if(!parts||(!parts[2]&&!parts[3]))return;
  let h=Number(parts[1]);
  const m=parts[2]??'00';
  if(parts[3]){
    if(h===0||h>12)return;
    h=h%12+(parts[3]==='p'?12:0);
  }
  const result=String(h).padStart(2,'0')+':'+m;
  if(validTime.test(result))return result;
}

export function realBookingDate(date:unknown):date is string{
  if(typeof date!=='string'||!/^20\d\d-\d\d-\d\d$|^2100-\d\d-\d\d$/.test(date))return false;
  const ms=Date.parse(date+'T00:00:00Z');
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===date;
}

export function checkedBooking(value:unknown):Booking|undefined{
  if(!value||typeof value!=='object')return;
  const b=value as Booking;
  if(typeof b.id!=='string'||!/^[a-z\d-]{1,64}$/.test(b.id)||!bookingKinds.includes(b.kind)||
    !realBookingDate(b.date)||typeof b.time!=='string'||!validTime.test(b.time)||!safeText(b.title,80)||
    typeof b.dayKey!=='string'||!b.dayKey.length||b.dayKey.length>500||/[\u0000-\u001f]/.test(b.dayKey)||
    b.address!==undefined&&!safeText(b.address,160)||b.done!==undefined&&b.done!==true||
    b.overnight!==undefined&&b.overnight!==true)return;
  if(b.end!==undefined&&(typeof b.end!=='string'||!validTime.test(b.end)||b.end===b.time||
    (b.end<b.time)!==!!b.overnight)||b.overnight&&!b.end)return;
  return {id:b.id,kind:b.kind,date:b.date,time:b.time,title:b.title.trim(),dayKey:b.dayKey,
    ...(b.end&&{end:b.end}),...(b.overnight&&{overnight:true}),...(b.address&&{address:b.address.trim()}),
    ...(b.done&&{done:true})};
}

export function readBookings(raw:unknown):Booking[]{
  if(!Array.isArray(raw))return [];
  const list:Booking[]=[],ids=new Set<string>();
  for(const v of raw.slice(0,maxBookings)){
    const entry=checkedBooking(v);
    if(entry&&!ids.has(entry.id)){list.push(entry);ids.add(entry.id);}
  }
  return list.sort((a,b)=>a.date.localeCompare(b.date)||a.time.localeCompare(b.time)||a.id.localeCompare(b.id));
}
export function validatedBookings(raw:Booking[]):Booking[]{
  const parsed=readBookings(raw);
  if(parsed.length!==raw.length)throw Error('Invalid reservations');
  return parsed;
}

export function bookingBounds(b:Booking){
  const start=Date.parse(b.date+'T'+b.time+':00+08:00');
  const end=b.end?Date.parse(b.date+'T'+b.end+':00+08:00')+(b.overnight?86400000:0):start+60000;
  return {start,end};
}

export function bookingAgenda(items:Booking[],days:BookingDay[],now=Date.now()){
  const keys=new Map(days.map(d=>[d.date,d.key]));
  const rows=readBookings(items).map(item=>{
    const {start,end}=bookingBounds(item);
    const review=keys.get(item.date)!==item.dayKey;
    const current=!review&&!item.done&&now>=start&&now<end;
    const past=end<=now;
    return {item,start,end,review,current,past,conflicts:[] as string[]};
  });
  for(let i=0;i<rows.length;i++){
    const a=rows[i]!;
    if(a.item.done||a.review)continue;
    for(const b of rows.slice(i+1)){
      if(b.start>=a.end)break;
      if(b.item.done||b.review)continue;
      // Occupying a room is not an appointment for the entire night.
      // Keep duplicate room nights and actual check-in time collisions.
      if((a.item.kind==='stay')!==(b.item.kind==='stay')){
        const room=a.item.kind==='stay'?a:b;
        const event=room===a?b:a;
        if(room.item.overnight&&(event.start>room.start||event.end<=room.start))continue;
      }
      a.conflicts.push(b.item.id);
      b.conflicts.push(a.item.id);
    }
  }
  const needsReview=rows.filter(r=>r.review);
  const upcoming=rows.filter(r=>!r.review&&!r.item.done&&!r.past);
  const previous=rows.filter(r=>!r.review&&(r.item.done||r.past)).reverse();
  const clashes=rows.filter(r=>r.conflicts.length&&!r.past);
  const current=upcoming[0];
  const next=current?.current&&current.item.kind==='stay'?
    upcoming.find(r=>r.item.kind!=='stay'&&r.start<current.end)??current:current;
  return {rows,needsReview,upcoming,previous,clashes,next};
}
export type BookingRow=ReturnType<typeof bookingAgenda>['rows'][number];

export function bookingLabel(item:Booking,zh:boolean){
  return item.time+(item.end?' – '+item.end+(item.overnight?(zh?' 次日':' +1'):''):'');
}
