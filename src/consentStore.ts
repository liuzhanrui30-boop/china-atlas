import {read,removeKeys,write} from './storage';
import type {Feature,Recipient} from './providerChoice';

export const consentKey='helper-consent-v1';
type Grant={ids:string[];declined?:string;translationsOnly?:boolean;photos?:string[]};
let sessionOnly:Grant|null|undefined;
function saved():Grant|null{
  if(sessionOnly!==undefined)return sessionOnly;
  try{
    const raw=read(consentKey);
    if(raw==='yes')return {ids:['primary']};
    const grant=JSON.parse(raw??'null');
    const list=(v:unknown)=>Array.isArray(v)&&v.length<=2&&v.every(s=>typeof s==='string');
    if(list(grant?.ids)&&grant.ids.length&&list(grant.photos))return grant;
  }catch{}
  return null;
}

export function agreed(route?:Recipient[],feature?:Feature){
  const grant=saved();
  if(!grant)return false;
  if(!feature&&!route)return true;
  const ids=route?.map(p=>p.id)??['primary'];
  if(!ids.length||ids[0]!==grant.ids[0]||feature==='helper'&&grant.translationsOnly)return false;
  if(feature==='photo'&&ids.some(id=>id!==grant.declined&&!(grant.photos??['primary']).includes(id)))return false;
  return !ids[1]||ids[1]===grant.ids[1]||ids[1]===grant.declined;
}

// Keep recipients out of the body. The retry ticket covers this header
// separately so a changed grant can never reuse another recipient’s ticket.
export function providerHeaders(route?:Recipient[]):Record<string,string>{
  if(!route)return {};
  const ids=saved()?.ids??[];
  return {'X-Atlas-Providers':route.filter((p,i)=>ids[i]===p.id).map(p=>p.id).join(',')};
}

export function consent(allow:boolean,route?:Recipient[],onlyFirst=false,translationsOnly=false,photoRoute?:Recipient[]){
  const ids=route?.map(p=>p.id)??['primary'];
  const approved=onlyFirst?ids.slice(0,1):ids;
  const photos=approved.filter(id=>!photoRoute||photoRoute.some(p=>p.id===id));
  const grant:Grant={ids:approved,declined:onlyFirst?ids[1]:undefined,translationsOnly,photos};
  sessionOnly=allow?grant:null;
  try{
    const value=ids.length===1&&ids[0]==='primary'&&!translationsOnly&&photos.length===1?'yes':JSON.stringify(grant);
    if(allow)write(consentKey,value);else removeKeys([consentKey]);
    if(allow?read(consentKey)!==value:read(consentKey)!=null)return false;
    sessionOnly=undefined;
    return true;
  }catch{return false}
}
