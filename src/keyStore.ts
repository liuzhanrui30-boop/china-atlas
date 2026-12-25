export const automaticSignIn=false;
const session='china-atlas.signin.session.v1';
const tab='china-atlas.signin.tab.v1';
const installation='china-atlas:signup-device';
export function hasSession() {
  return !!(sessionStorage.getItem(tab) || localStorage.getItem(session));
}
export async function readDevice(){return localStorage.getItem(installation)}
export async function storeDevice(id:string){localStorage.setItem(installation,id)}
export async function readKey():Promise<string|null>{
  const current=sessionStorage.getItem(tab);
  if(current)return current;
  const saved=localStorage.getItem(session);
  if(saved){
    try{
      const record=JSON.parse(saved);
      if(record.temporary===true&&Number.isFinite(record.expiresAt)){
        if(record.expiresAt>Date.now())return saved;
        // Report expiry to the account screen without returning a stale key.
        localStorage.removeItem(session);
        return JSON.stringify({api:record.api,expired:true});
      }
    }catch{/* Discard damaged records. */}
    localStorage.removeItem(session);
  }
  return null;
}
export async function storeKey(value?:string){
  // Only a server-issued session may outlive a tab. Keep the existing private
  // key opt-in confined to this tab, including for linked accounts.
  const record=value?JSON.parse(value):undefined;
  try{
    if(value&&record.temporary===true&&Number.isFinite(record.expiresAt)&&record.expiresAt>Date.now())
      localStorage.setItem(session,value);
    else localStorage.removeItem(session);
  }finally{
    if(value&&record.temporary===false)sessionStorage.setItem(tab,value);
    else sessionStorage.removeItem(tab);
  }
}
