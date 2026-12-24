import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash,createHmac,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {migrate,service} from './service-fixture.mjs';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {regionFragment} from '../src/regionStore.ts';

const random=()=>randomBytes(32).toString('hex');
const hash=value=>createHash('sha256').update(value).digest('hex');
const address='visitor@example.org';
const device=crypto.randomUUID();
async function ok(response) {
  assert.equal(response.status,200);
  return response.json();
}
function emailService(t,kind) {
  const mail=[];
  const api=service(t,kind,{ATLAS_IDENTITY_SECRET:random(),ATLAS_EMAIL_SIGN_IN:'1',
    ATLAS_MAILER:{send:async item=>mail.push(item)}});
  async function proof(email=address,token){
    const {nonce}=await ok(await api.sync('challenge',{provider:'email',email,token,language:'zh'}));
    const {code}=mail.at(-1);
    return {nonce,email,code,provider:'email',token,device};
  }
  return {...api,mail,proof};
}

function signingFixture(provider) {
  const {publicKey,privateKey}=generateKeyPairSync('rsa',{modulusLength:2048});
  const jwk={...publicKey.export({format:'jwk'}),alg:'RS256',use:'sig',kid:random()};
  const iss=provider==='google'?'https://accounts.google.com':'https://appleid.apple.com';
  const client=provider+'.client';
  const encode=value=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const jwt=(nonce,overrides={},header={})=>{
    const iat=Math.floor(Date.now()/1000);
    const claims={iss,aud:client,iat,exp:iat+120,nonce,sub:'stable-subject',email:address,...overrides};
    const body=encode({alg:'RS256',kid:jwk.kid,...header})+'.'+encode(claims);
    return body+'.'+sign('RSA-SHA256',Buffer.from(body),privateKey).toString('base64url');
  };
  let calls=0;
  const keys=async(url,options)=>{
    ++calls;
    assert.equal(url,provider==='google'?'https://www.googleapis.com/oauth2/v3/certs':'https://appleid.apple.com/auth/keys');
    assert.equal(options.redirect,'error');
    assert.equal(options.body,undefined);
    return Response.json({keys:[jwk]});
  };
  return {client,jwt,keys,count:()=>calls};
}

for(const kind of ['local','worker']){
  test(kind+' key-only accounts sync trips but cannot ask, even with a client-supplied identity or a membership',async t=>{
    const {sync,status,send,db}=service(t,kind,{DEEPSEEK_API_KEY:'stub'});
    const a=await ok(await sync('create'));
    const code=regionFragment(defaultRegionPlan('yn','2032-01-01'));
    await ok(await sync('push',{...a,code}));
    assert.deepEqual(await ok(await status(a.token)),{enabled:true,accountRequired:true,
      signIn:{google:false,apple:false,email:false},signedIn:true,identityVerified:false,freeQuestionsLeft:0,member:false,memberUntil:null});
    const body={token:a.token,language:'en',messages:[{role:'user',content:'Which tea is mild?'}]};
    let sent=0;
    const ask=extra=>send('/api/plan',{...body,...extra},{provider:()=>{sent++;throw Error('unexpected')}});
    const blocked=await ask({});
    assert.equal(blocked.status,403);
    assert.deepEqual(await blocked.json(),{code:'sign_in_required',error:'Sign in to ask'});
    assert.equal((await ask({identityVerified:true})).status,400);
    db.prepare('INSERT INTO atlas_entitlements VALUES(?,?,?,?,?,?,?)').run('play','fixture','member',a.room,'active',Date.now()+50000,Date.now());
    assert.deepEqual(await (await ask({language:'zh'})).json(),{code:'sign_in_required',error:'请登录后提问'});
    assert.equal(sent,0);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM atlas_limits WHERE bucket='provider'").get().n,0);
    assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_question_holds').get().n,0);
    assert.equal((await ok(await sync('read',a))).code,code);
    await ok(await sync('delete',a));
  });

  for(const first of ['email','google'])test(kind+' links '+first+' to a saved trip without resetting usage on duplicate, second link or unlink',async t=>{
    const {sync,status,proof,send,env}=emailService(t,kind);
    env.ATLAS_EMAIL_SIGN_IN='0';
    const a=await ok(await sync('create'));
    const code=regionFragment(defaultRegionPlan('gx','2032-01-01'));
    await ok(await sync('push',{...a,code}));
    const fixture=signingFixture('google');
    Object.assign(env,{ATLAS_EMAIL_SIGN_IN:'1',ATLAS_GOOGLE_CLIENT_ID:fixture.client,DEEPSEEK_API_KEY:'stub'});
    const verify=async(provider,token)=>{
      const action=token?'link':'signIn';
      if(provider==='email')return sync(action,await proof(address,token));
      const {nonce}=await ok(await sync('challenge',{provider,token}));
      return sync(action,{provider,token,nonce,device,idToken:fixture.jwt(nonce)},{provider:fixture.keys});
    };
    const left=async token=>(await ok(await status(token))).freeQuestionsLeft;
    const ask=token=>send('/api/plan',{token,language:'en',messages:[{role:'user',content:'Is the tea sweet?'}]},
      {provider:()=>Response.json({choices:[{finish_reason:'stop',message:{content:'Ask for no sugar.'}}]})});
    const second=first==='email'?'google':'email';
    await ok(await verify(first,a.token));
    assert.equal((await ok(await status(a.token))).identityVerified,true);
    await ok(await ask(a.token));
    assert.equal((await verify(first,a.token)).status,409);
    assert.equal(await left(a.token),4);
    await ok(await verify(second,a.token));
    const session=await ok(await verify(second));
    assert.equal(await left(session.token),4);
    assert.equal((await ok(await sync('read',session))).code,code);
    await ok(await ask(session.token));
    await ok(await sync('unlink',{token:a.token,provider:first}));
    assert.equal((await status(session.token)).status,401);
    assert.equal(await left(a.token),3);
    await ok(await sync('unlink',{token:a.token,provider:second}));
    assert.equal((await ask(a.token)).status,403);
    assert.equal(await left(a.token),0);
    await ok(await verify(first,a.token));
    assert.equal(await left(a.token),3);
    assert.equal((await ok(await sync('read',a))).revision,1);
    const detached=await ok(await verify(second));
    assert.equal(await left(detached.token),3);
    assert.equal((await sync('unlink',{...detached,provider:second})).status,409);
    assert.equal(await left(detached.token),3);
  });

  test(kind+' keeps key accounts and disables unconfigured methods, including an unconfigured mail adapter',async t=>{
    const {sync,status,env}=service(t,kind);
    const {token}=await ok(await sync('create'));
    assert.match(token,/^[a-f0-9]{64}$/);
    env.ATLAS_EMAIL_SIGN_IN='1';
    env.ATLAS_GOOGLE_CLIENT_ID='client';
    assert.deepEqual((await ok(await status())).signIn,{google:false,email:false,apple:false});
    for(const provider of ['google','email','apple'])
      assert.equal((await sync('challenge',{provider,email:address})).status,503);
    env.ATLAS_IDENTITY_SECRET=random();
    assert.equal((await sync('challenge',{provider:'email',email:address})).status,503);
    assert.equal((await sync('create')).status,403);
    assert.equal((await ok(await sync('read',{token}))).owner,true);
    assert.equal((await sync('signIn',{provider:'unknown'})).status,400);
  });

  test(kind+' limits new accounts by address and independently by installation, with a legacy fallback',async t=>{
    const {sync,db}=service(t,kind);
    const device=crypto.randomUUID();
    for(let i=1;i<=5;i++){
      const response=await sync('create',{device},{ip:'192.0.2.'+i});
      assert.equal(response.status,i<5?200:429);
    }
    for(let i=0;i<61;i++){
      const response=await sync('create',{device:crypto.randomUUID()},{ip:'192.0.2.88'});
      assert.equal(response.status,i<60?200:429);
    }
    for(let i=0;i<5;i++)assert.equal((await sync('create',{}, {ip:'192.0.2.90'})).status,i<4?200:429);
    assert.equal((await sync('create',{device:'bad'})).status,400);
    const buckets=JSON.stringify(db.prepare('SELECT * FROM atlas_limits').all());
    assert.ok(!buckets.includes(device)&&!buckets.includes('192.0.2.'));
  });

  test(kind+' emails six digits for ten minutes, replaces old codes and consumes exactly one fifth attempt',async t=>{
    const {sync,status,proof,db,mail,env}=emailService(t,kind);
    assert.equal((await ok(await status())).signIn.email,true);
    const before=Date.now();
    const first=await proof(' Visitor@Example.ORG ');
    assert.equal(mail[0].to,address);
    assert.equal(mail[0].language,'zh');
    assert.match(first.code,/^\d{6}$/);
    assert.ok(mail[0].expires>=before+600000&&mail[0].expires<=Date.now()+600000);
    const second=await proof();
    assert.equal((await sync('signIn',{...second,device:undefined})).status,400);
    assert.equal((await sync('signIn',first)).status,401);
    const row=db.prepare('SELECT * FROM atlas_challenges').get();
    assert.equal(row.identity,createHmac('sha256',env.ATLAS_IDENTITY_SECRET).update(JSON.stringify(['email',address])).digest('hex'));
    assert.notEqual(row.proof,second.code);
    assert.equal(row.digest,hash(second.nonce));
    assert.ok(!JSON.stringify(row).includes(address));
    const wrong=second.code==='123456'?'654321':'123456';
    for(let i=0;i<4;i++)assert.equal((await sync('signIn',{...second,code:wrong})).status,401);
    const results=await Promise.all([sync('signIn',second),sync('signIn',second)]);
    assert.deepEqual(results.map(r=>r.status).sort(),[200,401]);
    const {token}=await ok(results.find(r=>r.ok));
    assert.equal((await ok(await status(token))).signedIn,true);
    assert.equal(db.prepare('SELECT digest FROM atlas_sessions').get().digest,hash(token));
    const expired=await proof();
    db.exec('UPDATE atlas_challenges SET expires=1');
    assert.equal((await sync('signIn',expired)).status,401);
    const last=await proof();
    for(let i=0;i<5;i++)assert.equal((await sync('signIn',{...last,code:'12345'})).status,401);
    assert.equal((await sync('signIn',last)).status,401);
    assert.equal((await sync('challenge',{provider:'email',email:address})).status,429);
    assert.equal(mail.length,4);
    db.exec('UPDATE atlas_sessions SET expires=0');
    assert.equal((await sync('read',{token})).status,401);
    assert.equal((await status(token)).status,401);
  });

  test(kind+' rate limits verified signups across addresses without blocking returning accounts',async t=>{
    const {sync,proof,db}=emailService(t,kind);
    for(let i=0;i<5;i++){
      const fields=await proof('traveler'+i+'@example.org');
      const res=await sync('signIn',fields,{ip:'192.0.2.'+(10+i)});
      assert.equal(res.status,i<4?200:429);
    }
    await ok(await sync('signIn',await proof('traveler0@example.org')));
    assert.equal(db.prepare('SELECT COUNT(*) AS n FROM atlas_travelers').get().n,4);
  });

  test(kind+' rejects wrong email, forged link target, mail failure and duplicate identity ownership',async t=>{
    const {sync,env,db,proof}=emailService(t,kind);
    env.ATLAS_EMAIL_SIGN_IN='0';
    const a=await ok(await sync('create')),b=await ok(await sync('create'));
    env.ATLAS_EMAIL_SIGN_IN='1';
    assert.equal((await sync('challenge',{provider:'email',email:'bad\n@example.org'})).status,400);
    assert.equal((await sync('challenge',{provider:'email',email:address,token:random()})).status,401);
    const fields=await proof(address,a.token);
    assert.equal((await sync('link',{...fields,token:b.token})).status,401);
    assert.equal((await sync('signIn',{...fields,token:undefined})).status,401);
    assert.equal((await sync('link',{...fields,email:'other@example.org'})).status,401);
    assert.deepEqual(await ok(await sync('link',fields)),{linked:true});
    assert.equal((await sync('link',await proof(address,b.token))).status,409);
    const session=await ok(await sync('signIn',await proof()));
    assert.equal((await ok(await sync('read',session))).room,a.room);
    assert.equal((await ok(await sync('read',a))).room,a.room);
    env.ATLAS_MAILER={send:async()=>{throw Error('mail failure')}};
    assert.equal((await sync('challenge',{provider:'email',email:address})).status,503);
    assert.equal(db.prepare('SELECT count(*) AS n FROM atlas_challenges').get().n,0);
  });

  for(const provider of ['google','apple'])test(kind+' verifies '+provider+' signature, issuer, audience, expiry and single-use bound nonce',async t=>{
    const {env,sync,status,db}=service(t,kind);
    const legacy=await ok(await sync('create'));
    const fixture=signingFixture(provider);
    env.ATLAS_IDENTITY_SECRET=random();
    env['ATLAS_'+provider.toUpperCase()+'_CLIENT_ID']=fixture.client;
    assert.equal((await ok(await status())).signIn[provider],true);
    const {nonce}=await ok(await sync('challenge',{provider,token:legacy.token}));
    const link=idToken=>sync('link',{provider,nonce,idToken,token:legacy.token},{provider:fixture.keys});
    const good=fixture.jwt(nonce);
    const parts=good.split('.');
    parts[2]=(parts[2][0]==='A'?'B':'A')+parts[2].slice(1);
    for(const invalid of [
      parts.join('.'),fixture.jwt(nonce,{iss:'https://invalid.example'}),fixture.jwt(nonce,{aud:'another.client'}),
      fixture.jwt(nonce,{exp:1}),fixture.jwt(nonce,{exp:'9000000000'}),fixture.jwt(nonce,{nbf:9000000000}),
      fixture.jwt(random()),fixture.jwt(nonce,{nonce:undefined}),fixture.jwt(nonce,{sub:''}),
      fixture.jwt(nonce,{aud:[fixture.client,'other']}),fixture.jwt(nonce,{azp:'other'}),
      fixture.jwt(nonce,{},{kid:'untrusted'}),fixture.jwt(nonce,{},{alg:'none'}),'invalid'
    ])assert.equal((await link(invalid)).status,401);
    assert.equal(fixture.count(),1);
    assert.equal((await sync('signIn',{provider,nonce,idToken:good,device},{provider:fixture.keys})).status,401);
    assert.deepEqual(await ok(await link(good)),{linked:true});
    assert.equal((await link(good)).status,401);
    const login=async sub=>{
      const {nonce}=await ok(await sync('challenge',{provider}));
      return ok(await sync('signIn',{provider,nonce,idToken:fixture.jwt(nonce,{sub}),device},{provider:fixture.keys}));
    };
    const first=await login('stable-subject'),second=await login('stable-subject');
    assert.notEqual(first.token,second.token);
    assert.equal((await ok(await sync('read',first))).room,legacy.room);
    assert.notEqual((await ok(await sync('read',await login('different-subject')))).room,legacy.room);
    assert.equal(db.prepare('SELECT count(*) AS n FROM atlas_travelers').get().n,2);
    const saved=JSON.stringify(db.prepare('SELECT * FROM atlas_identities').all());
    assert.ok(!saved.includes(address)&&!saved.includes('stable-subject')&&!saved.includes(good));
    const expired=await ok(await sync('challenge',{provider}));
    db.exec('UPDATE atlas_challenges SET expires=1');
    assert.equal((await sync('signIn',{provider,...expired,idToken:fixture.jwt(expired.nonce),device},{provider:fixture.keys})).status,401);
    assert.equal((await sync('delete',first)).status,200);
    for(const old of [legacy,first,second])assert.equal((await sync('read',old)).status,401);
  });
}

test('local upgrade keeps 0.9.0 key digests, room handles, revisions, invitations and provider spend',async t=>{
  const owner=random(),guest=random(),invite=random();
  const a=hash(owner),b=hash(guest);
  const {sync,db}=service(t,'local',{},db=>{
    db.exec(`CREATE TABLE atlas_accounts(id TEXT PRIMARY KEY,room TEXT);
      CREATE TABLE atlas_rooms(id TEXT PRIMARY KEY,revision INTEGER,code TEXT,invite TEXT,expiry INTEGER);
      CREATE TABLE planner_limits(date TEXT PRIMARY KEY,total INTEGER NOT NULL);`);
    db.prepare('INSERT INTO atlas_accounts VALUES(?,?),(?,?)').run(a,a,b,a);
    db.prepare("INSERT INTO atlas_rooms VALUES(?,3,'owned',?,?),(?,1,'guest',NULL,NULL)").run(a,hash(invite),Date.now()+60000,b);
    db.prepare('INSERT INTO planner_limits VALUES(?,17)').run(new Date().toISOString().slice(0,10));
  });
  const snapshot=await ok(await sync('read',{token:guest}));
  assert.deepEqual(snapshot,{room:hash(a),owner:false,members:2,revision:3,code:'owned'});
  assert.equal((await ok(await sync('leave',{token:guest}))).code,'guest');
  assert.equal((await ok(await sync('join',{token:guest,invite}))).code,'owned');
  assert.equal(db.prepare("SELECT used FROM atlas_limits WHERE bucket='provider'").get().used,17);
  await ok(await sync('delete',{token:owner}));
  assert.equal((await ok(await sync('read',{token:guest}))).code,'guest');
  assert.equal((await sync('read',{token:owner})).status,401);
});

test('account migration preserves an existing cloud trip, invitation, revision and permanent key',t=>{
  const db=new DatabaseSync(':memory:');
  t.after(()=>db.close());
  migrate(db,['0001_trips.sql']);
  const row=[hash(random()),crypto.randomUUID(),'guest-room',17,'route',hash(random()),Date.now()+60000];
  db.prepare('INSERT INTO atlas_travelers VALUES(?,?,?,?,?,?,?)').run(...row);
  migrate(db,['0008_accounts.sql']);
  assert.deepEqual(Object.values(db.prepare('SELECT * FROM atlas_travelers').get()),[...row,0,0,0]);
});
