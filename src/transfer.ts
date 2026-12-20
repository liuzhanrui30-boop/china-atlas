import { z } from 'zod';
import { cityIds, type Place } from './catalog';
import { budgets, buildTrip, interests, paces, preferencesError, type Trip } from './planner';

const city = z.enum(cityIds);
const shared = z.strictObject({
  v: z.literal(1),
  preferences: z.strictObject({
    allocation:z.array(z.number().int().min(1).max(30)).min(1).max(7).optional(),
    people:z.number().int().min(1).max(20).optional(),
    start: z.iso.date(), days: z.number().int(),
    cities: z.array(city).min(1).max(cityIds.length), arrival: city, departure: city,
    budget: z.enum(budgets), pace: z.enum(paces), interests: z.array(z.enum(interests)).max(interests.length),
    excluded: z.array(z.string().max(80)).max(150).optional(),
  }),
  stops: z.array(z.array(z.string().max(80)).max(25)).max(30),
  mustSee: z.array(z.string().max(80)).max(90).optional(),
});

export function tripCode(trip: Trip): string {
  return '#trip=' + encodeURIComponent(JSON.stringify({
    v: 1, preferences: trip.preferences, stops: trip.days.map(day => day.stops), mustSee: trip.mustSee,
  }));
}

export function readSharedTrip(hash: string, catalog: Place[]): Trip | undefined {
  if (!hash.startsWith('#trip=') || hash.length > 9000) return;
  try {
    const { preferences, stops, mustSee } = shared.parse(JSON.parse(decodeURIComponent(hash.slice(6))));
    if (new Set(preferences.cities).size !== preferences.cities.length || preferencesError(preferences)) return;
    const trip = buildTrip(preferences, catalog);
    if (stops.length !== trip.days.length) return;
    const byId = new Map(catalog.map(place => [place.id, place.city]));
    const all = stops.flat();
    if (preferences.excluded?.some(id => !byId.has(id) || all.includes(id))) return;
    if (mustSee?.some(id => !all.includes(id))) return;
    if (new Set(all).size !== all.length || stops.some((ids, day) => ids.some(id => byId.get(id) !== trip.days[day]?.city))) return;
    return { ...trip, ...(mustSee ? { mustSee: [...new Set(mustSee)] } : {}), days: trip.days.map((day, index) => ({ ...day, stops: stops[index]! })) };
  } catch {
    return undefined;
  }
}
