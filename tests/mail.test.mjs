import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {service} from './service-fixture.mjs';

const email='guest@example.org',from='codes@example.org',owner='owner@example.org';
const methods={provider:'email',email,language:'zh'};
const now=Date.UTC(2032,3,1);
function setup(t,kind,provider){
  t.mock.timers.enable({apis:['Date'],now});
  const calls=[],secret=crypto.randomUUID();
  class RecordedMessage{
    constructor(sender,recipient,raw){Object.assign(this,{sender,recipient,raw})}
  }
  let outcome='sent';
  const api=service(t,kind,{
    ATLAS_IDENTITY_SECRET:crypto.randomUUID(),ATLAS_EMAIL_SIGN_IN:'1',ATLAS_MAIL_FROM:from,
    ATLAS_MAIL_PROVIDER:provider,ATLAS_ADMIN_KEY:crypto.randomUUID(),
    ...(provider==='resend'?{ATLAS_RESEND_API_KEY:secret}:{
      EmailMessage:RecordedMessage,ATLAS_EMAIL:{async send(message){
        assert.ok(message instanceof RecordedMessage);
        const {sender,recipient,raw}=message;
        assert.ok(raw.startsWith('From: '+sender+'\r\nTo: '+recipient+'\r\n'));
        const id=raw.match(/Message-ID: <([^@]+)@example.org>/)[1];
        const text=Buffer.from(raw.split('\r\n\r\n')[1],'base64').toString('utf8');
        calls.push({sender,recipient,text,id});
        if(outcome==='fail')throw Error(raw);
      }}
    })
  });
  async function recorded(url,options){
    assert.equal(provider,'resend');
    assert.equal(url,'https://api.resend.com/emails');
    assert.equal(options.method,'POST');
    assert.equal(options.redirect,'error');
    assert.ok(options.signal instanceof AbortSignal);
    assert.equal(options.headers.Authorization,'Bearer '+secret);
    const body=JSON.parse(options.body);
    assert.equal(body.to.length,1);
    assert.ok(body.subject.includes('China Atlas'));
    calls.push({sender:body.from,recipient:body.to[0],text:body.text,id:options.headers['Idempotency-Key']});
    if(outcome==='fail')return Response.json({message:body.text},{status:422});
    if(outcome==='lost'){outcome='sent';throw Error(options.body)}
    return Response.json({id:crypto.randomUUID()});
  }
  const challenge=()=>api.sync('challenge',{...methods,device:crypto.randomUUID()},{provider:recorded});
  const submit=(nonce,code)=>api.sync('signIn',{...methods,nonce,code,device:crypto.randomUUID()});
  return {...api,calls,challenge,submit,recorded,set:value=>{outcome=value}};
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
      const {calls,challenge,submit,db,status}=setup(t,kind,adapter);
      async function issue(){
        const response=await challenge();
        assert.equal(response.status,200);
        const {nonce}=await response.json();
        const {recipient,sender,text,id}=calls.at(-1);
        assert.equal(recipient,email);assert.equal(sender,from);
        assert.match(id,/^atlas-code-[a-f0-9]{64}$/);
        assert.match(text,/10 minutes/);assert.match(text,/10 分钟/);
        const code=text.match(/\b[0-9]{6}\b/)[0];
        const row=db.prepare('SELECT * FROM atlas_challenges').get();
        assert.equal(row.expires,Date.now()+600000);
        assert.equal(row.proof.length,64);
        assert.ok(!Object.values(row).includes(code)&&!JSON.stringify(row).includes(email));
        return {nonce,code,id};
      }
      const a=await issue(),b=await issue();
      assert.notEqual(a.id,b.id);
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
    });

    test(kind+' '+adapter+' returns a private 503 and removes the undelivered challenge',async t=>{
      const {calls,db,challenge,set}=setup(t,kind,adapter);
      set('fail');
      const response=await challenge();
      assert.equal(response.status,503);
      assert.deepEqual(await response.json(),{error:'Request refused'});
      assert.equal(calls.length,1);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_challenges').get().n,0);
    });

    test(kind+' '+adapter+' sends one warning per monthly level to the configured recipient only',async t=>{
      const {env,admin,db,calls,recorded}=setup(t,kind,adapter);
      Object.assign(env,{ATLAS_MONTHLY_USD:'1',ATLAS_INPUT_USD_PER_MILLION:'1',ATLAS_OUTPUT_USD_PER_MILLION:'1'});
      await admin(recorded);
      const spend=()=>db.prepare("INSERT INTO atlas_usage(period,feature,calls,prompt,cached,completion,cost_nano,unpriced,unreported,uncertain_nano) VALUES(?,'helper',1,1000000,0,0,1000000000,0,0,0)").run(Date.now());
      spend();await admin(recorded);
      assert.equal(calls.length,0);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_budget_alerts').get().n,0);
      env.ATLAS_BUDGET_EMAIL=owner;
      for(const [i,month] of ['2032-04','2032-05'].entries()){
        if(i){t.mock.timers.setTime(Date.UTC(2032,4,1));spend()}
        await Promise.all([admin(recorded),admin(recorded),admin(recorded)]);
        assert.equal(calls.length,3*(i+1));
        for(const level of [50,80,100]){
          const sent=calls.filter(c=>c.id==='atlas-budget-'+month+'-'+level);
          assert.equal(sent.length,1);
          assert.equal(sent[0].recipient,owner);
          assert.ok(sent[0].text.includes(level+'%')&&sent[0].text.includes(month));
        }
      }
    });
  }

  test(kind+' retries an ambiguous Resend result with the identical key, code and body',async t=>{
    const {challenge,set,calls}=setup(t,kind,'resend');
    set('lost');
    assert.equal((await challenge()).status,200);
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0],calls[1]);
  });
}

test('the worker build supplies the EmailMessage constructor and mail never logs requests',()=>{
  const read=name=>readFileSync(new URL('../'+name,import.meta.url),'utf8');
  assert.match(read('sites/china-atlas-cloud/build.mjs'),/import \{ EmailMessage \} from 'cloudflare:email'/);
  for(const file of ['server/mailer.mjs','server/identity.mjs'])assert.doesNotMatch(read(file),/console\.|\.log\(/);
});
