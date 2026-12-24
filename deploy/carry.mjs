import {mkdirSync,readdirSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,dirname,relative} from 'node:path';
import {themeCss,size,radius} from '../src/themeTokens.ts';
import {bundle} from './bundle.mjs';

export function moveHTML({oldWeb,web},sender=false){
  const base=sender?oldWeb:web;
  for(const address of [oldWeb,web]){
    if(!/^https:\/\/[a-z0-9.-]+\/[a-z0-9_-]+$/i.test(address))throw Error('Expected Atlas web addresses.');
  }
  return `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>China Atlas</title><style>${themeCss}
body{background:var(--canvas);color:var(--ink);margin:0;padding:20px;font:${size.body}px/1.55 system-ui}
main{max-width:440px;margin:8vh auto;background:var(--paper);border-radius:${radius.card}px;padding:24px;overflow-wrap:anywhere}
h1{font-size:${size.large}px;line-height:1.2}strong{display:block;color:var(--soft);font-size:${size.note}px;margin:16px 0}
button,a{box-sizing:border-box;min-height:48px;width:100%;padding:12px;text-align:center;color:var(--accent);font:inherit}
button{border:0;background:var(--tint);color:var(--accent);border-radius:${radius.image}px;cursor:pointer}
a{display:block}div{margin-top:12px;color:var(--soft)}</style></head>
<body data-old-web="${oldWeb}" data-web="${web}"><main><h1>China Atlas</h1><p></p><strong></strong>
<button type="button" hidden></button><div role="status" aria-live="polite"></div>
<a href="${web}/" rel="noreferrer">Open China Atlas / 打开中国旅行地图</a>
</main><script src="${new URL(base).pathname}/move/atlas-move.js"></script></body></html>`;
}

// The separate legacy directory is published only at cutover. The normal
// Pages export remains a full working app and a browser test fixture.
export async function buildCarry(output,host){
  const script=readFileSync('deploy/move-page.js','utf8');
  const library=await bundle("export {packTrips,acceptTrips} from './src/carry.ts'",{format:'iife',globalName:'AtlasMove',
    define:{'process.env.NODE_ENV':'"production"','process.env.EXPO_PUBLIC_ATLAS_HOST':JSON.stringify(host.target)}});
  const move=resolve(output,'move');
  mkdirSync(move,{recursive:true});
  writeFileSync(resolve(move,'atlas-move.js'),script);
  writeFileSync(resolve(move,'trips.js'),library);
  if(host.target==='sites')return;
  const legacy=resolve('dist/legacy-pages',host.target);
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
    const dir=relative(output,path.parentPath);
    const page=resolve(legacy,dir,'index.html');
    mkdirSync(dirname(page),{recursive:true});
    const info=/^(support|privacy|delete-account)(\/(zh))?$/.test(dir.replaceAll('\\','/'));
    if(info){
      const next=host.web+'/'+dir.replaceAll('\\','/')+'/';
      writeFileSync(page,`<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><style>a{display:inline-block;min-height:44px;min-width:44px}</style><meta http-equiv="refresh" content="0;url=${next}"><a href="${next}">Continue / 继续</a>`);
    }else writeFileSync(page,landing);
  }
}
