// "atlas" is prepended by the static exporter. Cache public files from its allowlists only.
const {root, prefix, core, photos, version} = atlas;
const key = prefix + version;
const photoKey = prefix + 'photos';
const photoSet = new Set(photos);
const cardIndex = root + 'guide-cards.json';
const originalFor = path => path.startsWith(root+'assets/guide-cards/') ?
  path.replace(root+'assets/guide-cards/',root+'assets/assets/guides/') : path;
const languages = atlas.languages ?? [];
const coreSet = new Set([...core,...languages]);
const optionalSet = new Set(atlas.optional);
const temporary = new Set([500,502,503,504]);
const localImage = async () => (await caches.open(key)).match(root+'offline-photo.svg').then(r=>r||Response.error());
self.addEventListener('install', event => event.waitUntil((async()=>{
  const cache=await caches.open(key);
  await cache.addAll([root,...core].map(url=>new Request(url,{cache:/\b[a-f0-9]{16,}\./.test(url)?'force-cache':'reload'})));
  // An update must not remove offline Chinese from an existing installation.
  if(languages.length){
    for(const name of await caches.keys()){
      if(name===key||name===photoKey||!name.startsWith(prefix))continue;
      const previous=await caches.open(name);
      if((await previous.keys()).some(request=>/\/(?:zh|venueZh)-[a-f0-9]+\.js$/.test(request.url))){
        await cache.addAll(languages);
        break;
      }
    }
  }
  await self.skipWaiting();
})()));
self.addEventListener('activate', event => event.waitUntil((async()=>{
  for (const name of await caches.keys()){
    if(name===key||name===photoKey||!name.startsWith(prefix)) continue;
    await caches.delete(name);
  }
  const cache=await caches.open(photoKey);
  for (const request of await cache.keys()){
    if(!photoSet.has(originalFor(new URL(request.url).pathname))) await cache.delete(request);
  }
  await self.clients.claim();
})()));
// Report the real shell in this scope, including optional JS chunks. The UI
// may request a repair, never choose a path, origin or private record to store.
async function inspectGuide(repair) {
  const required=[root,...core,...languages];
  const cache=await caches.open(key);
  const present=new Set((await cache.keys()).map(r=>r.url));
  const missing=required.filter(path=>!present.has(new URL(path,self.location.origin).href));
  if(repair&&missing.length){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),12000);
    try{
      const downloads=[...missing];
      const next=async()=>{
        while(downloads.length&&!controller.signal.aborted){
          const path=downloads.shift();
          try{
            const response=await fetch(path,{cache:'reload',redirect:'error',credentials:'omit',signal:controller.signal});
            if(response.status!==200)continue;
            // Do not combine a new HTML release with stale scripts from an older worker.
            if(path===root){
              const html=await response.clone().text();
              if(!core.some(p=>p.includes('/_expo/')&&html.includes('src="'+p+'"')))continue;
            }
            if(path===root+'offline-photos.json'&&(await response.clone().json()).version!==version)continue;
            if(path.endsWith('.js')&&!/javascript/i.test(response.headers.get('content-type')||''))continue;
            await cache.put(path,response);
          }catch{/* Keep partial successes. Retry only outstanding files next time. */}
        }
      };
      await Promise.all([next(),next(),next()]);
    }finally{clearTimeout(timeout)}
    return inspectGuide(false);
  }
  return {version,missing:missing.length,total:required.length};
}
let preparing,repairing;
// Also prepare both dictionaries when the visitor explicitly checks offline
// access. Missing files remain visible to the existing repair flow.
function prepareLanguages(){
  if(!languages.length)return Promise.resolve();
  return preparing??=(async()=>{
    const cache=await caches.open(key);
    const missing=[];
    for(const path of languages)if(!await cache.match(path))missing.push(path);
    if(missing.length)await cache.addAll(missing);
  })().catch(()=>{}).finally(()=>{preparing=undefined});
}
self.addEventListener('message',event=>{
  const action=event.data?.type,port=event.ports?.[0];
  if(!event.source?.url||!['atlas:check','atlas:repair','atlas:languages'].includes(action))return;
  const source=new URL(event.source.url);
  if(source.origin!==self.location.origin||!source.pathname.startsWith(root))return;
  if(action==='atlas:languages')return event.waitUntil(prepareLanguages());
  if(!port)return;
  if(action==='atlas:repair'&&!repairing)repairing=inspectGuide(true).finally(()=>{repairing=undefined});
  event.waitUntil((repairing||prepareLanguages().then(()=>inspectGuide(false))).then(status=>port.postMessage(status),()=>port.postMessage(null)));
});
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
// A public guide is a separate HTML document. Never serve the Discover
// shell at its URL or copy a shared trip fragment into the fallback.
function offlineGuide(page){
  const zh=page.endsWith('/zh/');
  const id=page.slice(root.length).match(/^guides\/place\/([a-z0-9-]+)\/(?:zh\/)?$/)?.[1];
  const place=id&&atlas.placeGuides?.includes(id)?id:undefined;
  const message=place?(zh?'离线时可在应用中查看这个景点。':'Open this place in the app to read it offline.'):zh?'请联网后再打开这篇攻略。':'Connect to the internet to open this guide.';
  const html=`<!doctype html><html lang="${zh?'zh-CN':'en'}"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,follow"><title>China Atlas</title><link rel="stylesheet" href="${root}help.css"></head>
<body><main><p class="lead">${message}</p><nav><a href="">${zh?'重试':'Try again'}</a>
<a href="${root}${place?'place/'+place+'/':''}">${zh?'打开 China Atlas':'Open China Atlas'}</a></nav></main></body></html>`;
  return new Response(html,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
    'Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; style-src 'self'; base-uri 'none'"}});
}
self.addEventListener('fetch', event=>{
  const request=event.request, url=new URL(request.url), path=url.pathname;
  if(request.method!=='GET'||url.origin!==self.location.origin||!path.startsWith(root))return;
  if(request.mode==='navigate'){
    event.respondWith((async()=>{
      const page=path.replace(/index\.html$/,'').replace(/\/?$/,'/');
      // A stalled connection is common on arrival. Only abandon a slow request
      // if we already have a public shell, never an API response or user data.
      // The exported Trips page is the private app shell, identical to 404.html
      // but available with a successful status on either static host.
      const fallback=page!==root&&coreSet.has(root+'trips/')?root+'trips/':root;
      const cached=page.startsWith(root+'guides/')?offlineGuide(page):
        await caches.open(key).then(cache=>cache.match(coreSet.has(page)?page:fallback)).catch(()=>undefined);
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
  const original=originalFor(path),media=photoSet.has(original);
  if(url.search || request.headers.has('Range') || !(coreSet.has(path)||media||optionalSet.has(path)||path===cardIndex))return;
  event.respondWith((async()=>{
    const cache=await caches.open(media?photoKey:key);
    const cached=await cache.match(path);
    if(cached)return cached;
    // A downloaded full-size pack also supplies previously unseen cards.
    if(original!==path){
      const full=await cache.match(original);
      if(full)return full;
    }
    if(optionalSet.has(path)||languages.includes(path)||path===cardIndex){
      const response=await fetch(request);
      const type=path===cardIndex?/application\/json/i:/javascript/i;
      if(response.status===200&&!response.redirected&&type.test(response.headers.get('Content-Type')||'')){
        await cache.put(path,response.clone()).catch(()=>{});
      }
      return response;
    }
    if(!media)return fetch(request).catch(()=>Response.error());
    if(!pendingImages.has(path)){
      pendingImages.set(path,fetchImage(request,path,cache).finally(()=>pendingImages.delete(path)));
    }
    const result=await pendingImages.get(path);
    if(result)return result.clone();
    // A captioned gallery must not pass a generic landscape off as the
    // credited photograph. Its own retry control handles unavailable frames.
    return original.startsWith(root+'assets/assets/guides/')?Response.error():localImage();
  })());
});
