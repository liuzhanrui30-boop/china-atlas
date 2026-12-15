import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {DatabaseSync} from 'node:sqlite';
import {gateway} from '../server/cloud.mjs';
import {defaultPreferences,buildTrip} from '../src/planner.ts';
import {tripCode} from '../src/transfer.ts';

function fixture(t){
 const db=new DatabaseSync(':memory:');
 t.after(()=>db.close());
 db.exec(readFileSync(new URL('../sites/china-atlas-cloud/drizzle/0001_trips.sql',import.meta.url),'utf8'));
 const env={DB:{
   prepare(sql){
     const query=db.prepare(sql);
     return {bind:(...params)=>({run:()=>({meta:query.run(...params)}),first:()=>query.get(...params)})};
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
 const {env,send,call}=fixture(t);
 const {token}=await call('create');
 const path='/api/plan',ask={token,language:'en',messages:[{role:'user',content:'Hello'}]};
 assert.equal((await send(ask,path)).status,503);
 env.DEEPSEEK_API_KEY='mock';
 env.ATLAS_DAILY_REQUEST_LIMIT=1;
 assert.equal((await send({...ask,token:''},path)).status,401);
 assert.equal((await send(ask,path,null,'https://other.example')).status,403);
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
