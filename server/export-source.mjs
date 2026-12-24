// Separate maintenance entry point. Never imported by the application Worker.
// Parent tables precede children. No SQL, identifier or filename comes from a visitor.
import {keyed,valid} from './access.mjs';

export const tables=[
  'inbox','media','translation_limit','atlas_travelers','atlas_limits','atlas_feedback',
  'atlas_weather','atlas_guides','atlas_rates','atlas_forecast_limit','atlas_sessions',
  'atlas_identities','atlas_free_history','atlas_challenges','atlas_entitlements',
  'atlas_question_holds','atlas_store_checks','atlas_translation_slots','atlas_spend_holds',
  'atlas_usage','atlas_budget_alerts','atlas_backup_state','atlas_backup_items','atlas_play_passes',
];
export const marker='atlas_restore_in_progress';
export const d1Query=db=>async(sql,params=[])=>{
  const stmt=db.prepare(sql);
  const result=await (params.length?stmt.bind(...params):stmt).all();
  if(!result.results||result.success===false)throw Error('Database operation failed.');
  return result.results;
};
export async function tableNames(query){
  const rows=await query("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name");
  return rows.map(row=>row.name).filter(name=>!/^(_cf_|sqlite_)/.test(name)&&
    !['d1_migrations','__drizzle_migrations'].includes(name));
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
    WHEN 'text' THEN CASE WHEN instr(${ref},char(0)) THEN 'x'||hex(${ref}) ELSE 't'||${ref} END END AS ${ref}`;
}
export async function readPage(query,{table,after=null,limit=32}){
  if(!Number.isInteger(limit)||limit<1||limit>128||
    (after!==null&&(typeof after!=='string'||!/^[-]?\d{1,19}$/.test(after))))throw Error('Invalid page.');
  const columns=await columnsFor(query,table);
  const select='SELECT CAST(rowid AS TEXT) AS cursor,'+columns.map(cell).join(',')+' FROM '+table;
  const rows=await query(select+(after===null?'':' WHERE rowid > CAST(? AS INTEGER)')+' ORDER BY rowid LIMIT ?',
    after===null?[limit]:[after,limit]);
  return {columns,rows:rows.map(row=>[row.cursor,...columns.map(name=>row[name])])};
}

function authorized(request,env){
  const key=env.ATLAS_EXPORT_KEY;
  if(!valid(key)||typeof env.ATLAS_IDENTITY_SECRET!=='string'||env.ATLAS_IDENTITY_SECRET.trim().length<32)return false;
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
      if(valid(data.nonce))return Response.json({
        names:await tableNames(query),proof:await keyed(env,'atlas-transfer-v1',data.nonce),
      },{headers});
      return Response.json(await readPage(query,data),{headers});
    }catch{return stop(400)}
  },
};
