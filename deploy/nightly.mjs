// Operator-only entry point. Decryption never creates a plaintext archive.
import {resolve,isAbsolute} from 'node:path';
import {lstat,realpath} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {localDatabase} from '../server/local-db.mjs';
import {protection} from '../server/archive-protection.mjs';
import {deletionStatements} from '../server/accounts.mjs';
import {withoutNotes} from '../src/backupSchema.ts';
import {day} from '../server/access.mjs';
import {cutoffs} from '../server/support-retention.mjs';
import {checkStatement} from '../server/transfer-limits.mjs';
import {schema,sqliteQuery,importAtlas} from './atlas-data.mjs';
import {cloudQuery} from './transfer-data.mjs';
import {archiveFolder} from './archive-folder.mjs';
import {copyPath,keys,part,scheduledCopy} from './nightly-copy.mjs';
import template from '../sites/china-atlas-cloud/wrangler.template.json' with {type:'json'};

const decode=bytes=>JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));

// Read directly from the private bucket, including the latest deletion journal.
// Do not accept a user-supplied host, a public URL or a partial list of files.
export function recoveryBucket(target,env,send=fetch){
  const account=env.CLOUDFLARE_ACCOUNT_ID,token=env.CLOUDFLARE_API_TOKEN;
  if(!['staging','production'].includes(target)||!/^[a-f0-9]{32}$/i.test(account??'')||!token)
    throw Error('Private R2 credentials required.');
  const name=template.env[target].r2_buckets.find(b=>b.binding==='ARCHIVES').bucket_name;
  const base='https://api.cloudflare.com/client/v4/accounts/'+account+'/r2/buckets/'+name+'/objects';
  async function request(url){
    const result=await send(url,{redirect:'error',cache:'no-store',headers:{authorization:'Bearer '+token},signal:AbortSignal.timeout(30000)});
    if(!result.ok)throw Error('Private R2 read failed.');
    return result;
  }
  return {
    get:key=>request(base+'/'+key.split('/').map(encodeURIComponent).join('/')),
    async list({prefix,cursor}){
      const url=new URL(base);
      url.searchParams.set('prefix',prefix);
      if(cursor)url.searchParams.set('cursor',cursor);
      const result=await (await request(url)).json();
      const info=result.result_info;
      if(!result.success||!Array.isArray(result.result)||!info||typeof info.is_truncated!=='boolean'||
        result.result.some(row=>typeof row.key!=='string'||!row.key.startsWith(prefix)))
        throw Error('Incomplete R2 deletion listing.');
      return {objects:result.result,truncated:info.is_truncated,cursor:info.cursor};
    }
  };
}

async function replay(query,record,deletedAt){
  const {kind,home,id}=record;
  const execute=(sql,...params)=>{
    checkStatement(sql,params);
    return query(sql,params);
  };
  if(kind==='account'){
    for(const [sql,args] of deletionStatements(home,(sql,...args)=>[sql,args]))await execute(sql,...args);
  }else if(kind==='backup'){
    const version=String(record.version);
    if(record.action==='erase'){
      await execute('DELETE FROM atlas_backup_items WHERE account=? AND revision<=CAST(? AS INTEGER)',home,version);
      await execute(`UPDATE atlas_backup_state SET generation=generation+1,enabled=0,notes=0
        WHERE account=? AND version<=CAST(? AS INTEGER)`,home,version);
    }else if(record.action==='exclude'){
      // Retain the rest of each trip, using the same projection as normal sync.
      let cursor='0';
      for(;;){
        const rows=await execute(`SELECT CAST(rowid AS TEXT) AS cursor,kind,item_id,payload FROM atlas_backup_items
          WHERE account=? AND deleted=0 AND revision<=CAST(? AS INTEGER) AND rowid>CAST(? AS INTEGER)
          ORDER BY rowid LIMIT 8`,home,version,cursor);
        if(!rows.length)break;
        for(const item of rows){
          const clean=withoutNotes(item.kind,item.item_id,JSON.parse(item.payload));
          await execute(`UPDATE atlas_backup_items SET payload=?,updated=CAST(? AS INTEGER),
            revision=CAST(? AS INTEGER)+1 WHERE rowid=CAST(? AS INTEGER)`,
            JSON.stringify(clean),deletedAt,version,item.cursor);
          cursor=item.cursor;
        }
      }
      await execute('UPDATE atlas_backup_state SET notes=0 WHERE account=? AND version<=CAST(? AS INTEGER)',home,version);
    }else for(const [type,key] of record.removed){
      await execute(`UPDATE atlas_backup_items SET deleted=1,payload=NULL,updated=CAST(? AS INTEGER),
        revision=CAST(? AS INTEGER)+1 WHERE account=? AND kind=? AND item_id=? AND revision<=CAST(? AS INTEGER)`,
        deletedAt,version,home,type,key,version);
    }
    // Conditional readers must see the deletion instead of 'unchanged'.
    await execute(`UPDATE atlas_backup_state SET version=CAST(? AS INTEGER)+1,writer=NULL,receipt=NULL
      WHERE account=? AND version<=CAST(? AS INTEGER)`,version,home,version);
  }else if(['inbox','media','feedback'].includes(kind)){
    await execute('DELETE FROM '+(kind==='feedback'?'atlas_feedback':kind)+' WHERE id=?',id);
  }else throw Error('Unknown deletion request.');
}

export async function restoreNightly({env,id,query,now=Date.now()}){
  const start=Date.parse(id);
  if(!/^\d{4}-\d\d-\d\d$/.test(id)||!Number.isFinite(start)||start>now||start<=now-30*day)
    throw Error('Choose an unexpired UTC copy.');
  const secure=await protection(env),base=copyPath(id);
  const manifest=decode(await secure.get(base+'complete'));
  if(manifest.id!==id||!Number.isSafeInteger(manifest.parts)||manifest.parts<1||!manifest.report)
    throw Error('Incomplete archive.');
  if(manifest.run!==undefined&&!/^[a-f0-9-]{36}$/.test(manifest.run))throw Error('Invalid copy generation.');
  // Older S5 copies put parts immediately below the date.
  const parts=manifest.run?base+manifest.run+'/':base;
  async function* lines(){
    const decoder=new TextDecoder('utf-8',{fatal:true});
    let tail='';
    for(let i=0;i<manifest.parts;i++){
      const chunk=decoder.decode(await secure.get(parts+part(i)),{stream:true});
      const rows=(tail+chunk).split('\n');
      tail=rows.pop();
      if(tail.length>13000000)throw Error('Archive line too long.');
      yield* rows;
    }
    if(tail+decoder.decode())throw Error('Truncated archive.');
  }
  async function deletions(apply){
    let count=0;
    for await(const key of keys(env.ARCHIVES,'erased/')){
      if(!/^erased\/\d{13}-[a-f0-9-]{36}$/.test(key))throw Error('Invalid deletion journal.');
      if(Number(key.slice(7,20))<start)continue;
      const record=decode(await secure.get(key));
      if(apply)await replay(query,record,key.slice(7,20));
      count++;
    }
    return count;
  }
  // Verify access to the independent ledger before writing. Keep both
  // services in maintenance until the second, up-to-date pass has succeeded.
  await deletions(false);
  const report=await importAtlas({query,lines,identitySecret:env.ATLAS_IDENTITY_SECRET,expected:manifest.report});
  const applied=await deletions(true);
  await query(`DELETE FROM atlas_feedback WHERE created<=CAST(? AS INTEGER)
    OR (category<>'agency' AND created<=CAST(? AS INTEGER))`,cutoffs(now).map(String));
  for(const table of ['atlas_latency','atlas_daily'])
    await query('DELETE FROM '+table+' WHERE day<CAST(? AS INTEGER)',[String(Math.floor(now/day)*day-29*day)]);
  if((await query('PRAGMA foreign_key_check')).length)throw Error('Recovery consistency check failed.');
  const counts={};
  for(const table of Object.keys(report))counts[table]=(await query('SELECT COUNT(*) AS n FROM '+table))[0].n;
  return {report,applied,counts};
}

export async function runNightly([action,target,id,...extra],env=process.env,openLocal=file=>new DatabaseSync(file)){
  if(extra.length||!['local','staging','production'].includes(target)||
    (action==='export'?target!=='local'||id:action!=='restore'||!id))throw Error('Invalid arguments.');
  const ARCHIVES=target==='local'?await archiveFolder(env.ATLAS_ARCHIVE_DIR):recoveryBucket(target,env);
  const options={...env,ARCHIVES};
  let connection;
  try{
    if(target==='local'){
      if(!isAbsolute(env.ATLAS_MEDIA_DIR))throw Error('Set the database directory explicitly.');
      const root=await realpath(env.ATLAS_MEDIA_DIR);
      if(root===await realpath(env.ATLAS_ARCHIVE_DIR))throw Error('Separate database and archive directories required.');
      const file=resolve(root,'media.sqlite');
      const info=await lstat(file).catch(e=>{if(e.code!=='ENOENT')throw e});
      if(info&&!info.isFile()||!info&&action==='export')throw Error('Invalid database path.');
      if(action==='restore')await archiveFolder(root); // same repository exclusion as private copies
      connection=openLocal(file);
      if(action==='restore'&&connection.prepare("SELECT name FROM sqlite_master WHERE type='table'").get()){
        // Only the authenticated importer may inspect an existing restore
        // target. Never run schema upgrades on a populated destination.
        return await restoreNightly({env:options,id,query:sqliteQuery(connection)});
      }
      connection.exec('PRAGMA busy_timeout=3000');
      options.DB=localDatabase(connection);
    }
    if(action==='export')return await scheduledCopy(options,await schema());
    const query=target==='local'?sqliteQuery(connection):cloudQuery(target,env);
    return await restoreNightly({env:options,id,query});
  }finally{if(connection?.isOpen)connection.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  try{
    const {report,applied,counts,rowsWritten}=await runNightly(process.argv.slice(2));
    for(const [table,stat] of Object.entries(report))console.log(table,stat.count,stat.sha256,counts?.[table]??stat.count);
    if(applied!==undefined)console.log('Deletion records applied',applied);
    if(rowsWritten!==undefined)console.log('Snapshot rows written / 快照写入行数',rowsWritten);
  }catch(error){
    if(error.code==='archive_space')console.error('Nightly copy stopped. Check database free space and capacity. / 夜间副本已停止，请检查数据库剩余空间和容量上限。');
    else console.error('Recovery job failed. Keep maintenance enabled for a restore. Check the private store, keys, complete copy, deletion log and empty migrated target.');
    process.exitCode=1;
  }
}
