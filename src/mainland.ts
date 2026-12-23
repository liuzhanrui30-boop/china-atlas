import {ownBorder, type CityId} from './catalogTypes';

// Consecutive days inside the mainland. Hong Kong, Macao and Taiwan each end a stay.
export function mainlandStays(days: readonly {date: string; city: CityId | string}[]) {
  const stays: {start: string; end: string; days: number; cities: string[]}[] = [];
  let open = false;
  for (const day of days) {
    if (ownBorder(day.city)) { open = false; continue; }
    if (!open) stays.push({start: day.date, end: day.date, days: 0, cities: []});
    open = true;
    const stay = stays.at(-1)!;
    stay.end = day.date; stay.days++;
    if (!stay.cities.includes(day.city)) stay.cities.push(day.city);
  }
  return stays;
}
