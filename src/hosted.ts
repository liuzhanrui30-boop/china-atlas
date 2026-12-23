import {addedCityIds, type CityId} from './catalogTypes';

// The hosted planner and team sync were deployed with the first 18 cities. Requests that involve a newer
// city are answered on the device. After the service is redeployed with the current catalog, return true.
const newer = new Set<string>(addedCityIds);
export const hostedKnows = (cities: readonly CityId[]) => !cities.some(id => newer.has(id));
