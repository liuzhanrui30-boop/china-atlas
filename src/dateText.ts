import type {Language} from './language';

export function chinaDate(now = new Date()): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

export function nextDate(start: string, days: number): string {
  const date = new Date(start + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Calendar days have no device time zone. Some Intl implementations use
// numeric slashes for Chinese short months or for a range of dates.
let shortDate: Intl.DateTimeFormat | undefined;
const english = () => shortDate ??= new Intl.DateTimeFormat('en-US', {
  timeZone:'UTC', year:'numeric', month:'short', day:'numeric',
});
const day = (value:string) => new Date(value+'T00:00:00Z');

export function displayDate(value:string,lang:Language,monthOnly=false) {
  if(lang==='zh'){
    const [year,month,date]=value.split('-');
    return year+'年'+Number(month)+'月'+(monthOnly?'':Number(date)+'日');
  }
  if(!monthOnly)return english().format(day(value));
  return new Intl.DateTimeFormat('en-US',{timeZone:'UTC',year:'numeric',month:'long'}).format(day(value));
}

export function tripRange(first:string,last:string,lang:Language,printing=false){
  const start=displayDate(first,lang);
  if(first===last)return start;
  if(lang==='zh'){
    const end=displayDate(last,lang);
    const common=first.slice(0,7)===last.slice(0,7)?'月':first.slice(0,4)===last.slice(0,4)?'年':'';
    return start+'至'+(common?end.slice(end.indexOf(common)+1):end);
  }
  const end=displayDate(last,lang);
  if(printing)return typeof english().formatRange==='function'?english().formatRange(day(first),day(last)):start+' – '+end;
  if(first.slice(0,4)!==last.slice(0,4))return start+' – '+end;
  const until=first.slice(0,7)===last.slice(0,7)?end.slice(end.indexOf(' ')+1):end;
  return start.split(',')[0]+' – '+until;
}
