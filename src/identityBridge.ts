// A native implementation must put the server challenge nonce in the signed
// identity token. Never offer the method until that bridge is installed.
export type IdentityBridge={available:boolean;signIn:(nonce:string)=>Promise<string>};
export const nativeGoogle:IdentityBridge={available:false,signIn:async()=>{throw Error('unavailable')}};
export const nativeApple:IdentityBridge={available:false,signIn:async()=>{throw Error('unavailable')}};

type GoogleId={
  initialize:(data:{client_id:string;nonce:string;callback:(r:{credential?:string})=>void})=>void;
  renderButton:(target:HTMLElement,options:Record<string,unknown>)=>void;
};
let pending:Promise<GoogleId>|undefined;
export function googleScript(){
  if(!pending)pending=new Promise<GoogleId>((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='https://accounts.google.com/gsi/client';
    script.async=true;
    script.onload=()=>{
      const api=(window as Window&{google?:{accounts?:{id?:GoogleId}}}).google?.accounts?.id;
      if(api)resolve(api);else reject(Error('unavailable'));
    };
    script.onerror=()=>reject(Error('unavailable'));
    document.head.appendChild(script);
  }).catch(error=>{pending=undefined;throw error});
  return pending;
}
