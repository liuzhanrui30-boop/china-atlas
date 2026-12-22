import { forecastPoint } from '../src/forecastPoints.ts';
import config from '../src/publicConfig.json' with { type:'json' };
const hour=3600000;

// Use disjoint time windows. Precipitation amount is never a probability.
// China touring hours are 00–12 UTC (08–20 local), including part-days.
export function daylight(source,detail=false){
  const groups=new Map();
  for (const item of source?.properties?.timeseries??[]) {
    if(!item||!Number.isFinite(Date.parse(item.time)))continue;
    const date=new Date(item.time).toISOString(),time=date.slice(0,10);
    const h=Number(date.slice(11,13));
    if(h>=12||date.slice(14,16)!=='00')continue;
    const fields=item.data;
    const temp=fields?.instant?.details?.air_temperature;
    if(!Number.isFinite(temp)||temp>65||temp< -80)continue;
    if(!groups.has(time))groups.set(time,{date:time,temps:new Map(),windows:new Map()});
    const group=groups.get(time);
    group.temps.set(h,temp);
    for(const hours of [6,1]){
      if(hours===6 && h%6!==0)continue;
      const amount=fields['next_'+hours+'_hours']?.details?.precipitation_amount;
      if(Number.isFinite(amount)&&amount>=0&&amount<2000){
        group.windows.set(h,{amount,hours});break;
      }
    }
  }
  const items=[];
  for(const group of groups.values()){
    let amount=0,from,to;
    const periods=[];
    for(let h=0;h<12;){
      const slot=group.windows.get(h);
      if(!slot){if(to)break;h++;continue}
      from??=h+8;
      periods.push({from:h+8,to:h+8+slot.hours,mm:Math.round(slot.amount*10)/10});
      amount+=slot.amount;h+=slot.hours;to=h+8;
    }
    if(from===undefined)continue;
    const readings=[...group.temps].filter(([h])=>h+8>=from&&h+8<to).map(([,v])=>v);
    if(!readings.length)continue;
    items.push({date:group.date,from,to,mm:Math.round(10*amount)/10,
      low:Math.round(Math.min(...readings)),high:Math.round(Math.max(...readings)),...(detail&&{periods})});
  }
  return items;
}

export async function weather(db,city,request,now=Date.now()){
  const point=forecastPoint(city);
  if(!point)return;
  const cached=await db.prepare('SELECT payload,updated,expires,modified FROM atlas_weather WHERE city=?').bind(city).first();
  const read=(stale)=>cached?.payload&&now-cached.updated<6*hour?{days:JSON.parse(cached.payload),checked:cached.updated,stale}:null;
  if(cached?.expires>now)return read(false);
  // A short database lease limits the whole deployment to a single refresh per city.
  const locked=await db.prepare(`INSERT INTO atlas_weather(city,lease) VALUES(?,?)
    ON CONFLICT(city) DO UPDATE SET lease=excluded.lease WHERE atlas_weather.lease<=? AND atlas_weather.expires<=?`)
    .bind(city,now+30000,now,now).run();
  if(!locked.meta.changes)return read(true);
  // Limit total upstream traffic across all instances, including bursts at
  // the boundary between two one-second windows. Hits never need a slot.
  const slot=await db.prepare(`INSERT INTO atlas_forecast_limit(provider,window,calls) VALUES(?,?,1)
    ON CONFLICT(provider) DO UPDATE SET window=excluded.window,
    calls=CASE WHEN atlas_forecast_limit.window<excluded.window THEN 1 ELSE atlas_forecast_limit.calls+1 END
    WHERE atlas_forecast_limit.window<excluded.window OR
    (atlas_forecast_limit.window=excluded.window AND atlas_forecast_limit.calls<8)`)
    .bind('met',Math.floor(now/1000)).run();
  if(!slot.meta.changes){
    await db.prepare('UPDATE atlas_weather SET lease=? WHERE city=? AND lease=?').bind(now+1500,city,now+30000).run();
    return read(true);
  }
  try{
    const [lat,lon]=point;
    const headers={'User-Agent':'ChinaAtlas/0.7 ('+config.support+')','Accept':'application/json'};
    if(cached?.modified&&cached?.payload)headers['If-Modified-Since']=cached.modified;
    const response=await request('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat='+lat+'&lon='+lon,
      {headers,signal:AbortSignal.timeout(8000),redirect:'manual'});
    const expiry=Date.parse(response.headers.get('Expires'));
    const expires=Math.max(now+30*60000,Number.isFinite(expiry)?expiry:now+hour);
    let days,modified;
    if(response.status===304&&cached?.payload){
      days=JSON.parse(cached.payload);modified=cached.modified;
    }else{
      if(!response.ok)throw Error('HTTP '+response.status);
      days=daylight(await response.json(),true);
      if(!days.length)throw Error('Empty');
      modified=response.headers.get('Last-Modified');
    }
    await db.prepare('UPDATE atlas_weather SET payload=?,modified=?,expires=?,updated=?,lease=0 WHERE city=?')
      .bind(JSON.stringify(days),modified,expires,now,city).run();
    return {days,checked:now,stale:false};
  }catch(error){
    console.error('Atlas forecast',/^(HTTP [1-5][0-9]{2}|Empty)$/.test(error?.message)?error.message:'request failed');
    await db.prepare('UPDATE atlas_weather SET lease=? WHERE city=?').bind(now+600000,city).run();
    return read(true);
  }
}
