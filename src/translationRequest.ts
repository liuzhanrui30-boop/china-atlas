import {installationId,myKey} from './account';
import {syncURL} from './endpoints';
import {limitResponse} from './planLimits';

export async function translationHeaders(endpoint:string,zh:boolean) {
  const headers:Record<string,string>={'Content-Type':'application/json','Accept-Language':zh?'zh':'en'};
  // Never send a credential or installation ID to an independent override.
  if(syncURL.endsWith('/sync')&&['/language','/sign'].some(path=>endpoint===syncURL.slice(0,-5)+path)){
    const key=myKey();
    if(key)headers.Authorization='Bearer '+key;
    else headers['X-Atlas-Device']=await installationId();
  }
  return headers;
}

export async function translationLimit(response:Response,zh:boolean) {
  const reason=await response.json().catch(()=>null);
  const code=['text_limit','photo_limit','service_limit','monthly_limit'].includes(reason?.code)?reason.code:'busy';
  return limitResponse(code,zh?'zh':'en').error;
}
