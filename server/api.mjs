export {rememberDeletion} from './archive-protection.mjs';
import {gateway as dispatch,sync as trips} from './cloud.mjs';
import {accountLifecycle} from './account-lifecycle.mjs';
import {appleNotifications} from './apple.mjs';
import {membership} from './membership.mjs';
import {diagnostics,measure} from './operations.mjs';
import {backup,occasionalSweep} from './backup.mjs';
import {cityIds} from '../src/catalog.ts';
export {adminSession,adminCookie,loginHTML} from './admin-login.mjs';
export {overview,checkLoginRate,manageFeedback,manageGuide,allowedOrigin,webAddress} from './cloud.mjs';

export async function sync(env,data,client,provider) {
  const result=await accountLifecycle(env,data,provider);
  const value=result??await trips(env,data,client,provider);
  // Both sign-up and reads return a snapshot. Older clients need no new fields.
  return value?.backupAccount&&cityIds.length===41?{...value,catalogVersion:1}:value;
}

const routes=new Map([
  ['/api/apple/notifications',appleNotifications],
  ['/api/diagnostics',diagnostics],
  ['/api/backup',backup],
  ['/api/sync',async({env,data,client,provider,json})=>json(await sync(env,data,client,provider))],
  ['/api/membership/apple',membership],
  ['/api/membership/apple/notifications',membership],
  ['/api/membership/play',membership],
  ['/api/membership/play/notifications',membership]
]);

export async function gateway(request,env,readBody,provider=fetch) {
  const start=Date.now();
  const response=await dispatch(request,env,readBody,provider,routes);
  if(request.method!=='OPTIONS'){
    const path=new URL(request.url).pathname;
    await measure(env.DB,path,response.status,start).catch(()=>{});
    if(path!=='/api/health')await occasionalSweep(env).catch(()=>{});
  }
  return response;
}
