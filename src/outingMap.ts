import type {Place} from './catalog';
import {points} from './dayTravel';
import {toChinese} from './language';
import type {MapStop} from './mapLayout';
import {projectRegion} from './regionMapLayout';
import {sightTitle} from './sightTitle';

// Keep the trip overview for unplotted outings. Never substitute a city
// centre, or draw a line across a missing visit in a saved itinerary.
export function outingPins(visits:Place[],zh:boolean):MapStop[]{
  if(!visits.some(p=>p.outing))return [];
  const pins:MapStop[]=[];
  for(const place of visits){
    const point=points[place.city].sights[place.id];
    if(!point)return [];
    const [lon,lat]=point,{x,y}=projectRegion({lon,lat});
    const name=place.outing?.pointName?.[zh?1:0]??sightTitle(zh?toChinese(place.name):place.name);
    pins.push({id:'visit-'+place.id,name,point:[x,y],rank:pins.length+1});
  }
  return pins;
}
