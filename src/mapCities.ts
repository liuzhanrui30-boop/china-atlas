import geography from './discoverGeography';
import type { CityId } from './catalogTypes';

export function markerKey(city: CityId): keyof typeof geography.markers {
  return city === 'hongkong' ? 'hong-kong' : city;
}

export function cityPoint(city: CityId): [number, number] {
  const point = geography.markers[markerKey(city)];
  return [point[0]!, point[1]!];
}
