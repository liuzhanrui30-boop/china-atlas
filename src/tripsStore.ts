import {cityName} from './tripNames';
import { cityIds, places } from './catalog';
import { budgets, interests, nextDate, paces, preferencesError, type Trip } from './planner';
import {readBook,checkedBook,type SpendBook} from './spending';
import {readBookings,validatedBookings,type Booking} from './bookings';
import { read, write } from './storage';
import {retain,storedObject} from './localFields';

export type SavedTrip = { id: string; name: string; customName?:boolean; updatedAt: string; trip: Trip; bookings?: Booking[]; spending?: SpendBook };
export type TripsStore = { activeId: string; items: SavedTrip[]; damaged?: boolean };

const key = 'trips-v2';
export class TripsChanged extends Error {}
function localRecord({id,name,customName,updatedAt,trip,bookings,spending}:SavedTrip):SavedTrip{
  const items=readBookings(bookings);
  const book=readBook(spending,'CNY');
  return {id,name,...(customName===true?{customName}:{}),updatedAt,trip,...(book.entries.length||book.limit?{spending:book}:{}),...(items.length?{bookings:items}:{})};
}

const stopCities = new Map(places.map(place => [place.id, place.city]));
const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');
export function isTrip(value: unknown): value is Trip {
  if (!value || typeof value !== 'object') return false;
  const trip = value as Trip;
  const pref = trip.preferences;
  const outing=pref?.dayTrip&&Array.isArray(trip.days)?trip.days.findIndex(d=>d?.rail?.sameDayReturn):-1;
  if(pref?.dayTrip&&(outing<1||outing>=pref.days-1))return false;
  if (!pref || !Array.isArray(pref.cities) || typeof pref.start !== 'string' ||
    !paces.includes(pref.pace) || !budgets.includes(pref.budget) || !Array.isArray(pref.interests) ||
    !pref.interests.every(item => interests.includes(item)) || preferencesError(pref)) return false;
  if(trip.costs && ![trip.costs.intercity,trip.costs.tickets,trip.costs.other].every(n=>Number.isInteger(n)&&n>=0&&n<=9999999))return false;
  if(trip.costs){
    const {rooms,lodging,fixed,children=0,seniors=0}=trip.costs;
    if(![children,seniors].every(n=>Number.isInteger(n)&&n>=0)||children+seniors>(pref.people??1))return false;
    if(rooms!==undefined&&(!Number.isInteger(rooms)||rooms<1||rooms>20))return false;
    if(lodging!==undefined&&(!Number.isInteger(lodging)||lodging<0||lodging>9999999))return false;
    if(fixed!==undefined&&(!Array.isArray(fixed)||fixed.some(k=>!['lodging','tickets','intercity'].includes(k))))return false;
  }
  return Array.isArray(trip.days) && trip.days.length === pref.days && strings(trip.checked) &&
    [trip.mustSee, trip.visited, pref.excluded].every(list => list === undefined || strings(list)) &&
    (!trip.stays || typeof trip.stays === 'object' && Object.values(trip.stays).every(value => typeof value === 'string')) &&
    trip.days.every((day, index) => day && pref.cities.includes(day.city) && day.date === nextDate(pref.start, index) &&
      ['explore', 'rail', 'arrival', 'departure'].includes(day.kind) &&
      (day.rail?.sameDayReturn===undefined||day.rail.sameDayReturn===true) &&
      !!day.rail?.sameDayReturn===(!!pref.dayTrip&&index===outing) &&
      (!pref.dayTrip||(index===outing?day.city!==pref.arrival&&day.rail?.from===pref.arrival:day.city===pref.arrival&&!day.rail)) &&
      strings(day.stops) && day.stops.every(id => stopCities.get(id) === day.city) &&
      (day.agent === undefined || day.agent && Number.isInteger(day.agent.hour) && strings(day.agent.original) &&
        (day.agent.note === undefined || typeof day.agent.note === 'string') &&
        (day.agent.startTime === undefined || typeof day.agent.startTime === 'string' && /^\d\d:\d\d$/.test(day.agent.startTime))) &&
      (day.custom === undefined || Array.isArray(day.custom) && day.custom.every(item =>
        item && typeof item.id === 'string' && typeof item.title === 'string' &&
        (item.note === undefined || typeof item.note === 'string'))) &&
      (!day.rail || cityIds.includes(day.rail.from) && day.rail.to === day.city && typeof day.rail.leaving === 'string' &&
        typeof day.rail.arriving === 'string' && typeof day.rail.estimate === 'string'));
}

function visibleTrips(data:Partial<TripsStore>):TripsStore{
  const items = Array.isArray(data.items) ? data.items.filter(item => item && typeof item.id === 'string' &&
    typeof item.name === 'string' && typeof item.updatedAt === 'string' && isTrip(item.trip)).map(localRecord) : [];
  const damaged = !Array.isArray(data.items) || items.length !== data.items.length;
  return { items, activeId: items.find(item => item.id === data.activeId)?.id ?? items[0]?.id ?? '', ...(damaged ? { damaged } : {}) };
}

export function loadTrips(): TripsStore {
  const empty = { activeId: '', items: [] };
  try {
    const saved = read(key);
    if (saved !== null) return visibleTrips(storedObject(saved));
    const legacy: unknown = JSON.parse(read('trip-v1') ?? 'null');
    if (isTrip(legacy)) {
      const migrated = saveTrip(empty, legacy);
      try { persistTrips(migrated); } catch { return migrated; }
      return migrated;
    }
  } catch {
    return { ...empty, damaged: true };
  }
  return empty;
}

export function persistTrips(store: TripsStore, expected?:TripsStore): TripsStore {
  // A tab opened before the user edited or deleted a reservation must not
  // silently replace those changes. The active selection is independent.
  const raw=read(key),data=storedObject(raw),current=visibleTrips(data);
  if(expected){
    if(!raw&&expected.items.length)throw new TripsChanged();
    if(raw&&(current.damaged&&!expected.damaged||JSON.stringify(current.items)!==JSON.stringify(expected.items.map(localRecord))))throw new TripsChanged();
  }
  if(raw&&current.damaged&&!read('trips-recovery'))write('trips-recovery',raw);
  const next=retain({items:store.items.map(localRecord),activeId:store.activeId},data,current,true) as TripsStore;
  write(key,JSON.stringify(next));
  // Show only readable trips. Keep the warning and the next tab comparison
  // in sync with any unreadable records that stayed on disk.
  return {...store,damaged:next.items.length>store.items.length};
}

export function saveTrip(store: TripsStore, trip: Trip, id?: string): TripsStore {
  const previous = store.items.find(saved => saved.id === id);
  const title=cityName(trip,previous);
  let name=title.name,suffix=2;
  while (!title.customName && store.items.some(saved => saved.id !== id && saved.name === name)) {
    name = cityName(trip).name + ' (' + suffix++ + ')';
  }
  const item = {
    id: id ?? 'trip-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2),
    name,...(title.customName?{customName:true}:{}),
    updatedAt: new Date().toISOString(),
    ...(previous?.spending?{spending:previous.spending}:{}),
    ...(previous?.bookings?.length?{bookings:previous.bookings}:{}),
    trip,
  };
  return { activeId: item.id, items: store.items.some(saved => saved.id === id)
    ? store.items.map(saved => saved.id === id ? item : saved)
    : [...store.items, item] };
}

export function updateCityBookings(store:TripsStore,id:string,bookings:Booking[]):TripsStore{
  if(!store.items.some(item=>item.id===id))throw new TripsChanged();
  const list=validatedBookings(bookings);
  return {...store,items:store.items.map(item=>item.id!==id?item:localRecord({...item,bookings:list,updatedAt:new Date().toISOString()}))};
}

export function updateSpending(store:TripsStore,id:string,book:SpendBook):TripsStore{
  if(!store.items.some(item=>item.id===id))throw new TripsChanged();
  const spending=checkedBook(book,'CNY');
  return {...store,items:store.items.map(item=>item.id!==id?item:localRecord({...item,spending,updatedAt:new Date().toISOString()}))};
}

export function deleteTrip(store: TripsStore, id: string): TripsStore {
  const items = store.items.filter(item => item.id !== id);
  return { items, activeId: store.activeId === id ? items[0]?.id ?? '' : store.activeId };
}
