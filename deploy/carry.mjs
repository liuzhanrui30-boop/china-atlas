import attractions from '../src/attractions.json' with {type:'json'};
import {cpSync,existsSync,mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import {themeCss,size,radius} from '../src/themeTokens.ts';
import {bundle} from './bundle.mjs';

export function moveHTML({oldWeb,web},sender=false,guide=''){
  const base=sender?oldWeb:web;
  for(const address of [oldWeb,web]){
    if(!/^https:\/\/[a-z0-9.-]+\/[a-z0-9_-]+$/i.test(address))throw Error('Expected Atlas web addresses.');
  }
  const place=attractions.some(p=>guide==='guides/place/'+p.id||guide==='guides/place/'+p.id+'/zh');
  if(guide&&!place&&!/^guides(?:\/(?:city|route|journey)\/[a-z0-9-]+)?(?:\/zh)?$/.test(guide))
    throw Error('Expected a public guide path.');
  const destination=web+'/'+(guide?guide+'/':'');
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="robots" content="noindex,follow"><meta name="referrer" content="no-referrer">
${sender?'<link rel="canonical" href="'+destination+'">':''}
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>China Atlas</title><style>${themeCss}
body{background:var(--canvas);color:var(--ink);margin:0;padding:20px;font:${size.body}px/1.55 system-ui}
body{padding:max(20px,env(safe-area-inset-top)) max(20px,env(safe-area-inset-right)) max(20px,env(safe-area-inset-bottom)) max(20px,env(safe-area-inset-left))}
main{max-width:440px;margin:8vh auto;margin-block:8dvh;background:var(--paper);border-radius:${radius.card}px;padding:24px;overflow-wrap:anywhere}
h1{font-size:${size.large}px;line-height:1.2}strong{display:block;color:var(--soft);font-size:${size.note}px;margin:16px 0}
button,a{box-sizing:border-box;min-height:48px;width:100%;padding:12px;text-align:center;color:var(--accent);font:inherit}
button{border:0;background:var(--tint);color:var(--accent);border-radius:${radius.image}px;cursor:pointer}
a{display:block}div{margin-top:12px;color:var(--soft)}</style></head>
<body data-old-web="${oldWeb}" data-web="${web}"><main><h1>China Atlas</h1><p></p><strong></strong>
<button type="button" hidden></button><div role="status" aria-live="polite"></div>
<noscript>Enable JavaScript to copy trips. / 请启用 JavaScript 以复制行程。</noscript>
<a href="${destination}" rel="noreferrer">${guide?'Open guide / 打开攻略':'Open China Atlas / 打开中国旅行地图'}</a>
</main><script src="${new URL(base).pathname}/move/atlas-move.js"></script></body></html>`;
}

// The separate legacy directory is published only at cutover. The normal
// Pages export remains a full working app and a browser test fixture.
export async function buildCarry(output,host,{legacy=resolve('dist/legacy-pages',host.target),previous=resolve('dist/pages-0.9.0')}={}){
  const script=readFileSync('deploy/move-page.js','utf8');
  const library=await bundle("export {packTrips,acceptTrips} from './src/carry.ts'",{format:'iife',globalName:'AtlasMove',
    define:{'process.env.NODE_ENV':'"production"','process.env.EXPO_PUBLIC_ATLAS_HOST':JSON.stringify(host.target)}});
  const move=resolve(output,'move');
  mkdirSync(move,{recursive:true});
  writeFileSync(resolve(move,'atlas-move.js'),script);
  writeFileSync(resolve(move,'trips.js'),library);
  if(host.target==='sites')return;
  // Pages publication replaces the whole tree. Preserve hashed chunks and
  // media from the archived live export without copying its old HTML or SW.
  if(host.target==='production'){
    if(!existsSync(resolve(previous,'_expo')))console.warn('Before cutover, include the live _expo and assets directories in the old site.');
    for(const name of ['_expo','assets']){
      const source=resolve(previous,name);
      if(existsSync(source))cpSync(source,resolve(legacy,name),{recursive:true,force:false});
    }
  }
  mkdirSync(resolve(legacy,'move'),{recursive:true});
  writeFileSync(resolve(legacy,'move/atlas-move.js'),script);
  writeFileSync(resolve(legacy,'move/trips.js'),library);
  writeFileSync(resolve(move,'index.html'),moveHTML(host));
  const landing=moveHTML(host,true);
  writeFileSync(resolve(legacy,'404.html'),landing);
  writeFileSync(resolve(legacy,'.nojekyll'),'');
  // An old installation may still have the previous offline worker.
  writeFileSync(resolve(legacy,'offline-worker.js'),
    "self.addEventListener('install',e=>e.waitUntil(self.skipWaiting()));"+
    "self.addEventListener('activate',e=>e.waitUntil(self.registration.unregister()));");
  for(const path of readdirSync(output,{recursive:true,withFileTypes:true})){
    if(!path.isFile()||path.name!=='index.html')continue;
    const dir=relative(output,path.parentPath).replaceAll('\\','/');
    if(/^(?:_expo|assets)(?:\/|$)/.test(dir))continue;
    const page=resolve(legacy,dir,'index.html');
    mkdirSync(dirname(page),{recursive:true});
    const info=/^(support|privacy|terms|delete-account)(\/(zh))?$/.test(dir);
    if(info){
      const next=host.web+'/'+dir+'/';
      writeFileSync(page,`<!doctype html><meta charset="utf-8"><meta name="robots" content="noindex,follow"><meta name="referrer" content="no-referrer"><style>a{display:inline-block;min-height:44px;min-width:44px}</style><meta http-equiv="refresh" content="0;url=${next}"><a href="${next}">Continue / 继续</a>`);
    }else writeFileSync(page,dir==='guides'||dir.startsWith('guides/')?moveHTML(host,true,dir):landing);
  }
}
