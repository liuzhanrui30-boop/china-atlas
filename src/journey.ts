import {travelLabel} from './outingPlan';
import {displayDate} from './dateText';
import { cities, type Place } from './catalog';
import { chinaDate, openOn, type Day, type Trip } from './planner';
import { toChinese, type Language } from './language';

export function tripMoment(trip: Trip, date = chinaDate()) {
  const first = trip.days[0]!;
  const last = trip.days.at(-1)!;
  const phase = date < first.date ? 'before' : date > last.date ? 'past' : 'travel';
  const today = trip.days.findIndex(day => day.date === date);
  return { phase, index: today >= 0 ? today : phase === 'past' ? trip.days.length - 1 : 0 };
}

export function nextStop(trip: Trip, day: Day, catalog: Place[]) {
  return day.stops.map(id => catalog.find(place => place.id === id))
    .find(place => place && openOn(place, day.date) && !trip.visited?.includes(place.id));
}

export function missingStops(trip: Trip) {
  const scheduled = new Set(trip.days.flatMap(day => day.stops));
  return (trip.mustSee ?? []).filter(id => !scheduled.has(id));
}

export function tripSummary(trip: Trip, catalog: Place[], language: Language) {
  const label = (value: string) => language === 'zh' ? toChinese(value) : value;
  return ['China Atlas', ...trip.days.map((day,index) => {
    const city = cities[day.city];
    const stops = day.stops.map(id => catalog.find(place => place.id === id)).filter(place => !!place)
      .map(place => label(place.name) + ' · ' + place.address);
    return [displayDate(day.date,language) + ' · ' + (travelLabel(trip.days,index,language==='zh')??label(city.name)), ...stops].join('\n');
  })].join('\n\n');
}

export function daySlots(day: Day, catalog: Place[]) {
  let minutes = 0;
  return day.stops.flatMap(id => {
    const place = catalog.find(item => item.id === id);
    if (!place) return [];
    const buffer = minutes ? 25 : 0;
    minutes += buffer;
    const slot = day.kind === 'rail' || day.kind === 'arrival' ? 'After arrival'
      : day.kind === 'departure' ? 'Before departure' : place.minutes >= 330 ? 'Full day'
      : minutes < 180 ? 'Morning' : minutes < 480 ? 'Afternoon' : 'Evening';
    minutes += place.minutes;
    return [{ place, slot, buffer }];
  });
}
