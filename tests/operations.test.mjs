import {compileFunction} from 'node:vm';
import ts from 'typescript';
import * as fields from '../src/diagnosticFields.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {resolve} from 'node:path';
import {readFileSync} from 'node:fs';
import {service} from './service-fixture.mjs';
import {day} from '../server/access.mjs';
import {midnight,measure} from '../server/operations.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {queue} from '../src/diagnosticQueue.ts';
import {cleanReport,routeLabel} from '../src/diagnosticFields.ts';

const privateText='Guest Elena 123 Any Street, hotel 18 · traveler@example.org · 192.0.2.77';
const endpoint='/api/diagnostics';
const secret=()=>randomBytes(32).toString('hex');
const valid={event:'error',version:'0.9.0',platform:'web',kind:'TypeError',screen:'plan',frames:[[50,3]],route:''};
const start=Date.parse('2031-11-10T11:30:00Z');

test('client allow-list, offline bound, revoked consent and daily installation rotation',async t=>{
  t.mock.timers.enable({apis:['Date'],now:start});
  let allowed=false,offline=true;
  const store=new Map(),sent=[];
  const options={allowed:()=>allowed,screen:()=>privateText,version:'0.9.0',platform:'ios',
    storage:{read:key=>store.get(key)??null,write:(key,value)=>store.set(key,value)},
    send:async data=>{if(offline)throw Error(privateText);sent.push(data);return {ok:true,status:200}}};
  const q=queue(options);
  const error=new TypeError(privateText);
  error.stack='TypeError: '+privateText+'\n'+('    at '+privateText+' (https://example.org/'+privateText+':120:8)\n').repeat(12);
  q.error(error);q.trip();q.active();
  assert.equal(store.size,0);
  allowed=true;q.active();
  const today=JSON.parse(store.get('diagnostics-day'));
  for(let i=0;i<12;i++)q.error(error);
  await new Promise(setImmediate);
  assert.equal(JSON.parse(store.get('diagnostics-queue')).length,5);
  assert.ok(!JSON.stringify([...store.values()]).includes(privateText));
  offline=false;
  await q.flush();
  assert.equal(sent.length,5);
  assert.deepEqual(sent[0].frames,Array(4).fill([120,8]));
  assert.equal(sent[0].screen,'other');
  assert.equal(sent[0].kind,'TypeError');
  assert.ok(!JSON.stringify(sent).includes(privateText));
  q.trip();await new Promise(setImmediate);
  assert.equal(sent.at(-1).event,'trip');
  t.mock.timers.setTime(start+day);
  q.active();await new Promise(setImmediate);
  const active=sent.at(-1);
  assert.equal(active.event,'active');
  assert.notEqual(active.nonce,today.nonce);
  const other=queue(options);
  other.active();await new Promise(setImmediate);
  assert.equal(sent.at(-1).nonce,active.nonce);
  const length=sent.length;
  allowed=false;q.error(error);q.trip();other.active();await q.flush();
  assert.equal(sent.length,length);
  assert.equal(cleanReport({...valid,kind:privateText}),undefined);
  assert.equal(routeLabel('/api/plan/'+privateText),undefined);
  q.stop();other.stop();
});

for(const kind of ['local','worker']){
  test(kind+' diagnostics discard private fields and reject user text in every allowed field, throttle, expire',async t=>{
    t.mock.timers.enable({apis:['Date'],now:start});
    const api=service(t,kind,{ATLAS_ADMIN_KEY:secret()});
    const post=payload=>api.send(endpoint,payload);
    const token=secret();
    const message={...valid,message:privateText,stack:privateText,trip:{name:privateText},address:privateText,token};
    assert.equal((await post(message)).status,200);
    assert.equal((await post(message)).status,200);
    for(const field of ['version','platform','screen','kind','route','frames']){
      assert.equal((await post({...valid,[field]:privateText})).status,400);
    }
    assert.equal((await post({...valid,frames:[[12,privateText]]})).status,400);
    assert.equal((await post({...valid,message:'x'.repeat(4096)})).status,413);
    const row=api.db.prepare('SELECT * FROM atlas_faults').get();
    assert.equal(row.hits,2);assert.equal(row.frames,'[[50,3]]');
    const data=await api.admin();
    assert.equal(data.operations.days.length,30);
    assert.equal(data.operations.days[0].errors,2);
    assert.equal(data.operations.reports.length,1);
    for(const item of [row,data,api.db.prepare('SELECT * FROM atlas_limits').all()]){
      const text=JSON.stringify(item);
      for(const value of [privateText,token,'traveler@example.org','192.0.2.77'])assert.ok(!text.includes(value));
    }
    for(let i=0;i<6;i++)assert.equal((await post(valid)).status,200);
    assert.equal((await post(valid)).status,429);
    t.mock.timers.setTime(start+29*day);
    assert.equal((await api.admin()).operations.reports.length,1);
    t.mock.timers.setTime(start+30*day);
    assert.equal((await api.admin()).operations.reports.length,0);
    assert.equal(api.db.prepare('SELECT count(*) n FROM atlas_faults').get().n,0);
  });

  test(kind+' anonymous daily totals deduplicate, rotate, count signups, members, admitted questions, limits and route p95',async t=>{
    t.mock.timers.enable({apis:['Date'],now:start});
    const api=service(t,kind,{ATLAS_ADMIN_KEY:secret(),ATLAS_IDENTITY_SECRET:secret(),DEEPSEEK_API_KEY:'fixture'});
    const code=secret().slice(0,32);
    const event=(event,nonce=code,date=start)=>api.send(endpoint,{event,nonce,day:midnight(date)});
    for(const name of ['active','trip']){
      const responses=await Promise.all([event(name),event(name),event(name)]);
      for(const response of responses)assert.equal(response.status,200);
    }
    assert.equal((await event('active',secret().slice(0,32))).status,200);
    const digests=api.db.prepare('SELECT digest FROM atlas_events').all().map(r=>r.digest);
    assert.equal(digests.length,3);assert.ok(!digests.includes(code));
    const {token,room}=await (await api.sync('create')).json();
    api.db.prepare("INSERT INTO atlas_identities VALUES(?,?,'google')").run(secret(),room);
    api.db.prepare("INSERT INTO atlas_entitlements VALUES('play',?,'subscription',?,'active',?,?)")
      .run(secret(),room,start+2*day,start);
    const ask={language:'en',messages:[{role:'user',content:'Which tea is mild?'}],token};
    const provider=async()=>Response.json({choices:[{finish_reason:'stop',message:{content:'Try green tea.'}}]});
    assert.equal((await api.send('/api/plan',ask,{provider})).status,200);
    const adapter=api.env.DB??localDatabase(api.db);
    for(let n=1;n<=20;n++)await measure(adapter,'/api/weather',n===20?503:n===2?429:200,start-n,start);
    await measure(adapter,'/api/fake/'+privateText,500,start-200,start);
    const {days}= (await api.admin()).operations;
    const [today]=days;
    assert.deepEqual([today.active,today.accounts,today.trips,today.members,today.questions,today.limits,today.failures],
      [2,1,1,1,1,1,1]);
    assert.deepEqual(today.latency.find(row=>row.route==='weather'),{route:'weather',p95:19,calls:20,failures:1});
    assert.ok(!JSON.stringify(days).includes(privateText));
    t.mock.timers.setTime(start+day);
    assert.equal((await event('active')).status,400);
    assert.equal((await event('active',code,start+day)).status,200);
    const next=await api.admin();
    assert.equal(next.operations.days[0].active,1);
    assert.equal(next.operations.days[1].active,2);
    const seen=api.db.prepare('SELECT digest FROM atlas_events').all();
    assert.equal(seen.length,1);assert.ok(!digests.includes(seen[0].digest));
  });

  test(kind+' server totals and route failures include requests without diagnostics consent',async t=>{
    t.mock.timers.enable({apis:['Date'],now:start});
    const api=service(t,kind,{ATLAS_ADMIN_KEY:secret(),ATLAS_IDENTITY_SECRET:secret(),
      DEEPSEEK_API_KEY:'fixture',ATLAS_DAILY_REQUEST_LIMIT:'1',ATLAS_INPUT_USD_PER_MILLION:'1',
      ATLAS_CACHED_INPUT_USD_PER_MILLION:'1',ATLAS_OUTPUT_USD_PER_MILLION:'1'});
    const {token,room}=await (await api.sync('create')).json();
    api.db.prepare("INSERT INTO atlas_identities VALUES(?,?,'google')").run(secret(),room);
    api.db.prepare("INSERT INTO atlas_entitlements VALUES('play',?,'subscription',?,'active',?,?)")
      .run(secret(),room,start+2*day,start);
    const ask={language:'en',messages:[{role:'user',content:'Which tea is mild?'}],token};
    const provider=async()=>Response.json({usage:{prompt_tokens:12,prompt_cache_hit_tokens:0,completion_tokens:4,total_tokens:16},
      choices:[{finish_reason:'stop',message:{content:'Try green tea.'}}]});
    assert.equal((await api.send('/api/plan',ask,{provider})).status,200);
    assert.equal((await api.send('/api/plan',ask,{provider})).status,429);
    assert.equal((await api.sync('challenge',{provider:'email'})).status,503);
    const {operations:{days,reports},daily}=await api.admin(),[today]=days;
    assert.deepEqual([today.active,today.trips,today.errors,reports.length],[0,0,0,0]);
    // Both pass account admission. The second hits the provider cap before spending.
    assert.deepEqual([today.accounts,today.members,today.questions,today.limits,today.failures],[1,1,2,1,1]);
    assert.deepEqual(today.latency,[{route:'plan',p95:0,calls:2,failures:0},{route:'sync',p95:0,calls:2,failures:1}]);
    assert.equal(daily.find(row=>row.feature==='helper').costNano,16000);
    for(const table of ['atlas_events','atlas_faults'])assert.equal(api.db.prepare('SELECT COUNT(*) n FROM '+table).get().n,0);
    for(const table of ['atlas_daily','atlas_latency','atlas_usage']){
      const data=JSON.stringify(api.db.prepare('SELECT * FROM '+table).all());
      for(const value of [token,room,ask.messages[0].content,'192.0.2.1'])assert.ok(!data.includes(value));
    }
  });

  test(kind+' diagnostics switch follows the privacy notice and error hints never opt anyone in',async t=>{
    const api=service(t,kind,{ATLAS_ADMIN_KEY:secret()});
    const values=new Map(),sent=[],pending=[];
    const storage={read:key=>values.get(key)??null,write:(key,value)=>values.set(key,value),
      removeKeys:keys=>keys.forEach(key=>values.delete(key))};
    const install=(screen,allowed)=>{
      const reporter=queue({allowed,screen,storage,platform:'web',version:'0.9.0',send:payload=>{
        sent.push(payload.event);
        const promise=api.send(endpoint,payload);
        pending.push(promise);
        return promise;
      }});
      reporter.active();
      return reporter;
    };
    const runtime=(file,deps)=>{
      const exports={};
      const source=ts.transpileModule(readFileSync('src/'+file,'utf8'),{fileName:file,compilerOptions:{
        target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
      }}).outputText;
      compileFunction(source,['exports','require'])(exports,name=>deps[name]);
      return exports;
    };
    const client=runtime('diagnostics.ts',{'./storage':storage,'./chunks':{chunk:async()=>({install})}});
    const jsx=(type,props)=>({type,props});
    let language='en',cursor=0;
    const state=[];
    function useState(initial){
      const i=cursor++;
      if(i>=state.length)state[i]=typeof initial==='function'?initial():initial;
      return [state[i],value=>{state[i]=value}];
    }
    const ui=runtime('HelperConsent.tsx',{'./diagnostics':client,'./language':{useLanguage:()=>language},
      './externalLink':{openLink:async()=>{throw Error('link unavailable')}},'./endpoints':{infoLink:()=>'/privacy'},
      './ui':{common:{},radius:{},palette:{}},'./consentStore':{agreed:()=>false},'react-native':{Pressable:'pressable'},
      react:{useState},'react/jsx-runtime':{jsx,jsxs:jsx}});
    function control(checked){
      state.length=0;
      const render=()=>{cursor=0;return ui.ConsentSetting().props.children};
      const zh=language==='zh',closed=render();
      const title=zh?'诊断 · '+(checked?'已开启':'已关闭'):'Diagnostics · '+(checked?'On':'Off');
      const row=closed.find(child=>child?.props?.accessibilityLabel===title);
      assert.equal(row.props.accessibilityRole,'button');
      assert.equal(row.props['aria-expanded'],false);
      assert.ok(row.props.style[1].minHeight>=44);
      assert.equal(JSON.stringify(closed).includes(zh?'允许发送诊断':'Share diagnostics'),false);
      row.props.onPress();
      const open=render();
      assert.equal(open.find(child=>child?.props?.accessibilityLabel===title).props['aria-expanded'],true);
      const children=open.find(child=>child?.props?.children?.some?.(item=>item.props.accessibilityRole==='switch')).props.children;
      assert.match(children[0].props.children,/30/);
      const index=children.findIndex(child=>child?.props?.accessibilityRole==='switch');
      assert.ok(index>0);
      assert.equal(children[index-1].props.children,zh?'阅读隐私政策':'Read privacy policy');
      assert.equal(children[index+1],false);
      const {props}=children[index];
      assert.equal(props.accessibilityRole,'switch');
      assert.equal(props.accessibilityLabel,zh?'允许发送诊断':'Share diagnostics');
      assert.equal(props['aria-checked'],checked);
      assert.ok(props.style[1].minHeight>=44);
      return {toggle:props.onPress,async checkPrivacy(){
        await children[index-1].props.onPress();
        const message=JSON.stringify(render());
        assert.ok(message.includes(zh?'无法打开隐私政策，请稍后重试。':'Couldn’t open the privacy policy. Try again later.'));
        assert.ok(!message.includes(zh?'设置未保存':'Couldn’t save this setting'));
      }};
    }
    client.startDiagnostics();
    client.recordCrash(new Error(privateText));
    assert.equal(client.diagnosticHint(false),'To share diagnostics, open Settings.');
    assert.equal(client.diagnosticHint(true),'可在设置中开启“诊断”。');
    await new Promise(setImmediate);
    assert.equal(values.size,0);
    assert.deepEqual(sent,[]);
    await control(false).checkPrivacy();
    control(false).toggle();
    await new Promise(setImmediate);
    await Promise.all(pending);
    assert.deepEqual(sent,['active']);
    assert.equal(client.diagnosticHint(false),'');
    client.recordCrash(new TypeError(privateText));
    await Promise.all(pending);
    assert.deepEqual(sent,['active','error']);
    const [today]=(await api.admin()).operations.days;
    assert.deepEqual([today.active,today.errors],[1,1]);
    language='zh';
    await control(true).checkPrivacy();
    control(true).toggle();
    control(false);
    client.recordCrash(new Error(privateText));
    assert.equal(client.diagnosticHint(true),'');
    assert.equal(values.size,0);
    assert.deepEqual(sent,['active','error']);
  });

  test(kind+' health checks storage and database with a fixed public response and a separate quota',async t=>{
    t.mock.timers.enable({apis:['Date'],now:start});
    let reads=0;
    const api=service(t,kind,{ATLAS_ADMIN_KEY:secret(),ATLAS_MEDIA_DIR:resolve('tests'),
      BUCKET:{head:async key=>{assert.equal(key,'atlas-health-check');reads++;return null}}});
    const get=()=>api.send('/api/health');
    for(let i=0;i<12;i++){
      const res=await get();assert.equal(res.status,200);assert.deepEqual(await res.json(),{ok:true});
      assert.match(res.headers.get('cache-control'),/no-store/);
    }
    assert.equal((await get()).status,429);
    if(kind==='worker')assert.equal(reads,12);
    t.mock.timers.setTime(start+60_000);
    assert.equal((await get()).status,200);
    api.env.ATLAS_MEDIA_DIR=resolve('tests','missing-health-directory');
    api.env.BUCKET.head=async()=>{throw Error(privateText)};
    const bad=await api.send('/api/health',undefined,{ip:'192.0.2.44'});
    assert.equal(bad.status,503);assert.deepEqual(await bad.json(),{ok:false});
    api.db.exec('DROP TABLE atlas_daily');
    api.env.ATLAS_MEDIA_DIR=resolve('tests');
    api.env.BUCKET.head=async()=>null;
    const broken=await api.send('/api/health',undefined,{ip:'192.0.2.45'});
    assert.equal(broken.status,503);assert.deepEqual(await broken.json(),{ok:false});
  });
}

test('operations copy identifies an unset ceiling as a launch blocker in both languages',()=>{
  const html=readFileSync('server/admin.html','utf8');
  assert.match(html,/Do not launch/);assert.match(html,/暂勿上线/);
});

test('request instrumentation forwards original results and reports only first-party route labels without credentials',async()=>{
  const url='https://atlas.example/api/diagnostics',reports=[],listeners=new Map(),store=new Map();
  const storage={read:key=>store.get(key)??null,write:(key,value)=>store.set(key,value)};
  let prior=0;
  const handler=()=>{prior++};
  let installed=handler;
  const original=async(target,options)=>{
    if(target===url){
      assert.equal(options.credentials,'omit');
      assert.equal(options.referrerPolicy,'no-referrer');
      assert.equal(options.redirect,'error');
      assert.deepEqual(Object.keys(options.headers),['Content-Type']);
      reports.push(JSON.parse(options.body));
      return Response.json({ok:true});
    }
    if(String(target).includes('/sync'))throw new TypeError(privateText);
    return new Response(privateText,{status:502});
  };
  const runtime={fetch:original,ErrorUtils:{getGlobalHandler:()=>installed,setGlobalHandler:h=>{installed=h}}};
  const deps={'./diagnosticQueue':{queue},'./diagnosticFields':fields,'./endpoints':{diagnosticsURL:url},
    './storage':storage,'../app.json':{expo:{version:'0.9.0'}},
    'react-native':{Platform:{OS:'android'},AppState:{addEventListener:(key,fn)=>{
      listeners.set(key,fn);return {remove:()=>listeners.delete(key)};
    }}}};
  const source=ts.transpileModule(readFileSync('src/reporter.ts','utf8'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
  }).outputText;
  const api={};
  compileFunction(source,['exports','require','globalThis'])(api,name=>deps[name],runtime);
  const watcher=api.install(()=> 'assistant',()=>true);
  try{
    const request=await runtime.fetch('https://atlas.example/api/plan?account='+encodeURIComponent(privateText));
    assert.equal(request.status,502);
    assert.equal(await request.text(),privateText);
    await runtime.fetch('https://elsewhere.example/api/plan');
    await assert.rejects(runtime.fetch('https://atlas.example/api/sync'),/Guest Elena/);
    installed(new TypeError(privateText),true);
    assert.equal(prior,1);
    await new Promise(setImmediate);
    assert.deepEqual(reports.slice(1).map(({kind,route})=>[kind,route]),[['HTTP5xx','plan'],['Network','sync'],['TypeError','']]);
    assert.ok(!JSON.stringify(reports).includes('Guest'));
    assert.ok(!JSON.stringify(reports).includes('account='));
  }finally{watcher.stop()}
  assert.equal(runtime.fetch,original);
  assert.equal(installed,handler);
  assert.equal(listeners.size,0);
});

test('the English and Chinese 30-day panels render a missing ceiling and update the selected day',()=>{
  const html=readFileSync('server/admin.html','utf8');
  const panel=html.slice(html.indexOf('const budgetLabel='),html.indexOf('async function overview()'));
  class Element{
    children=[];selectedIndex=0;
    append(...items){this.children.push(...items)}
    replaceChildren(...items){this.children=items}
  }
  for(const language of ['en-US','zh-CN']){
    const nodes={},get=id=>nodes[id]??=new Element();
    const render=compileFunction(panel+'\nreturn showOperations',['navigator','document','$','Option'])(
      {language},{createElement:()=>new Element()},get,class {constructor(text,value){Object.assign(this,{text,value})}});
    const days=Array.from({length:30},(_,i)=>({day:midnight(start)-i*day,active:30-i,latency:[{route:'plan',calls:2,p95:i+80,failures:1}]}));
    const data={monthly:{ceilingNano:null},operations:{days,reports:[{day:start,hits:1,kind:'TypeError',frames:'[]'}]},recovery:'ready',snapshotRowsWritten:123};
    render(data);
    assert.match(get('copyStatus').textContent,/123/);
    const label=language==='en-US'?/consenting installations only/:/仅限已同意的设备/;
    assert.deepEqual(get('totals').children.map(el=>label.test(el.children[0].textContent)),
      [true,false,true,false,false,false,true,false]);
    assert.match(get('latency').children[0].textContent,/5xx .* 1$/);
    data.recovery='space';render(data);
    assert.equal(get('copyStatus').role,'alert');
    assert.match(get('copyStatus').textContent,language==='en-US'?/free space/:/剩余空间/);
    assert.equal(get('launch').hidden,false);
    assert.match(get('launch').textContent,language==='en-US'?/Do not launch/:/暂勿上线/);
    assert.equal(get('dailyDate').children.length,30);
    get('dailyDate').selectedIndex=29;get('dailyDate').onchange();
    assert.equal(get('totals').children[0].children[1].textContent,1);
    assert.match(get('latency').children[0].textContent,/109 ms/);
    assert.match(get('reports').children[0].textContent,/TypeError/);
    data.monthly.ceilingNano=1;render(data);
    assert.equal(get('launch').hidden,true);
  }
});
