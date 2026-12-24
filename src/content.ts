import {places,type Place} from './catalog';
import type {ContentPackage} from './guideSchema';
import {config} from './hosting';
import {bundledVersion} from './guideVersion';

// The parts of the update service the first screen needs. Validation is in updates.ts.
export {bundledVersion};
export type {ContentPackage};
const local=typeof location!=='undefined'&&['localhost','127.0.0.1'].includes(location.hostname);
export const contentUrl = config.target==='sites' && typeof document !== 'undefined' && process.env.EXPO_PUBLIC_PREVIEW === '1'
  ? '/api/guide' : (config.target==='sites' && process.env.EXPO_PUBLIC_CONTENT_URL) || (local?undefined:config.cloud+'/api/guide');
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

