import './watch-plans.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync,readdirSync,readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {referenceRates,parseReference,referenceURL} from '../server/rates.mjs';
import {includedRates} from '../src/rates.ts';
import {daylight,weather} from '../server/weather.mjs';
import {manageGuide,manageFeedback,gateway,checkLoginRate} from '../server/cloud.mjs';
import {defaultPreferences,buildTrip} from '../src/planner.ts';
import {regionFragment} from '../src/regionStore.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {tripCode} from '../src/transfer.ts';

const sourceDir=new URL('../sites/china-atlas-cloud/drizzle/',import.meta.url);
const migrations=existsSync(sourceDir)?sourceDir:new URL('../../drizzle/',import.meta.url);
const journal=JSON.parse(readFileSync(new URL('meta/_journal.json',migrations),'utf8')).entries;
const scripts=journal.map(entry=>readFileSync(new URL(entry.tag+'.sql',migrations),'utf8'));

test('the deployment journal covers every SQL migration in order and upgrades existing cloud data',t=>{
 assert.deepEqual(journal.map(v=>v.tag+'.sql'),readdirSync(migrations).filter(v=>v.endsWith('.sql')).sort());
 journal.forEach((v,i)=>{
   assert.equal(v.idx,i);
   if(i)assert.ok(v.when>journal[i-1].when);
 });
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 for(const sql of scripts.slice(0,6))db.exec(sql);
 db.exec("INSERT INTO atlas_weather(city,lease) VALUES('beijing',123)");
 for(const sql of scripts.slice(6))db.exec(sql);
 assert.equal(db.prepare("SELECT lease FROM atlas_weather WHERE city='beijing'").get().lease,123);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM atlas_rates').get().n,0);
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM atlas_forecast_limit').get().n,0);
});

function fixture(t){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 for(const sql of scripts)db.exec(sql);
 const env={DB:{
   prepare(sql){
     const query=db.prepare(sql);
     return {bind:(...params)=>({run:()=>({meta:query.run(...params)}),first:()=>query.get(...params),all:()=>({results:query.all(...params)})})};
   },
   batch(actions){
     db.exec('BEGIN');
     try{const result=actions.map(q=>q.run());db.exec('COMMIT');return result}
     catch(e){db.exec('ROLLBACK');throw e}
   }
 }};
 const send=async(payload,path='/api/sync',provider,origin='https://liuzhanrui30-boop.github.io')=>{
   const req=new Request('https://atlas.example'+path,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(payload)});
   return gateway(req,env,async r=>new Uint8Array(await r.arrayBuffer()),provider);
 };
 async function call(action,token,fields={},status=200){
   const r=await send({...fields,action,token});
   assert.equal(r.status,status,action);
   return r.json();
 }
 return {env,send,call,db};
}
function sampleReference(date){
 const rows=Object.entries(includedRates.units).filter(([k])=>k!=='EUR').map(([k,n])=>"<Cube currency='"+k+"' rate='"+n+"'/>");
 return "<gesmes:Envelope><Cube><Cube time='"+date+"'>"+rows.join('\n')+'</Cube></Cube></gesmes:Envelope>';
}
test('ECB feed rejects stale, malformed, future or partial tables and uses one shared cache',async t=>{
 const {env}=fixture(t),now=Date.parse('2030-06-11T04:00:00Z'),date='2030-06-10';
 const sample=sampleReference(date);
 assert.deepEqual(parseReference(sample,now),{...includedRates,date});
 for(const wrong of [sampleReference('2030-02-31'),sampleReference('2030-06-12'),sampleReference('2000-00-00'),
  sample.replace(/currency='CNY'/,"currency='BAD'"),sample.replace(/currency='USD'/,"currency='CNY'"),
  sample.replace(/currency='CNY' rate='[^']+'/,"currency='CNY' rate='0'"),'<bad>',sample.slice(0,-10),'<!DOCTYPE html>'+sample]){
  assert.equal(parseReference(wrong,now),undefined);
 }
 let count=0;
 const valid=async url=>{count++;assert.equal(url,referenceURL);return new Response(sample)};
 const values=await Promise.all(Array.from({length:6},()=>referenceRates(env.DB,valid,now)));
 assert.ok(values.some(v=>v?.date===date));assert.equal(count,1);
 const normal=await referenceRates(env.DB,valid,now+3600000);
 assert.equal(count,1);assert.equal(normal.stale,false);
 const bad=async()=>{count++;return new Response(sampleReference('2030-04-05'))};
 const future=now+5*3600000;
 const old=await referenceRates(env.DB,bad,future);
 assert.deepEqual(old,{...normal,stale:true});assert.equal(count,2);
 assert.equal((await referenceRates(env.DB,bad,future+60000)).date,date);assert.equal(count,2);
 assert.equal(await referenceRates(env.DB,bad,future+15*86400000),null);
});
test('public rates reject an amount, currency, other site or POST body',async t=>{
 const {env,send}=fixture(t);
 let calls=0;
 const fetchTable=async url=>{calls++;assert.equal(url,referenceURL);return new Response(sampleReference(new Date().toISOString().slice(0,10)))};
 const get=(path='',origin='https://liuzhanrui30-boop.github.io')=>gateway(new Request('https://atlas.example/api/rates'+path,{headers:{origin}}),env,()=>assert.fail(),fetchTable);
 assert.equal((await get('?amount=50')).status,400);
 assert.equal((await get('','https://elsewhere.example')).status,403);
 assert.equal((await send({},'/api/rates',fetchTable)).status,405);
 assert.equal(calls,0);
 const response=await get();
 assert.equal(response.status,200);assert.equal(calls,1);
 assert.deepEqual((await response.json()).units,includedRates.units);
 assert.match(response.headers.get('Cache-Control'),/public/);
 assert.equal(await (await get()).status,200);assert.equal(calls,1);
});

test('regional routes use the same team permissions and version rules without uploading personal fields',async t=>{
 const {call}=fixture(t);
 const owner=await call('create'),friend=await call('create');
 const plan=defaultRegionPlan('yn','2031-12-30');
 const code=regionFragment({...plan,extra:[2],people:4});
 const revision=await call('push',owner.token,{...owner,code});
 assert.equal(revision.code,code);
 for(const invalid of [code+'?extra=1',code.replace('yn','zz'),code+'#trip=',code.replace('.210.','.222.'),'https://example.org/'+code]){
   await call('push',owner.token,{...revision,code:invalid},400);
 }
 const joined=await call('join',friend.token,await call('invite',owner.token));
 assert.equal(joined.code,code);
 const update=regionFragment({...plan,people:6});
 const changed=await call('push',friend.token,{...joined,code:update});
 assert.equal(changed.revision,2);
 assert.equal((await call('read',owner.token)).code,update);
 await call('push',owner.token,revision,409);
 const classic=tripCode(buildTrip(defaultPreferences()));
 const next=await call('push',owner.token,{...changed,code:classic});
 assert.equal(next.code,classic);
 await call('revoke',owner.token);
 await call('push',friend.token,{...next,code},409);
});
test('cloud permissions, simultaneous accept and edit, revoke and deletion',async t=>{
 const {call,db}=fixture(t);
 const a=await call('create'),b=await call('create'),c=await call('create');
 const code=tripCode(buildTrip(defaultPreferences()));
 const v=await call('push',a.token,{...a,code});
 assert.equal(v.revision,1);
 const inv=await call('invite',a.token);
 const results=await Promise.allSettled([b,c].map(m=>call('join',m.token,inv)));
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const [friend,other]=results[0].status==='fulfilled'?[b,c]:[c,b];
 assert.equal((await call('read',friend.token)).code,code);
 await call('join',other.token,inv,400);
 await call('invite',friend.token,{},403);
 await call('push',other.token,v,409);
 await call('push',friend.token,v);
 await call('push',a.token,v,409);
 await call('revoke',a.token);
 assert.equal((await call('read',friend.token)).code,null);
 await call('push',friend.token,v,409);
 const expired=await call('invite',a.token);
 db.exec('UPDATE atlas_travelers SET expires=0');
 await call('join',other.token,expired,400);
 await call('join',friend.token,await call('invite',a.token));
 await call('delete',a.token);
 assert.equal((await call('read',friend.token)).owner,true);
 await call('read',a.token,{},401);
});
test('cloud DeepSeek requires account, enforces provider cap and never forwards account keys',async t=>{
 const {env,send,call,db}=fixture(t);
 const {token,room}=await call('create');
 const path='/api/plan',ask={token,language:'en',messages:[{role:'user',content:'Hello'}]};
 assert.equal((await send(ask,path)).status,503);
 env.DEEPSEEK_API_KEY='mock';
 env.ATLAS_DAILY_REQUEST_LIMIT=1;
 assert.equal((await send({...ask,token:''},path)).status,401);
 assert.equal((await send(ask,path,null,'https://other.example')).status,403);
 assert.equal((await send(ask,path,()=>assert.fail('key-only account reached provider'))).status,403);
 db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),room,'google');
 let calls=0;
 const provider=async (url,options)=>{
   calls++;
   assert.ok(!options.body.includes(token));
   return Response.json({choices:[{finish_reason:'stop',message:{content:'Hello'}}]});
 };
 assert.equal((await send(ask,path,provider)).status,200);
 assert.equal((await send(ask,path,provider)).status,429);
 assert.equal(calls,1);
});

test('reports reach the private inbox with just the selected answer or published media ID and reason',async t=>{
 const {send,env}=fixture(t);
 const post=data=>send(data,'/api/support');
 const answer='答'.repeat(4800),media=crypto.randomUUID();
 for(const invalid of [{answer},{answer,reason:'unknown'},{answer:' ',reason:'other'},
   {answer:answer+'a',reason:'other'},{answer,reason:'unsafe',messages:[]},
   {answer:'e'.repeat(64),reason:'privacy'},{media:'invalid',reason:'unsafe'},{media,answer,reason:'other'}])
   assert.equal((await post(invalid)).status,400);
 const result=await post({answer,reason:'inaccurate'});
 assert.equal(result.status,200);
 const {receipt}=await result.json();
 assert.equal((await post({media,reason:'unsafe'})).status,200);
 const {rows}=await manageFeedback(env.DB,{action:'list',pending:true});
 assert.deepEqual(Object.fromEntries(rows.map(row=>[row.category,row.message])),
   {answer:'inaccurate\n'+answer,media:'unsafe\n'+media});
 assert.equal((await post({action:'delete',receipt})).status,200);
 assert.equal((await manageFeedback(env.DB,{action:'list'})).rows.length,1);
});

test('support tickets are private capabilities with opt-in, owner replies, deletion and expiry',async t=>{
 const {send,db,env}=fixture(t);
 const post=(args)=>send(args,'/api/support');
 const fields={action:'create',category:'correction',message:'Check the entrance name'};
 assert.equal((await post(fields)).status,400);
 fields.consent=true;
 assert.equal((await post({...fields,message:'e'.repeat(64)})).status,400);
 const {receipt}=await (await post(fields)).json();
 assert.match(receipt,/^[a-f\d]{64}$/);
 assert.notEqual(db.prepare('SELECT receipt_hash FROM atlas_feedback').get().receipt_hash,receipt);
 const {rows,counts}=await manageFeedback(env.DB,{action:'list',pending:true});
 assert.equal(rows.length,1);assert.equal(counts[0].pending,1);
 assert(!JSON.stringify(rows).includes(receipt));
 const id=rows[0].id;
 assert.equal((await post({action:'read',receipt:'a'.repeat(64)})).status,404);
 assert.equal((await post({action:'reply',id,receipt,reply:'x'})).status,400);
 assert.deepEqual(await manageFeedback(env.DB,{action:'reply',id,reply:'Thank you'}),{answered:true});
 const thread=await (await post({action:'read',receipt})).json();
 assert.equal(thread.reply,'Thank you');
 assert.deepEqual(Object.keys(thread).sort(),['answered','category','created','expires','message','reply']);
 assert.equal((await manageFeedback(env.DB,{action:'list',pending:true})).rows.length,0);
 assert.equal((await post({action:'delete',receipt})).status,200);
 assert.equal((await post({action:'read',receipt})).status,404);
 const second=await (await post(fields)).json();
 db.exec('UPDATE atlas_feedback SET created=1');
 assert.equal((await post({action:'read',receipt:second.receipt})).status,404);
 assert.equal(db.prepare('SELECT count(*) AS n FROM atlas_feedback').get().n,0);
 for(let i=0;i<4;i++)assert.equal((await post(fields)).status,200);
 assert.equal((await post(fields)).status,429);
 const req=new Request('https://test.example/manage');
 for(let i=0;i<10;i++)assert(await checkLoginRate(env.DB,req));
 assert(!await checkLoginRate(env.DB,req));
});
test('weather respects city allowlist, daytime aggregation, shared lease, expiry and conditional refresh',async t=>{
 const {env}=fixture(t);
 const now=Date.parse('2026-12-18T00:00Z');
 const series=Array.from({length:15},(_,i)=>({time:new Date(now+i*3600000).toISOString(),data:{
   instant:{details:{air_temperature:i-1}},next_1_hours:{details:{precipitation_amount:1}},
   next_6_hours:{details:{precipitation_amount:1.2}}
 }}));
 const source={properties:{timeseries:series}};
 assert.deepEqual(daylight(source),[{date:'2026-12-18',from:8,to:20,mm:2.4,low:-1,high:10}]);
 const expires=new Date(now+7200000).toUTCString(),modified=new Date(now-300000).toUTCString();
 let calls=0;
 const fetcher=async(url,opts)=>{
   calls++;assert.equal(opts.redirect,'manual');assert.match(url,/^https:\/\/api\.met\.no.*lat=39.9&lon=116.4$/);
   assert.match(opts.headers['User-Agent'],/china-atlas\/support/);
   if(calls===2){assert.equal(opts.headers['If-Modified-Since'],modified);return new Response(null,{status:304})}
   return Response.json(source,{headers:{Expires:expires,'Last-Modified':modified}});
 };
 const get=(offset=0)=>weather(env.DB,'beijing',fetcher,now+offset);
 assert.equal(await weather(env.DB,'constructor',fetcher,now),undefined);
 const simultaneous=await Promise.all([get(),get()]);
 assert.equal(calls,1);assert.ok(simultaneous.some(r=>r?.days[0].mm===2.4));
 assert.equal((await get(7199999)).stale,false);assert.equal(calls,1);
 assert.equal((await get(7200001)).days[0].mm,2.4);assert.equal(calls,2);
 const upstream=()=>{throw Error('unavailable')};
 assert.equal((await weather(env.DB,'beijing',upstream,now+11000000)).stale,true);
 assert.equal(await weather(env.DB,'beijing',upstream,now+33000000),null);
});
test('public weather accepts one place code and bounds concurrent upstream refreshes',async t=>{
 const {env}=fixture(t);
 const now=Date.parse('2026-12-18T00:00Z');
 const timeseries=[0,1,2,4,12,24].map(i=>({time:new Date(now+i*3600000).toISOString(),data:{
   instant:{details:{air_temperature:i}},next_1_hours:{details:{precipitation_amount:1}}
 }}));
 const source={properties:{timeseries}};
 assert.deepEqual(daylight(source,true).map(({date,from,to,high,mm,periods})=>[date,from,to,high,mm,periods.length]),
   [['2026-12-18',8,11,2,3,3],['2026-12-19',8,9,24,1,1]]);
 let calls=0;
 const get=async()=>{calls++;return Response.json(source)};
 const check=qs=>gateway(new Request('https://atlas.example/api/weather?'+qs,
   {headers:{origin:'https://liuzhanrui30-boop.github.io'}}),env,()=>{},get);
 for(const qs of ['city=bad','city=stop-yn1&lat=30','city=stop-yn1&city=beijing','lon=130','city=35,120']){
   assert.equal((await check(qs)).status,400);
 }
 assert.equal(calls,0);
 const ids=['yn','sh','bj'].flatMap(id=>[0,1,2,3].map(i=>'stop-'+id+i));
 const all=await Promise.all(ids.map(id=>weather(env.DB,id,get,now)));
 assert.equal(calls,8);assert.equal(all.filter(Boolean).length,8);
 const retry=await Promise.all(ids.map(id=>weather(env.DB,id,get,now+1700)));
 assert.equal(calls,12);assert.equal(retry.filter(Boolean).length,12);
});
test('translation is a separate opt-in text-only call, language and cost limits are enforced',async t=>{
 const {send,env}=fixture(t);
 env.DEEPSEEK_API_KEY='fake';
 env.ATLAS_DAILY_TRANSLATIONS=1;
 const path='/api/language',data={language:'it',text:'Per favore, un tè.',reverse:false};
 let sent;
 const provider=async(url,o)=>{
   assert.equal(o.redirect,'manual');sent=JSON.parse(o.body);return Response.json({choices:[{finish_reason:'stop',message:{content:'请给我一杯茶。'}}]});
 };
 for(const patch of [{token:'a'.repeat(64)},{reverse:'yes'},{language:'zz'},{text:'a'.repeat(64)},{text:'A12345678'},{text:'1234 1234 1234 1234'}]){
   assert.equal((await send({...data,...patch},path,provider)).status,400);
 }
 const result=await send(data,path,provider);
 assert.deepEqual(await result.json(),{translation:'请给我一杯茶。'});
 assert.equal(sent.messages.length,2);
 assert.equal(sent.messages[1].content,data.text);
 assert.match(sent.messages[0].content,/Italiano/);
 assert(!JSON.stringify(sent).includes(env.DEEPSEEK_API_KEY));
 assert.equal((await send(data,path,provider)).status,429);
});
test('guide desk checks fields, version, review flag and rollback without modifying bundled content',async t=>{
 const {env}=fixture(t),db=env.DB;
 const {guide,inventory}=await manageGuide(db,{action:'list'});
 const initial={action:'publish',version:guide.version,id:'palace',patch:{hours:'Morning',closure:4}};
 assert.equal(inventory.length,264);
 assert.equal(await manageGuide(db,initial),undefined);
 const valid={...initial,checked:true};
 for(const patch of [{closure:-1},{url:'https://bad.example'},{note:'<script>'},{hours:'1234 1234 1234 1234'},{price:''}])
   assert.equal(await manageGuide(db,{...valid,patch}),undefined);
 assert.equal(await manageGuide(db,{...valid,id:'nothing'}),undefined);
 const saved=await manageGuide(db,valid);
 assert.ok(saved.version>guide.version);
 assert.equal((await manageGuide(db,valid)).conflict,true);
 async function read(){
  const r=await gateway(new Request('https://example.org/api/guide'),env);
  assert.equal(r.status,200);return r.json();
 }
 assert.equal((await read()).places.palace.hours,'Morning');
 const back=await manageGuide(db,{action:'remove',id:'palace',version:saved.version});
 assert.ok(back.version>saved.version);
 assert.deepEqual((await read()).places,{});
});

test('public planner status exposes readiness, configured methods and signed-out allowances only',async t=>{
 const req=new Request('https://atlas.example/api/plan/status');
 const {env}=fixture(t);
 for(const enabled of [true,false]){
   const settings={DEEPSEEK_API_KEY:enabled?'mock':'',ATLAS_DAILY_REQUEST_LIMIT:57};
   const expected={enabled,accountRequired:true,signIn:{google:false,apple:false,email:false},
     signedIn:false,identityVerified:false,freeQuestionsLeft:0,member:false,memberUntil:null};
   assert.deepEqual(await (await gateway(req,{...env,...settings})).json(),expected);
   // Without the database binding the guard cannot authorize new credentials.
   assert.deepEqual(await (await gateway(req,settings)).json(),{...expected,signInPaused:true});
 }
});

test('photo translation accepts only bounded local previews and never includes the account, filename or URL',async t=>{
  const {env,send}=fixture(t);
  const path='/api/sign';
  env.ATLAS_DEVICE_PHOTO_DAILY=2; // Two successes fit, the intervening failed read is refunded.
  const jpeg=readFileSync(new URL('../assets/sights/army.jpg',import.meta.url)).toString('base64');
  const data={jpeg,language:'es'};
  const items=[{original:'出口',translated:'Salida'}];
  let count=0;
  const provider=async(url,options)=>{
    count++;
    const body=JSON.parse(options.body);
    assert.equal(options.redirect,'manual');
    assert.equal(body.model,'deepseek-flash');
    assert.match(body.messages[0].content,/Español/);
    assert.equal(body.messages.length,2);
    assert.equal(body.messages[1].content[1].image_url.url,'data:image/jpeg;base64,'+jpeg);
    assert.ok(!options.body.includes('army.jpg'));
    return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({items})}}]});
  };
  assert.equal((await send(data,path,provider)).status,503);
  env.DEEPSEEK_API_KEY='fake';
  for(const patch of [{url:'https://example.org'},{filename:'name.jpg'},{token:'anything'},{language:'unknown'},
    {jpeg:'https://example.org/1.jpg'},{jpeg:'A'.repeat(600004)},{jpeg:jpeg.slice(0,600)}]){
    assert.equal((await send({...data,...patch},path,provider)).status,400);
  }
  assert.equal(count,0);
  const r=await send(data,path,provider);
  assert.match(r.headers.get('cache-control'),/no-store/);
  assert.deepEqual(await r.json(),{items});
  const incomplete=async()=>Response.json({choices:[{finish_reason:'length',message:{content:'{}'}}]});
  assert.equal((await send(data,path,incomplete)).status,502);
  assert.equal((await send(data,path,provider)).status,200);
  assert.equal((await send(data,path,provider)).status,429);
  assert.equal(count,2);
});
