import {AppState,Platform} from 'react-native';
import {expo} from '../app.json';
import {diagnosticsURL} from './endpoints';
import {routeLabel} from './diagnosticFields';
import {queue} from './diagnosticQueue';
import {read,write} from './storage';

type Handler=(error:Error,fatal?:boolean)=>void;
type Runtime=typeof globalThis & {ErrorUtils?:{getGlobalHandler:()=>Handler;setGlobalHandler:(h:Handler)=>void}};
export function install(screen:()=>string,allowed:()=>boolean){
  const original=globalThis.fetch,send=original.bind(globalThis);
  const base=diagnosticsURL.slice(0,-'/api/diagnostics'.length);
  const q=queue({storage:{read,write},version:expo.version,platform:Platform.OS,screen,allowed,
    send:(data,signal)=>send(diagnosticsURL,{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify(data),credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal})});
  const wrapped:typeof fetch=async(input,init)=>{
    let route;
    try{
      const url=new URL(typeof input==='string'?input:'url' in input?input.url:input.href,base||location.origin);
      if(url.origin===(base||location.origin))route=routeLabel(url.pathname);
    }catch{/* leave unfamiliar requests alone */}
    if(!route)return send(input,init);
    try{
      const response=await send(input,init);
      if(response.status>=400)q.error(new Error(),response.status>=500?'HTTP5xx':'HTTP4xx',route);
      return response;
    }catch(e){
      if(!(e instanceof Error&&e.name==='AbortError'))q.error(e,'Network',route);
      throw e;
    }
  };
  globalThis.fetch=wrapped;
  const web=Platform.OS==='web';
  const crash=(e:ErrorEvent)=>q.error(e.error);
  const rejection=(e:PromiseRejectionEvent)=>q.error(e.reason,'Rejection');
  const utils=(globalThis as Runtime).ErrorUtils,prior=utils?.getGlobalHandler();
  const handler:Handler=(error,fatal)=>{q.error(error);prior?.(error,fatal)};
  if(web){
    window.addEventListener('error',crash);
    window.addEventListener('unhandledrejection',rejection);
    window.addEventListener('online',q.active);
  }else if(prior)utils?.setGlobalHandler(handler);
  const subscription=AppState.addEventListener('change',s=>{if(s==='active')q.active()});
  const timer=setInterval(()=>{if(AppState.currentState==='active')q.active()},60000);
  q.active();
  return {...q,stop(){
    q.stop();clearInterval(timer);subscription.remove();
    if(globalThis.fetch===wrapped)globalThis.fetch=original;
    if(web){
      window.removeEventListener('error',crash);
      window.removeEventListener('unhandledrejection',rejection);
      window.removeEventListener('online',q.active);
    }else if(prior&&utils?.getGlobalHandler()===handler)utils.setGlobalHandler(prior);
  }};
}
