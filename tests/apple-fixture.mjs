import assert from 'node:assert/strict';
import {createHash,generateKeyPairSync,randomBytes,sign,verify} from 'node:crypto';
import {service} from './service-fixture.mjs';
import {fixtureNow} from './browser-clock.mjs';

const pair=()=>generateKeyPairSync('rsa',{modulusLength:2048});
const keys=[pair(),pair(),pair()];
const clientKey=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const issuer='https://appleid.apple.com',bundle='app.chinaatlas.travel',google='12345-ios.apps.googleusercontent.com';
const encode=body=>Buffer.from(JSON.stringify(body)).toString('base64url');
const decode=body=>JSON.parse(Buffer.from(body,'base64url'));
const hash=code=>createHash('sha256').update(code).digest().subarray(0,16).toString('base64url');
const jwk=i=>({...keys[i].publicKey.export({format:'jwk'}),kid:'test-'+i,alg:'RS256',use:'sig'});
const now=()=>Math.floor(fixtureNow()/1000);

export async function ok(response){
  assert.equal(response.status,200);
  return response.json();
}

// Recorded response shapes. Sign only synthetic claims with ephemeral test keys.
// Never send a request outside the local and Worker fixtures.
export function appleFixture(t,kind){
  let mail;
  const jobs=[],calls=[],errors=[],redeemed=new Set();
  const api=service(t,kind,{
    ATLAS_IDENTITY_SECRET:randomBytes(32).toString('hex'),
    ATLAS_APPLE_TEAM_ID:'TESTTEAM01',ATLAS_APPLE_KEY_ID:'TESTKEY001',ATLAS_APPLE_CLIENT_ID:bundle,
    ATLAS_APPLE_PRIVATE_KEY:clientKey.privateKey.export({type:'pkcs8',format:'pem'}).toString(),
    ATLAS_GOOGLE_CLIENT_ID:'web.apps.googleusercontent.com',ATLAS_GOOGLE_IOS_CLIENT_ID:google,
    ATLAS_EMAIL_SIGN_IN:'1',ATLAS_MAILER:{send:async entry=>{mail=entry}},defer:job=>jobs.push(job)
  });
  const replies={kids:[0,1],exchange:200,revoke:200,token:'synthetic-refresh-'+crypto.randomUUID()};
  const jwt=(claims,i=1,patch={})=>{
    const data=encode({kid:'test-'+i,alg:'RS256',...patch})+'.'+encode(claims);
    return data+'.'+sign('RSA-SHA256',Buffer.from(data),keys[i].privateKey).toString('base64url');
  };
  const token=(nonce,override={},i=1)=>{
    const iat=now();
    return jwt({iss:issuer,aud:bundle,sub:'person-a',nonce,iat,exp:iat+300,...override},i);
  };
  const event=(type,settings={})=>{
    const item={type,sub:settings.sub??'person-a',event_time:fixtureNow()};
    return jwt({iss:issuer,aud:bundle,iat:now(),jti:crypto.randomUUID(),events:settings.string?JSON.stringify(item):item,
      ...settings.claims},settings.kid??1,settings.header);
  };
  const provider=async(url,options)=>{
    try{
      assert.equal(options.redirect,'error');
      assert.ok(options.signal instanceof AbortSignal);
      if([issuer+'/auth/keys','https://www.googleapis.com/oauth2/v3/certs'].includes(url)){
        calls.push({kind:'keys',url});
        assert.equal(options.body,undefined);
        return Response.json({keys:replies.kids.map(jwk)});
      }
      assert.ok([issuer+'/auth/token',issuer+'/auth/revoke'].includes(url));
      const kind=url.slice(url.lastIndexOf('/')+1);
      const fields=Object.fromEntries(new URLSearchParams(options.body));
      calls.push({kind,fields});
      assert.equal(options.method,'POST');
      assert.equal(new Headers(options.headers).get('content-type'),'application/x-www-form-urlencoded');
      assert.equal(fields.client_id,bundle);
      assert.ok(!Object.hasOwn(fields,'redirect_uri'));
      const [header,payload,signature]=fields.client_secret.split('.');
      assert.deepEqual(decode(header),{alg:'ES256',kid:'TESTKEY001'});
      const claims=decode(payload);
      assert.equal(claims.iss,'TESTTEAM01');
      assert.equal(claims.sub,bundle);
      assert.equal(claims.aud,issuer);
      assert.ok(claims.iat<=now()&&claims.iat>=now()-10);
      assert.ok(claims.exp>now()&&claims.exp-claims.iat<=15777000);
      assert.ok(verify('sha256',Buffer.from(header+'.'+payload),{key:clientKey.publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(signature,'base64url')));
      if(kind==='revoke'){
        assert.deepEqual(Object.keys(fields).sort(),['client_id','client_secret','token','token_type_hint']);
        assert.equal(fields.token_type_hint,'refresh_token');
        if(typeof replies.revoke==='function')return replies.revoke();
        if(replies.revoke==='hang')return new Promise(()=>{});
        if(replies.revoke==='down')throw new TypeError('offline');
        return new Response(null,{status:replies.revoke});
      }
      assert.deepEqual(Object.keys(fields).sort(),['client_id','client_secret','code','grant_type']);
      assert.equal(fields.grant_type,'authorization_code');
      if(replies.exchange==='down')throw new TypeError('offline');
      if(redeemed.has(fields.code))return Response.json({error:'invalid_grant'},{status:400});
      redeemed.add(fields.code);
      if(replies.exchange!==200)return Response.json({error:'invalid_grant'},{status:replies.exchange});
      return Response.json({token_type:'Bearer',expires_in:3600,access_token:'discard-access',
        refresh_token:replies.token,id_token:replies.idToken});
    }catch(error){
      if(error.message!=='offline')errors.push(error);
      throw error;
    }
  };
  t.after(()=>assert.deepEqual(errors,[]));
  const sync=(action,body)=>api.sync(action,body,{provider});
  async function proof(settings={}){
    const credentials={provider:'apple',device:crypto.randomUUID(),token:settings.token};
    const {nonce}=await ok(await sync('challenge',credentials));
    const authorizationCode='code + / % = '+crypto.randomUUID();
    const idToken=token(nonce,{c_hash:hash(authorizationCode),...settings.claims});
    return {...credentials,nonce,idToken,authorizationCode};
  }
  const email=async token=>{
    const cred={provider:'email',email:'traveller@example.org',device:crypto.randomUUID(),token};
    const {nonce}=await ok(await sync('challenge',cred));
    return {...cred,nonce,code:mail.code};
  };
  const notify=payload=>api.send('/api/apple/notifications',{payload},{provider});
  return {...api,sync,proof,token,event,email,notify,google,calls,jobs,replies};
}
