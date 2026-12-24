// Run with tsx against an existing Pages export. All requests stay in this process.
import {chromium} from 'playwright';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {exerciseBackup} from './backup-browser-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const root=config.web+'/',base=new URL(root),build=resolve('dist/github-pages'),output=resolve('dist/review/S3');
function fileFor(url){
  if(!url.href.startsWith(root))return;
  let file=resolve(build,decodeURIComponent(url.pathname.slice(base.pathname.length)));
  if(file!==build&&!file.startsWith(build+sep)||!existsSync(file))return;
  if(statSync(file).isDirectory())file=resolve(file,'index.html');
  return existsSync(file)?file:undefined;
}
const html=readFileSync(resolve(build,'index.html'),'utf8');
const path=html.match(/id="atlas-shell" src="([^"]+)"/)?.[1]??html.match(/<script[^>]+src="([^"]*\/index-[^"]+\.js)"/)?.[1];
assert.ok(path);
const bytes=gzipSync(readFileSync(fileFor(new URL(path,root)))).length;
console.log('First script gzip bytes',bytes,'growth',bytes-478098);
assert.ok(bytes<=505000&&bytes-478098<=6000);
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||'chrome'});
try{
  for(const lang of ['en','zh'])for(const theme of ['light','dark']){
    const context=await browser.newContext({viewport:{width:320,height:760},reducedMotion:'reduce',isMobile:true,
      serviceWorkers:'block',colorScheme:theme,acceptDownloads:true,hasTouch:true});
    const p=await context.newPage();
    p.setDefaultTimeout(14000);
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      const path=fileFor(url);
      return path&&req.method()==='GET'?route.fulfill({path}):route.abort();
    });
    try{
      await exerciseBackup(p,{lang,theme,shot:name=>p.screenshot({path:resolve(output,[lang,theme,'320',name].join('-')+'.png')})});
    }finally{await context.close()}
  }
}finally{await browser.close()}
console.log('PASS · personal backup, both languages and themes at 320 px');
