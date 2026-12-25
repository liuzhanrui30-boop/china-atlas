import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync,readdirSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {saved} from './helper-replan-cases.mjs';
import {network,digest} from '../server/access.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {migrations,migrate,service} from './service-fixture.mjs';

const day=86400000;
const start=Date.parse('2032-05-12T10:01:02Z');
const text={language:'it',reverse:false,text:'Un tè, per favore.'};
const photo={language:'en',jpeg:readFileSync(new URL('../assets/sights/army.jpg',import.meta.url)).toString('base64')};
const ask={language:'en',messages:[{role:'user',content:'Can I pay by card?'}]};
const paths={text:'/api/language',photo:'/api/sign',helper:'/api/plan'};
const items=[{original:'入口',translated:'Entrance'}];
// Synthetic, offline provider-format fixture. No production prices or traffic.
const usage={prompt_tokens:112,prompt_cache_hit_tokens:64,prompt_cache_miss_tokens:48,
  completion_tokens:23,completion_tokens_details:{reasoning_tokens:7},total_tokens:135};
const rates={ATLAS_INPUT_USD_PER_MILLION:'1.125',ATLAS_CACHED_INPUT_USD_PER_MILLION:'0.125',
  ATLAS_OUTPUT_USD_PER_MILLION:'2.375'};
const answer=(feature,stats=usage)=>Response.json({usage:stats,choices:[{finish_reason:'stop',
  message:{content:feature==='photo'?JSON.stringify({items}):feature==='text'?'请给我一杯茶。':'Check with the shop.'}}]});
const parallel=(n,run)=>Promise.all(Array.from({length:n},(_,i)=>run(i)));
function accepted(responses,n) {
  assert.equal(responses.filter(r=>r.status===200).length,n);
  assert.equal(responses.filter(r=>r.status===429).length,responses.length-n);
}
async function reason(response,code) {
  assert.equal(response.status,429);
  const body=await response.json();
  assert.equal(body.code,code);
  return body.error;
}

function setup(t,kind,settings={}) {
  t.mock.timers.enable({apis:['Date'],now:start});
  const api=service(t,kind,{DEEPSEEK_API_KEY:'fixture',ATLAS_ADMIN_KEY:crypto.randomUUID(),
    ATLAS_IDENTITY_SECRET:randomBytes(32).toString('hex'),...settings});
  const {send,sync,db}=api;
  async function create(paid=false,ip) {
    const resp=await sync('create',{device:crypto.randomUUID()},{ip});
    assert.equal(resp.status,200);
    const {room,token}=await resp.json();
    db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),room,'google');
    if(paid)db.prepare('INSERT INTO atlas_entitlements VALUES(?,?,?,?,?,?,?)')
      .run('play',crypto.randomUUID(),'subscription',room,'active',Date.now()+90*day,Date.now());
    return {token,room};
  }
  function call(feature,{token,device,ip,provider,headers,signal,language='en'}={}) {
    const data=feature==='helper'?{...ask,language,token}:feature==='text'?text:photo;
    return send(paths[feature],data,{ip,signal,provider:provider??(()=>answer(feature)),headers:{
      ...token&&feature!=='helper'?{authorization:'Bearer '+token}:{},
      ...device?{'x-atlas-device':device}:{},'accept-language':language,...headers
    }});
  }
  return {...api,create,call};
}

test('0011 initializes alone and upgrades a populated 0010 database through both migration paths',t=>{
  const latest='0011_usage.sql';
  const scripts=readdirSync(migrations).filter(f=>f.endsWith('.sql')&&f!==latest).sort();
  for(const kind of ['standalone','local','worker']){
    const db=new DatabaseSync(':memory:');
    t.after(()=>db.close());
    if(kind!=='standalone'){
      migrate(db,scripts);
      db.exec(`INSERT INTO atlas_travelers(digest,home,room,revision,code,free_used,store_ref)
        VALUES('digest','home','home',17,'trip',4,'store');
        INSERT INTO atlas_sessions VALUES('session','home',42);
        INSERT INTO atlas_limits VALUES('provider',123,37);
        INSERT INTO atlas_entitlements VALUES('play','purchase','product','home','grace',1234,5);`);
    }
    if(kind==='local')localDatabase(db);
    else migrate(db,[latest]);
    for(const table of ['atlas_usage','atlas_translation_slots','atlas_spend_holds','atlas_budget_alerts'])
      assert.equal(db.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
    if(kind==='standalone')continue;
    assert.deepEqual(Object.values(db.prepare('SELECT revision,code,free_used,store_ref FROM atlas_travelers').get()),[17,'trip',4,'store']);
    assert.equal(db.prepare('SELECT used FROM atlas_limits').get().used,37);
    assert.equal(db.prepare('SELECT digest FROM atlas_sessions').get().digest,'session');
    assert.equal(db.prepare('SELECT state FROM atlas_entitlements').get().state,'grace');
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  }
});

test('equivalent IPv6 networks and IPv4-mapped sockets share a counter',()=>{
  assert.equal(network('2001:db8::1234'),network('2001:0DB8:0:0:ab::5'));
  assert.notEqual(network('2001:db8::1'),network('2001:db8:0:1::1'));
  assert.equal(network('::ffff:192.0.2.4'),network('192.0.2.4'));
  assert.equal(network('::ffff:c000:204'),'192.0.2.4');
});

for(const kind of ['local','worker']){
  test(kind+' 100 guests behind one address each get a text and photo, with 60 parallel signups per hour',async t=>{
    const {sync,call,db}=setup(t,kind);
    const guests=Array.from({length:100},()=>({device:crypto.randomUUID()}));
    for(const feature of ['text','photo'])accepted(await Promise.all(guests.map(g=>call(feature,g))),100);
    const accounts=await Promise.all(guests.map(g=>sync('create',g)));
    accepted(accounts,60);
    const summary=JSON.stringify(db.prepare('SELECT * FROM atlas_limits').all());
    assert.ok(!summary.includes('192.0.2.1')&&!summary.includes(guests[0].device));
    assert.equal(db.prepare('SELECT COUNT(DISTINCT subject) n FROM atlas_translation_slots').get().n,100);
    t.mock.timers.tick(3600000);
    assert.equal((await sync('create',guests[80])).status,200);
  });

  test(kind+' per-address API limit is 600, includes reads and resists forwarded address rotation',async t=>{
    const {send,env,db}=setup(t,kind,{ATLAS_IDENTITY_SECRET:randomBytes(32).toString('hex')});
    const get=(i,ip='2001:db8:0:1::'+(i+1).toString(16))=>send('/api/plan/status',undefined,
      {ip,headers:{'x-forwarded-for':'192.0.2.'+i,...kind==='local'?{'cf-connecting-ip':'192.0.2.'+i}:{}}});
    accepted(await parallel(606,get),600);
    assert.equal((await get(0,'2001:db8:0:2::1')).status,200);
    env.ATLAS_REQUESTS_PER_ADDRESS_MINUTE=3;
    t.mock.timers.tick(60000);
    accepted(await parallel(10,get),3);
    assert.doesNotMatch(JSON.stringify(db.prepare('SELECT * FROM atlas_limits').all()),/2001:db8|192\.0\.2\./);
  });

  test(kind+' signup device, global and configurable /64 address limits hold in parallel',async t=>{
    const {sync,env}=setup(t,kind,{ATLAS_SIGNUPS_PER_ADDRESS_HOUR:3});
    const create=(ip,device=crypto.randomUUID())=>sync('create',{device},{ip});
    accepted(await parallel(10,i=>create('2001:db8:1:2::'+(i+1))),3);
    const device=crypto.randomUUID();
    accepted(await parallel(10,i=>create('192.0.2.'+(i+1),device)),4);
    t.mock.timers.tick(60000);
    env.ATLAS_SIGNUPS_PER_ADDRESS_HOUR=200;
    accepted(await parallel(155,()=>create('192.0.2.200')),150);
  });

  test(kind+' sign-in challenge and email controls allow a hotel and honor address settings',async t=>{
    const {sync,env}=setup(t,kind,{ATLAS_IDENTITY_SECRET:randomBytes(32).toString('hex'),ATLAS_EMAIL_SIGN_IN:'1',
      ATLAS_MAILER:{send:async()=>{}}});
    const request=i=>sync('challenge',{device:crypto.randomUUID(),provider:'email',email:'guest'+i+'@example.org'});
    accepted(await parallel(100,request),100);
    t.mock.timers.tick(3600000);
    env.ATLAS_EMAILS_PER_ADDRESS_HOUR=3;
    accepted(await parallel(8,request),3);
    t.mock.timers.tick(3600000);
    env.ATLAS_CHALLENGES_PER_ADDRESS_10_MIN=2;
    accepted(await parallel(8,request),2);
  });

  for(const feature of ['text','photo']){
    test(kind+' '+feature+' defaults hold in parallel for guests, accounts, two sessions and members',async t=>{
      const {call,create,db}=setup(t,kind);
      const guest={device:crypto.randomUUID()},account=await create(),member=await create(true);
      const other=randomBytes(32).toString('hex');
      db.prepare('INSERT INTO atlas_sessions VALUES(?,?,?)').run(await digest(other),account.room,Date.now()+day);
      const [small,normal,paid]=feature==='text'?[5,30,90]:[1,5,15];
      accepted(await parallel(small+4,i=>call(feature,{...guest,ip:'192.0.2.'+(i+1)})),small);
      accepted(await parallel(normal+4,i=>call(feature,{token:i%2?other:account.token,device:crypto.randomUUID()})),normal);
      accepted(await parallel(paid+4,()=>call(feature,member)),paid);
      assert.match(await reason(await call(feature,{...member,language:'zh'}),feature+'_limit'),/翻译次数/);
      assert.equal((await call(feature,{token:other})).status,429);
      assert.equal((await call(feature,{token:'bad'})).status,401);
      assert.equal((await call(feature,{device:'bad'})).status,400);
      const rows=JSON.stringify(db.prepare('SELECT * FROM atlas_translation_slots').all());
      assert.ok(!rows.includes(guest.device)&&!rows.includes(account.token));
      t.mock.timers.tick(day);
      assert.equal((await call(feature,guest)).status,200);
      assert.equal((await call(feature,account)).status,200);
    });

    test(kind+' '+feature+' holds are exclusive, refund failures, and account deletion clears only personal usage',async t=>{
      const key=feature.toUpperCase();
      const {call,create,db,sync}=setup(t,kind,{...rates,['ATLAS_DEVICE_'+key+'_DAILY']:1,
        ['ATLAS_ACCOUNT_'+key+'_DAILY']:1,['ATLAS_MEMBER_'+key+'_DAILY']:1});
      for(const user of [{device:crypto.randomUUID()},await create(),await create(true)]){
        const entered=Promise.withResolvers(),release=Promise.withResolvers();
        const hold=call(feature,{...user,provider:async(_url,options)=>{
          assert.ok(!options.body.includes(user.token??user.device));
          entered.resolve();await release.promise;
          return Response.json({usage,choices:[{finish_reason:'length'}]});
        }});
        await entered.promise;
        accepted(await parallel(6,()=>call(feature,user)),0);
        release.resolve();
        assert.equal((await hold).status,502);
        assert.equal((await call(feature,user)).status,200);
        await reason(await call(feature,user),feature+'_limit');
        if(user.token)assert.equal((await sync('delete',{token:user.token})).status,200);
      }
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,1);
      assert.equal(db.prepare('SELECT calls FROM atlas_usage').get().calls,6);
    });
  }

  test(kind+' cancellation, deletion and changes in membership cannot spend an extra personal slot',async t=>{
    const {call,create,sync,db,admin}=setup(t,kind,{...rates,ATLAS_ACCOUNT_TEXT_DAILY:1,ATLAS_MEMBER_TEXT_DAILY:2});
    const account=await create(true);
    const cancel=new AbortController();
    let aborted=false;
    const result=await call('text',{...account,signal:cancel.signal,provider:(_url,options)=>{
      cancel.abort();aborted=options.signal.aborted;return answer('text');
    }});
    assert.equal(aborted,true);
    if(kind==='local')assert.equal(result,undefined);
    else assert.equal(result.status,408);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,0);
    db.exec("UPDATE atlas_entitlements SET state='grace'");
    accepted(await parallel(5,()=>call('text',account)),2);
    db.exec('UPDATE atlas_entitlements SET member_until=1');
    await reason(await call('text',account),'text_limit');
    const deleted=await call('photo',{...account,provider:async()=>{
      assert.equal((await sync('delete',{token:account.token})).status,200);
      return answer('photo');
    }});
    assert.equal(deleted.status,401);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,0);
    assert.equal((await admin()).monthly.costNano,466500);
  });

  for(const feature of ['text','photo']){
    for(const ending of ['expired','revoked'])test(kind+' '+feature+' session '+ending+' during the provider call never uses the guest allowance',async t=>{
      const {call,create,db,sync,admin}=setup(t,kind,{...rates,ATLAS_DEVICE_TEXT_DAILY:1,ATLAS_DEVICE_PHOTO_DAILY:1});
      const owner=await create(),token=randomBytes(32).toString('hex'),device=crypto.randomUUID();
      db.prepare('INSERT INTO atlas_sessions VALUES(?,?,?)').run(await digest(token),owner.room,start+1000);
      let sent=0;
      const response=await call(feature,{token,device,provider:async()=>{
        sent++;
        if(ending==='expired')t.mock.timers.tick(1001);
        else assert.equal((await sync('signOut',{token})).status,200);
        return answer(feature);
      }});
      assert.equal(response.status,401);
      assert.equal((await call(feature,{token,device})).status,401);
      assert.equal(sent,1);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,0);
      assert.equal((await admin()).monthly.costNano,116625,'bill the completed provider call');
      assert.equal((await call(feature,{device})).status,200);
      await reason(await call(feature,{device}),feature+'_limit');
      assert.equal((await call(feature,owner)).status,200);
    });
  }

  test(kind+' mail identity, installation, global and challenge device limits remain independent',async t=>{
    const {sync}=setup(t,kind,{ATLAS_IDENTITY_SECRET:randomBytes(32).toString('hex'),ATLAS_EMAIL_SIGN_IN:'1',
      ATLAS_GOOGLE_CLIENT_ID:'fixture',ATLAS_MAILER:{send:async()=>{}}});
    const device=crypto.randomUUID();
    const mail=(i,fields)=>sync('challenge',{provider:'email',email:'fixture'+i+'@example.org',device:crypto.randomUUID(),...fields});
    accepted(await parallel(10,()=>mail(0)),4);
    accepted(await parallel(16,i=>mail(i+1,{device})),8);
    t.mock.timers.tick(3600000);
    accepted(await parallel(104,i=>mail(i+50)),100);
    accepted(await parallel(20,()=>sync('challenge',{device,provider:'google'})),15);
  });

  test(kind+' independent daily call budgets count failed attempts and leave the helper available',async t=>{
    const {call,create,admin}=setup(t,kind,{ATLAS_DAILY_TEXT_CALLS:3,ATLAS_DAILY_PHOTO_CALLS:2,ATLAS_DAILY_REQUEST_LIMIT:4});
    const user=await create(true);
    assert.equal((await call('text',{...user,provider:()=>{throw Error('offline')}})).status,502);
    for(const [feature,n] of [['text',2],['photo',2],['helper',4]]){
      let sent=0;
      accepted(await parallel(9,()=>call(feature,{...user,provider:()=>{sent++;return answer(feature)}})),n);
      assert.equal(sent,n);
      assert.match(await reason(await call(feature,user),'service_limit'),/busy/);
    }
    const {daily,monthly}=await admin();
    assert.deepEqual(daily.map(r=>[r.feature,r.calls,r.limit]),[['helper',4,4],['text',3,3],['photo',2,2]]);
    assert.equal(monthly.ceilingNano,null);
    assert.equal(monthly.costNano,null);
    assert.ok(daily.every(r=>r.costNano===null));
    t.mock.timers.tick(day);
    for(const feature of ['text','photo','helper'])assert.equal((await call(feature,user)).status,200);
  });

  for(const language of ['en','zh'])
    test(kind+' personal, service, monthly and busy refusals stay distinct for a member · '+language,async t=>{
      const {create,call,env,db}=setup(t,kind,rates);
      const member={...await create(true),language};
      const askAgain=()=>call('helper',member);
      assert.equal((await askAgain()).status,200);
      const errors=[];
      for(const [setting,limit,code,en,zh] of [
        ['ATLAS_DAILY_QUESTION_LIMIT',1,'fair_use','You’ve reached today’s question limit. Try again after midnight UTC.','今天的提问已达上限。请在 UTC 零点后重试。'],
        ['ATLAS_DAILY_REQUEST_LIMIT',1,'service_limit','The service is busy. The daily service limit resets at midnight UTC.','服务繁忙。每日服务额度将在 UTC 零点重置。'],
        ['ATLAS_MONTHLY_USD','0','monthly_limit','The monthly spending limit has been reached. Try again next month.','本月服务预算已达上限。请下月再试。'],
        ['ATLAS_REQUESTS_PER_ADDRESS_MINUTE',1,'busy','The service is busy. Try again later.','服务繁忙，请稍后重试。']
      ]){
        env[setting]=limit;
        const message=await reason(await askAgain(),code);
        assert.equal(message,language==='zh'?zh:en);
        errors.push(message);
        delete env[setting];
      }
      assert.equal(new Set(errors).size,4);
      assert.equal(db.prepare('SELECT free_used FROM atlas_travelers').get().free_used,0);
      assert.equal(db.prepare('SELECT calls FROM atlas_usage').get().calls,1);
      assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds').get().n,0);
    });

  test(kind+' accounts for each tool round, text, photo and billable errors without content or identity',async t=>{
    const {call,create,db,admin,send}=setup(t,kind,rates);
    const account=await create();
    let count=0;
    const tool=()=>Response.json({usage,choices:[{finish_reason:'tool_calls',message:{content:'',tool_calls:[
      {type:'function',id:'round',function:{name:'lookup_guide',arguments:JSON.stringify({topic:'Payments'})}}
    ]}}]});
    assert.equal((await call('helper',{...account,provider:()=>count++?answer('helper'):tool()})).status,200);
    for(const feature of ['text','photo'])assert.equal((await call(feature,account)).status,200);
    const failed=await call('photo',{...account,provider:()=>Response.json({usage,error:'rejected'},{status:500})});
    assert.equal(failed.status,502);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,2);
    assert.equal((await send('/manage/overview')).status,404);
    const {daily,monthly}=await admin();
    // 48 misses × 1125 + 64 hits × 125 + 23 outputs × 2375 nanodollars.
    assert.deepEqual(daily.map(r=>[r.feature,r.prompt,r.cached,r.completion,r.costNano]),
      [['helper',224,128,46,233250],['text',112,64,23,116625],['photo',224,128,46,233250]]);
    assert.equal(monthly.costNano,583125);
    assert.equal(monthly.pending,0);
    const rows=db.prepare('SELECT * FROM atlas_usage').all();
    assert.equal(rows.length,3);
    assert.ok(rows.every(row=>row.period===Math.floor(start/day)*day));
    for(const secret of [account.token,account.room,text.text,items[0].original,ask.messages[0].content])
      assert.ok(!JSON.stringify(rows).includes(secret));
    assert.deepEqual(db.prepare('SELECT * FROM atlas_spend_holds').all(),[]);
    t.mock.timers.tick(day);
    assert.equal((await admin()).monthly.costNano,583125);
    assert.ok((await admin()).daily.every(row=>row.prompt===0&&row.calls===0));
  });

  test(kind+' every long Chinese trip round reserves the complete outgoing UTF-8 body and output cap',async t=>{
    const {create,send,db,admin}=setup(t,kind,{...rates,ATLAS_MONTHLY_USD:'1'});
    const {token}=await create(true);
    const trip=saved(['beijing','xian','chengdu','shanghai','suzhou','hangzhou'],24,'2033-04-01');
    const messages=Array.from({length:11},(_,i)=>({role:i%2?'assistant':'user',
      content:i===10?'请查看这趟行程，哪天适合去博物馆？':'雨天出门要注意台阶，下午早点回酒店。'.repeat(75)}));
    const holds=[];
    const response=await send(paths.helper,{token,trip,messages,language:'zh'},{provider:(_url,options)=>{
      const body=JSON.parse(options.body);
      const bytes=Buffer.byteLength(options.body,'utf8');
      const reserved=db.prepare('SELECT reserved_nano AS value FROM atlas_spend_holds').get().value;
      holds.push({reserved,bytes,chars:options.body.length,cap:body.max_tokens,tools:body.tools.length,
        last:body.messages.at(-1).role});
      if(holds.length===1)return Response.json({usage:{prompt_tokens:12345,completion_tokens:61},
        choices:[{finish_reason:'tool_calls',message:{content:'',tool_calls:[
          {type:'function',id:'days',function:{name:'read_trip',arguments:'{}'}}
        ]}}]});
      return Response.json({usage:{prompt_tokens:14876,completion_tokens:105},
        choices:[{finish_reason:'stop',message:{content:'先查看各馆的开放日期。'}}]});
    }});
    assert.equal(response.status,200);
    assert.deepEqual(holds.map(h=>h.last),['user','tool']);
    assert.ok(holds[1].bytes>holds[0].bytes);
    const settled=[12345*1125+61*2375,14876*1125+105*2375];
    for(const [i,h] of holds.entries()){
      assert.ok(h.tools>0&&h.bytes>h.chars+20000);
      assert.equal(h.reserved,(h.bytes+64)*1125+h.cap*2375);
      assert.ok(h.reserved>=settled[i]);
    }
    assert.equal((await admin()).monthly.costNano,settled[0]+settled[1]);
  });

  test(kind+' small ceiling fits parallel text calls, holds only actual request bounds after interruption and keeps the photo maximum',async t=>{
    const prices={ATLAS_INPUT_USD_PER_MILLION:'0.001',ATLAS_CACHED_INPUT_USD_PER_MILLION:'0.002',
      ATLAS_OUTPUT_USD_PER_MILLION:'0.003',ATLAS_MONTHLY_USD:'0.000020'};
    const {create,call,send,db,admin,env}=setup(t,kind,prices);
    const user=await create(true),release=Promise.withResolvers();
    const inputs=['请从南门进。','左转后直行，注意脚下。'.repeat(12),'下一站可以换乘地铁吗？'.repeat(20)];
    const entries=inputs.map(()=>Promise.withResolvers());
    const amounts=[];
    const calls=inputs.map((value,i)=>send(paths.text,{...text,text:value,reverse:true},{
      headers:{authorization:'Bearer '+user.token},provider:async(_url,options)=>{
        const request=JSON.parse(options.body);
        amounts[i]=(Buffer.byteLength(options.body,'utf8')+64)*2+request.max_tokens*3;
        entries[i].resolve();
        await release.promise;
        if(i===0)throw Error('interrupted');
        return answer('text');
      }
    }));
    try{
      // A refused call must fail the test instead of leaving a pending barrier.
      await Promise.all(entries.map((e,i)=>Promise.race([e.promise,calls[i]])));
      assert.equal(amounts.filter(Boolean).length,3);
      const rows=db.prepare('SELECT reserved_nano FROM atlas_spend_holds ORDER BY reserved_nano').all();
      assert.deepEqual(rows.map(r=>r.reserved_nano),amounts);
      assert.ok(amounts.every(a=>a>=48+64*2+23*3));
      assert.equal((await admin()).monthly.reservedNano,amounts.reduce((a,b)=>a+b));
      await reason(await call('photo',user),'monthly_limit');
    }finally{release.resolve()}
    const results=await Promise.all(calls);
    assert.deepEqual(results.map(r=>r.status),[502,200,200]);
    assert.equal((await admin()).monthly.reservedNano,amounts[0]);
    assert.equal(db.prepare("SELECT cost_nano FROM atlas_usage WHERE feature='text'").get().cost_nano,2*(48+64*2+23*3));
    assert.equal((await call('text',user)).status,200);
    env.ATLAS_MONTHLY_USD='1';
    let photoHold;
    assert.equal((await call('photo',{...user,provider:()=>{
      photoHold=db.prepare('SELECT reserved_nano value FROM atlas_spend_holds').get().value;
      return answer('photo');
    }})).status,200);
    assert.equal(photoHold,1048576*2+1200*3);
  });

  // A stub with a hard 112-token input limit and zero-priced output. Every
  // answer consumes exactly 112,000 nanodollars, one tenth of the test ceiling.
  const budget={ATLAS_INPUT_USD_PER_MILLION:'1',ATLAS_OUTPUT_USD_PER_MILLION:'0',
    ATLAS_PROVIDER_MAX_INPUT_TOKENS:112,ATLAS_MONTHLY_USD:'0.001120000'};
  test(kind+' UTC month shares and 50/80/100 warnings are atomic across all functions and sessions',async t=>{
    const notices=[];
    const {call,create,db,admin,env}=setup(t,kind,{...budget,ATLAS_MAILER:{
      sendBudgetWarning:async message=>{notices.push(message)}
    }});
    const account=await create(),member=await create(true);
    accepted(await parallel(5,()=>call('text',account)),5);
    assert.deepEqual((await admin()).monthly.warnings,[50]);
    accepted(await parallel(10,()=>call('text',account)),3);
    assert.deepEqual((await admin()).monthly.warnings,[50,80]);
    assert.equal((await admin()).monthly.costNano,896000);
    for(const feature of ['helper','text','photo']){
      const message=await reason(await call(feature,{...account,language:'zh'}),'monthly_limit');
      assert.match(message,/本月/);
    }
    await reason(await call('text',{device:crypto.randomUUID()}),'monthly_limit');
    const features=['photo','helper','text'];
    accepted(await parallel(9,i=>call(features[i%3],member)),2);
    for(const feature of features)assert.match(await reason(await call(feature,member),'monthly_limit'),/monthly spending limit/);
    const views=await parallel(4,admin);
    assert.deepEqual(views[0].monthly.warnings,[50,80,100]);
    assert.equal(views[0].monthly.costNano,1120000);
    assert.equal(views[0].monthly.reservedNano,0);
    assert.deepEqual(notices.map(n=>n.level).sort((a,b)=>a-b),[50,80,100]);
    assert.ok(notices.every(n=>n.month==='2032-05'&&n.idempotencyKey==='atlas-budget-2032-05-'+n.level));
    assert.equal(db.prepare('SELECT free_used FROM atlas_travelers WHERE home=?').get(account.room).free_used,0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds').get().n,0);
    t.mock.timers.setTime(Date.parse('2032-06-01T00:00:00Z'));
    assert.equal((await admin()).monthly.costNano,0);
    env.ATLAS_FREE_STOP_PERCENT=50;env.ATLAS_ALL_STOP_PERCENT=70;
    accepted(await parallel(10,()=>call('text',account)),5);
    accepted(await parallel(10,()=>call('text',member)),2);
    assert.deepEqual(notices.map(n=>n.month),['2032-05','2032-05','2032-05','2032-06']);
  });

  test(kind+' a pending provider call reserves dollars, failures keep unknown charges and refund the person',async t=>{
    const {call,create,db,admin}=setup(t,kind,{...budget,ATLAS_MONTHLY_USD:'0.000112',ATLAS_MEMBER_PHOTO_DAILY:1});
    const member=await create(true);
    const entered=Promise.withResolvers(),release=Promise.withResolvers();
    const post=call('photo',{...member,provider:async()=>{
      entered.resolve();await release.promise;throw Error('response lost');
    }});
    await entered.promise;
    assert.equal((await admin()).monthly.reservedNano,112000);
    accepted(await parallel(6,()=>call('helper',member)),0);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM atlas_limits WHERE bucket='provider'").get().n,0);
    release.resolve();
    assert.equal((await post).status,502);
    const after=(await admin()).monthly;
    assert.equal(after.costNano,null);assert.equal(after.unreported,1);assert.equal(after.reservedNano,112000);
    await reason(await call('photo',member),'monthly_limit');
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,0);
  });

  test(kind+' an abandoned reservation survives a worker restart and expires financially at month rollover',async t=>{
    const {call,create,db,admin}=setup(t,kind,budget);
    const member=await create(true);
    db.prepare('INSERT INTO atlas_spend_holds VALUES(?,?,?,?)').run('orphan',Math.floor(start/day)*day,'text',1120000);
    db.prepare('INSERT INTO atlas_translation_slots VALUES(?,?,?,?,?)').run('old','account:'+member.room,'text',Math.floor(start/day)*day,start+75000);
    t.mock.timers.tick(76000);
    await reason(await call('text',member),'monthly_limit');
    assert.equal((await admin()).monthly.pending,1);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_translation_slots').get().n,0);
    t.mock.timers.setTime(Date.parse('2032-06-01T00:00:00Z'));
    assert.equal((await call('text',member)).status,200);
    assert.equal((await admin()).monthly.pending,0);
  });

  test(kind+' exact settlement frees unused reserves and a late reply stays on its UTC admission day',async t=>{
    const {call,create,admin,db}=setup(t,kind,{...budget,ATLAS_MONTHLY_USD:'0.000168'});
    const member=await create(true);
    t.mock.timers.setTime(Date.parse('2032-05-31T23:59:59Z'));
    const small=()=>answer('text',{prompt_tokens:56,completion_tokens:5});
    assert.equal((await call('text',{...member,provider:small})).status,200);
    assert.equal((await admin()).monthly.costNano,56000);
    assert.equal((await call('text',{...member,provider:()=>{
      t.mock.timers.tick(2000);return answer('text');
    }})).status,200);
    assert.equal((await admin()).monthly.costNano,0);
    const row=db.prepare('SELECT * FROM atlas_usage').get();
    assert.equal(row.period,Date.parse('2032-05-31T00:00Z'));
    assert.equal(row.cost_nano,168000);
  });

  test(kind+' no mailer is a no-op, rejected sends retry with one stable key and no duplicate claims',async t=>{
    const {call,create,admin,env,db}=setup(t,kind,budget);
    const user=await create();
    accepted(await parallel(5,()=>call('text',user)),5);
    assert.deepEqual((await admin()).monthly.warnings,[50]);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_budget_alerts').get().n,0);
    const attempts=[];
    env.ATLAS_MAILER={sendBudgetWarning:async msg=>{attempts.push(msg);if(attempts.length===1)throw Error('offline')}};
    await admin();
    await parallel(6,admin);
    assert.equal(attempts.length,2);
    assert.deepEqual(attempts[0],attempts[1]);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_budget_alerts').get().n,1);
  });

  test(kind+' an interrupted alert lease is retried once after expiry',async t=>{
    const {call,create,admin,env,db}=setup(t,kind,budget);
    const user=await create();
    accepted(await parallel(5,()=>call('text',user)),5);
    db.prepare('INSERT INTO atlas_budget_alerts VALUES(?,?,?)').run('2032-05',50,start+60000);
    const sent=[];
    env.ATLAS_MAILER={sendBudgetWarning:async alert=>sent.push(alert)};
    await admin();
    assert.equal(sent.length,0);
    t.mock.timers.tick(60000);
    await parallel(5,admin);
    assert.deepEqual(sent,[{month:'2032-05',level:50,idempotencyKey:'atlas-budget-2032-05-50'}]);
  });

  test(kind+' adding a ceiling prices earlier tokens once and revalues only the estimates on later rate changes',async t=>{
    const {create,call,admin,env}=setup(t,kind);
    const member=await create(true);
    assert.equal((await call('text',member)).status,200);
    assert.equal((await admin()).monthly.costNano,null);

    // 48 misses, 64 hits and 23 output tokens cost 116,625. The next text
    // reservation needs 112 × 1125 + 768 × 2375 = 1,950,000 nanodollars.
    Object.assign(env,rates,{ATLAS_PROVIDER_MAX_INPUT_TOKENS:112,ATLAS_MONTHLY_USD:'0.002066624'});
    const before=await admin();
    assert.equal(before.monthly.blocked,false);
    assert.equal(before.monthly.estimatedNano,116625);
    assert.equal(before.monthly.costNano,116625);
    await reason(await call('text',member),'monthly_limit');
    env.ATLAS_MONTHLY_USD='0.002066625';
    accepted(await parallel(8,()=>call('text',member)),1);
    assert.equal((await admin()).monthly.costNano,233250);

    // The original estimate changes to 181,000. The priced call stays at
    // 116,625 and the new maximum is 112 × 2000 + 768 × 3000 = 2,528,000.
    Object.assign(env,{ATLAS_INPUT_USD_PER_MILLION:'2',ATLAS_CACHED_INPUT_USD_PER_MILLION:'0.25',
      ATLAS_OUTPUT_USD_PER_MILLION:'3',ATLAS_MONTHLY_USD:'0.002825624'});
    const revised=await admin(),row=revised.daily.find(r=>r.feature==='text');
    assert.equal(revised.monthly.estimatedNano,181000);
    assert.equal(revised.monthly.costNano,297625);
    assert.deepEqual([row.calls,row.prompt,row.cached,row.completion,row.estimatedNano,row.costNano],
      [2,224,128,46,181000,297625]);
    await reason(await call('text',member),'monthly_limit');
    env.ATLAS_MONTHLY_USD='0.002825625';
    accepted(await parallel(8,()=>call('text',member)),1);
    assert.equal((await admin()).monthly.costNano,478625);
    t.mock.timers.tick(day);
    assert.equal((await admin()).monthly.costNano,478625);
    assert.ok((await admin()).daily.every(row=>row.calls===0&&row.estimatedNano===null));
  });

  test(kind+' a mixed pre-S4c daily aggregate is counted once and keeps its recorded cost as a floor',async t=>{
    const {create,call,admin,db,env}=setup(t,kind,budget);
    const member=await create(true);
    const today=Math.floor(start/day)*day;
    // One priced and one unpriced call were coalesced before the upgrade.
    db.prepare("INSERT INTO atlas_usage VALUES(?,'text',2,224,128,46,112000,1,0,0)").run(today);
    db.prepare("INSERT INTO atlas_limits VALUES('provider:text',?,2)").run(today);
    let summary=await admin();
    assert.equal(summary.monthly.costNano,224000);
    assert.equal(summary.monthly.estimatedNano,112000);
    assert.equal(summary.daily.find(r=>r.feature==='text').costNano,224000);
    env.ATLAS_MONTHLY_USD='0.000336';
    accepted(await parallel(6,()=>call('text',member)),1);
    env.ATLAS_INPUT_USD_PER_MILLION='0.25';
    summary=await admin();
    assert.equal(summary.monthly.costNano,224000);
    assert.equal(summary.daily.find(r=>r.feature==='text').calls,3);
  });

  test(kind+' estimated usage competes with simultaneous free and member calls and triggers each warning once',async t=>{
    const {call,create,env,admin}=setup(t,kind);
    const free=await create(),member=await create(true),sent=[];
    assert.equal((await call('photo',free)).status,200);
    Object.assign(env,budget,{ATLAS_MAILER:{sendBudgetWarning:async msg=>sent.push(msg.level)}});
    accepted(await parallel(12,()=>call('text',free)),7);
    const atFreeStop=(await admin()).monthly;
    assert.equal(atFreeStop.costNano,896000);
    assert.deepEqual(atFreeStop.warnings,[50,80]);
    accepted(await parallel(9,i=>call(['helper','text','photo'][i%3],member)),2);
    const atCeiling=(await admin()).monthly;
    assert.equal(atCeiling.costNano,1120000);
    assert.equal(atCeiling.estimatedNano,112000);
    assert.deepEqual(atCeiling.warnings,[50,80,100]);
    assert.deepEqual(sent.sort((a,b)=>a-b),[50,80,100]);
  });

  test(kind+' missing reports retain stored reserves or use one full maximum per function, including on a mixed day',async t=>{
    const prices={ATLAS_INPUT_USD_PER_MILLION:'0.001',ATLAS_CACHED_INPUT_USD_PER_MILLION:'0.002',
      ATLAS_OUTPUT_USD_PER_MILLION:'0.003',ATLAS_PROVIDER_MAX_INPUT_TOKENS:4096};
    const {call,create,env,admin}=setup(t,kind,prices);
    const member=await create(true);
    let held;
    const lost=await call('text',{...member,provider:(_url,options)=>{
      held=(Buffer.byteLength(options.body,'utf8')+64)*2+768*3;
      throw Error('no response');
    }});
    assert.equal(lost.status,502);
    assert.equal((await admin()).monthly.reservedNano,held);
    delete env.ATLAS_INPUT_USD_PER_MILLION;
    const caps={helper:4800,text:768,photo:1200};
    for(const feature of Object.keys(caps)){
      let sent;
      const response=await call(feature,{...member,provider:(_url,options)=>{
        sent=JSON.parse(options.body).max_tokens;
        return answer(feature,null);
      }});
      assert.equal(response.status,200);
      assert.equal(sent,caps[feature]);
    }
    assert.equal((await admin()).monthly.reservedNano,null);
    Object.assign(env,{ATLAS_INPUT_USD_PER_MILLION:'0',ATLAS_CACHED_INPUT_USD_PER_MILLION:'0',
      ATLAS_OUTPUT_USD_PER_MILLION:'0',ATLAS_MONTHLY_USD:'1'});
    await reason(await call('text',member),'monthly_limit');
    assert.equal((await admin()).monthly.reservedNano,null);
    Object.assign(env,prices);
    const missing=3*4096*2+(4800+768+1200)*3;
    const report=(await admin()).monthly;
    assert.equal(report.costNano,null);
    assert.equal(report.unreported,4);
    assert.equal(report.estimatedReserveNano,missing);
    assert.equal(report.reservedNano,held+missing);
    env.ATLAS_OUTPUT_USD_PER_MILLION='0.006';
    const revised=missing+(4800+768+1200)*3;
    assert.equal((await admin()).monthly.reservedNano,held+revised);
    const boundary=held+revised+4096*2+1200*6;
    env.ATLAS_MONTHLY_USD='0.'+String(boundary-1).padStart(9,'0');
    await reason(await call('photo',member),'monthly_limit');
    env.ATLAS_MONTHLY_USD='0.'+String(boundary).padStart(9,'0');
    accepted(await parallel(8,()=>call('photo',member)),1);
    assert.equal((await admin()).monthly.reservedNano,held+revised);
  });

  for(const reported of [true,false])test(kind+' an unpriced open hold counts until '+(reported?'its tokens arrive':'it settles without usage'),async t=>{
    const {call,create,env,admin,db}=setup(t,kind);
    const member=await create(true),entered=Promise.withResolvers(),release=Promise.withResolvers();
    const pending=call('text',{...member,provider:async()=>{
      entered.resolve();await release.promise;
      return answer('text',reported?{prompt_tokens:56,completion_tokens:2}:null);
    }});
    try{
      await Promise.race([entered.promise,pending]);
      assert.equal(db.prepare('SELECT reserved_nano FROM atlas_spend_holds').get().reserved_nano,null);
      Object.assign(env,budget,{ATLAS_MONTHLY_USD:'0.000336'});
      const open=(await admin()).monthly;
      assert.equal(open.pending,1);
      assert.equal(open.blocked,false);
      assert.equal(open.estimatedReserveNano,112000);
      assert.equal(open.reservedNano,112000);
      accepted(await parallel(7,()=>call('text',member)),2);
      await reason(await call('helper',member),'monthly_limit');
    }finally{release.resolve()}
    assert.equal((await pending).status,200);
    const after=(await admin()).monthly;
    assert.equal(after.pending,0);
    assert.equal(after.unreported,reported?0:1);
    assert.equal(after.reservedNano,reported?0:112000);
    assert.equal(after.costNano,reported?280000:null);
    assert.equal(after.estimatedNano,reported?56000:null);
    env.ATLAS_MONTHLY_USD='0.000392';
    accepted(await parallel(6,()=>call('text',member)),reported?1:0);
  });

  test(kind+' no invented rates, no unlimited fallback on invalid settings or a missing usage record',async t=>{
    const {call,create,env,admin}=setup(t,kind);
    const account=await create();
    assert.equal((await admin()).monthly.costNano,null);
    assert.equal((await call('text',account)).status,200);
    Object.assign(env,budget);
    assert.equal((await admin()).monthly.costNano,112000);
    assert.equal((await call('text',account)).status,200);
    assert.equal((await admin()).monthly.costNano,224000);
    t.mock.timers.setTime(Date.parse('2032-06-01T00:00Z'));
    for(const patch of [{ATLAS_OUTPUT_USD_PER_MILLION:undefined},{ATLAS_MONTHLY_USD:'oops'},
      {ATLAS_INPUT_USD_PER_MILLION:'-1'},{ATLAS_MONTHLY_USD:'0'},{ATLAS_FREE_STOP_PERCENT:100}]){
      Object.assign(env,budget,{ATLAS_FREE_STOP_PERCENT:80},patch);
      await reason(await call('text',account),'monthly_limit');
    }
    env.ATLAS_FREE_STOP_PERCENT=80;
    const malformed=()=>answer('text',{prompt_tokens:12,completion_tokens:-2});
    assert.equal((await call('text',{...account,provider:malformed})).status,200);
    assert.equal((await admin()).monthly.costNano,null);
    assert.equal((await admin()).monthly.reservedNano,112000);
  });
}
