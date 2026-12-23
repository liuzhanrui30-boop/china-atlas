import data from './moreCities.json';
import type { AddedCityId, City, Interest, Place } from './catalogTypes';

// City guides added in 0.9. One JSON record per city keeps the text in one place,
// and each module that needs a per-city table spreads the part it uses.
type Table<V> = Record<AddedCityId, V>;
type Row = {
  id: string; city: AddedCityId; name: string; address: string; zone: string; interest: Interest; minutes: number;
  ticketCny: string; hours: string; bestTime: string; bookingTip: string; insiderTip: string;
  reserve: boolean; closure?: number; url: string;
};
const checked = '2026-12-23';

export const addedCities = data.cities as unknown as Table<City>;
export const addedNotes = data.notes as unknown as Table<{ ids: [string, string, string]; en: string; zh: string }>;
export const addedLocations = data.location as Table<{ en: string; zh: string }>;
export const addedHubs = data.hubs as Table<string>;
export const addedStations = data.stations as Table<string>;
export const addedCenters = data.centers as unknown as Table<[number, number]>;
export const addedDining = data.dining as unknown as
  Table<[name: string, zh: string, area: string, district: string, address: string, dish: string, chinese: string, low: number, high: number]>;
// The hosted weather service already answers for these regional points.
export const addedForecasts = data.forecast as Table<string>;
// Regional stop whose licensed photo shows the city or the same sight.
export const addedCovers = data.cover as Partial<Table<string>>;
export const addedStops = data.stops as Record<string, string>;

export const addedPlaces: Place[] = Object.values(data.places as unknown as Table<Row[]>).flat()
  .map(({ reserve, ...row }) => ({
    ...row, free: row.ticketCny === 'Free', price: row.ticketCny === 'Free' ? 'Free to visit' : 'Ticket',
    reservation: reserve ? row.bookingTip : undefined, note: row.insiderTip, verified: checked,
  }));
