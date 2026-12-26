import {installOrder} from './shell-order.mjs';
import {destinationShell,sharedLoader,splitShared} from './web-chunks.mjs';
import {config,hostingFor} from '../src/hosting.js';
import {mobileShell,webManifest} from './mobile-web.mjs';
import {helperStartup} from './home-screen.mjs';
import {writeHomeAssets} from './home-assets.mjs';
import {homePage,robots} from './search.mjs';
import {buildCarry} from './carry.mjs';
import {protectApp} from './sign-in-policy.mjs';
import { createHash } from 'node:crypto';
import {gzipSync} from 'node:zlib';
import {firstScriptLimit} from './home-budget.mjs';
import { buildHelp } from './store-pages.mjs';
import { guideAssets, writeGuideCards } from './guide-assets.mjs';
import { guideMedia } from './guide-data.mjs';
import { writeGuidePages } from './guide-pages.mjs';
import { writeAppLinks } from './app-links.cjs';
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve,relative } from 'node:path';
import { regionPhotoKeys } from '../src/offlinePack.ts';
import { cities, places } from '../src/catalog.ts';
import { addedCityIds } from '../src/catalogTypes.ts';
import { browseCities, regions } from '../src/regions.ts';
import { encodeRoute } from '../src/router.ts';
import { themeColor, themeCss } from '../src/themeTokens.ts';

const helper = helperStartup(process.env.EXPO_PUBLIC_ATLAS_HELPER);
const base = process.env.EXPO_PUBLIC_PAGES_BASE;
if (!base || !/^\/[a-zA-Z0-9._-]+$/.test(base)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
if(config.target!=='sites'&&(new URL(config.web).pathname!==base||[config.web,config.cloud].some(address=>new URL(address).hostname.endsWith('.invalid'))))
  throw Error('Replace the hosting placeholders and use the web base from src/publicConfig.json.');
// Isolated local builds use the same postprocessing as the release export.
const directory = process.env.ATLAS_PAGES_DIRECTORY ?? 'github-pages';
if (!/^[a-zA-Z0-9_-]+$/.test(directory)) throw Error('Use a directory name under dist.');
const output = resolve('dist',directory);
const title = resolve(output, 'index.html');
const index = await readFile(title, 'utf8');
if(index.includes('offline-register.js'))throw new Error('Pages was already processed. Run pnpm export:pages to rebuild from a clean Expo export.');
if (!index.includes('src="' + base + '/_expo/')) throw new Error('Expo export is missing the GitHub Pages path prefix.');
const root=base+'/';
const launch=(await readFile('deploy/startup.html','utf8')).trim().replaceAll('__ATLAS_BASE__',root);
// The original shared file is only referenced by the HTML, never by a page URL.
const sharedTag=index.match(/<script src="([^"]*\/__common-[^"]+\.js)" defer><\/script>/);
if(!sharedTag)throw new Error('Expected one shared script in the Expo export.');
const shared=await splitShared(resolve(output,'_expo/static/js/web'),sharedTag[1].split('/').at(-1));
if(index.indexOf('__expo-metro-runtime-')>index.indexOf(sharedTag[0]))throw Error('Metro must load before the first screen.');
// The module loader is tiny. Inside the page it saves a request, and only one file is left that can fail to arrive.
const runtimeTag=index.match(/<script src="[^"]*\/(__expo-metro-runtime-[^"]+\.js)" defer><\/script>/);
if(!runtimeTag)throw new Error('Expected the module loader in the Expo export.');
const runtime=await readFile(resolve(output,'_expo/static/js/web',runtimeTag[1]),'utf8');
if(/<\/script/i.test(runtime))throw new Error('The module loader cannot be placed inside the page.');
const shell = protectApp(mobileShell(index,root).replace(runtimeTag[0],()=>'<script>'+runtime+'</script>').replace(sharedTag[0],()=>sharedLoader(root,shared))
  .replace('<html', '<html '+helper.attributes)
  .replace('</head>', `<meta name="robots" content="noindex,nofollow">
<meta name="atlas-host" content="${config.target}">
<meta name="theme-color" content="${themeColor.light}">
<meta name="description" content="Plan your first trip to China. Discover cities, compare routes, and carry saved itineraries and Chinese destination cards offline.">
<style id="atlas-theme">${themeCss}</style>
<script>try{${helper.script}if(localStorage.getItem('china-atlas:language')==='zh'){document.documentElement.lang='zh-CN';document.title='China Atlas · 中国自由行'}const t=localStorage.getItem('china-atlas:appearance');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;if(t==='dark'||t!=='light'&&matchMedia('(prefers-color-scheme: dark)').matches)document.querySelector('meta[name=theme-color]').content='${themeColor.dark}'}catch{}</script>
</head>`)
  .replace('<div id="root"></div>',()=>launch)
  .replace('<script src="'+root+'_expo/','<script fetchpriority="high" id="atlas-shell" src="'+root+'_expo/')
  .replace('</body>', '<script src="' + base + '/offline-register.js" defer></script></body>'));
if(!shell.includes('id="atlas-shell"')||!shell.includes('id="boot-help"'))throw Error('Offline startup and retry controls missing');
if((shell.match(/offline-register\.js/g)||[]).length!==1 || (shell.match(/rel="manifest"/g)||[]).length!==1)throw new Error('Expected a single registration script and web manifest.');
const entry=shell.match(/id="atlas-shell" src="([^"]+\.js)"/)?.[1];
if(!entry?.startsWith(root+'_expo/'))throw Error('Missing first script.');
const bytes=gzipSync(await readFile(resolve(output,entry.slice(root.length)))).length;
console.log('First script gzip bytes',bytes,'limit',firstScriptLimit);
if(bytes>firstScriptLimit)throw Error('First script exceeds '+firstScriptLimit+' gzip bytes');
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
const manifest=webManifest(root);
for(const {src} of manifest.icons){
  const file=src.slice(root.length);
  await copyFile('assets/'+file,resolve(output,file));
}
const paths = await readdir(resolve(output,'assets'), {recursive:true,withFileTypes:true});
const prefix = 'china-atlas-pages-' + base.slice(1) + '-';
let core=['trips/','manifest.webmanifest','offline-register.js','offline-photos.json','offline-photo.svg','atlas.png','help.css','help.js','delete-account.js','delete-account/','delete-account/zh/','favicon.ico','support/','support/zh/','privacy/','privacy/zh/','terms/','terms/zh/','pwa-192.png','pwa-512.png'].map(s=>root+s);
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
  const byFile=new Map(photos.map(row=>[row.path.replace(/\.[a-f0-9]{20,}(?=\.)/,''),row]));
  const {images,illustrations,cityPhotos,sightPhoto}=guideMedia();
  function associate(source,id){
    if(!source)throw Error('Missing offline image for '+id);
    const file=relative(process.cwd(),source).replaceAll('\\','/');
    const item=byFile.get(root+'assets/'+file);
    if(!item)throw Error('Missing exported photograph for '+id);
    (item.guides??=[]).push(id);
  }
  for(const city of Object.keys(cities))associate(cityPhotos[city],'city/'+city);
  // Sights in the newer cities may show drawn art until a licensed photo is added.
  for(const place of places)if(!place.outing&&(sightPhoto(place)||!addedCityIds.includes(place.city)))associate(sightPhoto(place),'place/'+place.id);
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
}
tagGuidePhotos();
const {core:scripts,optional,shellPhotos}=guideAssets(root,await readdir(resolve(output,'_expo/static/js/web')),photos);
// Web-only previews are derived after the optional full-size pack is indexed.
await writeGuideCards(output,root,photos);
const web = new URL(config.web).origin + base;
const productionWeb=hostingFor('production').web;
const cover=await writeGuidePages(output,web,photos,undefined,undefined,{target:config.target,productionWeb});
const media=await writeHomeAssets(output,root);
core.push(media.wall,media.canal,media.relief);
const home=homePage(shell,config,cover,media,root);
const direct=new Map(['plan','city'].map(route=>[route,destinationShell(shell,route,entry,shared,scripts)]));
if(config.target!=='sites')await writeFile(resolve(output,'robots.txt'),robots(productionWeb));
if(shell.includes(optional[0]))throw Error('Unexpected gallery preload');
const languages=scripts.filter(url=>/\/(?:zh|venueZh)-[a-f0-9]+\.js$/.test(url));
if(languages.length!==2)throw Error('Expected two separate Chinese dictionaries.');
core=installOrder([...core,...scripts.filter(url=>!languages.includes(url))]);
const registration=await readFile('deploy/offline-register.js','utf8');
// Invalidate cached, non-fingerprinted support content when a policy or contact changes.
const digest=createHash('sha256').update(home+shell+[...direct.values()].join('')+JSON.stringify({core,languages,optional,photos,manifest})+impl+registration);
for(const item of ['support/','support/zh/','privacy/','privacy/zh/','terms/','terms/zh/','delete-account/','delete-account/zh/','delete-account.js','help.css','help.js','pwa-192.png','pwa-512.png','atlas.png']){
  digest.update(await readFile(resolve(output,item.endsWith('/')?item+'index.html':item)));
}
const version=digest.digest('hex').slice(0,16);
const placeGuides=places.filter(p=>p.outing).map(p=>p.id);
const worker='const atlas = '+JSON.stringify({root,prefix,version,placeGuides,core,languages,optional,photos:photos.map(item=>item.path)})+';\n'+impl;
console.log('Offline shell:',core.length,'files. Optional photos:',photos.length,photos.reduce((n,p)=>n+p.bytes,0),'bytes');
await Promise.all([
  writeFile(resolve(output,'manifest.webmanifest'),JSON.stringify(manifest)),
  writeFile(resolve(output,'offline-photos.json'),JSON.stringify({version,photos:shellPhotos})),
  writeFile(resolve(output,'offline-photo.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480"><rect width="800" height="480" fill="#96bcd7"/><circle cx="584" cy="94" r="60" fill="#fff2cf"/><path d="M0 326 200 130 410 320 586 190 800 390V480H0Z" fill="#5683ac"/><path d="M0 398 215 300 385 364 649 270 800 307V480H0Z" fill="#244d7a"/></svg>'),
  writeFile(title, home),
  writeFile(resolve(output, '404.html'), shell),
  writeFile(resolve(output, '.nojekyll'), ''),
  writeFile(resolve(output, 'offline-worker.js'), worker),
  writeFile(resolve(output, 'offline-register.js'),registration),
]);
await Promise.all([...pageDirectories.values()].map(async directory => {
  await mkdir(directory, { recursive: true });
  const route=relative(output,directory).split(/[\\/]/)[0];
  await writeFile(resolve(directory, 'index.html'), direct.get(route)??shell);
}));

await buildCarry(output,config);
writeAppLinks(output, web);
