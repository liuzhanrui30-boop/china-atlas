import type {Day} from './planner';

export type Asset={path:string;bytes:number;stop?:string;guides?:string[]};
export type Pack={region:string}|{days:readonly Pick<Day,'city'|'stops'>[]};

export const bytesOf=(list:Asset[])=>list.reduce((sum,item)=>sum+item.bytes,0);
export const byteLabel=(n:number)=>n<1_000_000?Math.ceil(n/1000)+' KB':(n/1_000_000).toFixed(1)+' MB';

// The museum illustration is bundled with the UI. All other stops need a photo.
export function regionPhotoKeys(region:string){
  return [0,1,2,3].map(n=>region+n).filter(key=>key!=='nm3');
}

// Only use paths from the static export. Resolve the saved itinerary in
// memory, so names, dates, notes, addresses and private reservations stay off the wire.
export function photoPack(photos:unknown,base:string,pack?:Pack):Asset[]{
  if(!Array.isArray(photos)||!photos.length||!photos.every((p:Asset)=>
    typeof p?.path==='string'&&p.path.startsWith(base+'/assets/')&&/^\/[a-z\d/_.-]+\.(jpg|jpeg|png|webp)$/i.test(p.path)
    &&!p.path.includes('..')&&Number.isSafeInteger(p.bytes)&&p.bytes>0
    &&(p.guides===undefined||Array.isArray(p.guides)&&p.guides.every(id=>typeof id==='string'))))throw Error('Invalid photo index');
  if(new Set(photos.map(p=>p.path)).size!==photos.length)throw Error('Duplicate offline paths');
  if(!pack)return photos;
  if('region' in pack){
    const ids=new Set(regionPhotoKeys(pack.region));
    const items=photos.filter((p:Asset)=>!!p.stop&&ids.has(p.stop));
    if(items.length!==ids.size||new Set(items.map(item=>item.stop)).size!==ids.size)throw Error('Photo pack unavailable');
    return items;
  }
  const wants=new Set(pack.days.flatMap(d=>['city/'+d.city,...d.stops.map(id=>'place/'+id)]));
  const items=photos.filter((p:Asset)=>p.guides?.some(id=>wants.has(id)));
  if(!items.length)throw Error('Trip photos unavailable');
  return items;
}

export type ShellStatus={missing:number;total:number;version:string};
export async function shellStatus(repair:boolean,base:string,signal:AbortSignal){
  if(signal.aborted)throw Error();
  const registration=await navigator.serviceWorker.getRegistration(base+'/');
  if(!registration)throw Error('Not registered');
  const active=registration.active||(await navigator.serviceWorker.ready).active;
  if(!active||signal.aborted||new URL(active.scriptURL).pathname!==base+'/offline-worker.js')throw Error('Offline access unavailable');
  return new Promise<ShellStatus>((resolve,reject)=>{
    const {port1,port2}=new MessageChannel();
    const finish=()=>{port1.close();signal.removeEventListener('abort',cancel)};
    const cancel=()=>{finish();reject(Error('Check cancelled'))};
    signal.addEventListener('abort',cancel,{once:true});
    port1.onmessage=({data})=>{
      finish();
      if(!Number.isInteger(data?.missing)||data.missing<0||!Number.isInteger(data.total)||data.total<=0||
        data.total<data.missing||typeof data.version!=='string')reject(Error('Offline check failed'));
      else resolve(data);
    };
    try{active.postMessage({type:repair?'atlas:repair':'atlas:check'},[port2])}
    catch(error){finish();reject(error)}
  });
}
