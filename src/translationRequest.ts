import {playHeaders,discoverProviders} from './providerAccess';
import {providers} from './providerChoice';
import {forgetSync,installationId,myKey,plannerAccess,restoreAccount} from './account';
import {agreed,providerHeaders} from './consentStore';
import {syncURL} from './endpoints';
import {limitResponse} from './planLimits';
import {meteredRequest} from './meteredRequest';

const atlas=(endpoint:string)=>syncURL.endsWith('/sync')&&
  ['/language','/sign'].some(path=>endpoint===syncURL.slice(0,-5)+path);

export async function translationHeaders(endpoint:string,zh:boolean) {
  const headers:Record<string,string>={'Content-Type':'application/json','Accept-Language':zh?'zh':'en'};
  // Never send a credential or installation ID to an independent override.
  if(atlas(endpoint)){
    const key=myKey();
    if(key)headers.Authorization='Bearer '+key;
    else headers['X-Atlas-Device']=await installationId();
  }
  return headers;
}

export async function translationLimit(response:Response,zh:boolean) {
  const reason=await response.json().catch(()=>null);
  const code=['text_limit','photo_limit','service_limit','monthly_limit','in_progress','reply_lost'].includes(reason?.code)?reason.code:'busy';
  return limitResponse(code,zh?'zh':'en',response.status===409?'translation':undefined).error;
}

const sessionEnded=(zh:boolean)=>zh?'登录已失效。请重新登录，或重试并使用本设备的翻译次数。':
  'Your sign-in ended. Sign in again or retry using this device’s translation allowance.';

// One submission, one identity. Never retry a rejected bearer as a guest.
export async function requestTranslation(endpoint:string,zh:boolean,body:object,signal:AbortSignal){
  const matched=atlas(endpoint);
  const feature='jpeg' in body?'photo':'text',route=providers()?.[feature];
  const grant=providerHeaders(route);
  const valid=()=>route===providers()?.[feature]&&agreed(route,feature)&&
    grant['X-Atlas-Providers']===providerHeaders(route)['X-Atlas-Providers'];
  const initial=myKey();
  if(matched)await restoreAccount();
  const key=myKey();
  const changed=()=>({error:!myKey()&&(initial||key)?sessionEnded(zh):
    zh?'登录或授权已更改，请重试。':'Sign-in or permission changed. Please try again.'});
  if(!matched&&route?.some(p=>p.id!=='primary'))return changed();
  if(initial&&initial!==key||!valid())return changed();
  const headers=await translationHeaders(endpoint,zh);
  if(matched)Object.assign(headers,await playHeaders(),grant);
  if(key!==myKey()||!valid())return changed();
  const init:RequestInit={referrerPolicy:'no-referrer',method:'POST',credentials:'omit',redirect:'error',cache:'no-store',headers,signal};
  const owner=key||headers['X-Atlas-Device'];
  if(matched&&!owner)return changed();
  const sent=matched&&owner?await meteredRequest(fetch,endpoint,owner,body,init,
    ()=>key===myKey()&&valid()):undefined;
  if(matched&&!sent)return changed();
  const response=sent?.response??await fetch(endpoint,{...init,referrerPolicy:'no-referrer',body:JSON.stringify(body)});
  // A translation refusal must not reopen a tab whose questions are closed.
  const plan=endpoint.slice(0,endpoint.lastIndexOf('/'))+'/plan';
  const refresh=()=>discoverProviders(plan,()=>plannerAccess(plan),process.env.EXPO_OS);
  if(matched&&response.status===503)void refresh();
  if(matched&&response.status===403){
    await refresh();
    return changed();
  }
  if(response.status===401&&headers.Authorization){
    // A delayed refusal from the old account must not clear a newer sign-in.
    if(key===myKey())await forgetSync(true);
    return changed();
  }
  if(key!==myKey()||!valid())return changed();
  if(response.status===429||response.status===409)return {error:await translationLimit(response,zh)};
  if(!response.ok)throw Error(String(response.status));
  const data=sent?sent.data:await response.json();
  if(key!==myKey()||!valid())return changed();
  return {data};
}
