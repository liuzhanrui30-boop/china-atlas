import {read,removeKeys,write} from './storage';

export const consentKey='helper-consent-v1';
// Do not let a failed storage operation silently reinstate withdrawn consent.
let sessionOnly:boolean|undefined;
export function agreed(){
  if(sessionOnly!==undefined)return sessionOnly;
  try{return read(consentKey)==='yes'}catch{return false}
}
export function consent(allow:boolean){
  sessionOnly=allow;
  try{
    if(allow)write(consentKey,'yes');else removeKeys([consentKey]);
    if((read(consentKey)==='yes')!==allow)return false;
    sessionOnly=undefined;
    return true;
  }catch{return false}
}
