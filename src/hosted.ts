import {addedCityIds, type CityId} from './catalogTypes';

// Version 1 is the 41-city team catalogue. An old or unrecognised reply
// never widens the allowlist. Use the current room snapshot, not a global flag.
const newer = new Set<string>(addedCityIds);
export const hostedKnows = (cities: readonly CityId[], version?: unknown) =>
  version === 1 || !cities.some(id => newer.has(id));
