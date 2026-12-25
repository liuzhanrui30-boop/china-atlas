import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,randomBytes,randomUUID} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {digest,keyed} from '../server/access.mjs';
import {identityPaused} from '../server/identity-guard.mjs';
import {service,migrate,migrations,workerDB} from './service-fixture.mjs';

const random=()=>randomBytes(32).toString('hex');
const saved=db=>db.prepare('SELECT verifier FROM atlas_identity_guard').get()?.verifier;
const count=(db,table)=>db.prepare('SELECT count(*) n FROM '+table).get().n;
const enrollment='verified-original-0014';
const migration='0014_identity_guard.sql';
const fields={email:'traveler@example.org',provider:'email',device:randomUUID()};
async function ok(response){
  assert.equal(response.status,200);
  return response.json();
}
async function refused(response){
  assert.equal(response.status,503);
  assert.deepEqual(await response.json(),{code:'sign_in_paused'});
}
function enableMail(api){
  const sent=[];
  Object.assign(api.env,{ATLAS_EMAIL_SIGN_IN:'1',ATLAS_MAILER:{send:async message=>sent.push(message)}});
  return {sent,async proof(token){
    const {nonce}=await ok(await api.sync('challenge',{...fields,token}));
    return {...fields,nonce,code:sent.at(-1).code,token};
  }};
}

for(const kind of ['local','worker']){
  test(kind+' empty first start pins one domain-separated HMAC, unchanged on subsequent requests',async t=>{
    const secret=random(),api=service(t,kind,{ATLAS_IDENTITY_SECRET:secret,ATLAS_ADMIN_KEY:random()});
    const {proof}=enableMail(api);
    const results=await Promise.all([api.status(),api.status(),api.sync('deletionMethods')]);
    for(const r of results)assert.equal((await ok(r)).signInPaused,undefined);
    const expected=createHmac('sha256',secret).update(JSON.stringify(['atlas-identity-guard-v1'])).digest('hex');
    assert.equal(saved(api.db),expected);
    assert.equal(count(api.db,'atlas_identity_guard'),1);
    assert.equal(count(api.db,'atlas_travelers'),0);
    const first=await ok(await api.sync('signIn',await proof()));
    const again=await ok(await api.sync('signIn',{...await proof(),email:'  TRAVELER@example.org '}));
    const read=async token=>(await ok(await api.sync('read',{token}))).room;
    assert.equal(await read(first.token),await read(again.token));
    assert.equal(count(api.db,'atlas_travelers'),1);
    assert.equal(saved(api.db),expected);
    assert.deepEqual(Object.keys(api.db.prepare('SELECT * FROM atlas_identity_guard').get()),['id','verifier']);
    const identity=api.db.prepare('SELECT identity FROM atlas_identities').get().identity;
    assert.equal(identity,await keyed(api.env,'email',fields.email));
    assert.notEqual(identity,expected);
    assert.ok(!JSON.stringify(await api.admin()).includes(expected));
  });

  test(kind+' changed secret pauses new credentials and email deletion, preserves both bearers, rolls back to the same account',async t=>{
    const secret=random(),api=service(t,kind,{ATLAS_IDENTITY_SECRET:secret,ATLAS_ADMIN_KEY:random()});
    const {db,sync,env}=api;
    const key=await ok(await sync('create'));
    const {sent,proof}=enableMail(api);
    await ok(await sync('link',await proof(key.token)));
    const session=await ok(await sync('signIn',await proof()));
    const deletion=await ok(await sync('prepareDelete',await proof()));
    const pending=await proof(),before=saved(db),challenges=count(db,'atlas_challenges');
    for(const value of [random(),undefined,'short',false]){
      env.ATLAS_IDENTITY_SECRET=value;
      env.ATLAS_IDENTITY_ENROLLMENT=enrollment;
      const info=await ok(await api.status());
      assert.equal(info.signInPaused,true);
      assert.deepEqual(info.signIn,{email:false,google:false,apple:false});
      assert.deepEqual(await ok(await sync('deletionMethods')),{signInPaused:true,email:false,googleClientId:null});
      for(const action of ['challenge','signIn','prepareDelete'])await refused(await sync(action,pending));
      for(const provider of ['google','apple']){
        await refused(await sync('challenge',{provider}));
        await refused(await sync('signIn',{provider}));
      }
      await refused(await sync('link',{...pending,token:key.token}));
      await refused(await sync('delete',{deletionToken:deletion.deletionToken}));
      env.ATLAS_EMAIL_SIGN_IN='0';
      await refused(await sync('create'));
      env.ATLAS_EMAIL_SIGN_IN='1';
      assert.equal(saved(db),before);
      assert.equal(count(db,'atlas_challenges'),challenges);
      assert.equal(count(db,'atlas_travelers'),1);
      assert.equal(count(db,'atlas_sessions'),1);
      assert.equal(sent.length,4);
      for(const {token} of [session,key]){
        assert.equal((await ok(await sync('read',{token}))).room,key.room);
        assert.equal((await ok(await api.status(token))).identityVerified,true);
        assert.equal((await ok(await sync('prepareDelete',{token}))).playMember,false);
      }
      const admin=await api.admin();
      assert.equal(admin.signInPaused,true);
      assert.ok(!JSON.stringify(admin).includes(before));
    }
    env.ATLAS_IDENTITY_SECRET=secret;
    delete env.ATLAS_IDENTITY_ENROLLMENT;
    assert.equal((await api.admin()).signInPaused,undefined);
    assert.equal((await ok(await api.status())).signIn.email,true);
    const recovered=await ok(await sync('signIn',pending));
    assert.equal((await ok(await sync('read',recovered))).room,key.room);
    assert.equal(count(db,'atlas_travelers'),1);
    env.ATLAS_IDENTITY_SECRET=random();
    await ok(await sync('delete',{token:session.token}));
    assert.equal(count(db,'atlas_travelers'),0);
    assert.equal(saved(db),before);
    await refused(await sync('create'));
  });

  test(kind+' transient guard errors refuse credentials without a pause warning and recover on retry',async t=>{
    const api=service(t,kind,{ATLAS_IDENTITY_SECRET:random(),ATLAS_ADMIN_KEY:random()});
    const {db,sync}=api;
    const key=await ok(await sync('create'));
    const {sent,proof}=enableMail(api);
    const original=saved(db);
    const prepare=db.prepare;
    let failed=0,down=true;
    t.mock.method(db,'prepare',function(sql,...args){
      if(down&&sql.includes('SELECT verifier FROM atlas_identity_guard')){
        failed++;
        throw Error('D1_ERROR: service temporarily unavailable');
      }
      return prepare.call(this,sql,...args);
    });
    const retry=async response=>{
      assert.equal(response.status,503);
      assert.deepEqual(await response.json(),{code:'sign_in_retry'});
    };
    await retry(await api.status());
    await retry(await sync('challenge',fields));
    await retry(await sync('create'));
    await retry(await sync('signIn',fields));
    await retry(await sync('link',{...fields,token:key.token}));
    await retry(await sync('deletionMethods'));
    await retry(await sync('prepareDelete',fields));
    assert.equal((await ok(await sync('read',{token:key.token}))).room,key.room);
    assert.equal((await api.admin()).signInPaused,undefined);
    assert.equal(failed,8);
    assert.equal(sent.length,0);
    assert.equal(count(db,'atlas_travelers'),1);
    assert.equal(count(db,'atlas_challenges'),0);
    down=false;
    assert.equal(saved(db),original);
    assert.equal((await ok(await api.status())).signIn.email,true);
    await ok(await sync('link',await proof(key.token)));
    assert.equal(count(db,'atlas_identities'),1);
    assert.equal((await api.admin()).signInPaused,undefined);
  });

  test(kind+' missing 0014 stays paused and visible to the admin',async t=>{
    const api=service(t,kind,{ATLAS_IDENTITY_SECRET:random(),ATLAS_ADMIN_KEY:random()});
    await ok(await api.status());
    api.db.exec('DROP TABLE atlas_identity_guard');
    assert.equal((await ok(await api.status())).signInPaused,true);
    await refused(await api.sync('create'));
    await refused(await api.sync('challenge',fields));
    assert.equal((await api.admin()).signInPaused,true);
    assert.equal(count(api.db,'atlas_travelers'),0);
  });

  test(kind+' upgraded populated 0013 database requires a confirmed original, missing migration fails closed',async t=>{
    const original=random(),token=random(),home=randomUUID();
    const identity=await keyed({ATLAS_IDENTITY_SECRET:original},'email',fields.email),hash=await digest(token);
    const api=service(t,kind,{ATLAS_IDENTITY_SECRET:random(),ATLAS_ADMIN_KEY:random()},db=>{
      if(kind==='worker')db.exec('DROP TABLE atlas_identity_guard');
      else migrate(db,readdirSync(migrations).filter(file=>file.endsWith('.sql')&&file<migration).sort());
      db.prepare('INSERT INTO atlas_travelers(digest,home,room) VALUES(?,?,?)').run(hash,home,home);
      db.prepare('INSERT INTO atlas_identities VALUES(?,?,?)').run(identity,home,'email');
    });
    const {env,db,sync}=api,{proof}=enableMail(api);
    await refused(await sync('challenge',fields));
    assert.equal((await ok(await sync('read',{token}))).room,home);
    if(kind==='worker')migrate(db,[migration]);
    for(const setting of [undefined,true,'1','true',enrollment+' ']){
      env.ATLAS_IDENTITY_ENROLLMENT=setting;
      await refused(await sync('challenge',fields));
      assert.equal(saved(db),undefined);
    }
    env.ATLAS_IDENTITY_SECRET=original;
    await refused(await sync('signIn',fields));
    env.ATLAS_IDENTITY_ENROLLMENT=enrollment;
    assert.equal((await api.admin()).signInPaused,undefined);
    delete env.ATLAS_IDENTITY_ENROLLMENT;
    assert.ok(saved(db));
    const session=await ok(await sync('signIn',await proof()));
    assert.equal((await ok(await sync('read',session))).room,home);
    assert.equal(count(db,'atlas_travelers'),1);
    env.ATLAS_IDENTITY_SECRET=random();
    await refused(await sync('challenge',fields));
    await ok(await sync('delete',{token}));
    assert.equal(count(db,'atlas_travelers'),0);
  });
}

test('competing first starts cannot pin two different secrets or replace the winner',async t=>{
  const {db}=service(t,'worker'),DB=workerDB(db);
  const options=[{DB,ATLAS_IDENTITY_SECRET:random()},{DB,ATLAS_IDENTITY_SECRET:random()}];
  const paused=await Promise.all(options.map(identityPaused));
  assert.deepEqual([...paused].sort(),[false,true]);
  assert.deepEqual(await Promise.all(options.map(identityPaused)),paused);
  assert.equal(count(db,'atlas_identity_guard'),1);
});

test('admin overview has a bilingual warning that never renders the verifier',()=>{
  const html=readFileSync('server/admin.html','utf8');
  assert.match(html,/id="identityWarning" role="alert" hidden/);
  assert.match(html,/warning.hidden=data.signInPaused!==true/);
  assert.match(html,/Sign-in and registration are paused/);
  assert.match(html,/登录和注册已暂停/);
  assert.doesNotMatch(html,/data\.verifier/);
});
