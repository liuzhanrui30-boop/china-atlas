import {setImmediate} from 'node:timers/promises';
import assert from 'node:assert/strict';
import {visit,home,count} from './load-model.mjs';
import {p95,round} from './load-metrics.mjs';

export function* schedule(seconds,bursts=true){
  let index=0;
  for(let tick=0;tick<seconds*50;tick++){
    yield {index:index++,at:tick*20};
    if(bursts&&tick%3000===1500)for(let n=0;n<200;n++)yield {index:index++,at:tick*20,burst:true};
  }
}

export async function play(seconds,send,overlap){
  const samples=[],failures=new Map(),pending=new Set(),start=performance.now();
  const byName={},accounts=new Map(),translations=new Map(),saves=new Set();
  const run=async({index,at,burst})=>{
    const task=visit(index),{name,actor}=task;
    byName[name]=(byName[name]??0)+1;
    if(name==='question')accounts.set(actor,(accounts.get(actor)??0)+1);
    if(name==='translation')translations.set(actor,(translations.get(actor)??0)+1);
    if(name==='save')saves.add(actor);
    const launched=performance.now()-start;
    const {status,body,reads,statements}=await send(task,index);
    const elapsed=performance.now()-start-at;
    samples.push({name,burst,at,elapsed,late:launched-at,reads,statements});
    const ok=status===200&&(
      name==='save'?body.version===2:
      name==='sign-in'?!!body.token:
      name==='sync'?body.room===home(actor):
      name==='backup'?body.version===1&&!!(body.unchanged||body.rows?.length===3):
      name==='open'?body.enabled===true:true);
    if(!ok){
      const key=name+' '+status;
      failures.set(key,(failures.get(key)??0)+1);
    }
  };
  let error,copyTask,copyResult,began,end=Infinity;
  for(const item of schedule(seconds,!overlap)){
    while(performance.now()-start<item.at)await setImmediate();
    if(overlap){
      if(!copyTask&&item.at>=overlap.windowMs){
        began=performance.now()-start;
        copyTask=overlap.copy().then(result=>{copyResult=result;end=performance.now()-start}).catch(e=>{error??=e});
      }
      if(item.at>=end+overlap.windowMs)break;
    }
    if(error)break;
    const job=run(item).catch(e=>{error??=e}).finally(()=>pending.delete(job));
    pending.add(job);
  }
  await Promise.all([...pending,copyTask]);
  if(error)throw error;
  const elapsedSeconds=round((performance.now()-start)/1000);
  const routes={};
  for(const name of Object.keys(byName)){
    const rows=samples.filter(s=>s.name===name);
    const mean=key=>round(rows.reduce((sum,r)=>sum+r[key],0)/rows.length);
    routes[name]={requests:rows.length,p95Ms:p95(rows.map(r=>r.elapsed)),rowsPerRequest:mean('reads'),statements:mean('statements')};
  }
  const bursts=samples.filter(s=>s.burst);
  const report={requests:samples.length,seconds,elapsedSeconds,
    burstRequests:bursts.length,p95Ms:p95(samples.map(r=>r.elapsed)),burstP95Ms:bursts.length?p95(bursts.map(r=>r.elapsed)):null,
    launchDelayP95Ms:p95(samples.map(r=>r.late)),failures:Object.fromEntries(failures),routes};
  if(overlap){
    assert.ok(end+overlap.windowMs<=seconds*1000,'Copy exceeded the measurement interval.');
    const phase=rows=>({
      requests:rows.length,p95Ms:p95(rows.map(r=>r.elapsed)),
      launchP95Ms:p95(rows.map(r=>r.late)),launchMaxMs:round(Math.max(...rows.map(r=>r.late))),
      dispatchedP95Ms:p95(rows.map(r=>r.elapsed-r.late))
    });
    report.phases={before:phase(samples.filter(s=>s.at<began)),during:phase(samples.filter(s=>s.at>=began&&s.at<end)),
      after:phase(samples.filter(s=>s.at>=end))};
  }
  return {report,copyResult,expected:{byName,accounts,translations,saves}};
}

export function reconcile(db,expected,admin){
  const {byName,accounts,translations,saves}=expected;
  const one=(sql,...params)=>db.prepare(sql).get(...params).n;
  const calls=(byName.question??0)+(byName.translation??0);
  assert.equal(admin.accounts,count);
  assert.equal(admin.operations.days[0].questions,byName.question??0);
  assert.equal(admin.operations.days[0].limits,0);
  assert.equal(admin.operations.days[0].failures,0);
  assert.equal(admin.operations.days[0].latency.reduce((n,r)=>n+r.calls,0),Object.values(byName).reduce((a,b)=>a+b,0));
  assert.equal(admin.monthly.costNano,calls*24);
  assert.equal(admin.monthly.pending,0);
  assert.equal(admin.monthly.reservedNano,0);
  assert.ok(admin.monthly.costNano<admin.monthly.ceilingNano);
  for(const [type,requests] of [['helper',byName.question??0],['text',byName.translation??0]]){
    const daily=admin.daily.find(d=>d.feature===type);
    assert.equal(daily.calls,requests);
    assert.equal(daily.prompt,16*requests);
    assert.equal(daily.completion,8*requests);
    assert.equal(daily.costNano,24*requests);
  }
  if(!db)return;
  assert.equal(one('SELECT COUNT(*) n FROM atlas_sessions'),byName['sign-in']??0);
  assert.equal(one('SELECT COUNT(*) n FROM atlas_question_holds WHERE period>=0 OR free<>0'),0);
  assert.equal(one('SELECT COUNT(*) n FROM atlas_question_holds WHERE period=-1'),byName.question??0);
  assert.equal(one('SELECT COUNT(*) n FROM atlas_translation_slots'),byName.translation??0);
  assert.equal(one('SELECT SUM(answered_today) n FROM atlas_travelers'),byName.question??0);
  const slots=db.prepare("SELECT COUNT(*) n FROM atlas_translation_slots WHERE subject=? AND feature='text'");
  for(const [id,n] of translations)assert.equal(slots.get('account:'+home(id)).n,n);
  const charged=db.prepare('SELECT answered_today n FROM atlas_travelers WHERE home=?');
  for(const [id,n] of accounts)assert.equal(charged.get(home(id)).n,n);
  assert.equal(one('SELECT COUNT(*) n FROM atlas_backup_state WHERE version<>1'),saves.size);
  const item=db.prepare("SELECT version,revision,payload FROM atlas_backup_state JOIN atlas_backup_items USING(account) WHERE account=? AND kind='settings'");
  for(const id of saves){
    const row=item.get(home(id));
    assert.equal(row.version,2);assert.equal(row.revision,2);
    assert.equal(JSON.parse(row.payload).language,'zh');
  }
}
