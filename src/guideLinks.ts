import {cities} from './catalog';
import {publicPlaces} from './publicPlaces';
import {resolveCity} from './cityLookup';
import {config} from './hosting';
import {toChinese} from './language';
import {templatePreferences, templates, tripRoute, type Trip} from './planner';
import {isRegionId} from './regionPlan';
import {findRoute, routeId} from './routeLookup';
import type {AppRoute} from './router';

// Only catalogue labels go to the system share sheet. A changed route or a
// different length falls back to the arrival city, even for a renamed trip.
export function tripGuide(trip: Trip, zh: boolean) {
  const order = tripRoute(trip.preferences).join('/');
  const match = templates.find(item => item.days === trip.days.length &&
    tripRoute(templatePreferences(item)).join('/') === order);
  if (match) return {path:'route/' + routeId(match), title:zh ? toChinese(match.name) : match.name};
  const city = cities[trip.preferences.arrival];
  return {path:'city/' + city.id, title:zh ? city.chinese : city.name};
}

export type IncomingLink = {route:AppRoute; hash:string};

// Android intents can also be sent explicitly by another app. Check both
// the host and the public resource before handing off to the trip readers.
export function guideLink(url: URL): IncomingLink | undefined {
  if (url.username || url.password || url.protocol !== 'https:') return;
  const page = url.origin + url.pathname;
  const web = [config.web, config.oldWeb].find(base => page.startsWith(base + '/guides/'));
  if (!web) return;
  const match = /^\/(city|route|journey|place)\/([a-z0-9-]+)(?:\/zh)?\/?$/.exec(page.slice(web.length + '/guides'.length));
  if (!match) return;
  const [, kind, id] = match, hash = url.hash;
  if (!id) return;
  if (kind === 'journey') {
    if (!isRegionId(id) || hash && (!hash.startsWith('#journey=1.' + id + '.') || hash.length > 96)) return;
    return {route:{name:'journey', id}, hash};
  }
  if (hash && (!hash.startsWith('#trip=') || hash.length > 9000)) return;
  if (kind === 'place') return publicPlaces.has(id) ? {route:{name:'place', id}, hash} : undefined;
  if (kind === 'route') return findRoute(id) ? {route:{name:'route', id}, hash} : undefined;
  const city = resolveCity(id);
  const key = city?.city?.id ?? city?.name;
  if (key?.toLowerCase() === id) return {route:{name:'city', key}, hash};
}

export function incomingLink(value: string): IncomingLink | undefined {
  try { return guideLink(new URL(value)); } catch { return; }
}
