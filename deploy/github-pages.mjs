import {config} from '../src/hosting.js';
import {buildCarry} from './carry.mjs';
import {protectApp} from './sign-in-policy.mjs';
import { createHash } from 'node:crypto';
import { buildHelp } from './store-pages.mjs';
import { guideAssets, writeGuideCards } from './guide-assets.mjs';
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve,relative } from 'node:path';
import {createRequire} from 'node:module';
import { cities, places } from '../src/catalog.ts';
import { addedCityIds } from '../src/catalogTypes.ts';
import { browseCities, regions } from '../src/regions.ts';
import { encodeRoute } from '../src/router.ts';
import { themeColor, themeCss } from '../src/themeTokens.ts';

const base = process.env.EXPO_PUBLIC_PAGES_BASE;
if (!base || !/^\/[a-zA-Z0-9._-]+$/.test(base)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
if(config.target!=='sites'&&(new URL(config.web).pathname!==base||[config.web,config.cloud].some(address=>new URL(address).hostname.endsWith('.invalid'))))
  throw Error('Replace the hosting placeholders and use the web base from src/publicConfig.json.');
const output = resolve('dist/github-pages');
const title = resolve(output, 'index.html');
const index = await readFile(title, 'utf8');
if(index.includes('offline-register.js'))throw new Error('Pages was already processed. Run pnpm export:pages to rebuild from a clean Expo export.');
if (!index.includes('src="' + base + '/_expo/')) throw new Error('Expo export is missing the GitHub Pages path prefix.');
const root=base+'/';
const launch=(await readFile('deploy/startup.html','utf8')).trim().replaceAll('__ATLAS_BASE__',root);
// Screens other than the map share one file. The map does not need it, so it loads on demand.
const sharedTag=index.match(/<script src="([^"]*\/__common-[^"]+\.js)" defer><\/script>/);
if(!sharedTag)throw new Error('Expected one shared script in the Expo export.');
const sharedLoader='<script>window.atlasShared=function(){let run;return()=>run??=new Promise((done,fail)=>{const s=document.createElement("script");s.src="'+sharedTag[1]+'";s.onload=()=>done();s.onerror=()=>{run=undefined;s.remove();fail(Error("offline"))};document.head.append(s)})}()</script>';
// The module loader is tiny. Inside the page it saves a request, and only one file is left that can fail to arrive.
const runtimeTag=index.match(/<script src="[^"]*\/(__expo-metro-runtime-[^"]+\.js)" defer><\/script>/);
if(!runtimeTag)throw new Error('Expected the module loader in the Expo export.');
const runtime=await readFile(resolve(output,'_expo/static/js/web',runtimeTag[1]),'utf8');
if(/<\/script/i.test(runtime))throw new Error('The module loader cannot be placed inside the page.');
const shell = protectApp(index.replace(runtimeTag[0],()=>'<script>'+runtime+'</script>').replace(sharedTag[0],sharedLoader).replace('shrink-to-fit=no','shrink-to-fit=no, viewport-fit=cover')
  .replace('</head>', `<meta name="robots" content="noindex,nofollow">
<meta name="atlas-host" content="${config.target}">
<meta name="theme-color" content="${themeColor.light}"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="description" content="Plan your first trip to China. Discover cities, compare routes, and carry saved itineraries and Chinese destination cards offline.">
<link rel="manifest" href="${root}manifest.webmanifest"><link rel="apple-touch-icon" href="${root}pwa-192.png">
<style id="atlas-theme">${themeCss}</style>
<script>try{const t=localStorage.getItem('china-atlas:appearance');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;if(t==='dark'||t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)document.querySelector('meta[name=theme-color]').content='${themeColor.dark}'}catch{}</script>
<style>html,body{background:var(--canvas)}body{overscroll-behavior-y:none}input,textarea{font-size:max(16px,1em)}@supports(padding:max(0px)){#root{padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}}</style></head>`)
  .replace('<div id="root"></div>',()=>launch)
  .replace('<script src="'+root+'_expo/','<script id="atlas-shell" src="'+root+'_expo/')
  .replace('</body>', '<script src="' + base + '/offline-register.js" defer></script></body>'));
if(!shell.includes('id="atlas-shell"')||!shell.includes('id="boot-help"'))throw Error('Offline startup and retry controls missing');
if((shell.match(/offline-register\.js/g)||[]).length!==1 || (shell.match(/rel="manifest"/g)||[]).length!==1)throw new Error('Expected a single registration script and web manifest.');
const regionCities = [...Object.keys(browseCities), ...regions.flatMap(region => region.cities)];
const routeIds=JSON.parse(await readFile(resolve('src/routeIds.json'),'utf8'));
const routes = [
  ...Object.values(routeIds).map(id=>({name:'route',id})),
  ...Object.values(cities).map(city => ({ name: 'routes', city: city.id })),
  ...['trips', 'assistant', 'toolkit', 'routes', 'plan', 'journals'].map(name => ({ name })),
  ...Object.values(cities).flatMap(city => [{ name: 'city', key: city.id }, { name: 'journals', city: city.name }]),
  ...regionCities.map(key => ({ name: 'city', key })),
  ...regions.map(region => ({ name: 'region', id: region.id })),
  ...regions.map(region => ({ name: 'journey', id: region.id })),
  ...places.map(place => ({ name: 'place', id: place.id })),
];
const pageDirectories = new Map();
for (const route of routes) {
  const parts = encodeRoute(route).slice(1).split('/').map(decodeURIComponent);
  if (!parts.every(part => part && !/[/\\:*?"<>|]/.test(part) && !part.startsWith('.'))) continue;
  const directory = resolve(output, ...parts);
  const key = directory.toLowerCase();
  if (!pageDirectories.has(key)) pageDirectories.set(key, directory);
}
buildHelp(output);
const icons=[];
for(const size of [192,512]){
  const file='pwa-'+size+'.png';
  await copyFile('assets/'+file,resolve(output,file));
  icons.push({src:root+file,sizes:size+'x'+size,type:'image/png',purpose:'any'});
}
const manifest={name:'China Atlas',short_name:'China Atlas',id:root,scope:root,start_url:root,lang:'en',display:'standalone',background_color:themeColor.light,theme_color:themeColor.light,icons,
  shortcuts:[{name:'Trips',url:root+'trips/'},{name:'Toolkit',url:root+'toolkit/'}]};
const paths = await readdir(resolve(output,'assets'), {recursive:true,withFileTypes:true});
const prefix = 'china-atlas-pages-' + base.slice(1) + '-';
const core=['manifest.webmanifest','offline-register.js','offline-photos.json','offline-photo.svg','atlas.png','help.css','help.js','delete-account.js','delete-account/','delete-account/zh/','favicon.ico','support/','support/zh/','privacy/','privacy/zh/','pwa-192.png','pwa-512.png'].map(s=>root+s);
const photos=[];
for (const p of paths){
 if(!p.isFile()||!/(?:jpg|png|jpeg|webp)$/i.test(p.name))continue;
 const file=resolve(p.parentPath,p.name);
 const path=root+file.slice(output.length+1).replaceAll('\\','/');
 if(/^(terrain|mark)\./.test(p.name))core.push(path);
 else photos.push({path,bytes:(await stat(file)).size});
}
photos.sort((a,b)=>a.path.localeCompare(b.path));
const impl=await readFile('deploy/offline-worker.js','utf8');
// Resolve the same media registry used by the UI, including photos shared
// with the city guides. No build paths leave this function.
function tagGuidePhotos(){
  const loader=createRequire(import.meta.url);
  const exts=['.jpg','.png','.mp4'];
  const before=exts.map(ext=>loader.extensions[ext]);
  const byFile=new Map(photos.map(row=>[row.path.replace(/\.[a-f0-9]{20,}(?=\.)/,''),row]));
  try{
    for(const ext of exts)loader.extensions[ext]=(m,file)=>{m.exports=file};
    const {images,illustrations}=loader('../src/regionMedia');
    const {regionPhotoKeys}=loader('../src/offlinePack');
    const {cityPhotos}=loader('../src/cityPhotos');
    const {sightPhoto}=loader('../src/sightPhotos');
    function associate(source,id){
      if(!source)throw Error('Missing offline image for '+id);
      const file=relative(process.cwd(),source).replaceAll('\\','/');
      const item=byFile.get(root+'assets/'+file);
      if(!item)throw Error('Missing exported photograph for '+id);
      (item.guides??=[]).push(id);
    }
    for(const city of Object.keys(cities))associate(cityPhotos[city],'city/'+city);
    // Sights in the newer cities may show drawn art until a licensed photo is added.
    for(const place of places)if(sightPhoto(place)||!addedCityIds.includes(place.city))associate(sightPhoto(place),'place/'+place.id);
    for(const region of regions){
      const required=new Set(regionPhotoKeys(region.id));
      for(let i=0;i<4;i++){
        const key=region.id+i,src=images[key]?.source;
        if(!required.has(key)){
          if(!illustrations[key]||src)throw Error('Expected regional illustration for '+key);
          continue;
        }
        if(!src)throw Error('Missing offline photograph for '+key);
        const file=relative(process.cwd(),src).replaceAll('\\','/');
        const photo=byFile.get(root+'assets/'+file);
        if(!photo||photo.stop)throw Error('No unique offline photograph for '+key);
        photo.stop=key;
      }
    }
  }finally{
    exts.forEach((ext,i)=>{if(before[i])loader.extensions[ext]=before[i];else delete loader.extensions[ext]});
  }
}
tagGuidePhotos();
const {core:scripts,optional,shellPhotos}=guideAssets(root,await readdir(resolve(output,'_expo/static/js/web')),photos);
// Web-only previews are derived after the optional full-size pack is indexed.
await writeGuideCards(output,root,photos);
if(shell.includes(optional[0]))throw Error('Unexpected gallery preload');
core.push(...scripts);
// Invalidate cached, non-fingerprinted support content when a policy or contact changes.
const digest=createHash('sha256').update(shell+JSON.stringify({core,optional,photos,manifest})+impl);
for(const item of ['support/','support/zh/','privacy/','privacy/zh/','delete-account/','delete-account/zh/','delete-account.js','help.css','help.js','pwa-192.png','pwa-512.png','atlas.png']){
  digest.update(await readFile(resolve(output,item.endsWith('/')?item+'index.html':item)));
}
const version=digest.digest('hex').slice(0,16);
const worker='const atlas = '+JSON.stringify({root,prefix,version,core,optional,photos:photos.map(item=>item.path)})+';\n'+impl;
console.log('Offline shell:',core.length,'files. Optional photos:',photos.length,photos.reduce((n,p)=>n+p.bytes,0),'bytes');
await Promise.all([
  writeFile(resolve(output,'manifest.webmanifest'),JSON.stringify(manifest)),
  writeFile(resolve(output,'offline-photos.json'),JSON.stringify({version,photos:shellPhotos})),
  writeFile(resolve(output,'offline-photo.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480"><rect width="800" height="480" fill="#96bcd7"/><circle cx="584" cy="94" r="60" fill="#fff2cf"/><path d="M0 326 200 130 410 320 586 190 800 390V480H0Z" fill="#5683ac"/><path d="M0 398 215 300 385 364 649 270 800 307V480H0Z" fill="#244d7a"/></svg>'),
  writeFile(title, shell),
  writeFile(resolve(output, '404.html'), shell),
  writeFile(resolve(output, '.nojekyll'), ''),
  writeFile(resolve(output, 'offline-worker.js'), worker),
  writeFile(resolve(output, 'offline-register.js'),
    "if ('serviceWorker' in navigator) navigator.serviceWorker.register(" + JSON.stringify(base + '/offline-worker.js') + ",{updateViaCache:'none'}).catch(() => {});"),
]);
await Promise.all([...pageDirectories.values()].map(async directory => {
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, 'index.html'), shell);
}));

await buildCarry(output,config);
