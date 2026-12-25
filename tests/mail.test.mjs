import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {service} from './service-fixture.mjs';

const email='guest@example.org',from='codes@example.org',owner='owner@example.org';
const methods={provider:'email',email,language:'zh'};
const now=Date.UTC(2032,3,1);
function setup(t,kind,provider){
  t.mock.timers.enable({apis:['Date'],now});
  const calls=[],times=[],replies=[],logs=[],secret=crypto.randomUUID();
  for(const method of ['log','info','warn','error','debug'])t.mock.method(console,method,(...args)=>logs.push(args));
  const api=service(t,kind,{
    ATLAS_IDENTITY_SECRET:crypto.randomUUID(),ATLAS_EMAIL_SIGN_IN:'1',ATLAS_MAIL_FROM:from,
    ATLAS_MAIL_PROVIDER:provider,ATLAS_ADMIN_KEY:crypto.randomUUID(),
    ...(provider==='resend'?{ATLAS_RESEND_API_KEY:secret}:{
      ATLAS_EMAIL:{async send(message){
        assert.equal(Object.getPrototypeOf(message),Object.prototype);
        assert.deepEqual(Object.keys(message).sort(),['from','subject','text','to']);
        const {from:sender,to:recipient,subject,text}=message;
        calls.push({sender,recipient,subject,text});
        const reply=replies.shift();
        if(typeof reply==='function')return reply();
        if(reply?.code)throw Object.assign(Error(JSON.stringify(message)),{code:reply.code});
        return reply??{messageId:crypto.randomUUID()};
      }}
    })
  });
  async function recorded(url,options){
    times.push(performance.now());
    assert.equal(provider,'resend');
    assert.equal(url,'https://api.resend.com/emails');
    assert.equal(options.method,'POST');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.headers.Authorization,'Bearer '+secret);
    assert.equal(options.headers['User-Agent'],'china-atlas/1.0');
    assert.equal(options.headers['Content-Type'],'application/json');
    const body=JSON.parse(options.body);
    assert.deepEqual(Object.keys(body).sort(),['from','subject','text','to']);
    assert.ok(Array.isArray(body.to)&&body.to.length===1);
    const id=options.headers['Idempotency-Key'];
    assert.ok(typeof id==='string'&&id.length>=1&&id.length<=256);
    calls.push({sender:body.from,recipient:body.to[0],subject:body.subject,text:body.text,id,bytes:options.body});
    const reply=replies.shift();
    if(reply==='lost')throw new DOMException(options.body,'TimeoutError');
    if(reply==='truncated')return new Response('{"id":',{status:200});
    if(reply?.status)return Response.json({statusCode:reply.status,name:reply.name,message:options.body+secret},{status:reply.status});
    return Response.json(reply??{id:crypto.randomUUID()},{status:200});
  }
  const challenge=()=>api.sync('challenge',{...methods,device:crypto.randomUUID()},{provider:recorded});
  const submit=(nonce,code)=>api.sync('signIn',{...methods,nonce,code,device:crypto.randomUUID()});
  return {...api,calls,times,logs,challenge,submit,recorded,set:(...values)=>replies.push(...values)};
}

async function reachBudget({env,db,admin,recorded}){
  Object.assign(env,{ATLAS_MONTHLY_USD:'1',ATLAS_INPUT_USD_PER_MILLION:'1',ATLAS_OUTPUT_USD_PER_MILLION:'1'});
  await admin(recorded);
  const spend=()=>db.prepare("INSERT INTO atlas_usage(period,feature,calls,prompt,cached,completion,cost_nano,unpriced,unreported,uncertain_nano) VALUES(?,'helper',1,1000000,0,0,1000000000,0,0,0)").run(Date.now());
  spend();
  return spend;
}

for(const kind of ['local','worker']){
  for(const adapter of ['resend','cloudflare']){
    test(kind+' '+adapter+' only offers email with a complete configuration',async t=>{
      const {env,status,sync,calls}=setup(t,kind,adapter);
      const enabled=async()=> (await (await status()).json()).signIn.email;
      assert.equal(await enabled(),true);
      for(const name of ['ATLAS_MAIL_PROVIDER','ATLAS_MAIL_FROM','ATLAS_IDENTITY_SECRET','ATLAS_EMAIL_SIGN_IN',
        adapter==='resend'?'ATLAS_RESEND_API_KEY':'ATLAS_EMAIL']){
        const original=env[name];delete env[name];
        assert.equal(await enabled(),false);
        assert.equal((await (await sync('deletionMethods')).json()).email,false);
        assert.equal((await sync('challenge',methods)).status,503);
        env[name]=original;
      }
      env.ATLAS_MAIL_FROM=from+'\r\nBcc: '+owner;
      assert.equal(await enabled(),false);
      assert.equal(calls.length,0);
    });

    test(kind+' '+adapter+' delivers a bilingual code and rejects wrong, superseded and expired proofs',async t=>{
      const {calls,challenge,submit,db,status,logs}=setup(t,kind,adapter);
      async function issue(){
        const response=await challenge();
        assert.equal(response.status,200);
        const answer=await response.json();
        assert.deepEqual(Object.keys(answer),['nonce']);
        const {nonce}=answer;
        const {recipient,sender,subject,text,id}=calls.at(-1);
        assert.equal(recipient,email);assert.equal(sender,from);
        assert.equal(subject,'China Atlas sign-in code · 登录验证码');
        if(adapter==='resend')assert.match(id,/^atlas-code-[a-f0-9]{64}$/);
        else assert.equal(id,undefined);
        assert.match(text,/10 minutes/);assert.match(text,/10 分钟/);
        const code=text.match(/\b[0-9]{6}\b/)[0];
        const row=db.prepare('SELECT * FROM atlas_challenges').get();
        assert.equal(row.expires,Date.now()+600000);
        assert.equal(row.proof.length,64);
        assert.ok(!Object.values(row).includes(code)&&!JSON.stringify(row).includes(email));
        return {nonce,code,id};
      }
      const a=await issue(),b=await issue();
      assert.notEqual(a.nonce,b.nonce);
      if(adapter==='resend')assert.notEqual(a.id,b.id);
      assert.equal((await submit(a.nonce,a.code)).status,401);
      const wrong=b.code==='000000'?'111111':'000000';
      for(let i=0;i<5;i++)assert.equal((await submit(b.nonce,wrong)).status,401);
      assert.equal((await submit(b.nonce,b.code)).status,401);
      const c=await issue();
      t.mock.timers.tick(600001);
      assert.equal((await submit(c.nonce,c.code)).status,401);
      const d=await issue();
      const verified=await submit(d.nonce,d.code);
      assert.equal(verified.status,200);
      assert.equal((await (await status((await verified.json()).token)).json()).freeQuestionsLeft,5);
      assert.equal(calls.length,4);
      assert.deepEqual(logs,[]);
    });

    test(kind+' '+adapter+' returns a private 503 and removes the undelivered challenge',async t=>{
      const {calls,logs,db,challenge,set}=setup(t,kind,adapter);
      set(adapter==='resend'?{status:403,name:'validation_error'}:{code:'E_SENDER_NOT_VERIFIED'});
      const response=await challenge();
      assert.equal(response.status,503);
      assert.deepEqual(await response.json(),{error:'Request refused'});
      assert.equal(calls.length,1);
      assert.deepEqual(logs,[[adapter==='resend'?'validation_error':'E_SENDER_NOT_VERIFIED']]);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_challenges').get().n,0);
    });

    test(kind+' '+adapter+' sends one warning per monthly level to the configured recipient only',async t=>{
      const {env,admin,db,calls,recorded}=setup(t,kind,adapter);
      const spend=await reachBudget({env,db,admin,recorded});
      await admin(recorded);
      assert.equal(calls.length,0);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_budget_alerts').get().n,0);
      env.ATLAS_BUDGET_EMAIL=owner;
      for(const [i,month] of ['2032-04','2032-05'].entries()){
        if(i){t.mock.timers.setTime(Date.UTC(2032,4,1));spend()}
        await Promise.all([admin(recorded),admin(recorded),admin(recorded)]);
        assert.equal(calls.length,3*(i+1));
        for(const level of [50,80,100]){
          const sent=calls.filter(c=>c.text.includes(month)&&c.text.includes(level+'%'));
          assert.equal(sent.length,1);
          if(adapter==='resend')assert.equal(sent[0].id,'atlas-budget-'+month+'-'+level);
          assert.equal(sent[0].subject,'China Atlas budget alert · 预算提醒');
          assert.equal(sent[0].sender,from);
          assert.equal(sent[0].recipient,owner);
          assert.ok(sent[0].text.includes(level+'%')&&sent[0].text.includes(month));
        }
      }
    });

    test(kind+' '+adapter+' reprices reported tokens in the overview without repeating monthly warnings',async t=>{
      const {env,send,admin,calls,recorded}=setup(t,kind,adapter);
      Object.assign(env,{DEEPSEEK_API_KEY:'fixture',ATLAS_BUDGET_EMAIL:owner,ATLAS_OUTPUT_USD_PER_MILLION:'0'});
      for(const [i,month] of ['2032-04','2032-05'].entries()){
        t.mock.timers.setTime(Date.UTC(2032,3+i,1));
        delete env.ATLAS_INPUT_USD_PER_MILLION;
        delete env.ATLAS_MONTHLY_USD;
        const response=await send('/api/language',{language:'it',reverse:false,text:'Un tè, per favore.'},{
          headers:{'x-atlas-device':crypto.randomUUID()},
          provider:async()=>Response.json({usage:{prompt_tokens:100,completion_tokens:4},
            choices:[{finish_reason:'stop',message:{content:'请给我一杯茶。'}}]})
        });
        assert.equal(response.status,200);
        assert.equal((await admin(recorded)).monthly.costNano,null);
        env.ATLAS_MONTHLY_USD='0.0001';
        // All spend comes from the same unpriced call. Only its rate changes.
        for(const [percent,levels,sent] of [[49,[],0],[50,[50],1],[80,[50,80],2],[100,[50,80,100],3],
          [49,[],3],[100,[50,80,100],3]]){
          env.ATLAS_INPUT_USD_PER_MILLION=String(percent/100);
          for(const {monthly} of await Promise.all([admin(recorded),admin(recorded)])){
            assert.equal(monthly.month,month);
            assert.equal(monthly.costNano,percent*1000);
            assert.equal(monthly.estimatedNano,monthly.costNano);
            assert.deepEqual(monthly.warnings,levels);
          }
          assert.equal(calls.length,3*i+sent);
        }
        for(const level of [50,80,100]){
          const matching=calls.filter(c=>c.text.includes(month)&&c.text.includes(level+'%'));
          assert.equal(matching.length,1);
          assert.equal(matching[0].recipient,owner);
          if(adapter==='resend')assert.equal(matching[0].id,'atlas-budget-'+month+'-'+level);
        }
      }
    });

    test(kind+' '+adapter+' does not warn on outstanding or missing-report reserves alone',async t=>{
      const {env,db,admin,calls,recorded}=setup(t,kind,adapter);
      Object.assign(env,{ATLAS_BUDGET_EMAIL:owner,ATLAS_MONTHLY_USD:'1',ATLAS_INPUT_USD_PER_MILLION:'1',
        ATLAS_OUTPUT_USD_PER_MILLION:'0',ATLAS_PROVIDER_MAX_INPUT_TOKENS:1000000});
      await admin(recorded);
      db.prepare("INSERT INTO atlas_spend_holds(id,period,feature,reserved_nano) VALUES('open',?,'text',1000000000)").run(now);
      db.prepare(`INSERT INTO atlas_usage(period,feature,calls,prompt,cached,completion,cost_nano,unpriced,unreported,uncertain_nano)
        VALUES(?,'photo',1,0,0,0,0,1,1,0)`).run(now);
      const {monthly}=await admin(recorded);
      assert.equal(monthly.estimatedReserveNano,1000000000);
      assert.equal(monthly.reservedNano,2000000000);
      assert.deepEqual(monthly.warnings,[]);
      assert.equal(calls.length,0);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_budget_alerts').get().n,0);
    });
  }

  test(kind+' retries an ambiguous Resend result with the identical key, code and body',async t=>{
    const {challenge,set,calls,logs}=setup(t,kind,'resend');
    set('lost');
    assert.equal((await challenge()).status,200);
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0],calls[1]);
    assert.deepEqual(logs,[]);
  });

  test(kind+' Resend waits once when the timed-out send is still running and reuses the exact request',async t=>{
    const {challenge,set,calls,times,logs,db}=setup(t,kind,'resend');
    const busy={status:409,name:'concurrent_idempotent_requests'};
    set('lost',busy,{id:crypto.randomUUID()});
    const response=await challenge();
    assert.ok(times[2]-times[1]>=200);
    assert.equal(response.status,200);
    assert.deepEqual(Object.keys(await response.json()),['nonce']);
    assert.equal(calls.length,3);
    assert.deepEqual(calls,[calls[0],calls[0],calls[0]]);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_challenges').get().n,1);
    assert.deepEqual(logs,[]);
    set(busy,busy);
    const refused=await challenge();
    assert.equal(refused.status,503);
    assert.deepEqual(await refused.json(),{error:'Request refused'});
    assert.equal(calls.length,5);
    assert.deepEqual(calls[3],calls[4]);
    assert.deepEqual(logs,[[busy.name]]);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_challenges').get().n,0);
  });

  for(const [status,name] of [[409,'invalid_idempotent_request'],[429,'rate_limit_exceeded'],
    [429,'daily_quota_exceeded'],[429,'monthly_quota_exceeded']]){
    test(kind+' Resend '+name+' is terminal and only its name reaches the log',async t=>{
      const {challenge,set,calls,logs,db}=setup(t,kind,'resend');
      set({status,name});
      const refused=await challenge();
      assert.equal(refused.status,503);
      assert.deepEqual(await refused.json(),{error:'Request refused'});
      assert.equal(calls.length,1);
      assert.deepEqual(logs,[[name]]);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_challenges').get().n,0);
    });
  }

  for(const adapter of ['resend','cloudflare']){
    test(kind+' '+adapter+' hides untrusted diagnostics and refuses missing or blank message IDs',async t=>{
      const {challenge,set,calls,logs,db}=setup(t,kind,adapter);
      set(adapter==='resend'?{status:409,name:'invalid_idempotent_request '+email}:{code:'E_DELIVERY_FAILED\n'+email},
        {},adapter==='resend'?{id:' '}:{messageId:' '});
      for(let i=0;i<3;i++){
        const response=await challenge();
        assert.equal(response.status,503);
        assert.deepEqual(await response.json(),{error:'Request refused'});
      }
      assert.equal(calls.length,3);
      assert.deepEqual(logs,[]);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_challenges').get().n,0);
    });
  }

  test(kind+' Resend only recovers uncertain alerts while the original key is still valid',async t=>{
    const api=setup(t,kind,'resend');
    const {admin,env,calls,recorded,set,logs}=api;
    await reachBudget(api);
    env.ATLAS_BUDGET_EMAIL=owner;
    set('truncated','lost',{status:409,name:'invalid_idempotent_request'},{status:429,name:'daily_quota_exceeded'});
    await admin(recorded);
    assert.equal(calls.length,4);
    assert.deepEqual(calls[0],calls[1]);
    assert.deepEqual(logs,[['invalid_idempotent_request'],['daily_quota_exceeded']]);
    // Only the explicit quota rejection releases the claim immediately.
    await admin(recorded);
    assert.equal(calls.length,5);
    assert.deepEqual(calls[4],calls[3]);
    t.mock.timers.tick(60000);
    await Promise.all([admin(recorded),admin(recorded)]);
    assert.equal(calls.length,6);
    assert.deepEqual(calls[5],calls[0]);
    t.mock.timers.tick(86400001);
    await admin(recorded);
    assert.equal(calls.length,6);
  });

  test(kind+' Resend does not replay an interrupted send after 24 hours',async t=>{
    const api=setup(t,kind,'resend');
    await reachBudget(api);
    api.env.ATLAS_BUDGET_EMAIL=owner;
    api.set('lost','lost');
    await api.admin(api.recorded);
    assert.equal(api.calls.length,4);
    t.mock.timers.tick(86400000);
    await api.admin(api.recorded);
    assert.equal(api.calls.length,4);
  });

  test(kind+' Cloudflare never retries a failed or interrupted budget warning, even after the old lease interval',async t=>{
    const api=setup(t,kind,'cloudflare');
    const {admin,db,env,calls,set,logs}=api;
    await reachBudget(api);
    env.ATLAS_BUDGET_EMAIL=owner;
    const claims=()=>db.prepare('SELECT level,lease FROM atlas_budget_alerts ORDER BY level').all().map(r=>[r.level,r.lease]);
    let duringSend;
    set(()=>{duringSend=claims();throw Object.assign(Error(owner),{code:'E_DELIVERY_FAILED'})},
      {code:'E_RECIPIENT_PLAN_RESTRICTED'},{code:'E_DAILY_LIMIT_EXCEEDED'});
    const report=await admin();
    assert.deepEqual(duringSend,[[50,0]]);
    assert.deepEqual(report.monthly.warnings,[50,80,100]);
    assert.ok(!JSON.stringify(report).includes(owner));
    assert.deepEqual(claims(),[[50,0],[80,0],[100,0]]);
    t.mock.timers.tick(86400001);
    await Promise.all([admin(),admin(),admin()]);
    assert.equal(calls.length,3);
    assert.deepEqual(logs,[['E_DELIVERY_FAILED'],['E_RECIPIENT_PLAN_RESTRICTED'],['E_DAILY_LIMIT_EXCEEDED']]);
  });
}

test('the worker needs only the email binding and mail diagnostics have just two code-only log sites',()=>{
  const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
  for(const file of ['sites/china-atlas-cloud/build.mjs','sites/china-atlas-cloud/worker.mjs','server/mailer.mjs','tests/service-fixture.mjs'])
    assert.doesNotMatch(read(file),/cloudflare:email|EmailMessage/);
  assert.doesNotMatch(read('server/identity.mjs'),/console\.|\.log\(/);
  assert.doesNotMatch(read('server/mailer.mjs').replace('console.warn(code)','').replace('console.warn(name)',''),/console\.|\.log\(/);
});
