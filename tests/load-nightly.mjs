// A full encrypted copy, with independent counters for the copy connection.
// SQL probes are local-only. Assert the original and observed page plans match.
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {setImmediate} from 'node:timers/promises';
import {copyMeter} from '../deploy/nightly-meter.mjs';
import {scheduledCopy} from '../deploy/nightly-copy.mjs';
import {schema} from '../deploy/atlas-data.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {monitor,round} from './load-metrics.mjs';
import {play,reconcile} from './load-traffic.mjs';
import {usingCopy} from './load-database.mjs';
import {day} from './load-model.mjs';

export function pageReader(db,binding){
  const counts={live:0,shadow:0,hits:0},seen=new Set();
  for(const field of Object.keys(counts)){
    db.function('s6_'+field,()=>{counts[field]++;return 1});
  }
  function prepare(sql){
    if(!sql.includes(' AS cursor,'))return binding.prepare(sql);
    const traced=sql.replace(' a WHERE NOT EXISTS ',' a WHERE s6_live() AND NOT EXISTS ')
      .replace('b._rid=a.rowid)','b._rid=a.rowid AND s6_hits())')
      .replace(' WHERE _absent=0',' WHERE s6_shadow() AND _absent=0');
    if(!seen.has(sql)){
      for(const field of Object.keys(counts))assert.ok(traced.includes('s6_'+field+'()'));
      const plan=q=>db.prepare('EXPLAIN QUERY PLAN '+q).all().map(row=>row.detail);
      assert.deepEqual(plan(traced),plan(sql));
      seen.add(sql);
    }
    return binding.prepare(traced);
  }
  return {counts,binding:{...binding,prepare}};
}

export async function copyUnderLoad(api,metrics,columns,delayMs){
  const reader=pageReader(api.db,api.env.DB??localDatabase(api.db));
  const {db,stats}=copyMeter(reader.binding,async()=>{
    // Yield even at zero delay. Worker transport is asynchronous, while
    // the local SQLite stand-in normally resolves in a single microtask.
    const due=performance.now()+delayMs;
    do{await setImmediate()}while(performance.now()<due);
  });
  let parts=0;
  const env={...api.env,DB:db,ATLAS_ARCHIVE_KEY:randomBytes(32).toString('hex'),
    ARCHIVES:{get:async()=>null,put:async()=>{parts++},list:async()=>({objects:[]}),delete:async()=>{}}};
  const start=performance.now();
  const {value,pageRows}=await metrics.measure('nightly',()=>scheduledCopy(env,columns));
  const seconds=round((performance.now()-start)/1000);
  const rows=Object.values(value.report).reduce((total,r)=>total+r.count,0);
  assert.equal(parts,value.parts+1);
  assert.equal(value.report.atlas_travelers.count,200000);
  assert.equal(value.report.atlas_backup_state.count,200000);
  assert.ok(value.report.atlas_backup_items.count>=600000);
  assert.ok(pageRows>=2*rows);
  const {live,shadow,hits}=reader.counts;
  assert.ok(live+shadow>=pageRows);
  return {delayMs,seconds,...stats(),archivedRows:rows,sourcePageRows:pageRows,
    snapshotRowsWritten:value.rowsWritten,live,shadow,hits,pageVisits:live+shadow+hits};
}

export async function nightlyRun(seed,mode,{loadService,loopback,simulate}){
  const columns=await schema();
  let missed=false;
  for(const [kind,delay,idle] of [['worker',0,true],['worker',0],['worker',5],['worker',20],['local',0]]){
    if(Date.now()%day>day-650000)throw Error('Start outside the UTC day boundary.');
    await usingCopy(seed,async db=>{
      const api=loadService(db,kind),metrics=monitor(db);
      await metrics.measure('admin',()=>api.admin());
      const copy=()=>copyUnderLoad(api,metrics,columns,delay);
      if(idle){
        const result=await copy();
        assert.equal(result.snapshotRowsWritten,1);
        console.log(kind,'control',JSON.stringify(result));
        return;
      }
      const send=(task,index)=>simulate(api,metrics,task,index);
      const socket=mode==='--loopback'?await loopback(send):null;
      try{
        const {report,expected,copyResult}=await play(640,socket?.send??send,{copy,windowMs:15000});
        const {requests,elapsedSeconds,phases,failures}=report;
        console.log(kind,'overlap',JSON.stringify({requests,elapsedSeconds,phases,failures,...copyResult,worst:metrics.worst()}));
        assert.deepEqual(failures,{});
        const {value}=await metrics.measure('admin',()=>api.admin());
        reconcile(db,expected,value);
        assert.ok(copyResult.snapshotRowsWritten>1);
        if(copyResult.seconds>=600||Object.values(phases).some(p=>p.p95Ms>=500))missed=true;
      }finally{await socket?.close()}
    });
  }
  if(missed)throw Error('Check the 500 ms request target and ten-minute copy budget.');
}
