import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {meteredRequest,hasPendingRequest} from '../src/meteredRequest.ts';
import {agreed,consent,providerHeaders} from '../src/consentStore.ts';
import {test} from 'node:test';
import {migrate} from './service-fixture.mjs';
import {loadService} from './load.mjs';
import {seed} from './load-database.mjs';
import {bearer,day,question,translation,simulatedAI} from './load-model.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {schema} from '../deploy/atlas-data.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {attempt} from '../server/metered-retry.mjs';

const id=()=>crypto.randomUUID().replaceAll('-','');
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
      assert.equal((await different.json()).code,'reply_lost');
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

  test(kind+' cold receipts survive midnight and purged IDs start fresh operations',async t=>{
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
      assert.equal(cold.status,409);assert.equal((await cold.json()).code,'reply_lost');
    }
    assert.equal(calls,2);
    t.mock.timers.tick(2*day);
    for(const [fn,table] of [[ask,'atlas_question_holds'],[translate,'atlas_translation_slots']]){
      const old=db.prepare('SELECT id FROM '+table).get().id;
      assert.equal((await fn(id())).status,200);
      assert.equal(db.prepare('SELECT 1 FROM '+table+' WHERE id=?').get(old),undefined);
      assert.equal((await fn(first)).status,200);
    }
    assert.equal(calls,6);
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

const token=bearer(1),home='fixture-1';
const photo={language:'en',jpeg:readFileSync(new URL('../assets/sights/army.jpg',import.meta.url)).toString('base64')};
const operations=[['/api/plan',question(token)],['/api/language',translation()],['/api/sign',photo]];
function providerFor(path){
  return path==='/api/sign'?()=>Response.json({usage:{prompt_tokens:16,completion_tokens:8,total_tokens:24},
    choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{original:'入口',translated:'Entrance'}]})}}]}):simulatedAI;
}
function storage(t){
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage'),items=new Map();
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:key=>items.get(key)??null,setItem:(key,value)=>items.set(key,value),removeItem:key=>items.delete(key)
  }});
  t.after(()=>{if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage});
  return ()=>JSON.parse(items.get('china-atlas:pending-metered-v1')??'[]');
}

for(const kind of ['local','worker'])for(const [path,body] of operations){
  test(kind+' '+path+' phone clock offsets, jumps and old dated IDs never control admission',async t=>{
    const tickets=storage(t),server=Date.now();
    t.mock.timers.enable({apis:['Date'],now:server});
    const {send}=fixture(t,kind),headers={authorization:'Bearer '+token};
    let calls=0;
    const provider=(...args)=>{calls++;return providerFor(path)(...args)};
    const submit=data=>send(path,data,{headers,provider});
    for(const offset of [6*60000,3600000,8*3600000,-3*day,365*day]){
      const phone=server+offset,ids=[],before=calls;
      t.mock.timers.setTime(phone);
      const transport=async(url,init)=>{
        const payload=JSON.parse(init.body);
        assert.equal(url,path);
        assert.match(payload.requestId,/^[0-9a-f]{32}$/);
        ids.push(payload.requestId);
        assert.equal(tickets()[0].created,phone);
        assert.deepEqual(payload,JSON.parse(JSON.stringify({...body,requestId:ids[0]})));
        t.mock.timers.setTime(server);
        const response=await submit(payload);
        assert.equal(response.status,200);
        // The clock changes while the network reply is being lost. The
        // immediate transport retry still belongs to this same operation.
        t.mock.timers.setTime(server-offset);
        if(ids.length===1)throw new TypeError('Reply lost');
        return response;
      };
      await meteredRequest(transport,path,token,body,{},()=>true);
      assert.deepEqual(ids,[ids[0],ids[0]]);
      assert.deepEqual(tickets(),[]);
      assert.equal(calls,before+1);
      t.mock.timers.setTime(server);
      const legacy={...body,requestId:phone+'.'+id()};
      assert.equal((await submit(legacy)).status,200);
      assert.equal((await submit(legacy)).status,200);
      assert.equal(calls,before+2);
    }
  });

  test(kind+' '+path+' live repeats wait, settled replies are lost on eviction and a deliberate resend uses a new ID',async t=>{
    const now=Date.now(),tickets=storage(t);
    t.mock.timers.enable({apis:['Date'],now});
    const {send,db}=fixture(t,kind);
    const ids=[],entered=Promise.withResolvers(),finish=Promise.withResolvers();
    let calls=0;
    const provider=async(...args)=>{calls++;entered.resolve();await finish.promise;return providerFor(path)(...args)};
    const transport=async(url,init)=>{
      const data=JSON.parse(init.body);
      ids.push(data.requestId);
      return send(url,data,{headers:{authorization:'Bearer '+token,'accept-language':'en'},provider});
    };
    const submit=()=>meteredRequest(transport,path,token,body,{},()=>true);
    const first=submit();
    await entered.promise;
    try{
      const {response}=await submit();
      assert.equal(response.status,409);
      assert.deepEqual(await response.json(),{code:'in_progress',error:path==='/api/plan'?
        'Your question is still being answered. Try again in a minute.':'Your translation is still in progress. Try again in a minute.'});
      assert.equal(tickets()[0].id,ids[0]);
    }finally{finish.resolve()}
    assert.equal((await first).response.status,200);
    const lost=async(url,init)=>{await transport(url,init);throw Error('App closed')};
    await assert.rejects(meteredRequest(lost,path,token,body,{},()=>true),/App closed/);
    assert.ok(hasPendingRequest());
    t.mock.timers.tick(180000);
    const {response}=await submit();
    assert.equal(response.status,409);
    assert.deepEqual(await response.json(),{code:'reply_lost',error:path==='/api/plan'?
      'The answer didn’t reach you. Send it again to ask once more.':'The translation didn’t reach you. Try again.'});
    assert.equal(ids[0],ids[1]);assert.equal(ids[2],ids[3]);
    assert.equal(calls,2);
    assert.deepEqual(tickets(),[]);
    assert.equal((await submit()).response.status,200);
    assert.notEqual(ids[3],ids[4]);assert.equal(calls,3);
    for(const hours of [1,12,36,47]){
      t.mock.timers.setTime(now+hours*3600000);
      const retry=await send(path,{...body,...(path==='/api/plan'?{language:'zh'}:{}),requestId:ids[2]},
        {headers:{authorization:'Bearer '+token,'accept-language':'zh'},provider});
      assert.equal(retry.status,409);
      assert.deepEqual(await retry.json(),{code:'reply_lost',error:path==='/api/plan'?
        '回答没有送达。再发一次即可重新提问。':'翻译结果没有送达，请重试。'});
    }
    assert.equal(calls,3);
    assert.equal(db.prepare("SELECT count(*) n FROM atlas_limits WHERE bucket LIKE 'lost-answer:%'").get().n,0);
  });
}

for(const [path,body] of operations)test(path+' local ticket expires by the device clock, including a backward jump',async t=>{
  const tickets=storage(t),start=Date.now(),ids=[];
  t.mock.timers.enable({apis:['Date'],now:start});
  const transport=async(_,init)=>{ids.push(JSON.parse(init.body).requestId);throw Error('Closed')};
  const send=()=>assert.rejects(meteredRequest(transport,path,token,body,{},()=>true),/Closed/);
  await send();
  t.mock.timers.tick(2*day-1);
  await send();
  assert.equal(ids[0],ids[1]);
  t.mock.timers.tick(1);
  assert.equal(hasPendingRequest(),false);
  assert.deepEqual(tickets(),[]);
  await send();
  assert.notEqual(ids[2],ids[1]);
  t.mock.timers.setTime(start);
  assert.equal(hasPendingRequest(),false);
  assert.deepEqual(tickets(),[]);
  await send();
  assert.notEqual(ids[3],ids[2]);
});

for(const [path,body] of operations)test(path+' retries match the approved recipients, never the country or a new grant',async t=>{
  const tickets=storage(t),requests=[];
  const feature=path==='/api/plan'?'helper':path==='/api/sign'?'photo':'text';
  const primary={id:'primary',name:'DeepSeek'},backup={id:'b'.repeat(64),name:'Paper Kite Test'};
  const route=[primary,backup];
  const transport=async(url,init)=>{
    const {requestId,...sent}=JSON.parse(init.body);
    assert.deepEqual(sent,JSON.parse(JSON.stringify(body)));
    assert.match(requestId,/^[a-f0-9]{32}$/);
    requests.push({id:requestId,grant:new Headers(init.headers).get('X-Atlas-Providers')});
    throw Error('Closed');
  };
  const submit=(list,headers,retryOnly=false)=>meteredRequest(transport,path,token,body,{headers},
    ()=>agreed(list,feature),retryOnly);
  consent(true,route,true);
  await assert.rejects(submit(route,providerHeaders(route)),/Closed/);
  assert.equal(requests[0].grant,'primary');
  // No header on an older client means the same primary-only consent.
  await assert.rejects(submit([primary],{},true),/Closed/);
  assert.equal(requests[1].id,requests[0].id);
  consent(true,route);
  assert.equal(await submit(route,providerHeaders(route),true),undefined);
  assert.equal(requests.length,2);
  await assert.rejects(submit(route,{...providerHeaders(route),'X-Atlas-Play-Country':'GB'}),/Closed/);
  const both=requests[2];
  assert.equal(both.grant,'primary,'+backup.id);
  assert.notEqual(both.id,requests[0].id);
  await assert.rejects(submit(route,new Headers({'x-atlas-providers':both.grant,'x-atlas-play-country':'AU'}),true),/Closed/);
  assert.deepEqual(requests[3],both);
  consent(true,[backup]);
  assert.equal(await submit([backup],providerHeaders([backup]),true),undefined);
  await assert.rejects(submit([backup],providerHeaders([backup])),/Closed/);
  assert.equal(requests[4].grant,backup.id);
  assert.equal(new Set(requests.map(r=>r.id)).size,3);
  assert.equal(tickets().length,3);
  for(const ticket of tickets()){
    assert.deepEqual(Object.keys(ticket).sort(),['created','id','key']);
    assert.match(ticket.key,/^[a-f0-9]{64}$/);
  }
  consent(false);
  await assert.rejects(submit([backup],providerHeaders([backup])),/Cancelled/);
  assert.equal(requests.length,5);
});

const freeBalance=db=>db.prepare('SELECT free_used,answered_today,question_day FROM atlas_travelers WHERE home=?').get(home);
const refund=db=>db.prepare('SELECT period,used FROM atlas_limits WHERE bucket=?').get('lost-answer:'+home);
const askWith=(api,credential=token)=>requestId=>api.send('/api/plan',question(credential,requestId),{provider:simulatedAI});
async function lost(response){
  assert.equal(response.status,409);
  assert.equal((await response.json()).code,'reply_lost');
}
async function verifyEmail(api,link){
  let code;
  api.env.ATLAS_MAILER={send:async mail=>{code=mail.code}};
  const fields={provider:'email',email:'second@example.org',device:'test-device-0000001',...(link?{token}:{})};
  const challenge=await api.sync('challenge',fields);
  assert.equal(challenge.status,200);
  const {nonce}=await challenge.json();
  const result=await api.sync(link?'link':'signIn',{...fields,nonce,code});
  assert.equal(result.status,200);
  return result.json();
}

for(const kind of ['local','worker']){
  test(kind+' one lost free answer per UTC day across concurrent sessions, linking, midnight, snapshot and deletion',async t=>{
    const today=Math.floor(Date.now()/day)*day,now=today+day-180000;
    t.mock.timers.enable({apis:['Date'],now});
    const api=fixture(t,kind),{db,env}=api,ask=askWith(api);
    db.exec("DELETE FROM atlas_entitlements WHERE home='fixture-1'; UPDATE atlas_identities SET provider='google' WHERE home='fixture-1'");
    const receipts=[id(),id(),id()];
    for(const key of receipts)assert.equal((await ask(key)).status,200);
    assert.deepEqual({...freeBalance(db)},{free_used:3,answered_today:3,question_day:today});
    assert.equal((await ask(receipts[0])).status,200);
    assert.equal(refund(db),undefined,'An available answer is not lost');
    // Settled free receipts must neither reserve capacity nor block linking.
    assert.deepEqual(await verifyEmail(api,true),{linked:true});
    const session=(await verifyEmail(api,false)).token,other=askWith(api,session);
    const usage=()=>db.prepare('SELECT * FROM atlas_usage').all();
    const original=usage();
    t.mock.timers.tick(76000);
    await withSnapshot(env.DB??localDatabase(db),await schema(),Date.now(),async()=>{
      const results=await Promise.all(Array.from({length:16},(_,i)=>(i%2?ask:other)(receipts[i%4<2?0:1])));
      for(const response of results)await lost(response);
      assert.deepEqual({...freeBalance(db)},{free_used:2,answered_today:3,question_day:today});
      assert.deepEqual({...refund(db)},{period:today,used:1});
      assert.equal(db.prepare('SELECT free_used FROM atlas_night_atlas_travelers WHERE home=?').get(home).free_used,3);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_night_atlas_question_holds WHERE home=? AND free=1').get(home).n,2);
      assert.deepEqual(usage(),original);
      assert.equal(db.prepare('SELECT questions FROM atlas_daily WHERE day=?').get(today).questions,3);
      assert.equal(db.prepare("SELECT used FROM atlas_limits WHERE bucket='provider'").get().used,3);
      env.ATLAS_DAILY_QUESTION_LIMIT='3';
      const limited=await ask(id());
      assert.equal(limited.status,429);
      assert.equal((await limited.json()).code,'fair_use');
    },()=>{});
    t.mock.timers.setTime(today+day);
    for(const key of receipts.slice(0,2))await lost(await other(key));
    assert.equal(freeBalance(db).free_used,2,'No second claim on a previously handled receipt');
    await lost(await ask(receipts[2]));
    assert.deepEqual({...refund(db)},{period:today+day,used:1});
    assert.deepEqual({...freeBalance(db)},{free_used:1,answered_today:3,question_day:today});
    assert.deepEqual(usage(),original);
    assert.equal((await other(id())).status,200);
    assert.deepEqual({...freeBalance(db)},{free_used:2,answered_today:1,question_day:today+day});
    assert.equal((await api.sync('delete',{token:session})).status,200);
    assert.equal(refund(db),undefined);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds WHERE home=?').get(home).n,0);
    assert.equal((await ask(receipts[2])).status,401);
    const returning=await verifyEmail(api,false);
    assert.equal((await (await api.status(returning.token)).json()).freeQuestionsLeft,3);
  });

  test(kind+' crediting the last free question and consuming its receipt roll back together',async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.now()});
    const api=fixture(t,kind),{db}=api,ask=askWith(api),key=id();
    db.exec("DELETE FROM atlas_entitlements WHERE home='fixture-1'; UPDATE atlas_travelers SET free_used=4 WHERE home='fixture-1'");
    assert.equal((await ask(key)).status,200);
    assert.equal(freeBalance(db).free_used,5);
    t.mock.timers.tick(76000);
    db.exec("CREATE TRIGGER interrupt_refund BEFORE UPDATE OF free ON atlas_question_holds BEGIN SELECT RAISE(ABORT,'interrupted'); END");
    assert.equal((await ask(key)).status,500);
    assert.equal(freeBalance(db).free_used,5);assert.equal(refund(db),undefined);
    db.exec('DROP TRIGGER interrupt_refund');
    await Promise.all(Array.from({length:12},async()=>lost(await ask(key))));
    assert.equal(freeBalance(db).free_used,4);
    assert.equal((await (await api.status(token)).json()).freeQuestionsLeft,1);
    assert.equal((await ask(id())).status,200,'The new ID spends exactly the one returned question');
    assert.equal(freeBalance(db).free_used,5);
    assert.equal(freeBalance(db).answered_today,2);
    assert.equal(db.prepare('SELECT questions FROM atlas_daily').get().questions,2);
    const blocked=await ask(id());
    assert.equal(blocked.status,429);assert.equal((await blocked.json()).code,'free_limit');
  });

  test(kind+' failed, abandoned, member and zero-balance calls never return free questions',async t=>{
    t.mock.timers.enable({apis:['Date'],now:Date.now()});
    const api=fixture(t,kind),{db,env}=api,ask=askWith(api);
    db.exec("UPDATE atlas_travelers SET free_used=2 WHERE home='fixture-1'");
    const paid=id(),becameMember=id(),uncertain=id(),abandoned=id(),zero=id();
    assert.equal((await ask(paid)).status,200);
    db.exec("UPDATE atlas_entitlements SET state='expired' WHERE home='fixture-1'");
    const failure=await api.send('/api/plan',question(token,uncertain),{provider:()=>{throw Error('No reply')}});
    assert.equal(failure.status,502);
    const hold=await attempt(env,'helper',home,abandoned);
    db.prepare('INSERT INTO atlas_question_holds VALUES(?,?,?,?,?)').run(hold.id,home,Math.floor(Date.now()/day)*day,1,Date.now()-1);
    t.mock.timers.tick(76000);
    for(const key of [paid,uncertain,abandoned])await lost(await ask(key));
    assert.equal(freeBalance(db).free_used,2);
    assert.equal(refund(db),undefined);
    assert.equal((await ask(becameMember)).status,200);
    db.exec("UPDATE atlas_entitlements SET state='active' WHERE home='fixture-1'");
    t.mock.timers.tick(76000);
    await lost(await ask(becameMember));
    assert.equal(freeBalance(db).free_used,3);assert.equal(refund(db),undefined);
    db.exec("UPDATE atlas_entitlements SET state='expired' WHERE home='fixture-1'");
    assert.equal((await ask(zero)).status,200);
    db.exec("UPDATE atlas_travelers SET free_used=0 WHERE home='fixture-1'");
    t.mock.timers.tick(76000);
    await lost(await ask(zero));
    assert.equal(freeBalance(db).free_used,0);assert.equal(refund(db),undefined);
  });
}

for(const kind of ['local','worker'])test(kind+' a fresh process reads settled receipts immediately, including old translation slots',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.now()});
  const cold=fixture(t,kind),{db}=cold;
  // A second Worker binding over the same database has its own reply map.
  // No clock advance or eviction is needed to lose access to that map.
  const origin=loadService(db,'worker');
  db.exec("DELETE FROM atlas_entitlements WHERE home='fixture-1'");
  const headers={authorization:'Bearer '+token};
  for(const [path,body] of operations){
    const data={...body,requestId:id()};
    const first=await origin.send(path,data,{headers,provider:providerFor(path)});
    assert.equal(first.status,200);
    await lost(await cold.send(path,data,{headers}));
    await lost(await cold.send(path,data,{headers}));
    if(path==='/api/plan'){
      assert.equal(freeBalance(db).free_used,0);
      assert.equal(freeBalance(db).answered_today,1);
      assert.equal(refund(db).used,1);
    }else{
      const feature=path==='/api/sign'?'photo':'text';
      const today=Math.floor(Date.now()/day)*day;
      const slot=db.prepare('SELECT period FROM atlas_translation_slots WHERE feature=?').get(feature);
      assert.equal(slot.period,-(today+day));
      db.prepare('UPDATE atlas_translation_slots SET period=? WHERE feature=?').run(today,feature);
      await lost(await cold.send(path,data,{headers}));
      cold.env[feature==='photo'?'ATLAS_ACCOUNT_PHOTO_DAILY':'ATLAS_ACCOUNT_TEXT_DAILY']='1';
      const capped=await cold.send(path,{...body,requestId:id()},{headers});
      assert.equal(capped.status,429);
      assert.equal((await capped.json()).code,feature+'_limit');
    }
  }
  assert.equal(db.prepare('SELECT SUM(calls) n FROM atlas_usage').get().n,3);
});
