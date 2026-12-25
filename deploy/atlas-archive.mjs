// The same authenticated archive writer runs in Node and in the scheduled
// Cloudflare entry. The latter receives the build's migration inventory.
import {createHash,createHmac} from 'node:crypto';
import {identityVerifier} from '../server/identity-guard.mjs';
import {tables,guardTable} from '../server/export-source.mjs';
import {checkRecord} from '../server/transfer-limits.mjs';

export const inventories={
  'china-atlas/0013/1':tables.slice(0,tables.indexOf(guardTable)),
  'china-atlas/0014/1':tables.slice(0,tables.indexOf(guardTable)+1),
  'china-atlas/0015/1':tables
};
export const verifier=secret=>identityVerifier({ATLAS_IDENTITY_SECRET:secret});
export class UnsupportedCell extends Error {
  constructor(table,column){
    super('Unsupported binary or non-text value in '+table+'.'+column+'. No data written.');
  }
}
export const sha=()=>createHash('sha256');
export const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export const line=value=>JSON.stringify(value)+'\n';
export const fail=message=>{throw Error(message)};
export function checkNames(names,inventory=tables){
  if(!same([...names].sort(),[...inventory].sort()))fail('Unexpected Atlas schema. Apply migration 0015 to the target.');
}
export function seal(secret){
  if(typeof secret!=='string'||secret.trim().length<32)fail('ATLAS_IDENTITY_SECRET is required.');
  return createHmac('sha256',secret).update('atlas-data-v1\n');
}
export function validateRow(table,row,width,previous){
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

export async function* pages(source,table,columns,limit){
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
export async function writeArchive(spec,{source,identitySecret,emit,pageSize=32,nightly=false}){
  const mac=seal(identitySecret),report={};
  const names=await source.names();
  const format=Object.keys(inventories).find(f=>inventories[f].length===names.length);
  const inventory=inventories[format]??tables;
  checkNames(names,inventory);
  const put=async text=>{mac.update(text);await emit(text)};
  await put(line({format}));
  for(const table of inventory){
    const hash=sha();
    let count=0;
    await put(line({table,columns:spec[table]}));
    for await(const row of pages(source,table,spec[table],pageSize)){
      if(table===guardTable&&!same(row,['1','i1','t'+await verifier(identitySecret)]))
        fail('The source identity secret does not match.');
      if(nightly)checkText(row,table,spec);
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

export function checkText(row,table,spec){
  for(let i=1;i<row.length;i++){
    const value=row[i];
    if(value!==null&&(/^[bx]/.test(value)||value.includes('\0')||!value.isWellFormed()))
      throw new UnsupportedCell(table,spec[table][i-1]);
  }
}
