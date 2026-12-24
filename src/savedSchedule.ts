import type {HelperTrip} from './helperTrip';
import type {Trip} from './planner';
import type {RegionSource,DaySource} from './dayModel';
import type {RegionRecord} from './regionStore';

// Local scheduling data only. Sharing and the helper each serialize their own
// allowlist. A frozen source is one level deep and never contains a catalogue.
export type SavedSchedule={
  areas:Record<string,string>;
  valuePlan?:boolean;
  needs:HelperTrip['needs'];
  dayPace?:'Balanced'|'Relaxed';
  frozen?:{dates:string[];base:{trip:Trip;valuePlan?:boolean;areas?:Record<string,string>}|RegionSource};
};
export function regionSchedule(record?:RegionRecord){
  const helper=record?.helper;
  if(!helper)return {};
  const {needs:n,areas,dayPace}=helper;
  return {helper,areas,dayPace,answers:{childAges:Array(n.children).fill(null),seniors:n.seniors,foodNeeds:n.foodNeeds,
    mobility:n.wheelchair?'wheelchair' as const:n.lessWalking?'limited' as const:undefined}};
}

export function scheduleSources(source:DaySource){
  const helper='trip' in source?source.trip.helper:source.helper;
  if(!helper)return {current:source};
  const areas=source.areas??helper.areas;
  const current='trip' in source?{...source,areas,
    valuePlan:source.valuePlan??(helper.valuePlan===true&&source.trip.preferences.budget==='Value')}:{...source,areas};
  const saved=helper.frozen;
  if(!saved)return {current};
  const {base,dates}=saved;
  // Personal addresses stay in the current record. They must never be
  // duplicated in replay data or restored by an unrelated later edit.
  if('trip' in base&&'trip' in source){
    const {arrivalPoint,departurePoint}=source.trip.preferences;
    const preferences={...base.trip.preferences,...(arrivalPoint?{arrivalPoint}:{}),...(departurePoint?{departurePoint}:{})};
    const trip={...base.trip,preferences,stays:source.trip.stays,days:base.trip.days.map(d=>
      dates.includes(d.date)?source.trip.days.find(a=>a.date===d.date)??d:d)};
    return {current,dates,previous:{trip,catalog:source.catalog,areas:base.areas,valuePlan:base.valuePlan}};
  }
  if('plan' in base&&'plan' in source)return {current,dates,previous:{...base,addresses:source.addresses}};
  return {current};
}
