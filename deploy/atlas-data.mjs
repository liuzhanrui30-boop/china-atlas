// Node 24 library for the owner CLI and scheduled exports. IO is supplied by
// the caller. Neither the normal app nor the public service imports this file.
import {createHash,createHmac,randomBytes} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {tables,marker,columnsFor,readPage,tableNames} from '../server/export-source.mjs';

const format='china-atlas/0013/1';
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
function checkNames(names){
  if(!same([...names].sort(),[...tables].sort()))fail('Expected exactly the Atlas tables through 0013.');
}
function seal(secret){
  if(typeof secret!=='string'||secret.trim().length<32)fail('ATLAS_IDENTITY_SECRET is required.');
  return createHmac('sha256',secret).update('atlas-data-v1\n');
}
export function sourceFromQuery(query){
  return {names:()=>tableNames(query),page:request=>readPage(query,request)};
}
export function remoteSource(origin,token,secret,send=fetch){
  if(!/^[0-9a-f]{64}$/.test(token??'')||!origin.startsWith('https://')||new URL(origin).origin!==origin)
    fail('Check the source address and export credential.');
  async function call(data){
    const response=await send(origin+'/atlas-export',{method:'POST',redirect:'error',cache:'no-store',
      headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(data)});
    if(!response.ok)fail('Source unavailable.');
    return response.json();
  }
  return {async names(){
    const nonce=randomBytes(32).toString('hex');
    const {names,proof}=await call({nonce});
    const expected=createHmac('sha256',secret).update(JSON.stringify(['atlas-transfer-v1',nonce])).digest('hex');
    if(proof!==expected)fail('The source identity secret does not match.');
    return names;
  },page:call};
}

function validateRow(row,width,previous){
  if(!Array.isArray(row)||row.length!==width+1||typeof row[0]!=='string'||!/^[-]?\d{1,19}$/.test(row[0])||
     (previous!==null&&BigInt(row[0])<=BigInt(previous)))fail('Invalid row order or shape.');
  for(const value of row.slice(1)){
    if(value===null)continue;
    if(typeof value!=='string'||!(value.startsWith('t')||/^[xb](?:[0-9A-F]{2})*$/.test(value)||
       /^i-?\d{1,19}$/.test(value)||(/^r[-+.0-9eE]+$/.test(value)&&Number.isFinite(Number(value.slice(1))))))
      fail('Invalid cell.');
  }
}

async function* pages(source,table,columns,limit){
  let after=null;
  for(;;){
    const page=await source.page({table,after,limit});
    if(!same(page.columns,columns)||!Array.isArray(page.rows)||page.rows.length>limit)fail('Schema or page mismatch.');
    for(const row of page.rows){
      validateRow(row,columns.length,after);
      after=row[0];
      yield row;
    }
    if(page.rows.length<limit)break;
  }
}

// emit accepts one UTF-8 line at a time and can apply back pressure.
export async function exportAtlas({source,identitySecret,emit,pageSize=32}){
  const mac=seal(identitySecret),spec=await schema(),report={};
  checkNames(await source.names());
  const put=async text=>{mac.update(text);await emit(text)};
  await put(line({format}));
  for(const table of tables){
    const hash=sha();
    let count=0;
    await put(line({table,columns:spec[table]}));
    for await(const row of pages(source,table,spec[table],pageSize)){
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
    const obj=JSON.parse(value);
    if(JSON.stringify(obj)!==value)fail('Invalid archive encoding.');
    return obj;
  }
  try{
    if(!same(await read(),{format}))fail('Unsupported archive.');
    for(const table of tables){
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
        validateRow(row,spec[table].length,previous);
        previous=row[0];
        hash.update(line(row));
        await visit?.(table,row,count);
        count++;
      }
    }
    const id=mac.digest('hex');
    if(!same(await read(false),{seal:id})||!(await iterator.next()).done)
      fail('Archive integrity or ATLAS_IDENTITY_SECRET mismatch.');
    return {report,id};
  }finally{await iterator.return?.()}
}

async function databaseStats(query,spec){
  const result={},source=sourceFromQuery(query);
  for(const table of tables){
    const hash=sha();
    let count=0;
    for await(const row of pages(source,table,spec[table],32)){
      hash.update(line(row));count++;
    }
    result[table]={count,sha256:hash.digest('hex')};
  }
  return result;
}
async function insert(query,table,columns,rows){
  if(!rows.length)return;
  const params=[];
  const values=rows.map(row=>{
    const expr=['CAST(? AS INTEGER)'];
    params.push(row[0]);
    for(const value of row.slice(1)){
      if(value===null){expr.push('NULL');continue}
      params.push(value.slice(1));
      expr.push(({i:'CAST(? AS INTEGER)',r:'CAST(? AS REAL)',b:'unhex(?)',x:'CAST(unhex(?) AS TEXT)',t:'?'})[value[0]]);
    }
    return '('+expr.join(',')+')';
  });
  await query('INSERT INTO '+table+' (rowid,'+columns.map(c=>'"'+c+'"').join(',')+') VALUES '+values.join(','),params);
}

// Reopen the same archive for verification and insertion. Only an exact
// prefix of this authenticated archive with a matching marker may resume.
// Every batch is a single INSERT. No REPLACE, conflict ignore, or truncation.
export async function importAtlas({query,identitySecret,lines}){
  const spec=await schema();
  const {report,id}=await scan(lines,identitySecret,spec);
  const names=await tableNames(query);
  checkNames(names.filter(name=>name!==marker));
  const progress=names.includes(marker)?await query('SELECT archive FROM '+marker):[];
  if(progress.length&&(progress.length!==1||progress[0].archive!==id))fail('Different interrupted import.');
  for(const table of tables){
    if(!same(await columnsFor(query,table),spec[table]))fail('Target schema mismatch.');
    if(!progress.length&&(await query('SELECT 1 FROM '+table+' LIMIT 1')).length)fail('Target is not empty.');
  }
  const existing=progress.length?await databaseStats(query,spec):{};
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
    if(!names.includes(marker))await query('CREATE TABLE '+marker+' (id INTEGER PRIMARY KEY CHECK(id=1),archive TEXT NOT NULL)');
    await query('INSERT INTO '+marker+' VALUES (1,?)',[id]);
  }
  let batch=[];
  const pass=await scan(lines,identitySecret,spec,async(table,row,index)=>{
    if(row&&index<(existing[table]?.count??0))return;
    if(row)batch.push(row);
    if(!row||(batch.length+1)*(spec[table].length+1)>90){
      await insert(query,table,spec[table],batch);
      batch=[];
    }
  });
  if(pass.id!==id||!same(await databaseStats(query,spec),report)||(await query('PRAGMA foreign_key_check')).length)
    fail('Restored data verification failed.');
  await query('DROP TABLE '+marker);
  return report;
}
