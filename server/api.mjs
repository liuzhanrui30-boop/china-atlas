import {gateway as dispatch,sync as trips} from './cloud.mjs';
import {accountLifecycle} from './account-lifecycle.mjs';
import {membership} from './membership.mjs';
import {backup} from './backup.mjs';
export {overview,checkLoginRate,manageFeedback,manageGuide} from './cloud.mjs';

export async function sync(env,data,client,provider) {
  const result=await accountLifecycle(env,data,provider);
  return result??trips(env,data,client,provider);
}

const routes=new Map([
  ['/api/backup',backup],
  ['/api/sync',async({env,data,client,provider,json})=>json(await sync(env,data,client,provider))],
  ['/api/membership/play',membership],
  ['/api/membership/play/notifications',membership]
]);

export function gateway(request,env,readBody,provider=fetch) {
  return dispatch(request,env,readBody,provider,routes);
}
