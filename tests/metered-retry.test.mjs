import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {test} from 'node:test';
import {migrate} from './service-fixture.mjs';
import {loadService} from './load.mjs';
import {seed} from './load-database.mjs';
import {bearer,day,question,translation,simulatedAI} from './load-model.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {schema} from '../deploy/atlas-data.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {attempt} from '../server/metered-retry.mjs';

const id=()=>Date.now()+'.'+crypto.randomUUID().replaceAll('-','');
function fixture(t,kind){
  const db=new DatabaseSync(':memory:');t.after(()=>db.close());migrate(db);
  for(const sql of seed(5))db.exec(sql);
  return loadService(db,kind);
}

for(const kind of ['worker','local']){
  test(kind+' only a keyed, scoped hold identifies a metered operation, even during the nightly copy',async t=>{
    const {db,env,send}=fixture(t,kind);
    const requestId=id(),token=bearer(1),payload=question(token,requestId);
    const {id:handle}=await attempt(env,'helper','fixture-1',requestId);
    assert.match(handle,/^[a-f0-9]{64}$/);
    for(const different of [[{...env,ATLAS_IDENTITY_SECRET:crypto.randomUUID()},'helper','fixture-1'],
      [env,'helper','fixture-2'],[env,'text','fixture-1']])
      assert.notEqual((await attempt(...different,requestId)).id,handle);
    const entered=Promise.withResolvers(),released=Promise.withResolvers();
    let calls=0;
    const provider=async(...args)=>{calls++;entered.resolve();await released.promise;return simulatedAI(...args)};
    const ask=(body=payload)=>send('/api/plan',body,{provider});
    await withSnapshot(env.DB??localDatabase(db),await schema(),Date.now(),async()=>{
      const job=ask();
      await entered.promise;
      try{
        const pending=await ask();
        assert.equal(pending.status,409);
        assert.equal((await pending.json()).code,'in_progress');
        assert.equal(db.prepare('SELECT id FROM atlas_question_holds').get().id,handle);
      }finally{released.resolve()}
      const first=await job;
      assert.equal(first.status,200);
      const again=await ask();
      assert.equal(again.status,200);
      assert.deepEqual(await again.json(),await first.json());
      const different=await ask({...payload,messages:[{role:'user',content:'Which bus?'}]});
      assert.equal(different.status,409);
      assert.equal((await different.json()).code,'in_progress');
    },()=>{});
    assert.equal(calls,1);
    assert.equal(db.prepare('SELECT questions FROM atlas_daily').get().questions,1);
    const receipt=db.prepare('SELECT * FROM atlas_question_holds').get();
    assert.equal(receipt.id,handle);
    assert.equal(receipt.free,0);
    assert.ok(receipt.period<0);
    assert.ok(!JSON.stringify(receipt).includes(requestId));
    assert.equal(db.prepare("SELECT COUNT(*) n FROM atlas_limits WHERE bucket LIKE 'retry:%'").get().n,0);
    assert.equal((await send('/api/sync',{action:'delete',token})).status,200);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds').get().n,0);
    assert.equal((await ask()).status,401);
  });

  test(kind+' aged IDs, cold replies and guest translations across midnight cannot incur a second charge',async t=>{
    const now=Math.floor(Date.now()/day)*day+day-5000;
    t.mock.timers.enable({apis:['Date'],now});
    const {db,send}=fixture(t,kind);
    const headers={'x-atlas-device':'fixture-device-0001'},token=bearer(1);
    let calls=0;
    const provider=(...args)=>{calls++;return simulatedAI(...args)};
    const ask=nonce=>send('/api/plan',question(token,nonce),{provider});
    const translate=nonce=>send('/api/language',translation(nonce),{headers,provider});
    const first=id();
    assert.equal((await ask(first)).status,200);
    assert.equal((await translate(first)).status,200);
    assert.equal((await ask('invalid')).status,400);
    t.mock.timers.tick(6000);
    assert.equal((await translate(first)).status,200);
    t.mock.timers.tick(76000);
    for(const fn of [ask,translate]){
      const cold=await fn(first);
      assert.equal(cold.status,409);assert.equal((await cold.json()).code,'in_progress');
    }
    assert.equal(calls,2);
    t.mock.timers.tick(2*day);
    for(const [fn,table] of [[ask,'atlas_question_holds'],[translate,'atlas_translation_slots']]){
      const old=db.prepare('SELECT id FROM '+table).get().id;
      assert.equal((await fn(id())).status,200);
      assert.equal(db.prepare('SELECT 1 FROM '+table+' WHERE id=?').get(old),undefined);
      assert.equal((await fn(first)).status,409);
    }
    assert.equal(calls,4);
  });
}

for(const kind of ['worker','local'])test(kind+' a crashed model call releases quota but cannot dispatch twice',async t=>{
  const {db,env,send}=fixture(t,kind);
  const token=bearer(1),now=Date.now(),period=Math.floor(now/day)*day,requestId=id();
  const helper=await attempt(env,'helper','fixture-1',requestId);
  const text=await attempt(env,'text','account:fixture-1',requestId);
  db.prepare('INSERT INTO atlas_question_holds VALUES(?,?,?,?,?)').run(helper.id,'fixture-1',period,0,now-1);
  db.prepare('INSERT INTO atlas_translation_slots VALUES(?,?,?,?,?)').run(text.id,'account:fixture-1','text',period,now-1);
  env.ATLAS_DAILY_QUESTION_LIMIT='1';
  env.ATLAS_MEMBER_TEXT_DAILY='1';
  let calls=0;
  const provider=(...args)=>{calls++;return simulatedAI(...args)};
  const ask=nonce=>send('/api/plan',question(token,nonce),{provider});
  const translate=nonce=>send('/api/language',translation(nonce),{headers:{authorization:'Bearer '+token},provider});
  for(const fn of [ask,translate]){
    assert.equal((await fn(requestId)).status,409);
    assert.equal((await fn(id())).status,200);
    assert.equal((await fn(requestId)).status,409);
  }
  assert.equal(calls,2);
});
