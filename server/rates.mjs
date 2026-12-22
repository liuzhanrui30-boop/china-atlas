import {publishedCodes,validateRates,rateAge} from '../src/rates.ts';

export const referenceURL='https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml';
const hour=3600000;
const source='ecb-daily-v1';
const maxSize=32768;

// Only accept the dated, single-day ECB reference table. Avoid a general
// XML parser, external entities, redirects and user-provided upstream URLs.
export function parseReference(xml,now=Date.now()){
  if(typeof xml!=='string'||xml.length>maxSize||/<!DOCTYPE|<!ENTITY/i.test(xml))return;
  const dates=Array.from(xml.matchAll(/<Cube\s+time=["'](\d{4}-\d\d-\d\d)["']\s*>/g));
  if(dates.length!==1||!xml.includes('</gesmes:Envelope>'))return;
  const units={EUR:1};
  for(const [,code,value] of xml.matchAll(/<Cube\s+currency=["']([A-Z]{3})["']\s+rate=["'](\d+(?:\.\d+)?)["']\s*\/>/g)){
    if(!publishedCodes.includes(code))continue;
    if(Object.hasOwn(units,code))return;
    units[code]=Number(value);
  }
  return validateRates({date:dates[0][1],units},now);
}

export async function fetchReference(provider=fetch,now=Date.now()){
  const res=await provider(referenceURL,{headers:{Accept:'application/xml, text/xml'},redirect:'error',signal:AbortSignal.timeout(6500)});
  if(!res.ok||!res.body||Number(res.headers.get('Content-Length'))>maxSize)throw Error('Reference unavailable');
  const reader=res.body.getReader(),decoder=new TextDecoder();
  let xml='',bytes=0;
  try{
    while(true){
      const {value,done}=await reader.read();
      if(done)break;
      bytes+=value.byteLength;
      if(bytes>maxSize){await reader.cancel();throw Error('Oversize response')}
      xml+=decoder.decode(value,{stream:true});
    }
  }finally{reader.releaseLock()}
  const result=parseReference(xml+decoder.decode(),now);
  if(!result||rateAge(result,now)>7)throw Error('No recent rates');
  return result;
}

// Users receive the same table. The server never sees which currencies,
// amount, dates, destination or preferences are being compared.
export async function referenceRates(db,provider,now=Date.now()){
  const prior=await db.prepare('SELECT payload,checked FROM atlas_rates WHERE source=?').bind(source).first();
  let saved;
  try{if(prior?.payload)saved=validateRates(JSON.parse(prior.payload),now)}catch{/* Refresh damaged cache. */}
  const stale=()=>saved&&rateAge(saved,now)<=14?{...saved,checked:prior.checked,stale:true}:null;
  if(saved&&prior.checked>now-4*hour&&rateAge(saved,now)<=7)return {...saved,checked:prior.checked,stale:false};
  const lease=now+30000;
  const lock=await db.prepare(`INSERT INTO atlas_rates(source,lease) VALUES(?,?)
    ON CONFLICT(source) DO UPDATE SET lease=excluded.lease
    WHERE atlas_rates.lease<=? AND atlas_rates.checked<=?`).bind(source,lease,now,now-4*hour).run();
  if(!lock.meta.changes)return stale();
  try{
    const fresh=await fetchReference(provider,now);
    if(saved&&saved.date>fresh.date)throw Error('Refusing older reference');
    const stored=await db.prepare('UPDATE atlas_rates SET payload=?,checked=?,lease=0 WHERE source=? AND lease=?')
      .bind(JSON.stringify(fresh),now,source,lease).run();
    return stored.meta.changes?{...fresh,checked:now,stale:false}:stale();
  }catch{
    await db.prepare('UPDATE atlas_rates SET lease=? WHERE source=? AND lease=?').bind(now+15*60000,source,lease).run();
    return stale();
  }
}
