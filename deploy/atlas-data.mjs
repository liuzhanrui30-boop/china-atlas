// Node 24 library for the owner CLI and scheduled exports. IO is supplied by
// the caller. Neither the normal app nor the public service imports this file.
import {createHmac,randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {writeArchive,inventories,verifier,sha,same,fail,archiveSeal,archiveColumns,validateRow,pages,checkNames,checkText,line} from './atlas-archive.mjs';
export {UnsupportedCell} from './atlas-archive.mjs';
import {tables,marker,guardTable,legacyFormat,legacySchema,legacyChallenge,validExportKey,columnsFor,readPage,tableNames} from '../server/export-source.mjs';
import {checkStatement,checkRecord,byteLength,pageBytes} from '../server/transfer-limits.mjs';
import {postJSON,TransferUnavailable} from './transfer-request.mjs';
export function sqliteQuery(db){
  const query=(sql,params=[])=>db.prepare(sql).all(...params);
  // An owner can also restore into a brand-new SQLite database. D1 uses
  // Wrangler's migration ledger and must be migrated before the import.
  query.initializeEmpty=()=>{
    db.exec('BEGIN IMMEDIATE');
    try{
      if(db.prepare('SELECT 1 FROM sqlite_master LIMIT 1').get())fail('Target is not empty.');
      applySchema(db);
      db.exec('COMMIT');
    }catch(error){if(db.isTransaction)db.exec('ROLLBACK');throw error}
  };
  return query;
}
function applySchema(db){
  const folder=new URL('../sites/china-atlas-cloud/drizzle/',import.meta.url);
  for(const file of readdirSync(folder).filter(file=>file.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(file,folder),'utf8'));
  return db;
}
export function schemaDatabase(){
  return applySchema(new DatabaseSync(':memory:'));
}
export async function schema(){
  const db=schemaDatabase(),query=sqliteQuery(db);
  try{
    if(!same(await tableNames(query),[...tables].sort()))fail('Update the migration inventory.');
    const columns={};
    for(const name of tables)columns[name]=await columnsFor(query,name);
    return columns;
  }finally{db.close()}
}
export function sourceFromQuery(query){
  return {names:()=>tableNames(query),page:request=>readPage(query,request)};
}
export function remoteSource(origin,token,secret,send=fetch,wait){
  if(!validExportKey(token)||token===secret||!origin.startsWith('https://')||new URL(origin).origin!==origin)
    fail('Check the source address and export credential.');
  const call=data=>postJSON(send,origin+'/atlas-export',token,data,wait);
  return {async names(){
    const nonce=randomBytes(32).toString('hex');
    const {names,proof,format}=await call({nonce});
    if(legacySchema(names)){
      const expected=createHmac('sha256',token).update(JSON.stringify(legacyChallenge(nonce))).digest('hex');
      if(format!==legacyFormat||proof!==expected)fail('The 0007 export proof does not match.');
      return names;
    }
    if(typeof secret!=='string'||secret.trim().length<32)fail('Accounts archives require ATLAS_IDENTITY_SECRET.');
    const expected=createHmac('sha256',secret).update(JSON.stringify(['atlas-transfer-v1',nonce])).digest('hex');
    if(proof!==expected)fail('The source identity secret does not match.');
    return names;
  },page:call};
}


export async function exportAtlas(options){
  return writeArchive(await schema(),options);
}
const addedColumns=['free_used','question_day','answered_today','store_ref','apple_token_hash'];
const addedDefaults=['i0','i0','i0',null,null];

async function scan(lines,credentials,current,visit){
  const report={};
  let mac;
  const iterator=lines()[Symbol.asyncIterator]();
  async function read(signed=true){
    const {value,done}=await iterator.next();
    if(done||!value)fail('Incomplete archive.');
    if(signed)mac.update(value+'\n');
    let obj;
    try{obj=JSON.parse(value)}catch{fail('Invalid archive encoding.')}
    if(JSON.stringify(obj)!==value)fail('Invalid archive encoding.');
    return obj;
  }
  try{
    const header=await read(false);
    const inventory=Object.hasOwn(inventories,header?.format)&&inventories[header.format];
    if(!inventory||!same(header,{format:header.format}))fail('Unsupported archive.');
    const spec=archiveColumns(current,header.format);
    mac=archiveSeal(header.format,credentials);
    mac.update(line(header));
    for(const table of inventory){
      if(!same(await read(),{table,columns:spec[table]}))fail('Wrong table or schema.');
      const hash=sha();
      let count=0,previous=null;
      for(;;){
        const row=await read();
        if(!Array.isArray(row)){
          const stats={count,sha256:hash.digest('hex')};
          if(!same(row,stats))fail('Table checksum mismatch.');
          report[table]=stats;
          await visit?.(table,null,count);
          break;
        }
        validateRow(table,row,spec[table].length,previous);
        // The archive may contain raw SQLite storage classes from older
        // exports. Reject unsupported cells during the complete preflight.
        checkText(row,table,spec);
        // Count the new columns too, even for an older source at D1's row limit.
        if(table==='atlas_travelers'&&spec[table].length<current[table].length)
          checkRecord(table,[...row.slice(1),...addedDefaults.slice(spec[table].length-current[table].length)]);
        if(table===guardTable&&!same(row,['1','i1','t'+await verifier(credentials.identitySecret)]))
          fail('Archive integrity or ATLAS_IDENTITY_SECRET mismatch.');
        previous=row[0];
        hash.update(line(row));
        await visit?.(table,row,count);
        count++;
      }
    }
    const id=mac.digest('hex');
    if(!same(await read(false),{seal:id})||!(await iterator.next()).done)
      fail(header.format===legacyFormat?'Archive integrity or ATLAS_EXPORT_KEY mismatch.':
        'Archive integrity or ATLAS_IDENTITY_SECRET mismatch.');
    return {report,id,inventory,columns:spec};
  }finally{await iterator.return?.()}
}

async function databaseStats(query,spec,inventory,columns){
  const result={},source=sourceFromQuery(query);
  for(const table of inventory){
    const hash=sha();
    let count=0;
    for await(const row of pages(source,table,spec[table],32)){
      // 0008 adds zero counters, 0010 and 0020 add nullable store fields.
      // Verify them even in the prefix of an interrupted restore.
      if(columns[table].length!==spec[table].length){
        const end=1+columns[table].length;
        if(table!=='atlas_travelers'||!same(row.slice(end),addedDefaults.slice(columns[table].length-spec[table].length)))
          fail('Unexpected migration defaults in atlas_travelers.');
        hash.update(line(row.slice(0,end)));
      }else hash.update(line(row));
      count++;
    }
    result[table]={count,sha256:hash.digest('hex')};
  }
  return result;
}
// Only scalar strings, numbers and SQL NULL reach the writer.
function encodeRow(row){
  const params=[row[0]],expr=['CAST(? AS INTEGER)'];
  for(const value of row.slice(1)){
    if(value===null){expr.push('NULL');continue}
    params.push(value.slice(1));
    expr.push(({i:'CAST(? AS INTEGER)',r:'CAST(? AS REAL)',t:'?'})[value[0]]);
  }
  return {expr:'('+expr.join(',')+')',params};
}

function statement(table,columns,rows,id){
  // One atomic append. A retry after a lost reply sees the same or a later
  // rowid and writes nothing. The marker also fences out a different restore.
  const sql='INSERT INTO '+table+' (rowid,'+columns.map(c=>'"'+c+'"').join(',')+') SELECT * FROM (VALUES '+
    rows.map(r=>r.expr).join(',')+') WHERE NOT EXISTS (SELECT 1 FROM '+table+' WHERE rowid>=CAST(? AS INTEGER))'+
    ' AND EXISTS (SELECT 1 FROM '+marker+' WHERE archive=?)';
  const params=[...rows.flatMap(r=>r.params),rows[0].params[0],id];
  return {sql,params};
}

// Reopen the same archive for verification and insertion. Only an exact
// prefix of this authenticated archive with a matching marker may resume.
// Every batch is a single INSERT. No REPLACE, conflict ignore, or truncation.
export async function importAtlas({query:execute,identitySecret,exportKey,lines,expected}){
  const credentials={identitySecret,exportKey};
  const query=(sql,params=[])=>{
    checkStatement(sql,params);
    return execute(sql,params);
  };
  const spec=await schema();
  const {report,id,inventory,columns}=await scan(lines,credentials,spec);
  if(expected&&!same(report,expected))fail('Table checksum mismatch.');
  let names=await tableNames(query);
  if(!names.length&&execute.initializeEmpty){
    execute.initializeEmpty();
    names=await tableNames(query);
  }
  checkNames(names.filter(name=>name!==marker));
  if(columns.atlas_travelers.length!==spec.atlas_travelers.length){
    const info=await query('PRAGMA table_info(atlas_travelers)');
    const added=info.slice(columns.atlas_travelers.length);
    if(![1,addedColumns.length].includes(added.length)||!same(info.map(c=>c.name),[...columns.atlas_travelers,...addedColumns.slice(-added.length)])||
       !same(added.map(c=>c.dflt_value===null?null:'i'+c.dflt_value),addedDefaults.slice(-added.length)))
      fail('Unexpected migration defaults in atlas_travelers.');
  }
  const progress=names.includes(marker)?await query('SELECT archive FROM '+marker):[];
  if(progress.length&&(progress.length!==1||progress[0].archive!==id))fail('Different interrupted import.');
  for(const table of tables){
    if(!same(await columnsFor(query,table),spec[table]))fail('Target schema mismatch.');
    if(!progress.length&&(await query('SELECT 1 FROM '+table+' LIMIT 1')).length)fail('Target is not empty.');
  }
  async function checkNewTables(){
    for(const table of tables)if(!inventory.includes(table)&&(await query('SELECT 1 FROM '+table+' LIMIT 1')).length)
      fail('Unexpected data in a new migration table.');
  }
  if(progress.length)await checkNewTables();
  const existing=progress.length?await databaseStats(query,spec,inventory,columns):{};
  if(progress.length){
    let incomplete=false,hash=sha();
    await scan(lines,credentials,spec,(table,row,index)=>{
      const {count,sha256}=existing[table];
      if(row){if(index<count)hash.update(line(row));return}
      if(count>index||(incomplete&&count)||hash.digest('hex')!==sha256)fail('Target differs from archive prefix.');
      incomplete||=count<index;
      hash=sha();
    });
  }else{
    if(!names.includes(marker))await query('CREATE TABLE IF NOT EXISTS '+marker+' (id INTEGER PRIMARY KEY CHECK(id=1),archive TEXT NOT NULL)');
    await query('INSERT INTO '+marker+' SELECT 1,? WHERE NOT EXISTS (SELECT 1 FROM '+marker+')',[id]);
    const active=await query('SELECT archive FROM '+marker);
    if(active.length!==1||active[0].archive!==id)fail('Different interrupted import.');
  }
  let batch=[];
  async function flush(table){
    if(!batch.length)return;
    const {sql,params}=statement(table,columns[table],batch,id);
    await query(sql,params);
    batch=[];
  }
  const pass=await scan(lines,credentials,spec,async(table,row,index)=>{
    if(!row)return flush(table);
    if(index<(existing[table]?.count??0))return;
    const next=encodeRow(row);
    if(batch.length){
      const candidate=statement(table,columns[table],[...batch,next],id);
      if(candidate.params.length>90||byteLength(candidate.sql)>100_000||byteLength(JSON.stringify(candidate))>pageBytes)
        await flush(table);
    }
    batch.push(next);
  });
  await checkNewTables();
  if(pass.id!==id||!same(await databaseStats(query,spec,inventory,columns),report)||(await query('PRAGMA foreign_key_check')).length)
    fail('Restored data verification failed.');
  try{
    await query('DROP TABLE IF EXISTS '+marker);
  }catch(error){
    // The final DROP may have succeeded even if all its replies were lost.
    // Only this invocation has already checked every digest and foreign key.
    if(!(error instanceof TransferUnavailable)||(await tableNames(query)).includes(marker))throw error;
  }
  return report;
}
