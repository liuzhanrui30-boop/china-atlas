// "atlas" is prepended by the static exporter. Cache public files from its allowlists only.
const {root, prefix, core, photos, version} = atlas;
const key = prefix + version;
const photoKey = prefix + 'photos';
const photoSet = new Set(photos);
const coreSet = new Set(core);
const temporary = new Set([500,502,503,504]);
const localImage = async () => (await caches.open(key)).match(root+'offline-photo.svg').then(r=>r||Response.error());
self.addEventListener('install', event => event.waitUntil((async()=>{
  const cache=await caches.open(key);
  await cache.addAll([root,...core].map(url=>new Request(url,{cache:/\b[a-f0-9]{16,}\./.test(url)?'force-cache':'reload'})));
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async()=>{
  for (const name of await caches.keys()){
    if(name===key||name===photoKey||!name.startsWith(prefix)) continue;
    await caches.delete(name);
  }
  const cache=await caches.open(photoKey);
  for (const request of await cache.keys()){
    if(!photoSet.has(new URL(request.url).pathname)) await cache.delete(request);
  }
  await self.clients.claim();
})()));
// The same cover can appear as a hero and a thumbnail on one screen.
// Share the network work, including a single retry, across all waiting views.
const pendingImages=new Map();
async function fetchImage(request,path,cache){
  try{
    let response=await fetch(request);
    if(temporary.has(response.status)&&!response.headers.has('Retry-After')){
      await new Promise(resolve=>setTimeout(resolve,400));
      response=await fetch(request,{cache:'reload'});
    }
    if(!response.ok||!/^image\/(jpeg|png|webp)/i.test(response.headers.get('Content-Type')||''))return;
    await cache.put(path,response.clone()).catch(()=>{});
    return response;
  }catch{/* Keep the fallback out of the photo cache. */}
}
self.addEventListener('fetch', event=>{
  const request=event.request, url=new URL(request.url), path=url.pathname;
  if(request.method!=='GET'||url.origin!==self.location.origin||!path.startsWith(root))return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      const page=path.replace(/index\.html$/,'').replace(/\/?$/,'/');
      // A stalled connection is common on arrival. Only abandon a slow request
      // if we already have a public shell, never an API response or user data.
      const cached=await caches.open(key).then(cache=>cache.match(coreSet.has(page)?page:root)).catch(()=>undefined);
      if(!cached)return fetch(request);
      const controller=new AbortController();
      const timeout=setTimeout(()=>controller.abort(),2500);
      try {
        const response=await fetch(request,{signal:controller.signal});
        return temporary.has(response.status)?cached:response;
      } catch {return cached}
      finally {clearTimeout(timeout)}
    })());
    return;
  }
  if(url.search || request.headers.has('Range') || !(coreSet.has(path)||photoSet.has(path)))return;
  event.respondWith((async()=>{
    const media=photoSet.has(path);
    const cache=await caches.open(media?photoKey:key);
    const cached=await cache.match(path);
    if(cached)return cached;
    if(!media)return fetch(request).catch(()=>Response.error());
    if(!pendingImages.has(path)){
      pendingImages.set(path,fetchImage(request,path,cache).finally(()=>pendingImages.delete(path)));
    }
    const result=await pendingImages.get(path);
    return result?result.clone():localImage();
  })());
});
