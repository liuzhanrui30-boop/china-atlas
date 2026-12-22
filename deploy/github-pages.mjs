import { createHash } from 'node:crypto';
import { buildHelp } from './store-pages.mjs';
import { copyFile, mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { resolve,relative } from 'node:path';
import {createRequire} from 'node:module';
import { cities, places } from '../src/catalog.ts';
import { browseCities, regions } from '../src/regions.ts';
import { encodeRoute } from '../src/router.ts';

const base = process.env.EXPO_PUBLIC_PAGES_BASE;
if (!base || !/^\/[a-zA-Z0-9._-]+$/.test(base)) throw new Error('Set EXPO_PUBLIC_PAGES_BASE to /your-repository.');
const output = resolve('dist/github-pages');
const title = resolve(output, 'index.html');
const index = await readFile(title, 'utf8');
if(index.includes('offline-register.js'))throw new Error('Pages was already processed. Run pnpm export:pages to rebuild from a clean Expo export.');
if (!index.includes('src="' + base + '/_expo/')) throw new Error('Expo export is missing the GitHub Pages path prefix.');
const root=base+'/';
const shell = index.replace('shrink-to-fit=no','shrink-to-fit=no, viewport-fit=cover')
  .replace('</head>', `<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#ffffff"><meta name="apple-mobile-web-app-capable" content="yes">
<meta name="description" content="Plan your first trip to China. Discover cities, compare routes, and carry saved itineraries and Chinese destination cards offline.">
<link rel="manifest" href="${root}manifest.webmanifest"><link rel="apple-touch-icon" href="${root}pwa-192.png">
<style>body{overscroll-behavior-y:none}input,textarea{font-size:max(16px,1em)}@supports(padding:max(0px)){#root{padding-left:env(safe-area-inset-left);padding-right:env(safe-area-inset-right)}}:focus-visible{outline:3px solid #006add;outline-offset:2px}#boot{display:grid;place-content:center;justify-items:center;gap:10px;color:#1d344e;font:640 19px -apple-system,system-ui;height:100%;letter-spacing:-.4px}#boot{background:radial-gradient(ellipse at 50% 25%,#fff 10%,#eff6ff 65%,#deedff);gap:14px}#boot img{border-radius:18px;box-shadow:0 10px 28px #085bbc29}#boot a,#boot button{display:grid;align-items:center;padding:0 20px;min-height:44px;font:570 16px -apple-system,system-ui;color:#0656bb;text-decoration:none}#boot button{margin-top:12px;background:#075fda;color:#fff;border:none;border-radius:24px;cursor:pointer}</style></head>`)
  .replace('<div id="root"></div>',`<div id="root"><div id="boot" role="status"><img alt="" src="${root}atlas.png" width="70" height="70">China Atlas</div></div>`)
  .replace('</body>', '<script src="' + base + '/offline-register.js" defer></script></body>');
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
const manifest={name:'China Atlas',short_name:'China Atlas',id:root,scope:root,start_url:root,lang:'en',display:'standalone',background_color:'#f5f6f9',theme_color:'#ffffff',icons,
  shortcuts:[{name:'Trips',url:root+'trips/'},{name:'Travel toolkit',url:root+'toolkit/'}]};
const paths = await readdir(resolve(output,'assets'), {recursive:true,withFileTypes:true});
const prefix = 'china-atlas-pages-' + base.slice(1) + '-';
const core=['manifest.webmanifest','offline-register.js','offline-photos.json','offline-photo.svg','atlas.png','help.css','help.js','favicon.ico','support/','support/zh/','privacy/','privacy/zh/','pwa-192.png','pwa-512.png'].map(s=>root+s);
for(const entry of await readdir(resolve(output,'_expo/static/js/web')))if(entry.endsWith('.js'))core.push(root+'_expo/static/js/web/'+entry);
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
function tagRegionalPhotos(){
  const loader=createRequire(import.meta.url);
  const exts=['.jpg','.png','.mp4'];
  const before=exts.map(ext=>loader.extensions[ext]);
  const byFile=new Map(photos.map(row=>[row.path.replace(/\.[a-f0-9]{20,}(?=\.)/,''),row]));
  try{
    for(const ext of exts)loader.extensions[ext]=(m,file)=>{m.exports=file};
    const {images}=loader('../src/regionMedia');
    for(const region of regions){
      for(let i=0;i<4;i++){
        const key=region.id+i,src=images[key]?.source;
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
tagRegionalPhotos();
// Invalidate cached, non-fingerprinted support content when a policy or contact changes.
const digest=createHash('sha256').update(shell+JSON.stringify({core,photos,manifest})+impl);
for(const item of ['support/','support/zh/','privacy/','privacy/zh/','help.css','help.js','pwa-192.png','pwa-512.png','atlas.png']){
  digest.update(await readFile(resolve(output,item.endsWith('/')?item+'index.html':item)));
}
const version=digest.digest('hex').slice(0,16);
const worker='const atlas = '+JSON.stringify({root,prefix,version,core,photos:photos.map(item=>item.path)})+';\n'+impl;
console.log('Offline shell:',core.length,'files. Optional photos:',photos.length,photos.reduce((n,p)=>n+p.bytes,0),'bytes');
await Promise.all([
  writeFile(resolve(output,'manifest.webmanifest'),JSON.stringify(manifest)),
  writeFile(resolve(output,'offline-photos.json'),JSON.stringify({version,photos})),
  writeFile(resolve(output,'offline-photo.svg'),'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 480"><rect width="800" height="480" fill="#96bcd7"/><circle cx="584" cy="94" r="60" fill="#fff2cf"/><path d="M0 326 200 130 410 320 586 190 800 390V480H0Z" fill="#5683ac"/><path d="M0 398 215 300 385 364 649 270 800 307V480H0Z" fill="#244d7a"/></svg>'),
  writeFile(title, shell),
  writeFile(resolve(output, '404.html'), shell),
  writeFile(resolve(output, '.nojekyll'), ''),
  writeFile(resolve(output, 'offline-worker.js'), worker),
  writeFile(resolve(output, 'offline-register.js'),
    "if ('serviceWorker' in navigator) navigator.serviceWorker.register(" + JSON.stringify(base + '/offline-worker.js') + ",{updateViaCache:'none'}).catch(() => {}); setTimeout(()=>{const boot=document.getElementById('boot');if(boot){const btn=document.createElement('button');btn.textContent='Try again';btn.onclick=()=>location.reload();const a=document.createElement('a');a.href=" + JSON.stringify(root+'support/') + ";a.textContent='Open help';boot.append(btn,a)}},8000);"),
]);
await Promise.all([...pageDirectories.values()].map(async directory => {
  await mkdir(directory, { recursive: true });
  await writeFile(resolve(directory, 'index.html'), shell);
}));
