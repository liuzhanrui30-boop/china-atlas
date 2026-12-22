import {centers} from './weatherCities';
import locations from './regionLocations.json';
import type {CityId} from './catalogTypes';

export type ForecastId=CityId|`stop-${keyof typeof locations}`;

export function stopForecastId(key:string):ForecastId|undefined{
  if(Object.hasOwn(locations,key))return ('stop-'+key) as ForecastId;
}

// Accept published places only. Neither the device location nor arbitrary
// latitude/longitude can be used as an upstream request.
export function forecastPoint(id:unknown):[number,number]|undefined{
  if(typeof id!=='string')return;
  if(Object.hasOwn(centers,id))return centers[id as CityId];
  if(!id.startsWith('stop-')||!Object.hasOwn(locations,id.slice(5)))return;
  const {lat,lon}=locations[id.slice(5) as keyof typeof locations];
  return [Number(lat.toFixed(4)),Number(lon.toFixed(4))];
}
