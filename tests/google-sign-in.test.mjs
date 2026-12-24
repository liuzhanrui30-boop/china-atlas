import {openSignInPage} from './google-button-fixture.mjs';
import * as AtlasGateway from '../server/api.mjs';
import {protectApp} from '../deploy/sign-in-policy.mjs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname,join,resolve} from 'node:path';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import ts from 'typescript';

const require=createRequire(import.meta.url);
const folder='modules/atlas-google-sign-in/';
const read=file=>readFileSync(new URL('../'+file,import.meta.url),'utf8');
const kotlin=read(folder+'android/src/main/java/app/chinaatlas/signin/AtlasGoogleSignInModule.kt');

test('installed Expo discovers the local module and resolves its Android class only',()=>{
  const pkg=require.resolve('expo-modules-autolinking/package.json',{paths:[require.resolve('expo/package.json')]});
  const cli=join(dirname(pkg),require(pkg).bin['expo-modules-autolinking']);
  const run=(cmd,platform='android')=>JSON.parse(execFileSync(process.execPath,[cli,cmd,'--platform',platform,'--json'],
    {encoding:'utf8',windowsHide:true,maxBuffer:4*1024*1024}));
  const local=run('search')['atlas-google-sign-in'];
  assert.equal(local.isLocal,true);
  assert.equal(resolve(local.path),resolve(folder));
  assert.deepEqual(local.duplicates,[]);
  const android=run('resolve').modules.filter(m=>m.packageName==='atlas-google-sign-in');
  assert.equal(android.length,1);
  const project=android[0].projects[0];
  assert.equal(resolve(project.sourceDir),resolve(folder,'android'));
  assert.deepEqual(project.modules.map(m=>m.classifier),['app.chinaatlas.signin.AtlasGoogleSignInModule']);
  assert.equal(run('search','apple')['atlas-google-sign-in'],undefined);
});

function bridge(native,file='index.android.ts'){
  const exports={};
  const {outputText}=ts.transpileModule(read(folder+file),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
  });
  compileFunction(outputText,['exports','require'])(exports,name=>{
    assert.equal(name,'expo');
    assert.equal(file,'index.android.ts');
    return {requireOptionalNativeModule:id=>{assert.equal(id,'AtlasGoogleSignIn');return native}};
  });
  return exports;
}

test('web and iOS stay native-free and a build without the module cannot open Google',async()=>{
  for(const impl of [bridge(null,'index.ts'),bridge(null)]){
    assert.equal(impl.isAvailable(),false);
    assert.deepEqual(await impl.signIn('public','nonce'),{status:'unavailable'});
    await impl.clear();
  }
});

test('Android passes the exact nonce once, ignores a second tap, and returns only one of four safe outcomes',async()=>{
  const client='fixture.apps.googleusercontent.com',nonce=crypto.randomUUID();
  const token=crypto.randomUUID(),email='private@example.org',name='Private Person';
  const result=Promise.withResolvers();
  let calls=0,clears=0;
  const api=bridge({isAvailable:()=>true,clear:async()=>{clears++},signIn:async(id,value)=>{
    calls++;
    assert.equal(id,client);assert.equal(value,nonce);
    return result.promise;
  }});
  assert.equal(api.isAvailable(),true);
  assert.deepEqual(await api.signIn('',nonce),{status:'unavailable'});
  const first=api.signIn(client,nonce);
  assert.deepEqual(await api.signIn(client,nonce),{status:'cancelled'});
  result.resolve({status:'token',token,email,name});
  assert.deepEqual(await first,{status:'token',token});
  assert.equal(calls,1);
  await api.clear();assert.equal(clears,1);
  for(const status of ['cancelled','failed','unavailable','unexpected']) {
    const impl=bridge({signIn:async()=>({status,token,email,name})});
    assert.deepEqual(await impl.signIn(client,nonce),{status:status==='unexpected'?'failed':status});
  }
  const fail=()=>{throw Error([token,email,name].join(' '))};
  const broken=bridge({signIn:fail,isAvailable:fail,clear:fail});
  assert.equal(broken.isAvailable(),false);
  assert.deepEqual(await broken.signIn(client,nonce),{status:'failed'});
  await broken.clear();
});

test('the Android module uses the button flow, handles activity teardown and has no profile or persistence path',()=>{
  const gradle=read(folder+'android/build.gradle');
  for(const dependency of ['androidx.credentials:credentials:1.6.0','androidx.credentials:credentials-play-services-auth:1.6.0',
    'com.google.android.libraries.identity.googleid:googleid:1.2.1','com.google.android.gms:play-services-base:18.11.1'])
    assert.ok(gradle.includes("'"+dependency+"'"));
  for(const part of ['Name("AtlasGoogleSignIn")','GetSignInWithGoogleOption.Builder(client).setNonce(nonce)',
    'TYPE_GOOGLE_ID_TOKEN_CREDENTIAL','GoogleIdTokenCredential.createFrom(credential.data).idToken',
    'GoogleIdTokenParsingException','GetCredentialCancellationException','GetCredentialProviderConfigurationException',
    'GetCredentialUnsupportedException','GetCredentialInterruptedException','NoCredentialException',
    'clearCredentialStateAsync','OnActivityDestroys { cancel() }','OnDestroy { cancel() }','signal.cancel()',
    'active.compareAndSet(null, attempt)','active.compareAndSet(attempt, null)'])assert.ok(kotlin.includes(part),part);
  assert.doesNotMatch(kotlin,/\.displayName|\.givenName|\.familyName|\.email|\.profilePictureUri|\.id\b|\.message|\.localizedMessage|\.reject\(|throw\s|SharedPreferences|FileOutput|DataStore|\.putString|\.write|\.printStackTrace|println|Log\.|Timber\./);
  for(const file of [folder+'index.android.ts',folder+'index.ts','src/identityBridge.ts','src/AssistantAccess.tsx']){
    const source=read(file);
    assert.doesNotMatch(source,/console\.|\blogger\b|localStorage|sessionStorage|SecureStore|AsyncStorage|storeKey|setItem|\.write\(|['"]\.\/storage|JSON\.stringify|\.displayName|\.givenName/);
    assert.doesNotMatch(source,/(?:say|Error|reject|alert)\([^\n]*(?:\.message|credential|idToken|\btoken\b|\bname\b|email\.trim\(\)|\+\s*email\b)/);
  }
  const account=read('src/account.ts');
  assert.doesNotMatch(account,/console\.|logger\.|(?:storeKey|storeDevice|update|Error)\([^\n]*(?:email|idToken|displayName|\.message)/);
  assert.equal((account.match(/storeKey\(/g)??[]).length,1);
  assert.match(account,/JSON\.stringify\(\{api:syncURL,key,temporary:!!state\.temporary,expiresAt:/);
});

test('repeat sign-in visits load fresh documents and still check every response',async()=>{
  const visited=new Set();
  let checked=0;
  const page={
    async goto(address){
      const url=new URL(address);
      assert.equal(url.hash,'#trip');
      assert.equal(url.searchParams.get('invite'),'private-test-value');
      url.hash='';
      if(visited.has(url.href))return null;
      visited.add(url.href);
      return {status:()=>200,headers:()=>({})};
    },
    locator:selector=>({evaluateAll:read=>{
      assert.equal(selector,'meta[name="referrer"]');
      checked++;
      return read([{content:'strict-origin-when-cross-origin'}]);
    }})
  };
  for(const path of ['/assistant/','/assistant/','/assistant/','/delete-account/','/delete-account/']){
    await openSignInPage(page,path);
  }
  assert.equal(checked,5);
  await assert.rejects(openSignInPage({...page,goto:async()=>null},'/assistant/'),/new document response/);
});

test('the web script is requested on demand, times out after eight seconds and can be retried',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const scripts=[],exports={},window={};
  const document={createElement:type=>{assert.equal(type,'script');return {remove(){this.removed=true}}},
    head:{appendChild:s=>scripts.push(s)}};
  const {outputText}=ts.transpileModule(read('src/identityBridge.ts'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}
  });
  compileFunction(outputText,['exports','require','window','document'])(exports,()=>({}),window,document);
  assert.equal(scripts.length,0);
  const attempt=exports.googleScript();
  assert.equal(exports.googleScript(),attempt);
  assert.equal(scripts.length,1);
  assert.equal(scripts[0].src,'https://accounts.google.com/gsi/client');
  assert.equal(scripts[0].referrerPolicy,undefined, 'inherit the page policy for the Google script');
  t.mock.timers.tick(7999);
  assert.ok(!scripts[0].removed);
  t.mock.timers.tick(1);
  await assert.rejects(attempt,/unavailable/);
  assert.equal(scripts[0].removed,true);
  const retry=exports.googleScript();
  assert.equal(scripts.length,2);
  const id={initialize(){},renderButton(){}};
  window.google={accounts:{id}};
  scripts[1].onload();
  assert.equal(await retry,id);
});

test('app shells allow the exact identity script and only hashed inline scripts',()=>{
  const code='window.ready=true;\n';
  const digest=createHash('sha256').update(code).digest('base64');
  const html=protectApp('<html><head><script>'+code+'</script></head><body><script defer src="/app.js"></script></body></html>',
    {EXPO_PUBLIC_CONTENT_URL:'https://guide.example.org/path?q=1'});
  assert.match(html,/<meta name="referrer" content="strict-origin-when-cross-origin">/);
  assert.doesNotMatch(html,/Cross-Origin-Opener-Policy/i);
  const policy=html.match(/Content-Security-Policy" content="([^"]+)"/)[1];
  assert.equal(policy.split(';')[0],"script-src 'self' https://accounts.google.com/gsi/client 'sha256-"+digest+"'");
  assert.ok(html.indexOf('Content-Security-Policy')<html.indexOf('<script>'));
  assert.match(policy,/frame-src 'self' https:\/\/accounts\.google\.com\/gsi\/;/);
  assert.match(policy,/connect-src [^;]*https:\/\/guide.example.org https:\/\/accounts\.google\.com\/gsi\/;/);
  assert.doesNotMatch(policy,/unsafe-eval|\*|path\?q/);
  assert.doesNotMatch(html,/<script[^>]*google\.com/);
  for(const file of ['deploy/github-pages.mjs','sites/china-atlas-cloud/build.mjs'])assert.match(read(file),/protectApp\(/);
});

test('only Worker app documents share their origin, without isolating the sign-in popup',async()=>{
  const files=new Map([['/',[Buffer.from('<html></html>').toString('base64'),'text/html; charset=utf-8',false]],
    ['/offline-register.js',['','text/javascript',false]]]);
  const source=read('sites/china-atlas-cloud/worker.mjs').replace(/^export default \{/m,'return {');
  // Node 24 lacks the Worker's base64 decoder. Keep this shim local to the fixture.
  class Bytes extends Uint8Array{
    static fromBase64(value){return Buffer.from(value,'base64')}
  }
  const worker=compileFunction(source,['FILES','ADMIN_HTML','Uint8Array','AtlasGateway'])(files,'<html>Admin</html>',Bytes,AtlasGateway);
  const env={ATLAS_INVITE:crypto.randomUUID(),ATLAS_ADMIN_KEY:crypto.randomUUID()};
  const invited='atlas_invite='+env.ATLAS_INVITE;
  const session=(await AtlasGateway.adminCookie(env.ATLAS_ADMIN_KEY,'https://atlas.example')).split(';')[0];
  const get=(path,cookie=invited)=>worker.fetch(new Request('https://atlas.example'+path,{headers:{cookie}}),env);
  for(const path of ['/','/?invite='+env.ATLAS_INVITE,'/assistant/','/city/beijing/']){
    const response=await get(path);
    assert.equal(response.status,200,path);
    assert.match(response.headers.get('Content-Type'),/^text\/html/);
    assert.equal(response.headers.get('Referrer-Policy'),'strict-origin-when-cross-origin');
    assert.doesNotMatch(response.headers.get('Cross-Origin-Opener-Policy')??'',/(?:^|,)\s*same-origin\s*(?:;|,|$)/i);
  }
  for(const [path,cookie,status] of [['/manage','',200],['/manage',session,200],
    ['/','',404],['/offline-register.js',invited,200],['/unknown',invited,404]]){
    const response=await get(path,cookie);
    assert.equal(response.status,status,path);
    const signInForm=path==='/manage'&&!cookie;
    assert.equal(response.headers.get('Referrer-Policy'),signInForm?'same-origin':'no-referrer',path);
    if(signInForm)assert.match(await response.text(),/action="\/manage\/login"/);
  }
  for(const asset of ['temple-film.123.mp4','cities/beijing.abc.jpg','regions/sh0.def.mp4']){
    const path='/assets/assets/'+asset;
    const response=await get(path);
    assert.equal(response.status,302);
    assert.equal(response.headers.get('Location'),'https://liuzhanrui30-boop.github.io/china-atlas'+path);
    assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
  }
});
