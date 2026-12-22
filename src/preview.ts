import { Platform } from 'react-native';
import type { Trip } from './planner';
import { encodeRoute, type AppRoute } from './router';
import { tripCode } from './transfer';

export { readSharedTrip } from './transfer';

export const webPreview = Platform.OS === 'web' && process.env.EXPO_PUBLIC_PREVIEW === '1';
export const webShare = webPreview || (Platform.OS === 'web' && !!process.env.EXPO_PUBLIC_PAGES_BASE);

const site='https://liuzhanrui30-boop.github.io/china-atlas';

// Never copy the current search string, preview invitation or private URL fragment.
export function publicLink(route:AppRoute){
  return site+encodeRoute(route)+'/';
}
export function tripLink(trip: Trip,includeTimes=false): string {
  const page=webShare&&typeof location!=='undefined'
    ?location.origin+(process.env.EXPO_PUBLIC_PAGES_BASE??'')+'/trips/'
    :publicLink({name:'trips'});
  return page+tripCode(trip,includeTimes);
}
