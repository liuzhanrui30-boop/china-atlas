// Only these three credential-free GETs are shared. Cache the public JSON
// separately from CORS and reconstruct response headers for each visitor.
import {forecastPoint} from '../src/forecastPoints.ts';

const local=new WeakMap(),refreshing=new WeakMap();
function memory(db){
  if(!local.has(db)){
    const entries=new Map();
    local.set(db,{
      match:async key=>{
        const entry=entries.get(key);
        if(entry)return new Response(entry.bytes,{headers:entry.headers});
      },
      put:async(key,value)=>{
        if(entries.size>=64)entries.delete(entries.keys().next().value);
        entries.set(key,{bytes:await value.arrayBuffer(),headers:value.headers});
      }
    });
  }
  return local.get(db);
}

const common=/^(?:accept(?:-language|-encoding)?|origin|host|user-agent|content-type|connection|pragma|cache-control|referer|cf-connecting-ip|cf-ipcountry|cf-ray|cf-visitor|cdn-loop|x-forwarded-(?:for|proto)|sec-(?:fetch|ch)-[a-z-]+)$/;
export function publicKey(request){
  if(request.method!=='GET'||[...request.headers.keys()].some(name=>!common.test(name)))return;
  const url=new URL(request.url),route=url.pathname;
  if(url.username||url.password||url.hash)return;
  if(route==='/api/weather'){
    const city=url.searchParams.get('city');
    if([...url.searchParams.keys()].join()!=='city'||!forecastPoint(city))return;
    url.search='?city='+encodeURIComponent(city);
  }else if(url.search||!['/api/rates','/api/guide'].includes(route))return;
  url.pathname='/__atlas-reference/v1'+route;
  return url.href;
}

const fields={
  '/api/guide':['schema','version','places'],
  '/api/rates':['date','units','checked','stale'],
  '/api/weather':['days','checked','stale']
};
async function publicBody(request,response){
  const allowed=fields[new URL(request.url).pathname];
  try{
    const value=await response.clone().json();
    if(!value||Object.keys(value).length!==allowed.length||!allowed.every(k=>Object.hasOwn(value,k)))return false;
    const clean=item=>!item||typeof item!=='object'||Object.entries(item).every(([name,v])=>
      !/account|token|cookie|credential|password|secret|session|key|authorization/i.test(name)&&clean(v));
    return clean(value);
  }catch{return false}
}
function shareable(response){
  return response.status===200&&response.headers.get('content-type')?.startsWith('application/json')&&
    ![...response.headers.keys()].some(name=>/cookie|auth|token|key|account|session|identity/i.test(name))&&
    /^(?:origin)?$/i.test(response.headers.get('vary')??'')&&
    /^public, max-age=\d+$/.test(response.headers.get('cache-control')??'');
}

export async function publicAnswer(request,env,headers,load){
  const key=publicKey(request);
  if(!key||!env.DB){
    const response=await load();
    response.headers.set('Cache-Control','private, no-store');
    return response;
  }
  const cache=env.referenceCache??(env.ASSETS?globalThis.caches?.default:undefined)??memory(env.DB);
  const refresh=async()=>{
    const response=await load();
    if(shareable(response)&&await publicBody(request,response)){
      const seconds=Number(response.headers.get('cache-control').split('=')[1]);
      const fresh=Date.now()+seconds*1000;
      const entry=new Response(response.clone().body,{headers:{'Content-Type':'application/json',
        'Cache-Control':'public, max-age='+(seconds+60),'X-Atlas-Fresh':String(fresh)}});
      try{await cache.put(key,entry)}catch{/* Return the origin result on cache failure. */}
    }else response.headers.set('Cache-Control','private, no-store');
    return response;
  };
  let saved;
  try{saved=await cache.match(key)}catch{/* Cache unavailable. */}
  if(!saved||!shareable(saved)||!await publicBody(request,saved))return refresh();
  const left=Number(saved.headers.get('X-Atlas-Fresh'))-Date.now();
  if(!Number.isFinite(left)||left<=-60000)return refresh();
  if(left<=0){
    if(!refreshing.has(cache))refreshing.set(cache,new Set());
    const active=refreshing.get(cache);
    if(!active.has(key)){
      active.add(key);
      const job=refresh().catch(()=>{}).finally(()=>active.delete(key));
      env.defer?.(job);
    }
  }
  return new Response(saved.body,{headers:{...headers,'Content-Type':'application/json',
    'Cache-Control':'public, max-age='+Math.max(0,Math.floor(left/1000))}});
}

export async function invalidateGuide(db,origin,cache=globalThis.caches?.default){
  local.delete(db);
  if(origin&&cache?.delete){
    try{await cache.delete(origin+'/__atlas-reference/v1/api/guide')}catch{/* Entries expire independently. */}
  }
}
