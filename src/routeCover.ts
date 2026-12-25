import {places} from './catalog';
import {cityPhotos} from './cityPhotos';
import type {RouteTemplate} from './planner';
import {sightPhoto} from './sightPhotos';

export function routeSubject(template: RouteTemplate, scheduled?:string|null) {
  const id = scheduled === undefined ? (template.cover === 'palace' ? 'great-wall' : template.cover) : scheduled;
  return id ? places.find(item => item.id === id) : undefined;
}

export function routeCover(template: RouteTemplate, scheduled?:string|null) {
  const place = routeSubject(template, scheduled);
  return (place && sightPhoto(place)) ?? cityPhotos[template.cities[0]!];
}
