import {open,realpath} from 'node:fs/promises';
import {createInterface} from 'node:readline';
import {basename,dirname,isAbsolute,relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {databaseId} from './cloudflare.mjs';
import {exportAtlas,importAtlas,remoteSource,sourceFromQuery} from './atlas-data.mjs';
import addresses from '../src/publicConfig.json' with {type:'json'};

const repo=fileURLToPath(new URL('../',import.meta.url));
export async function archivePath(path,existing=false){
  if(!path||!isAbsolute(path)||!/^([\w.-]|[^\x00-\x7f])+\.atlas-data$/i.test(basename(path)))
    throw Error('Name an absolute .atlas-data file outside the repository.');
  const full=resolve(await realpath(dirname(path)),basename(path));
  const name=existing?await realpath(full):full;
  const fromRepo=relative(await realpath(repo),name);
  if(!isAbsolute(fromRepo)&&fromRepo!=='..'&&!fromRepo.startsWith('..'+sep))throw Error('Archives cannot be stored in the repository.');
  return name;
}

// The Cloudflare HTTP adapter binds all values. Never include response bodies
// or provider diagnostics (which can contain a private value) in exceptions.
export function cloudQuery(target,env=process.env,send=fetch){
  const db=databaseId(target,env),account=env.CLOUDFLARE_ACCOUNT_ID,token=env.CLOUDFLARE_API_TOKEN;
  if(!/^[0-9a-f]{32}$/i.test(account??'')||!token)throw Error('Missing Cloudflare credentials.');
  const endpoint='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+db+'/query';
  return async(sql,params=[])=>{
    const response=await send(endpoint,{method:'POST',redirect:'error',cache:'no-store',
      headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({sql,params})});
    if(!response.ok)throw Error('D1 request failed.');
    const data=await response.json(),result=data.result?.[0];
    if(!data.success||!result?.success||!Array.isArray(result.results))throw Error('D1 query failed.');
    return result.results;
  };
}
export async function exportFile(path,source,identitySecret){
  const handle=await open(await archivePath(path),'wx',0o600);
  try{
    const report=await exportAtlas({source,identitySecret,emit:text=>handle.writeFile(text,'utf8')});
    await handle.sync();
    return report;
  }finally{await handle.close()}
}
export async function importFile(path,query,identitySecret){
  const handle=await open(await archivePath(path,true),'r');
  try{
    async function* lines(){
      const stream=handle.createReadStream({start:0,autoClose:false});
      const reader=createInterface({input:stream,crlfDelay:Infinity});
      try{yield* reader}finally{reader.close()}
    }
    return await importAtlas({query,identitySecret,lines});
  }finally{await handle.close()}
}
export async function transfer([command,target,path,...rest],env=process.env){
  if(rest.length||!path||!['export','import'].includes(command))throw Error('Invalid transfer command.');
  const secret=env.ATLAS_IDENTITY_SECRET;
  if(command==='import')return importFile(path,cloudQuery(target,env),secret);
  const source=target==='sites'?remoteSource(addresses.cloud,env.ATLAS_EXPORT_KEY,secret):sourceFromQuery(cloudQuery(target,env));
  return exportFile(path,source,secret);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const report=await transfer(process.argv.slice(2));
    for(const [table,{count,sha256}] of Object.entries(report))console.log(table,count,sha256);
  }catch(error){
    const reason=['Target is not empty.','Different interrupted import.','Target differs from archive prefix.',
      'The source identity secret does not match.','Archive integrity or ATLAS_IDENTITY_SECRET mismatch.',
      'ATLAS_IDENTITY_SECRET is required.','Missing Cloudflare credentials.','Expected exactly the Atlas tables through 0013.',
      'Name an absolute .atlas-data file outside the repository.','Archives cannot be stored in the repository.'];
    console.error(reason.includes(error?.message)?error.message:'Transfer stopped. Check the archive, settings, schema and access.');
    process.exitCode=1;
  }
}
