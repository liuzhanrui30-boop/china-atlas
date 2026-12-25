// Separate, authenticated, synthetic-only staging entry. This module is never
// imported by either release build. It accepts a workload index, not SQL,
// account data, a provider URL, a real credential or an arbitrary API path.
import {visit,fixturePolicy,simulatedAI} from './load-model.mjs';
import {overview,gateway} from '../server/api.mjs';
import {timingSafeEqual} from 'node:crypto';

function instrument(binding,meter){
  const raw=new WeakMap();
  function take(result){
    const {rows_read,rows_written}=result.meta??{};
    if(!Number.isSafeInteger(rows_read)||!Number.isSafeInteger(rows_written))throw Error('D1 metrics unavailable.');
    meter.reads+=rows_read;meter.writes+=rows_written;meter.statements++;
    return result;
  }
  function wrap(statement){
    const view={
      bind:(...args)=>wrap(statement.bind(...args)),
      run:async()=>take(await statement.run()),
      all:async()=>take(await statement.all()),
      first:async()=>take(await statement.all()).results[0]??null
    };
    raw.set(view,statement);
    return view;
  }
  return {prepare:sql=>wrap(binding.prepare(sql)),
    batch:async statements=>(await binding.batch(statements.map(s=>raw.get(s)))).map(take)};
}

const response=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export function stagingHandler(origin,identity,worker){
  return {async fetch(request,bindings,ctx){
    const url=new URL(request.url),token=bindings.ATLAS_LOAD_TOKEN;
    const auth=request.headers.get('authorization')??'';
    const allowed=typeof token==='string'&&/^[a-f0-9]{64}$/.test(token)&&/^Bearer [a-f0-9]{64}$/.test(auth)&&
      timingSafeEqual(new TextEncoder().encode(auth.slice(7)),new TextEncoder().encode(token));
    if(!allowed||url.origin!==origin||request.method!=='POST'||url.search||url.pathname!=='/__s6'||
      bindings.ATLAS_TEST_ONLY!=='synthetic-s6'||!bindings.TEST_DB)return response({},404);
    const meter={reads:0,writes:0,statements:0};
    try{
      const {index}=await request.json();
      const DB=instrument(bindings.TEST_DB,meter);
      // Never share synthetic weather or rates with the staging app's cache.
      const cache=globalThis.caches?.default;
      const scoped=key=>origin+'/__s6-cache'+key.slice(origin.length);
      const referenceCache=cache&&{match:key=>cache.match(scoped(key)),put:(key,value)=>cache.put(scoped(key),value)};
      const env={...fixturePolicy,DB,ATLAS_IDENTITY_SECRET:identity,ASSETS:{},referenceCache};
      if(index==='check'||index==='overview'){
        const flag=await DB.prepare('SELECT ready FROM s6_fixture WHERE id=1').first();
        if(flag?.ready!=='synthetic-s6')return response({},403);
        const admin=await overview(env,false,simulatedAI);
        return response({fixture:flag.ready,...meter,admin});
      }
      if(!Number.isInteger(index)||index<0||index>=32000)return response({},400);
      // Only the isolated seed has this table. No unverified D1 binding is
      // allowed to service test traffic, even after an isolate cold start.
      const flag=await bindings.TEST_DB.prepare('SELECT ready FROM s6_fixture WHERE id=1').first();
      if(flag?.ready!=='synthetic-s6')return response({},403);
      const {path,data,headers,name}=visit(index);
      const input=new Request(origin+path,{method:data?'POST':'GET',headers:{...headers,
        'Content-Type':'application/json','CF-Connecting-IP':'192.0.2.'+(index%240+1)},body:JSON.stringify(data)});
      const reply=await worker.fetch(input,env,ctx);
      const result=await reply.json();
      // Do not forward even a synthetic session token beyond the fixture.
      const body=name==='sign-in'?{token:!!result.token}:name==='sync'?{room:result.room}:
        name==='backup'?{version:result.version,unchanged:result.unchanged,rows:result.rows?.map(()=>null)}:
        name==='save'?{version:result.version}:name==='open'?{enabled:result.enabled}:{};
      return response({status:reply.status,body,...meter});
    }catch{return response({},503)}
  }};
}
export const stagedGateway=(request,env,body)=>gateway(request,env,body,simulatedAI);
