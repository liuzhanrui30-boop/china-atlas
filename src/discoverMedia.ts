import type {CityId} from './catalog';
import {cityPhotos} from './cityPhotos';
import type {PhotoSource} from './imageSource';
import type {RouteTemplate} from './planner';
import {images} from './regionMedia';
import {routeCover} from './routeCover';

export type Cover = {city: CityId} | {route: RouteTemplate} | {region: string; photo?: number};

export function coverSource(cover: Cover): PhotoSource | undefined {
  if ('city' in cover) return cityPhotos[cover.city];
  if ('route' in cover) return routeCover(cover.route);
  if (cover.photo !== undefined) return images[cover.region + cover.photo]?.source;
  return [0, 1, 2, 3].map(i => images[cover.region + i]).find(Boolean)?.source;
}
