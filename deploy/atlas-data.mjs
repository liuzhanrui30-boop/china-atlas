// Node 24 library for the owner CLI and scheduled exports. IO is supplied by
// the caller. Neither the normal app nor the public service imports this file.
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {identityVerifier} from '../server/identity-guard.mjs';
import {tables,marker,guardTable,columnsFor,readPage,tableNames} from '../server/export-source.mjs';
import {checkRecord,checkStatement,byteLength,pageBytes} from '../server/transfer-limits.mjs';
import {postJSON,TransferUnavailable} from './transfer-request.mjs';

const format='china-atlas/0014/1',legacyFormat='china-atlas/0013/1';
const legacyTables=tables.filter(name=>name!==guardTable);
const verifier=secret=>identityVerifier({ATLAS_IDENTITY_SECRET:secret});
export class UnsupportedCell extends Error {
  constructor(table,column){
    super('Unsupported binary or non-text value in '+table+'.'+column+'. No data written.');
  }
}
const sha=()=>createHash('sha256');
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const line=value=>JSON.stringify(value)+'\n';
const fail=message=>{throw Error(message)};
export const sqliteQuery=db=>(sql,params=[])=>db.prepare(sql).all(...params);
export function schemaDatabase(){
  const db=new DatabaseSync(':memory:');
  const folder=new URL('../sites/china-atlas-cloud/drizzle/',import.meta.url);
  for(const file of readdirSync(folder).filter(file=>file.endsWith('.sql')).sort())
    db.exec(readFileSync(new URL(file,folder),'utf8'));
  return db;
}
async function schema(){
  const db=schemaDatabase(),query=sqliteQuery(db);
  try{
    if(!same(await tableNames(query),[...tables].sort()))fail('Update the migration inventory.');
    const columns={};
    for(const name of tables)columns[name]=await columnsFor(query,name);
    return columns;
  }finally{db.close()}
}
function checkNames(names,inventory=tables){
  if(!same([...names].sort(),[...inventory].sort()))fail('Unexpected Atlas schema. Apply migration 0014 to the target.');
}
function seal(secret){
  if(typeof secret!=='string'||secret.trim().length<32)fail('ATLAS_IDENTITY_SECRET is required.');
  return createHmac('sha256',secret).update('atlas-data-v1\n');
}
export function sourceFromQuery(query){
  return {names:()=>tableNames(query),page:request=>readPage(query,request)};
}
export function remoteSource(origin,token,secret,send=fetch,wait){
  if(!/^[0-9a-f]{64}$/.test(token??'')||!origin.startsWith('https://')||new URL(origin).origin!==origin)
    fail('Check the source address and export credential.');
  if(typeof secret!=='string'||secret.trim().length<32)fail('ATLAS_IDENTITY_SECRET is required.');
  const call=data=>postJSON(send,origin+'/atlas-export',token,data,wait);
  return {async names(){
    const nonce=randomBytes(32).toString('hex');
    const {names,proof}=await call({nonce});
    const expected=createHmac('sha256',secret).update(JSON.stringify(['atlas-transfer-v1',nonce])).digest('hex');
    if(proof!==expected)fail('The source identity secret does not match.');
    return names;
  },page:call};
}

function validateRow(table,row,width,previous){
  if(!Array.isArray(row)||row.length!==width+1||typeof row[0]!=='string'||!/^[-]?\d{1,19}$/.test(row[0])||
     (previous!==null&&BigInt(row[0])<=BigInt(previous)))fail('Invalid row order or shape.');
  for(const value of row.slice(1)){
    if(value===null)continue;
    if(typeof value!=='string'||!(value.startsWith('t')||(/^[xb]/.test(value)&&value.length%2===1&&!/[^0-9A-F]/.test(value.slice(1)))||
       /^i-?\d{1,19}$/.test(value)||(/^r[-+.0-9eE]{1,32}$/.test(value)&&Number.isFinite(Number(value.slice(1))))))
      fail('Invalid cell.');
  }
  checkRecord(table,row.slice(1));
}

async function* pages(source,table,columns,limit){
  let after=null;
  for(;;){
    const page=await source.page({table,after,limit});
    if(!same(page.columns,columns)||!Array.isArray(page.rows)||page.rows.length>limit)fail('Schema or page mismatch.');
    for(const row of page.rows){
      validateRow(table,row,columns.length,after);
      after=row[0];
      yield row;
    }
    if(!page.rows.length&&page.more)fail('Empty continuation page.');
    if(page.rows.length<limit&&!page.more)break;
  }
}

// emit accepts one UTF-8 line at a time and can apply back pressure.
export async function exportAtlas({source,identitySecret,emit,pageSize=32}){
  const mac=seal(identitySecret),spec=await schema(),report={};
  const names=await source.names(),inventory=names.includes(guardTable)?tables:legacyTables;
  checkNames(names,inventory);
  const put=async text=>{mac.update(text);await emit(text)};
  await put(line({format:inventory===tables?format:legacyFormat}));
  for(const table of inventory){
    const hash=sha();
    let count=0;
    await put(line({table,columns:spec[table]}));
    for await(const row of pages(source,table,spec[table],pageSize)){
      if(table===guardTable&&!same(row,['1','i1','t'+await verifier(identitySecret)]))
        fail('The source identity secret does not match.');
      const text=line(row);
      hash.update(text);count++;
      await put(text);
    }
    report[table]={count,sha256:hash.digest('hex')};
    await put(line(report[table]));
  }
  await emit(line({seal:mac.digest('hex')}));
  return report;
}

async function scan(lines,identitySecret,spec,visit){
  const mac=seal(identitySecret),report={};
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
    const header=await read();
    const inventory=same(header,{format:legacyFormat})?legacyTables:tables;
    if(inventory===tables&&!same(header,{format}))fail('Unsupported archive.');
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
        for(let i=1;i<row.length;i++){
          const value=row[i];
          if(value!==null&&(/^[bx]/.test(value)||value.includes('\0')||!value.isWellFormed()))
            throw new UnsupportedCell(table,spec[table][i-1]);
        }
        if(table===guardTable&&!same(row,['1','i1','t'+await verifier(identitySecret)]))
          fail('Archive integrity or ATLAS_IDENTITY_SECRET mismatch.');
        previous=row[0];
        hash.update(line(row));
        await visit?.(table,row,count);
        count++;
      }
    }
    const id=mac.digest('hex');
    if(!same(await read(false),{seal:id})||!(await iterator.next()).done)
      fail('Archive integrity or ATLAS_IDENTITY_SECRET mismatch.');
    return {report,id,inventory};
  }finally{await iterator.return?.()}
}

async function databaseStats(query,spec,inventory=tables){
  const result={},source=sourceFromQuery(query);
  for(const table of inventory){
    const hash=sha();
    let count=0;
    for await(const row of pages(source,table,spec[table],32)){
      hash.update(line(row));count++;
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
export async function importAtlas({query:execute,identitySecret,lines}){
  const query=(sql,params=[])=>{
    checkStatement(sql,params);
    return execute(sql,params);
  };
  const spec=await schema();
  const {report,id,inventory}=await scan(lines,identitySecret,spec);
  const names=await tableNames(query);
  checkNames(names.filter(name=>name!==marker));
  const progress=names.includes(marker)?await query('SELECT archive FROM '+marker):[];
  if(progress.length&&(progress.length!==1||progress[0].archive!==id))fail('Different interrupted import.');
  for(const table of tables){
    if(!same(await columnsFor(query,table),spec[table]))fail('Target schema mismatch.');
    if(!progress.length&&(await query('SELECT 1 FROM '+table+' LIMIT 1')).length)fail('Target is not empty.');
  }
  if(inventory===legacyTables&&progress.length&&(await query('SELECT 1 FROM '+guardTable+' LIMIT 1')).length)
    fail('Target differs from archive prefix.');
  const existing=progress.length?await databaseStats(query,spec,inventory):{};
  if(progress.length){
    let incomplete=false,hash=sha();
    await scan(lines,identitySecret,spec,(table,row,index)=>{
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
    const {sql,params}=statement(table,spec[table],batch,id);
    await query(sql,params);
    batch=[];
  }
  const pass=await scan(lines,identitySecret,spec,async(table,row,index)=>{
    if(!row)return flush(table);
    if(index<(existing[table]?.count??0))return;
    const next=encodeRow(row);
    if(batch.length){
      const candidate=statement(table,spec[table],[...batch,next],id);
      if(candidate.params.length>90||byteLength(candidate.sql)>100_000||byteLength(JSON.stringify(candidate))>pageBytes)
        await flush(table);
    }
    batch.push(next);
  });
  if(pass.id!==id||!same(await databaseStats(query,spec,inventory),report)||(await query('PRAGMA foreign_key_check')).length)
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
