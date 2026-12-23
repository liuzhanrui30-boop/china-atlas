import type { Trip } from './planner';
import { publicLink, webShare } from './sharing';
import { tripCode } from './transfer';

export { readSharedTrip } from './transfer';
export { publicLink, webPreview, webShare } from './sharing';

export function tripLink(trip: Trip,includeTimes=false): string {
  const page=webShare&&typeof location!=='undefined'
    ?location.origin+(process.env.EXPO_PUBLIC_PAGES_BASE??'')+'/trips/'
    :publicLink({name:'trips'});
  return page+tripCode(trip,includeTimes);
}
