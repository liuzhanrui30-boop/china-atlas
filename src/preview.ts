import type { Trip } from './planner';
import { webPreview, webShare } from './sharing';
import {config} from './hosting';
import {tripGuide} from './guideLinks';
import { tripCode } from './transfer';

export { readSharedTrip } from './transfer';
export { publicLink, webPreview, webShare } from './sharing';

export function guidePage(path:string) {
  const web=webShare&&typeof location!=='undefined'
    ?location.origin+(process.env.EXPO_PUBLIC_PAGES_BASE??''):config.web;
  // The private invitation server only serves the old app shell.
  if(webPreview)return web+'/'+(path.startsWith('journey/')?path:'trips')+'/';
  return web+'/guides/'+path+'/';
}

export function tripLink(trip:Trip,includeTimes=false):string {
  return guidePage(tripGuide(trip,false).path)+tripCode(trip,includeTimes);
}
