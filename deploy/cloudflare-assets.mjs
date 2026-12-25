import {cpSync,existsSync,readdirSync,statSync,writeFileSync} from 'node:fs';
import {join,relative,sep} from 'node:path';

// Exempt only public build artifacts. Pages (including /move/), service
// workers, the admin, private media and all API routes stay Worker-first.
const scripts='_expo/static/js/web/',media='assets/';
const direct=[scripts+'*',media+'*','atlas.png','pwa-192.png','pwa-512.png','favicon.ico','offline-photo.svg'];
export function assetRules(base){
  if(!/^\/[a-z0-9_-]+$/i.test(base)||/^\/(?:manage|api|public|media|inbox|visibility|unpublish)$/i.test(base))
    throw Error('Choose a web base distinct from the service paths.');
  const rules=['/*',...direct.map(path=>'!'+base+'/'+path)];
  if(rules.length>100)throw Error('Too many Worker routing patterns.');
  return rules;
}

function assetHeaders(base){
  // Scoped rules keep page policies (Google sign-in, opener access for the
  // transfer pages) separate from the public asset defaults.
  return direct.map(path=>base+'/'+path+'\n'+
    '  X-Content-Type-Options: nosniff\n'+
    '  Referrer-Policy: no-referrer\n'+
    '  X-Frame-Options: DENY\n'+
    '  X-Robots-Tag: noindex, nofollow, noarchive\n').join('\n');
}

export function checkAssets(files){
  let count=0,largest=0;
  for(const {path,size} of files){
    if(++count>100_000)throw Error('More than 100000 static files in one Workers Paid version.');
    if(size>25*1024*1024)throw Error('Static file exceeds 25 MiB: '+path);
    if((path.startsWith(scripts)&&!/[a-f0-9]{8,}\.js$/i.test(path))||
       (path.startsWith(media)&&!/.+\.(?:avif|gif|ico|jpe?g|png|svg|webp|mp4|webm|otf|ttf|woff2?)$/i.test(path)))
      throw Error('Unexpected file on an asset-first path: '+path);
    largest=Math.max(largest,size);
  }
  return {count,largest};
}

function* inventory(source){
  for(const entry of readdirSync(source,{recursive:true,withFileTypes:true})){
    if(entry.isDirectory())continue;
    if(!entry.isFile())throw Error('Only regular files are allowed in the public export.');
    const file=join(entry.parentPath,entry.name);
    yield {path:relative(source,file).split(sep).join('/'),size:statSync(file).size};
  }
}
export const checkExport=source=>checkAssets(inventory(source));

export function prepareAssets(source,directory,base,host){
  assetRules(base);
  const stats=checkExport(source);
  cpSync(source,join(directory,base.slice(1)),{recursive:true});
  // Cloudflare parses _headers at the root of assets.directory.
  let headers=assetHeaders(base);
  if(host?.target==='production'&&host.cloud!==new URL(host.web).origin)
    headers+='\n'+host.cloud+'/*\n  X-Robots-Tag: noindex, follow\n';
  if(host?.target==='staging')headers+='\n/*\n  X-Robots-Tag: noindex, follow\n';
  // Crawlers read the origin root, even when the app uses a base path.
  if(existsSync(join(source,'robots.txt')))cpSync(join(source,'robots.txt'),join(directory,'robots.txt'));
  // App verification always uses the origin root, even for a subpath app.
  for(const name of ['assetlinks.json','apple-app-site-association']){
    const path='.well-known/'+name;
    if(!existsSync(join(source,path)))continue;
    cpSync(join(source,path),join(directory,path));
    headers+='\n/'+path+'\n  Content-Type: application/json\n';
  }
  writeFileSync(join(directory,'_headers'),headers);
  return stats;
}
