import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {agentSettings} from '../server/ai-core.mjs';
import {service} from './service-fixture.mjs';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {regionFragment} from '../src/regionStore.ts';

const settings={DEEPSEEK_API_KEY:'fixture',ATLAS_DAILY_REQUEST_LIMIT:500};
const user=content=>({role:'user',content});
const ask={language:'en',messages:[user('Can I pay by card?')]};
const response=message=>Response.json({choices:[{finish_reason:message.tool_calls?'tool_calls':'stop',message}]});
const reply=()=>response({content:'Check with the shop.'});
const tool=(name,args)=>response({content:'',tool_calls:[
  {type:'function',id:'round',function:{name,arguments:JSON.stringify(args)}}
]});
const guide=()=>tool('lookup_guide',{topic:'Payments'});
const day=86400000;
async function ok(result) {
  assert.equal(result.status,200);
  return result.json();
}
function planner(t,kind,extra={}) {
  const api=service(t,kind,{ATLAS_IDENTITY_SECRET:randomBytes(32).toString('hex'),...settings,...extra});
  const {db,sync,send}=api;
  const create=async(verified=true)=>{
    const account=await ok(await sync('create',{device:crypto.randomUUID()}));
    if(verified)db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(crypto.randomUUID(),account.room,'google');
    return account;
  };
  const sendQuestion=(token,provider=reply,changes={},opts={})=>send('/api/plan',{...ask,token,...changes},{provider,...opts});
  const left=async token=>(await ok(await api.status(token))).freeQuestionsLeft;
  const calls=()=>db.prepare("SELECT used FROM atlas_limits WHERE bucket='provider'").get()?.used??0;
  const holds=()=>db.prepare('SELECT count(*) AS n FROM atlas_question_holds').get().n;
  const member=(room,state='active',until=Date.now()+day,store='play')=>{
    db.prepare(`INSERT OR REPLACE INTO atlas_entitlements(store,purchase_id,product_id,home,state,member_until,verified_at)
      VALUES(?,?,?,?,?,?,?)`).run(store,'recorded-purchase','membership',room,state,until,Date.now());
  };
  return {...api,create,sendQuestion,left,calls,holds,member};
}
async function signIn(api,email,link) {
  const mail=[];
  Object.assign(api.env,{ATLAS_EMAIL_SIGN_IN:'1',ATLAS_MAILER:{send:async item=>mail.push(item)}});
  api.env.ATLAS_IDENTITY_SECRET??=randomBytes(32).toString('hex');
  const fields={provider:'email',email,token:link,device:'example-installation'};
  const {nonce}=await ok(await api.sync('challenge',fields));
  return ok(await api.sync(link?'link':'signIn',{...fields,nonce,code:mail[0].code}));
}

for(const kind of ['local','worker']){
  test(kind+' admits just five parallel questions across two sessions and never resets the lifetime balance',async t=>{
    const api=planner(t,kind),{sendQuestion,left,holds,calls,status,db}=api;
    const {token}=await signIn(api,'traveler@example.org');
    const other=await signIn(api,'TRAVELER@example.org');
    const started=Promise.withResolvers(),release=Promise.withResolvers();
    let sent=0;
    async function waitForAnswer(){
      if(++sent===5)started.resolve();
      await release.promise;
      return reply();
    }
    const requests=Array.from({length:12},(_,i)=>sendQuestion(i%2?token:other.token,waitForAnswer));
    await started.promise;
    assert.equal(holds(),5);
    assert.equal(await left(token),5);
    const busy=await sendQuestion(token);
    assert.equal(busy.status,429);assert.equal((await busy.json()).code,'in_progress');
    release.resolve();
    const responses=await Promise.all(requests);
    assert.equal(responses.filter(r=>r.status===200).length,5);
    assert.equal(responses.filter(r=>r.status===429).length,7);
    assert.equal(holds(),0);assert.equal(calls(),5);
    assert.equal(await left(other.token),0);
    db.exec('UPDATE atlas_travelers SET question_day=0,answered_today=0');
    const out=await sendQuestion(token,reply,{language:'zh'});
    assert.equal(out.status,429);
    assert.deepEqual(await out.json(),{code:'free_limit',error:'五次免费提问已用完。'});
    assert.equal(calls(),5);
    assert.equal((await ok(await status(token))).signedIn,true);
  });

  test(kind+' errors, cancellations and failed scheduling do not spend an answer, tool rounds spend one',async t=>{
    const {create,sendQuestion,holds,left,calls,db}=planner(t,kind);
    const {token}=await create();
    for(const [provider,expected] of [
      [()=>{throw Error('unavailable')},502],[()=>new Response(null,{status:429}),429],
      [()=>Response.json({choices:[{finish_reason:'length'}]}),502],[()=>response({content:'   '}),502],
      [()=>new Response('invalid JSON'),502],[guide,502]
    ]){
      assert.equal((await sendQuestion(token,provider)).status,expected);
      assert.equal(await left(token),5);
      assert.equal(holds(),0);
    }
    let round=0;
    const failed=await sendQuestion(token,()=>round++?reply():tool('build_itinerary',{days:-1}),
      {messages:[user('Plan three days in Beijing')]});
    assert.equal(failed.status,200);
    assert.equal(await left(token),5);
    assert.equal(holds(),0);
    const cancel=new AbortController();
    let interrupted=false;
    const result=await sendQuestion(token,(_url,options)=>{
      cancel.abort();
      interrupted=options.signal.aborted;
      return reply(); // Even a late result from a provider ignoring abort cannot count.
    },{}, {signal:cancel.signal});
    assert.ok(interrupted);
    if(kind==='worker')assert.equal(result.status,408);
    else assert.equal(result,undefined);
    assert.equal(await left(token),5);
    assert.equal(holds(),0);
    const spent=calls();
    const aborted=AbortSignal.abort();
    await sendQuestion(token,reply,{}, {signal:aborted});
    assert.equal(calls(),spent);
    const old=db.prepare('SELECT home FROM atlas_travelers').get();
    db.prepare("INSERT INTO atlas_question_holds VALUES('stale',?,0,1,0)").run(old.home);
    round=0;
    const good=await ok(await sendQuestion(token,()=>round++<2?guide():reply()));
    assert.deepEqual(good.topics,['Payments']);
    assert.equal(calls(),spent+3);assert.equal(await left(token),4);
    assert.equal(holds(),0);
    assert.equal(db.prepare('SELECT answered_today FROM atlas_travelers').get().answered_today,1);
  });

  test(kind+' provider cost ceiling is global, counts failed calls and tool rounds, and returns a distinct message',async t=>{
    const {create,sendQuestion,member,holds,left,calls}=planner(t,kind,{ATLAS_DAILY_REQUEST_LIMIT:3});
    const a=await create(),b=await create();
    member(b.room);
    assert.equal((await sendQuestion(a.token,()=>new Response(null,{status:500}))).status,502);
    await ok(await sendQuestion(b.token));
    const limited=await sendQuestion(a.token,guide);
    assert.equal(limited.status,429);
    const body=await limited.json();
    assert.equal(body.code,'service_limit');assert.match(body.error,/daily service limit/);
    assert.equal(calls(),3);assert.equal(holds(),0);
    assert.equal(await left(a.token),5);
    const denied=await sendQuestion(b.token,reply,{language:'zh'});
    assert.equal(denied.status,429);assert.match((await denied.json()).error,/服务额度/);
    assert.equal(calls(),3);
  });

  test(kind+' members have no lifetime ceiling, daily fair use is per account, configurable and counts answers once',async t=>{
    const {create,sendQuestion,member,left,db,env,status,calls}=planner(t,kind);
    const a=await create(),b=await create();
    const until=Date.now()+day;
    member(a.room,'active',until);
    assert.deepEqual(await ok(await status(a.token)),{enabled:true,accountRequired:true,signIn:{google:false,apple:false,email:false},
      signedIn:true,identityVerified:true,freeQuestionsLeft:5,member:true,memberUntil:until});
    for(let i=0;i<7;i++)await ok(await sendQuestion(a.token));
    assert.equal(await left(a.token),5);
    db.prepare('UPDATE atlas_travelers SET answered_today=199 WHERE home=?').run(a.room);
    const requests=await Promise.all(Array.from({length:4},()=>sendQuestion(a.token)));
    assert.equal(requests.filter(r=>r.ok).length,1);
    assert.equal(requests.filter(r=>r.status===429).length,3);
    const limit=await sendQuestion(a.token);
    assert.equal(limit.status,429);
    const body=await limit.json();
    assert.equal(body.code,'fair_use');assert.match(body.error,/midnight UTC/);
    assert.equal(calls(),8);
    await ok(await sendQuestion(b.token));
    db.exec('UPDATE atlas_travelers SET question_day=0');
    env.ATLAS_DAILY_QUESTION_LIMIT='1';
    assert.equal((await sendQuestion(a.token,()=>{throw Error('test')})).status,502);
    let round=0;
    await ok(await sendQuestion(a.token,()=>round++?reply():guide()));
    const denied=await sendQuestion(a.token,reply,{language:'zh'});
    assert.equal(denied.status,429);
    assert.match((await denied.json()).error,/提问已达上限/);
    await ok(await sendQuestion(b.token));
    assert.equal((await sendQuestion(b.token)).status,429);
    assert.equal(await left(b.token),3);
    assert.equal(await left(a.token),5);
  });

  test(kind+' only verified active, grace or paid-through records bypass free usage, never a client flag',async t=>{
    const {create,sendQuestion,member,left,status,db,calls}=planner(t,kind);
    const a=await create();
    await ok(await sendQuestion(a.token));
    for(const state of ['active','grace','cancelled']){
      member(a.room,state);
      assert.equal((await ok(await status(a.token))).member,true);
      await ok(await sendQuestion(a.token));
      assert.equal(await left(a.token),4);
    }
    for(const state of ['on_hold','refunded','expired','not_verified']){
      member(a.room,state);
      const info=await ok(await status(a.token));
      assert.equal(info.member,false);assert.equal(info.memberUntil,null);
      await ok(await sendQuestion(a.token));
    }
    assert.equal(await left(a.token),0);
    member(a.room,'active',Date.now()-1);
    assert.equal((await sendQuestion(a.token)).status,429);
    member(a.room);
    db.exec('UPDATE atlas_entitlements SET verified_at=0');
    assert.equal((await sendQuestion(a.token)).status,429);
    const before=calls();
    for(const extra of [{member:true},{memberUntil:Date.now()+day},{purchaseToken:'unverified'},{freeQuestionsLeft:10}]){
      assert.equal((await sendQuestion(a.token,reply,extra)).status,400);
    }
    assert.equal(calls(),before);
    member(a.room,'active',Date.now()+day,'storekit');
    await ok(await sendQuestion(a.token));
    assert.equal(await left(a.token),0);
    member(a.room,'refunded',Date.now()+day,'storekit');
    assert.equal((await sendQuestion(a.token)).status,429);
  });

  test(kind+' deletion removes owned routes, sessions, holds and usage, retaining only a keyed identity and spent count',async t=>{
    const api=planner(t,kind),{create,sync,db,sendQuestion,left,member,status}=api;
    const owner=await create(false),friend=await create(false);
    const code=regionFragment(defaultRegionPlan('yn','2032-01-01'));
    await ok(await sync('push',{...owner,code}));
    await ok(await sync('join',{token:friend.token,...await ok(await sync('invite',owner))}));
    const email='Delete.Me@example.org';
    await signIn(api,email,owner.token);
    await ok(await sendQuestion(owner.token));
    const first=await signIn(api,email),second=await signIn(api,email);
    for(let i=0;i<2;i++)await ok(await sendQuestion(first.token));
    assert.equal(await left(second.token),2);
    const identity=db.prepare('SELECT identity FROM atlas_identities').get().identity;
    member(owner.room);
    db.prepare("INSERT INTO atlas_limits VALUES(?,0,5)").run('ai:'+owner.room);
    await ok(await sync('challenge',{provider:'email',email:'pending@example.org',token:first.token}));
    const inFlight=await sendQuestion(second.token,async()=>{
      assert.equal((await sync('delete',first)).status,200);
      return reply();
    });
    assert.equal(inFlight.status,401);
    for(const {token} of [owner,first,second]){
      assert.equal((await status(token)).status,401);
      assert.equal((await sync('read',{token})).status,401);
    }
    const snapshot=await ok(await sync('read',friend));
    assert.ok(snapshot.owner);assert.equal(snapshot.code,null);
    for(const table of ['atlas_identities','atlas_sessions','atlas_question_holds','atlas_entitlements','atlas_challenges']){
      assert.equal(db.prepare('SELECT COUNT(*) AS n FROM '+table).get().n,0,table);
    }
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM atlas_travelers WHERE home=? OR code=?').get(owner.room,code).n,0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM atlas_limits WHERE bucket=?').get('ai:'+owner.room).n,0);
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM atlas_limits WHERE bucket=?').get('mail:'+identity).n,0);
    const records=db.prepare('SELECT * FROM atlas_free_history').all();
    assert.deepEqual(records.map(row=>({...row})),[{identity,used:3}]);
    const recreated=await signIn(api,email.toLowerCase());
    assert.equal(await left(recreated.token),2);
    assert.equal((await ok(await status(recreated.token))).member,false);
    assert.equal(db.prepare('SELECT count(*) AS n FROM atlas_free_history').get().n,0);
    assert.notEqual((await ok(await sync('read',recreated))).room,owner.room);
    await ok(await sendQuestion(recreated.token));
    await ok(await sendQuestion(recreated.token));
    assert.equal((await sendQuestion(recreated.token)).status,429);
  });

  test(kind+' linking a previously deleted sign-in cannot reset its count or bypass an in-flight hold',async t=>{
    const api=planner(t,kind),{create,sync,sendQuestion,left}=api;
    const original=await create(),target=await create();
    const email='returning@example.org';
    await signIn(api,email,original.token);
    for(let i=0;i<4;i++)await ok(await sendQuestion(original.token));
    await ok(await sync('delete',original));
    let code;
    api.env.ATLAS_MAILER={send:async m=>{code=m.code}};
    const fields={provider:'email',email,token:target.token};
    const challenge=await ok(await sync('challenge',fields));
    let conflict;
    await ok(await sendQuestion(target.token,async()=>{
      conflict=await sync('link',{...fields,...challenge,code});
      return reply();
    }));
    assert.equal(conflict.status,409);
    assert.equal(await left(target.token),4);
    await signIn(api,email,target.token);
    assert.equal(await left(target.token),1);
    await ok(await sendQuestion(target.token));
    const returning=await signIn(api,email);
    assert.equal(await left(returning.token),0);
    assert.equal((await sendQuestion(returning.token)).status,429);
  });

  test(kind+' only bounded, non-private chat and allowed trip fields reach the provider',async t=>{
    const {sendQuestion,create,calls,left,send}=planner(t,kind);
    const {token}=await create();
    const draft={cities:['chengdu'],days:4,start:'2032-09-17',roundTrip:false,pace:'Relaxed',budget:'Value',
      interests:['Nature','Food'],mustSee:['panda-base'],excluded:[],startHour:10,details:[{day:2,note:'PRIVATE BOOKING 732'}]};
    assert.equal((await sendQuestion(undefined)).status,401);
    assert.equal((await send('/api/plan/status?token=private')).status,400);
    for(const data of [{messages:[user('A12345678')]},{messages:[{role:'assistant',content:token},...ask.messages]},
      {messages:Array(12).fill(user('old'))},{draft:{...draft,stays:{}}},{draft:{...draft,bookings:[]}},
      {draft:{...draft,details:[{day:2,stops:['PRIVATE BOOKING 732']}]}},{notes:'private'},
      {regionalSupport:true,regional:{...defaultRegionPlan('yn','2032-01-01'),notes:'private'}}]){
      assert.equal((await sendQuestion(token,reply,data)).status,400);
    }
    assert.equal(calls(),0);
    let sent;
    await ok(await sendQuestion(token,(_url,options)=>{sent=options.body;return reply()},{draft}));
    assert.ok(sent.includes('panda-base'));
    assert.ok(!sent.includes('PRIVATE BOOKING 732')&&!sent.includes(token));
    assert.equal(await left(token),4);
  });
}

test('default daily fair use is 200 and invalid limits fail closed',()=>{
  assert.equal(agentSettings(settings).fairUse,200);
  for(const bad of ['0','1.5','-1','NaN'])assert.equal(agentSettings({...settings,ATLAS_DAILY_QUESTION_LIMIT:bad}).enabled,false);
});
