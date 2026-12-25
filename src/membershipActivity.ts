// A Play operation can outlive the sheet that started it. Consent waits for both.
let active=0;
const listeners=new Set<()=>void>();
export const membershipBusy=()=>active>0;
export function watchMembership(listener:()=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener)};
}
function notify(){for(const listener of listeners)listener()}
export function holdMembership(){
  if(++active===1)notify();
  return ()=>{if(--active===0)notify()};
}
