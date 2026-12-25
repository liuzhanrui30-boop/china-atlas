import './watch-plans.mjs';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {Readable} from 'node:stream';
import {EventEmitter} from 'node:events';
import {compileFunction} from 'node:vm';
import * as gatewayAPI from '../server/api.mjs';
import {gateway,overview} from '../server/api.mjs';
import {localOverview,localRequest} from '../server/sync.mjs';
import {preparePreview} from '../server/preview.mjs';

export const migrations=new URL('../sites/china-atlas-cloud/drizzle/',import.meta.url);
const scripts=readdirSync(migrations).filter(file=>file.endsWith('.sql')).sort();
// The worker build provides AtlasGateway as a bundle global. Bind it in
// memory so requests also exercise the worker's real routing and body limits.
const workerSource=readFileSync(new URL('../sites/china-atlas-cloud/worker.mjs',import.meta.url),'utf8');
const worker=compileFunction(workerSource.replace(/^export default \{/m,'return {'),['AtlasGateway','fetch','FILES']);
export function migrate(db,files=scripts) {
  for(const file of files)db.exec(readFileSync(new URL(file,migrations),'utf8'));
}

// Use the actual Node request reader, headers and close signal without a socket.
export async function nodeRequest(handler,db,env,provider,path,data,{headers,ip,signal}={}) {
  const req=Readable.from(data===undefined?[]:[Buffer.from(JSON.stringify(data))]);
  Object.assign(req,{headers:{host:'atlas.example','content-type':'application/json',...headers},
    method:data===undefined?'GET':'POST',url:path,socket:{remoteAddress:ip}});
  const res=new EventEmitter(),out=new Headers();
  res.setHeader=(name,value)=>out.set(name,value);
  const close=()=>{res.destroyed=true;res.emit('close')};
  if(signal?.aborted)close();
  signal?.addEventListener('abort',close,{once:true});
  try{
    return await handler(req,res,db,(_,status,body)=>Response.json(body,{status,headers:out}),env,provider);
  }finally{signal?.removeEventListener('abort',close)}
}

export function workerDB(db) {
  // D1 counts trigger and foreign-key writes in each statement's total_changes()
  // delta, including within a batch. node:sqlite's run().changes omits them.
  const total=db.prepare('SELECT total_changes() AS n');
  function execute(query,params){
    const before=total.get().n;
    const results=query.columns().length?query.all(...params):undefined;
    const meta=results?{}:query.run(...params);
    return {results,meta:{...meta,changes:total.get().n-before}};
  }
  return {
    prepare(sql){
      const query=db.prepare(sql);
      const bind=(...params)=>({
        run:async()=>execute(query,params),first:async()=>query.get(...params),
        all:async()=>({results:query.all(...params),...(sql==='SELECT 1 AS archive_probe'?{
          meta:{size_after:db.prepare('PRAGMA page_count').get().page_count*db.prepare('PRAGMA page_size').get().page_size}
        }:{})}),execute:()=>execute(query,params)
      });
      return {...bind(),bind};
    },
    async batch(actions){
      db.exec('BEGIN');
      try{const result=actions.map(q=>q.execute());db.exec('COMMIT');return result}
      catch(error){db.exec('ROLLBACK');throw error}
    }
  };
}

export function service(t,kind,settings={},setup) {
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  if(kind==='worker')migrate(db);
  setup?.(db);
  return attachedService(db,kind,settings);
}

export function attachedService(db,kind,settings={}){
  const env={...settings};
  if(kind==='worker'){
    env.DB=workerDB(db);
    if(process.env.ATLAS_TEST_WORKER==='cloudflare')env.ASSETS={fetch:()=>new Response('Static asset')};
  }
  const unexpected=()=>{throw Error('Unexpected external request')};
  async function send(path,data,{ip='192.0.2.1',provider=unexpected,headers={},signal}={}){
    if(kind==='local')return nodeRequest(localRequest,db,env,provider,path,data,{ip,headers,signal});
    const request=new Request('https://atlas.example'+path,{method:data===undefined?'GET':'POST',
      headers:{'content-type':'application/json','cf-connecting-ip':ip,...headers},body:JSON.stringify(data),signal});
    const app=worker({...gatewayAPI,overview:env=>overview(env,false,provider),gateway:(req,bindings,read)=>gateway(req,bindings,read,provider)},unexpected,env.ASSETS?undefined:new Map());
    return app.fetch(request,env);
  }
  const sync=(action,fields={},opts)=>send('/api/sync',{action,...fields},opts);
  const status=token=>send('/api/plan/status',undefined,{headers:token?{authorization:'Bearer '+token}:{}});
  const admin=async(provider=unexpected)=>{
    if(kind==='local'){
      preparePreview(db);
      return localOverview(db,env,provider);
    }
    const cookie=(await gatewayAPI.adminCookie(env.ATLAS_ADMIN_KEY,'https://atlas.example')).split(';')[0];
    const response=await send('/manage/overview',undefined,{provider,headers:{cookie}});
    if(!response.ok)throw Error('Overview unavailable');
    return response.json();
  };
  return {db,env,send,sync,status,admin};
}
