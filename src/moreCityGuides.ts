import data from './moreCityGuides.json';
import type { Table } from './moreCities';

// Details for the added cities that only guide and trip pages need. Kept apart so the map opens sooner.
export const addedNotes = data.notes as unknown as Table<{ ids: [string, string, string]; en: string; zh: string }>;
export const addedLocations = data.location as Table<{ en: string; zh: string }>;
export const addedHubs = data.hubs as Table<string>;
export const addedStations = data.stations as Table<string>;
export const addedDining = data.dining as unknown as
  Table<[name: string, zh: string, area: string, district: string, address: string, dish: string, chinese: string, low: number, high: number]>;
