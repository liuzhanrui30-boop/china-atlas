const listeners=new Set<(key:string)=>void>();
export function storageChanged(key:string){
  for(const listener of listeners)listener(key);
}
export function watchStorage(listener:(key:string)=>void){
  listeners.add(listener);
  return ()=>{listeners.delete(listener)};
}
