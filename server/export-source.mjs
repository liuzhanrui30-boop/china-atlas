// Private maintenance entry point. Only the table readers are shared with the scheduled Worker.
// Parent tables precede children. No SQL, identifier or filename comes from a visitor.
import {keyed,signParts,valid} from './access.mjs';
import {identityVerifier} from './identity-guard.mjs';
import {checkStatement,checkRecord,pageBytes,RowSizeError} from './transfer-limits.mjs';

export const guardTable='atlas_identity_guard';
export const tables=[
  'inbox','media','translation_limit','atlas_travelers','atlas_limits','atlas_feedback',
  'atlas_weather','atlas_guides','atlas_rates','atlas_forecast_limit','atlas_sessions',
  'atlas_identities','atlas_free_history','atlas_challenges','atlas_entitlements',
  'atlas_question_holds','atlas_store_checks','atlas_translation_slots','atlas_spend_holds',
  'atlas_usage','atlas_budget_alerts','atlas_backup_state','atlas_backup_items','atlas_play_passes',guardTable,
  'atlas_daily','atlas_events','atlas_faults','atlas_latency',
  'atlas_apple_sessions','atlas_apple_events','atlas_storekit','atlas_apple_passes','atlas_apple_pass_updates',
];
// a779e3b (0.9.0) ends at 0007. Never use the export credential as a
// substitute for a missing identity secret on an accounts database.
export const legacyFormat='china-atlas/0007/1';
export const legacyTables=tables.slice(0,tables.indexOf('atlas_sessions'));
export const legacySchema=names=>Array.isArray(names)&&names.length===legacyTables.length&&
  legacyTables.every(table=>names.includes(table));
export const validExportKey=value=>valid(value)&&!/^0+$/.test(value);
export const legacyChallenge=nonce=>['atlas-export-proof-v1',legacyFormat,nonce];
export const marker='atlas_restore_in_progress';
class SourceReadError extends Error {}
export const d1Query=db=>async(sql,params=[])=>{
  checkStatement(sql,params);
  try{
    const stmt=db.prepare(sql);
    const result=await (params.length?stmt.bind(...params):stmt).all();
    if(!result.results||result.success===false)throw Error('Database operation failed.');
    return result.results;
  }catch{throw new SourceReadError('Source unavailable.')}
};
export async function tableNames(query){
  const rows=await query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
  return rows.map(row=>row.name).filter(name=>!/^(_cf_|sqlite_)/.test(name)&&
    // 0016 derives the singleton overview from restored traveler and inbox rows.
    // Never transfer a revocation credential, even in its sealed form.
    !['d1_migrations','__drizzle_migrations','atlas_overview','atlas_apple_tokens'].includes(name));
}
export async function columnsFor(query,table){
  if(!tables.includes(table))throw Error('Unknown table.');
  const columns=(await query('PRAGMA table_info('+table+')')).map(row=>row.name);
  if(!columns.length||columns.some(name=>!/^\w+$/.test(name)))throw Error('Missing Atlas schema.');
  return columns;
}

// Keep SQLite's storage class, including 64-bit integers, empty blobs, nulls
// and text with embedded NULs, independent of the D1 client's JSON conversions.
function cell(name){
  const ref='"'+name+'"';
  return `CASE typeof(${ref}) WHEN 'integer' THEN 'i'||${ref}
    WHEN 'real' THEN 'r'||printf('%!.17g',${ref}) WHEN 'blob' THEN 'b'||hex(${ref})
    WHEN 'text' THEN 'x'||hex(${ref}) END AS ${ref}`;
}
// Decode bytes ourselves. A driver decoding malformed TEXT with replacement
// characters would make a lossy migration look successful.
const utf8=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
function textCell(hex){
  const bytes=new Uint8Array(hex.length/2);
  for(let i=0;i<bytes.length;i++)bytes[i]=parseInt(hex.slice(2*i,2*i+2),16);
  if(!bytes.includes(0)){
    try{return 't'+utf8.decode(bytes)}catch{/* retain the original bytes */}
  }
  return 'x'+hex;
}
// First read sizes, never hex() a whole large value inside D1. A legal 2 MB
// BLOB could otherwise create a 4 MB string before the client sees it.
function describe(name){
  const ref='"'+name+'"';
  return `CASE typeof(${ref}) WHEN 'integer' THEN 'i'||${ref}
    WHEN 'real' THEN 'r'||printf('%!.17g',${ref}) WHEN 'blob' THEN 'b'||length(${ref})
    WHEN 'text' THEN 't'||length(CAST(${ref} AS BLOB)) END AS ${ref}`;
}
async function largeRow(query,table,columns,info,relation=table){
  const row=[info.cursor];
  for(const name of columns){
    const type=info[name]?.[0];
    if(type!=='t'&&type!=='b'){row.push(info[name]);continue}
    const length=Number(info[name].slice(1));
    let hex='';
    for(let start=0;start<length;start+=pageBytes){
      const [part]=await query('SELECT hex(substr(CAST("'+name+'" AS BLOB),CAST(? AS INTEGER),'+pageBytes+
        ')) AS chunk FROM '+relation+' WHERE rowid=CAST(? AS INTEGER)',[String(start+1),info.cursor]);
      if(part?.chunk?.length!==2*Math.min(length-start,pageBytes))throw Error('Source changed during transfer.');
      hex+=part.chunk;
    }
    if(type==='b'){row.push('b'+hex);continue}
    row.push(textCell(hex));
  }
  return row;
}
// Only the internal snapshot reader increases the row count. The public
// maintenance entry keeps 128 and both paths keep the same byte ceiling.
export async function readPage(query,{table,after=null,limit=32},snapshot){
  const maxRows=snapshot?1024:128;
  if(!Number.isInteger(limit)||limit<1||limit>maxRows||
    (after!==null&&(typeof after!=='string'||!/^[-]?\d{1,19}$/.test(after))))throw Error('Invalid page.');
  const columns=snapshot?.columns??await columnsFor(query,table);
  const select=(expr,count)=>{
    const fields='SELECT CAST(rowid AS TEXT) AS cursor,'+columns.map(expr).join(',')+' FROM ';
    if(snapshot){
      const {relation,params}=snapshot.range(after,count);
      return query(fields+relation+' ORDER BY rowid',params);
    }
    return query(fields+table+(after===null?'':' WHERE rowid > CAST(? AS INTEGER)')+' ORDER BY rowid LIMIT ?',
      after===null?[String(count)]:[after,String(count)]);
  };
  const info=await select(describe,limit);
  let bytes=0,count=0;
  for(const item of info){
    const size=checkRecord(table,columns.map(name=>item[name]),true);
    if(bytes+size>pageBytes){
      if(!count)return {columns,rows:[await largeRow(query,table,columns,item,snapshot?.relation)],more:info.length>1};
      break;
    }
    bytes+=size;
    count++;
  }
  const rows=count?await select(cell,count):[];
  if(rows.length!==count||rows.some((row,i)=>row.cursor!==info[i].cursor))throw Error('Source changed during transfer.');
  return {columns,rows:rows.map(row=>[row.cursor,...columns.map(name=>{
    const value=row[name];
    return value?.[0]==='x'?textCell(value.slice(1)):value;
  })]),more:count<info.length};
}

function authorized(request,env){
  const key=env.ATLAS_EXPORT_KEY;
  if(!validExportKey(key)||key===env.ATLAS_IDENTITY_SECRET)return false;
  const auth=request.headers.get('Authorization')??'';
  if(auth.length!==71||!auth.startsWith('Bearer '))return false;
  let diff=0;
  for(let i=0;i<64;i++)diff|=key.charCodeAt(i)^auth.charCodeAt(i+7);
  return diff===0;
}
export default {
  async fetch(request,env){
    const url=new URL(request.url);
    const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
    const stop=status=>new Response(null,{status,headers});
    if(url.protocol!=='https:'||url.pathname!=='/atlas-export'||url.search||request.method!=='POST'||
       request.headers.has('Origin')||!authorized(request,env))return stop(503);
    try{
      const query=d1Query(env.DB);
      const data=await request.json();
      const challenge=valid(data.nonce);
      const configured=typeof env.ATLAS_IDENTITY_SECRET==='string'&&env.ATLAS_IDENTITY_SECRET.trim().length>=32;
      const names=challenge||!configured?await tableNames(query):null;
      const legacy=legacySchema(names);
      if(!configured&&!legacy)return stop(503);
      if(challenge){
        if(legacy)return Response.json({names,format:legacyFormat,
          proof:await signParts(env.ATLAS_EXPORT_KEY,...legacyChallenge(data.nonce))},{headers});
        if(names.includes(guardTable)){
          const [guard]=await query('SELECT verifier FROM '+guardTable+' WHERE id=1');
          if(guard&&guard.verifier!==await identityVerifier(env))return stop(409);
        }
        return Response.json({names,proof:await keyed(env,'atlas-transfer-v1',data.nonce)},{headers});
      }
      return Response.json(await readPage(query,data),{headers});
    }catch(error){
      if(error instanceof RowSizeError)return Response.json({table:error.table,bytes:error.bytes},{status:413,headers});
      if(error instanceof SourceReadError)return stop(503);
      return stop(400);
    }
  },
};
