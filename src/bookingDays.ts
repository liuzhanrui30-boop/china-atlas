import {cities,type Place} from './catalog';
import type {Trip} from './planner';
import {regionalGuide,regionalDays,baseName,visitName,type RegionalPreferences} from './regionPlan';
import {destination} from './visit';
import type {BookingDay} from './bookings';

type Ideas=NonNullable<BookingDay['ideas']>;
type Language='en'|'zh';
export function cityBookingDays(trip:Trip,catalog:Place[],lang:Language):BookingDay[]{
  function name(key:Trip['days'][number]['city']){return lang==='zh'?cities[key].chinese:cities[key].name}
  return trip.days.map(d=>{
    const ideas:Ideas=[];
    const title=d.rail?name(d.rail.from)+(d.rail.sameDayReturn?' ↔ ':' → ')+name(d.city):name(d.city);
    if(d.rail){
      const kind=d.rail.ferry?'other':'train';
      if(d.rail.sameDayReturn)ideas.push({kind,title:name(d.rail.from)+' → '+name(d.city)},
        {kind,title:name(d.city)+' → '+name(d.rail.from)});
      else ideas.push({kind,title});
    }
    for(const id of d.stops){
      const place=catalog.find(p=>p.id===id);
      if(place)ideas.push({kind:'entry',title:place.name,address:destination(id,place.address)});
    }
    return {date:d.date,name:title,key:['city',d.city,d.kind,d.rail?.from,...d.stops].join('/'),ideas};
  });
}

export function regionBookingDays(p:RegionalPreferences,lang:Language):BookingDay[]{
  const {data,stops}=regionalGuide(p.id);
  const name=(i:number)=>baseName(data.bases[i]!,lang);
  return regionalDays(p).map(d=>{
    const title=d.base===d.end?name(d.base):name(d.base)+' → '+name(d.end);
    const ideas:Ideas=d.picks.map(i=>({kind:'entry',title:visitName(stops[i]!,lang),address:stops[i]!.pin}));
    if(d.kind==='transfer')ideas.unshift({kind:'other',title});
    return {date:d.date,name:title,key:['region',p.id,d.base,d.end,d.kind,...d.picks].join('/'),ideas};
  });
}
