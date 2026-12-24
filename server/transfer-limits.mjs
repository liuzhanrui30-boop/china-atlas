// Shared by the maintenance Worker and the offline transfer library.
const encoder=new TextEncoder();
export const byteLength=value=>encoder.encode(value).length;
export const pageBytes=512*1024; // A batching target, not a Cloudflare request limit.
export const rowLimit=2_000_000;
export class RowSizeError extends Error {
  constructor(table,bytes){
    super('D1 row limit exceeded in '+table+': '+bytes+' bytes (limit '+rowLimit+').');
    this.table=table;
    this.bytes=bytes;
  }
}

// Include SQLite record overhead. Budget eight bytes for numbers even when
// SQLite can store the value more compactly. The rowid is a separate key.
const varint=n=>n<128?1:n<16384?2:n<2097152?3:4;
export function checkRecord(table,cells,described=false){
  let payload=0,header=0;
  for(const value of cells){
    const type=value?.[0];
    if(value===null||type==='i'||type==='r'){
      header++;
      if(value!==null)payload+=8;
    }else{
      const size=described?Number(value.slice(1)):type==='t'?byteLength(value.slice(1)):(value.length-1)/2;
      if(!Number.isSafeInteger(size)||size<0)throw Error('Invalid field size.');
      if(size>rowLimit)throw new RowSizeError(table,size);
      payload+=size;
      header+=varint(2*size+(type==='b'?12:13));
    }
  }
  const bytes=payload+header+varint(header+1);
  if(bytes>rowLimit)throw new RowSizeError(table,bytes);
  return bytes;
}

export function checkStatement(sql,params){
  if(byteLength(sql)>100_000||params.length>100)throw Error('D1 statement limit exceeded.');
  if(params.some(p=>typeof p!=='string'||byteLength(p)>rowLimit))throw Error('Invalid D1 string parameter.');
}
