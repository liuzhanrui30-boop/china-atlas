import {open,realpath,lstat,unlink} from 'node:fs/promises';
import {postJSON,TransferUnavailable} from './transfer-request.mjs';
import {RowSizeError,checkStatement} from '../server/transfer-limits.mjs';
import {createInterface} from 'node:readline';
import {basename,dirname,isAbsolute,relative,resolve,sep} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {databaseId} from './cloudflare.mjs';
import {exportAtlas,importAtlas,remoteSource,sourceFromQuery,UnsupportedCell} from './atlas-data.mjs';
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
export function cloudQuery(target,env=process.env,send=fetch,wait){
  const db=databaseId(target,env),account=env.CLOUDFLARE_ACCOUNT_ID,token=env.CLOUDFLARE_API_TOKEN;
  if(!/^[0-9a-f]{32}$/i.test(account??'')||!token)throw Error('Missing Cloudflare credentials.');
  const endpoint='https://api.cloudflare.com/client/v4/accounts/'+account+'/d1/database/'+db+'/query';
  return async(sql,params=[])=>{
    checkStatement(sql,params);
    const data=await postJSON(send,endpoint,token,{sql,params},wait),result=data.result?.[0];
    if(!data.success||!result?.success||!Array.isArray(result.results))throw Error('D1 query failed.');
    return result.results;
  };
}
export async function exportFile(path,source,identitySecret){
  const name=await archivePath(path),handle=await open(name,'wx',0o600);
  try{
    const report=await exportAtlas({source,identitySecret,emit:text=>handle.writeFile(text,'utf8')});
    await handle.sync();
    return report;
  }catch(error){
    // An exhausted read can restart at the same path. Only discard our own
    // incomplete, exclusively created file. Never replace an existing archive.
    if(error instanceof TransferUnavailable){
      const file=await handle.stat({bigint:true}),entry=await lstat(name,{bigint:true});
      if(!entry.isFile()||file.dev!==entry.dev||file.ino!==entry.ino)throw Error('Archive path changed.');
      await unlink(name);
    }
    throw error;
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
export async function transfer([command,target,path,...rest],env=process.env,send=fetch){
  if(command==='verify'&&target==='sites'&&path===undefined&&!rest.length){
    // Ask the existing maintenance entry point to prove possession of the
    // original value. The candidate never leaves the owner's machine.
    await remoteSource(addresses.cloud,env.ATLAS_EXPORT_KEY,env.ATLAS_IDENTITY_SECRET,send).names();
    return {};
  }
  if(rest.length||!path||!['export','import'].includes(command))throw Error('Invalid transfer command.');
  const secret=env.ATLAS_IDENTITY_SECRET;
  if(command==='import')return importFile(path,cloudQuery(target,env,send),secret);
  const source=target==='sites'?remoteSource(addresses.cloud,env.ATLAS_EXPORT_KEY,secret,send):sourceFromQuery(cloudQuery(target,env,send));
  return exportFile(path,source,secret);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const report=await transfer(process.argv.slice(2));
    for(const [table,{count,sha256}] of Object.entries(report))console.log(table,count,sha256);
  }catch(error){
    const reason=['Target is not empty.','Different interrupted import.','Target differs from archive prefix.',
      'The source identity secret does not match.','Archive integrity or ATLAS_IDENTITY_SECRET mismatch.',
      'ATLAS_IDENTITY_SECRET is required.','Missing Cloudflare credentials.','Unexpected Atlas schema. Apply migration 0015 to the target.',
      'Name an absolute .atlas-data file outside the repository.','Archives cannot be stored in the repository.'];
    console.error(error instanceof UnsupportedCell||error instanceof RowSizeError||error instanceof TransferUnavailable||reason.includes(error?.message)?error.message:'Transfer stopped. Check the archive, settings, schema and access.');
    process.exitCode=1;
  }
}
