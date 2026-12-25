import {browserClock} from './browser-clock.mjs';
// Run with tsx against an existing Pages export. All requests stay in this process.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import {chromium} from 'playwright';
import {readFileSync,existsSync,statSync,mkdirSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {gzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
import {exerciseBackup} from './backup-browser-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const wall=browserClock();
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
const entry=fileFor(new URL(path,root)),first=readFileSync(entry);
const bytes=gzipSync(first).length;
console.log('First script gzip bytes',bytes);
assert.ok(bytes <= firstScriptLimit);
// Backup.tsx's stop sheet and backupSync.ts's check before acknowledging a write.
// Use the actual requested scripts so a stale chunk left in the export cannot pass.
const markers=['Stop and keep copies','.base.pending.changes'];
for(const marker of markers)assert.ok(!first.includes(marker),'Backup in first script: '+marker);
mkdirSync(output,{recursive:true});
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||'chrome'});
try{
  for(const lang of ['en','zh'])for(const theme of ['light','dark']){
    const context=await wall.context(browser,{viewport:{width:320,height:760},reducedMotion:'reduce',isMobile:true,
      serviceWorkers:'block',colorScheme:theme,acceptDownloads:true,hasTouch:true});
    const p=await context.newPage();
    p.setDefaultTimeout(14000);
    const scripts=new Map();
    await context.route('**/*',route=>{
      const req=route.request(),url=new URL(req.url());
      const path=fileFor(url);
      if(path?.endsWith('.js')&&req.method()==='GET'&&!scripts.has(path)){
        const source=readFileSync(path);
        scripts.set(path,markers.filter(marker=>source.includes(marker)));
      }
      return path&&req.method()==='GET'?route.fulfill({path}):route.abort();
    });
    try{
      await exerciseBackup(p,{lang,theme,beforeLogin(){
        assert.ok(scripts.has(entry),'The signed-out page must load the first script');
        for(const [file,found] of scripts)assert.deepEqual(found,[],'Backup loaded before sign-in: '+file);
      },shot:name=>p.screenshot({path:resolve(output,[lang,theme,'320',name].join('-')+'.png')})});
      const parts=[...scripts].filter(([,found])=>found.length);
      assert.equal(parts.length,1,'Expected one requested backup chunk after sign-in');
      assert.deepEqual(parts[0][1],markers,'The backup chunk must include both screens and sync');
    }finally{await context.close()}
  }
}finally{await browser.close()}
console.log('PASS · personal backup, both languages and themes at 320 px');
