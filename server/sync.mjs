import {archiveFolder} from '../deploy/archive-folder.mjs';
import {require as load} from 'tsx/cjs/api';
import {stat,access} from 'node:fs/promises';
import {localDatabase} from './local-db.mjs';
const {gateway,sync,overview,manageFeedback}=load('./api.mjs',import.meta.url);

export async function localOverview(db,env=process.env,provider=fetch) {
  const ARCHIVES=env.ARCHIVES??(env.ATLAS_ARCHIVE_DIR?await archiveFolder(env.ATLAS_ARCHIVE_DIR).catch(()=>({})):undefined);
  return overview(Object.assign(Object.create(env),{DB:localDatabase(db),ARCHIVES}),true,provider);
}

export function handleSync(db,body) {
  return sync({DB:localDatabase(db)},body,'local');
}

async function readBytes(req,limit){
  const parts=[];
  let bytes=0;
  for await(const part of req.iterator({destroyOnReturn:false})){
    if((bytes+=part.length)>limit){req.resume();return null}
    parts.push(part);
  }
  return Buffer.concat(parts);
}

// media.mjs has checked the loopback admin port, Host, Origin and owner header.
export async function localSupport(req,res,db,json,env=process.env){
  if(req.headers['content-type']?.split(';')[0]!=='application/json')return json(res,415,{});
  const body=await readBytes(req,8000);
  if(!body)return json(res,413,{});
  let data;
  try{data=JSON.parse(body.toString('utf8'))}catch{return json(res,400,{})}
  const ARCHIVES=env.ARCHIVES??(env.ATLAS_ARCHIVE_DIR?await archiveFolder(env.ATLAS_ARCHIVE_DIR):undefined);
  const result=await manageFeedback(localDatabase(db),data,Object.assign(Object.create(env),{ARCHIVES}));
  return json(res,result?200:400,result??{});
}

export async function localRequest(req,res,db,json,env=process.env,provider=fetch) {
  const cancel=new AbortController();
  res.once('close',()=>cancel.abort());
  if(res.destroyed)cancel.abort();
  const headers=new Headers({'CF-Connecting-IP':req.socket?.remoteAddress||'shared'});
  for(const name of ['origin','content-type','authorization','x-atlas-device','accept-language','accept','x-atlas-providers','x-atlas-play-country']){
    if(req.headers[name])headers.set(name,req.headers[name]);
  }
  // Only enable behind a proxy that removes and overwrites the incoming header.
  if(env.ATLAS_TRUST_PROXY_COUNTRY==='1'&&req.headers['cf-ipcountry'])
    headers.set('CF-IPCountry',req.headers['cf-ipcountry']);
  // Dropped HTTP headers must not turn a private request into a public one.
  if(Object.keys(req.headers).some(name=>/cookie|auth|token|key|account|session|identity|^x-(?!forwarded-)/i.test(name)))
    headers.set('X-Atlas-Private','1');
  const scheme=req.headers['x-forwarded-proto']==='https'?'https':'http';
  const base=new URL(scheme+'://'+(req.headers.host||'localhost')).origin;
  const url=new URL(req.url,base);
  if(url.origin!==base)return json(res,403,{});
  const request=new Request(url,{method:req.method,headers,signal:cancel.signal});
  const readBody=(_request,limit)=>readBytes(req,limit);
  const storage=async()=>{
    const directory=env.ATLAS_MEDIA_DIR||'.atlas-media';
    await access(directory);
    return (await stat(directory)).isDirectory();
  };
  const ARCHIVES=env.ARCHIVES??(env.ATLAS_ARCHIVE_DIR?{
    put:async(key,data)=>(await archiveFolder(env.ATLAS_ARCHIVE_DIR)).put(key,data)
  }:undefined);
  const result=await gateway(request,Object.assign(Object.create(env),{DB:localDatabase(db),storage,ARCHIVES}),readBody,provider);
  if(res.destroyed)return;
  for(const [name,value] of result.headers)res.setHeader(name,value);
  if(result.status===204){res.writeHead(204);return res.end()}
  return json(res,result.status,await result.json());
}

export {localRequest as syncRequest};
