import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {randomUUID} from 'node:crypto';
import * as AtlasGateway from '../server/api.mjs';
import {compileFunction} from 'node:vm';
const dir='sites/china-atlas-cloud/';
const source='const MEDIA_TAGS='+readFileSync('server/mediaTags.json','utf8')+';\n'+readFileSync(dir+'worker.mjs','utf8');
const worker=compileFunction(source.replace(/^export default \{/m,'return {'),['AtlasGateway'])(AtlasGateway);
test('admin upload, opt-in visibility, video ranges, withdrawal and removal',async t=>{
 const sql=new DatabaseSync(':memory:');
 t.after(()=>sql.close());
 for(const name of ['0000_atlas','0001_trips','0002_gallery'])sql.exec(readFileSync(dir+'drizzle/'+name+'.sql','utf8'));
 const files=new Map();
 const env={ATLAS_ADMIN_KEY:randomUUID(),DB:{prepare(query){
  const s=sql.prepare(query);
  const bind=(...args)=>({first:()=>s.get(...args),run:()=>({meta:s.run(...args)}),all:()=>({results:s.all(...args)})});
  return {...bind(),bind};
 }},BUCKET:{
  put:(id,data)=>files.set(id,data),
  get:(id,opts)=>({body:opts?.range?files.get(id).slice(0,5):files.get(id),size:files.get(id).length,range:opts?.range?{offset:0,length:5}:null}),
  delete:id=>files.delete(id)
 }};
 const origin='https://test.example';
 const send=(path,headers={},method='GET',body)=>worker.fetch(new Request(origin+path,{method,headers,body}),env);
 const login=await send('/manage/login',{origin},'POST',new URLSearchParams({key:env.ATLAS_ADMIN_KEY}));
 assert.equal(login.status,303);
 const auth={origin,Cookie:login.headers.get('set-cookie').split(';')[0],'X-Atlas-Admin':'1'};
 assert.equal((await send('/manage/places',{Cookie:'atlas_admin='+env.ATLAS_ADMIN_KEY})).status,404);
 assert.equal((await send('/manage/places')).status,404);
 assert.ok((await (await send('/manage/places',auth)).json()).ah0);
 for(const file of ['ah0.jpg','sh0.mp4']){
   const upload='/api/media?title=View&city=Town&author=Atlas&permission=yes';
   const bytes=readFileSync('assets/regions/'+file);
   assert.equal((await send(upload,{},'POST',bytes)).status,404);
   const created=await send(upload,auth,'POST',bytes);
   assert.equal(created.status,201);
   const {id}=await created.json();
   const path='/public/media/'+id;
   assert.equal((await send(path)).status,404);
   assert.deepEqual(await (await send('/public/media')).json(),[]);
   const action='/visibility/'+id+'?tag=';
   assert.equal((await send(action+'ah0',{},'POST')).status,404);
   assert.equal((await send(action+'nonsense',auth,'POST')).status,400);
   assert.equal((await send(action+'ah0',auth,'POST')).status,200);
   assert.equal((await (await send('/public/media?tag=ah0')).json())[0].id,id);
   assert.equal((await send(path)).status,200);
   const range=await send(path,{Range:'bytes=0-4'});
   assert.equal(range.status,206);
   assert.equal((await range.arrayBuffer()).byteLength,5);
   assert.equal((await send(action+'private',auth,'POST')).status,200);
   assert.equal((await send(path)).status,404);
   assert.equal((await send('/unpublish/'+id,auth,'POST')).status,200);
   assert.equal(files.size,0);
 }
});
