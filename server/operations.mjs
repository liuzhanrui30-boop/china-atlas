import {day,digest,fail,quota,statement} from './access.mjs';
import {agencyLifetime} from './support-retention.mjs';
import {activeEntitlement,entitlementArgs} from './questions.mjs';
import {cleanReport,routeLabel} from '../src/diagnosticFields.ts';

export const midnight=now=>Math.floor(now/day)*day;
const sqlFor=db=>(sql,...args)=>statement(db,sql,...args);
const memberCount=`SELECT COUNT(DISTINCT e.home) AS n FROM atlas_entitlements e INDEXED BY atlas_live_members WHERE ${activeEntitlement}`;

// Jobs and dashboard reads refresh the member snapshot. At a minimum, take
// one reading on the first API call of each UTC day on unscheduled hosts.
export async function maintain(db,now=Date.now()){
  const today=midnight(now),from=today-29*day,sql=sqlFor(db);
  await db.batch([
    sql("DELETE FROM atlas_feedback WHERE category='agency' AND created<=?",now-agencyLifetime),
    sql('DELETE FROM atlas_events WHERE day<?',today),
    sql(`DELETE FROM atlas_limits WHERE rowid IN (SELECT rowid FROM atlas_limits
      WHERE period<? ORDER BY period LIMIT 256)`,now-2*day),
    sql("DELETE FROM atlas_limits WHERE period<? AND (bucket LIKE 'health:%' OR bucket LIKE 'diagnostics:%')",today),
    ...['atlas_faults','atlas_latency','atlas_daily'].map(t=>sql('DELETE FROM '+t+' WHERE day<?',from)),
    sql(`INSERT INTO atlas_daily(day,members) VALUES(?,(${memberCount}))
      ON CONFLICT(day) DO UPDATE SET members=excluded.members`,today,...entitlementArgs({},now))
  ]);
}

export async function measure(db,path,status,started,now=Date.now()){
  const route=routeLabel(path);
  if(!route||!db)return;
  const today=midnight(now),sql=sqlFor(db);
  const result=await db.batch([
    sql(`INSERT INTO atlas_latency(day,route,ms) VALUES(?,?,?)
      ON CONFLICT(day,route,ms) DO UPDATE SET hits=hits+1`,today,route,Math.max(0,Math.round(now-started))),
    sql(`INSERT INTO atlas_daily(day,limits,failures) VALUES(?,?,?)
      ON CONFLICT(day) DO UPDATE SET limits=limits+excluded.limits,failures=failures+excluded.failures
      RETURNING members`,today,Number(status===429),Number(status>=500)),
    // Durations are nonnegative. Keep one separate 5xx counter per route in
    // the existing daily histogram, excluded from call counts and percentiles.
    ...(status>=500?[sql(`INSERT INTO atlas_latency(day,route,ms) VALUES(?,?,-1)
      ON CONFLICT(day,route,ms) DO UPDATE SET hits=hits+1`,today,route)]:[])
  ]);
  // Local batch adapters only expose change counts, so use a portable read.
  if(!result[1]?.results?.length){
    const row=await sql('SELECT members FROM atlas_daily WHERE day=?',today).first();
    if(row?.members!=null)return;
  }else if(result[1].results[0].members!=null)return;
  await maintain(db,now);
}

export async function diagnostics({env,data,client,json}){
  const db=env.DB,sql=sqlFor(db),today=midnight(Date.now());
  if(!await quota(db,'diagnostics:'+client,60000,15)||!await quota(db,'diagnostics:total',60000,2000))fail(429);
  if(data.event==='active'||data.event==='trip'){
    if(data.day!==today||typeof data.nonce!=='string'||!/^[a-f0-9]{32}$/.test(data.nonce))fail(400);
    const key=await digest(JSON.stringify(['activity-v1',today,data.event,data.nonce]));
    const column=data.event==='active'?'active':'trips';
    // The check, counter and deduplication row commit in the same batch.
    await db.batch([
      sql(`INSERT INTO atlas_daily(day,${column}) SELECT ?,1 WHERE NOT EXISTS
        (SELECT 1 FROM atlas_events WHERE day=? AND digest=?)
        ON CONFLICT(day) DO UPDATE SET ${column}=${column}+1`,today,today,key),
      sql('INSERT INTO atlas_events(day,digest) VALUES(?,?) ON CONFLICT DO NOTHING',today,key)
    ]);
  }else{
    const value=data.event==='error'&&cleanReport(data);
    if(!value)fail(400);
    const {version,platform,screen,kind,route,frames}=value;
    await db.batch([
      sql(`INSERT INTO atlas_faults(day,version,platform,screen,kind,route,frames) VALUES(?,?,?,?,?,?,?)
        ON CONFLICT(day,version,platform,screen,kind,route,frames) DO UPDATE SET hits=hits+1`,
        today,version,platform,screen,kind,route,JSON.stringify(frames)),
      sql('INSERT INTO atlas_daily(day,errors) VALUES(?,1) ON CONFLICT(day) DO UPDATE SET errors=errors+1',today)
    ]);
  }
  if((await sql('SELECT members FROM atlas_daily WHERE day=?',today).first())?.members==null)
    await maintain(db);
  return json({ok:true});
}

export async function health(env,client,json){
  try{
    if(!await quota(env.DB,'health:'+client,60000,12)||!await quota(env.DB,'health:total',60000,120))
      return json({ok:false},429);
    await statement(env.DB,'SELECT day FROM atlas_daily LIMIT 1').first();
    if(env.storage){
      if(!await env.storage())throw Error();
    }else{
      // A successful HEAD on a missing object (null) verifies bucket access.
      await env.BUCKET.head('atlas-health-check');
    }
    return json({ok:true});
  }catch{return json({ok:false},503)}
}

export async function operations(db,now=Date.now()){
  await maintain(db,now);
  const today=midnight(now),from=today-29*day,sql=sqlFor(db);
  const rows=async query=>(await sql(query,from,today).all()).results;
  const daily=await rows('SELECT * FROM atlas_daily WHERE day BETWEEN ? AND ?');
  // Exact nearest-rank percentile over aggregated millisecond counts.
  const latency=await rows(`WITH ranked AS (
    SELECT day,route,ms,SUM(hits) OVER (PARTITION BY day,route ORDER BY ms) AS cumulative,
      SUM(hits) OVER (PARTITION BY day,route) AS total FROM atlas_latency WHERE day BETWEEN ? AND ? AND ms>=0
    ) SELECT r.day,r.route,MIN(r.ms) AS p95,MAX(r.total) AS calls,COALESCE(MAX(f.hits),0) AS failures
    FROM ranked r LEFT JOIN atlas_latency f ON f.day=r.day AND f.route=r.route AND f.ms=-1
    WHERE r.cumulative*100>=r.total*95 GROUP BY r.day,r.route ORDER BY r.route`);
  const reports=await rows(`SELECT day,version,platform,screen,kind,route,frames,hits FROM atlas_faults
    WHERE day BETWEEN ? AND ? ORDER BY day DESC,hits DESC LIMIT 50`);
  const days=Array.from({length:30},(_,i)=>{
    const dayKey=today-i*day;
    return {day:dayKey,...daily.find(d=>d.day===dayKey),
      latency:latency.filter(r=>r.day===dayKey).map(({route,p95,calls,failures})=>({route,p95,calls,failures}))};
  });
  // Test users are never rolled into the paid daily member count.
  const {n}=await sql(memberCount+" AND e.store='apple' AND EXISTS(SELECT 1 FROM atlas_storekit s WHERE s.purchase_id=e.purchase_id AND s.sandbox=1)",
    ...entitlementArgs({ATLAS_APPLE_ALLOW_SANDBOX:'1'},now)).first();
  const purchases=await sql('SELECT COUNT(*) AS n FROM atlas_storekit WHERE sandbox=1').first();
  return {days,reports,sandboxMembers:n,sandboxPurchases:purchases.n};
}
