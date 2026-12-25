export * as nativeGoogle from '../modules/atlas-google-sign-in';

// A native view import must never run on the web or in the other mobile build.
export const nativeApple=process.env.EXPO_OS==='ios'?
  (require('../modules/atlas-apple-sign-in') as typeof import('../modules/atlas-apple-sign-in')).apple:undefined;

type GoogleId={
  initialize:(data:{client_id:string;nonce:string;auto_select:false;ux_mode:'popup';callback:(r:{credential?:string})=>void})=>void;
  renderButton:(target:HTMLElement,options:Record<string,unknown>)=>void;
};
let pending:Promise<GoogleId>|undefined;
export function googleScript(){
  if(!pending)pending=new Promise<GoogleId>((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    const fail=()=>{
      clearTimeout(timer);
      script.onload=script.onerror=null;
      script.remove();
      reject(Error('unavailable'));
    };
    const timer=setTimeout(fail,8000);
    script.onload=()=>{
      clearTimeout(timer);
      const api=(window as Window&{google?:{accounts?:{id?:GoogleId}}}).google?.accounts?.id;
      if(api)resolve(api);else fail();
    };
    script.onerror=fail;
    document.head.appendChild(script);
  }).catch(error=>{pending=undefined;throw error});
  return pending;
}
