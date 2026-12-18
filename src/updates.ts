import { z } from 'zod';
import { places, type Place } from './catalog';
import config from './publicConfig.json';
import {bundledVersion,decodePackage,type ContentPackage} from './guideSchema';
export {bundledVersion,decodePackage,type ContentPackage};
const https=z.url({protocol:/^https$/});
const local=typeof location!=='undefined'&&['localhost','127.0.0.1'].includes(location.hostname);
export const contentUrl = typeof document !== 'undefined' && process.env.EXPO_PUBLIC_PREVIEW === '1'
  ? '/api/guide' : process.env.EXPO_PUBLIC_CONTENT_URL || (local?undefined:config.cloud+'/api/guide');
export function applyContent(content: ContentPackage | undefined): Place[] {
  if (!content || content.version <= bundledVersion) return places;
  return places.map(place => {
    const patch = content.places[place.id];
    if (!patch) return place;
    const { closure, reservation, ...rest } = patch;
    return {
      ...place, ...rest,
      ticketCny: patch.price ?? place.ticketCny,
      bookingTip: reservation === undefined ? place.bookingTip : reservation ?? undefined,
      closure: closure === null ? undefined : closure ?? place.closure,
      reservation: reservation === null ? undefined : reservation ?? place.reservation,
    };
  });
}

export async function fetchContent(currentVersion: string): Promise<ContentPackage | undefined> {
  if (!contentUrl || (contentUrl !== '/api/guide' && !https.safeParse(contentUrl).success)) throw new Error('An HTTPS update address is required.');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(contentUrl, { signal: controller.signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Update service is unavailable.');
    const data = await response.text();
    if (data.length > 160_000) throw new Error('Update is too large.');
    const latest = decodePackage(JSON.parse(data));
    return latest.version > currentVersion ? latest : undefined;
  } finally {
    clearTimeout(timeout);
  }
}

