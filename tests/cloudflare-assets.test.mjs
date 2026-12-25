import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {deploymentConfig,workerBytes} from '../deploy/cloudflare.mjs';
import {checkAssets,prepareAssets} from '../deploy/cloudflare-assets.mjs';
import addresses from '../src/publicConfig.json' with {type:'json'};

const base='/travel';
const source={...addresses,staging:{web:'https://web.atlas.example.org'+base,cloud:'https://api.atlas.example.org',allowedOrigins:[]}};
const env={ATLAS_STAGING_D1_ID:crypto.randomUUID()};
const publicFiles=['_expo/static/js/web/entry-1234abcdef.js','assets/assets/guides/city.1234.jpg',
  'assets/assets/film.a012.mp4','pwa-512.png','pwa-192.png','favicon.ico','atlas.png','offline-photo.svg'];
const pages=['index.html','move/index.html','support/zh/index.html','offline-worker.js'];

test('open hosting sends only public asset paths directly and applies matching security headers',()=>{
  const open=deploymentConfig('staging',env,source,true);
  const rules=open.assets.run_worker_first;
  assert.equal(open.env.staging.vars.ATLAS_MAINTENANCE,'0');
  assert.equal(open.assets.html_handling,'auto-trailing-slash');
  assert.ok(Array.isArray(rules)&&rules.length<=100);
  assert.equal(rules[0],'/*');
  const matches=(rule,path)=>rule.endsWith('*')?path.startsWith(rule.slice(0,-1)):path===rule;
  const bypass=path=>rules.some(rule=>rule.startsWith('!')&&matches(rule.slice(1),path));
  for(const path of publicFiles)assert.equal(bypass(base+'/'+path),true,path);
  for(const path of ['/','/api/sync','/media/object','/public/media','/manage','/manage/login','/inbox/one',
    base+'/',base+'/move/',base+'/Assets/file.jpg',base+'/assets-extra/page',...pages.map(p=>base+'/'+p)])
    assert.equal(bypass(path),false,path);

  mkdirSync('dist/s1',{recursive:true});
  const dir=mkdtempSync('dist/s1/assets-'),input=join(dir,'input'),output=join(dir,'output');
  for(const path of [...publicFiles,...pages]){
    const file=join(input,path);
    mkdirSync(dirname(file),{recursive:true});
    writeFileSync(file,'example');
  }
  assert.deepEqual(prepareAssets(input,output,base),{count:publicFiles.length+pages.length,largest:7});
  const headers=readFileSync(join(output,'_headers'),'utf8').trim().split('\n\n');
  assert.deepEqual(headers.map(block=>'!'+block.split('\n')[0]),rules.slice(1));
  for(const block of headers){
    assert.match(block,/X-Content-Type-Options: nosniff/);
    assert.match(block,/Referrer-Policy: no-referrer/);
    assert.match(block,/X-Frame-Options: DENY/);
    assert.match(block,/X-Robots-Tag: noindex, nofollow, noarchive/);
  }
  for(const name of [...publicFiles,...pages])assert.equal(readFileSync(join(output,'travel',name),'utf8'),'example');
});

test('default maintenance intercepts every asset and path even after an open build',async()=>{
  deploymentConfig('staging',env,source,true);
  const config=deploymentConfig('staging',env,source);
  assert.equal(config.assets.run_worker_first,true);
  const {default:app}=await import('data:text/javascript;base64,'+Buffer.from(await workerBytes('staging')).toString('base64'));
  const bindings={...config.env.staging.vars,ASSETS:{fetch:()=>assert.fail('asset escaped maintenance')}};
  assert.equal(bindings.ATLAS_MAINTENANCE,'1');
  for(const file of [...publicFiles,...pages]){
    const res=await app.fetch(new Request('https://web.atlas.example.org'+base+'/'+file),bindings);
    assert.equal(res.status,503);
    assert.equal(res.headers.get('Cache-Control'),'private, no-store');
  }
});

test('release checks enforce the Paid asset limits, reserved routes and public file types',()=>{
  const file={path:'assets/film.mp4',size:25*1024*1024};
  assert.equal(checkAssets(Array(100000).fill(file)).count,100000);
  assert.throws(()=>checkAssets([...Array(100001).fill(file)]),/100000/);
  assert.throws(()=>checkAssets([{...file,size:file.size+1}]),/25 MiB/);
  for(const path of ['assets/help/index.html','_expo/static/js/web/private.html','_expo/static/js/web/plain.js'])
    assert.throws(()=>checkAssets([{path,size:10}]),/Unexpected file/);
  for(const base of ['/api','/manage','/media','/public'])
    assert.throws(()=>deploymentConfig('staging',env,{...source,staging:{...source.staging,web:'https://web.atlas.example.org'+base}},true),/service paths/);
  assert.throws(()=>deploymentConfig('staging',env,{...source,staging:{...source.staging,
    allowedOrigins:Array.from({length:250},(_,i)=>'https://site'+i+'.example.org')}}),/variable count and size/);
});
