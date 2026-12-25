import {cities,places} from './catalog';
import {baseName,regionalDays,regionalGuide,visitName} from './regionPlan';
import type {Language} from './language';
import type {TripSource} from './tripHub';
import type {AgencyDay} from './agency';
import {chineseText} from './dictionary';

// Rebuild each day from the public catalogue. Never spread a saved object,
// even for a custom stop, a manually named trip or a regional hotel stay.
export function agencyTrip(source:TripSource,lang:Language):AgencyDay[]{
  if(source.kind==='region'){
    const {plan}=source.item;
    const {data,stops}=regionalGuide(plan.id);
    return regionalDays(plan).map(({date,end,picks})=>({
      date,destination:baseName(data.bases[end]!,lang),
      stops:picks.map(i=>visitName(stops[i]!,lang)),
    }));
  }
  const {words}=chineseText();
  return source.item.trip.days.map(({date,city,stops})=>({
    date,destination:lang==='zh'?cities[city].chinese:cities[city].name,
    stops:stops.flatMap(id=>{
      const place=places.find(p=>p.id===id&&p.city===city);
      return place?[lang==='zh'?words[place.name]??place.name:place.name]:[];
    }),
  }));
}
