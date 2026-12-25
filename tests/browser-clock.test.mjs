import assert from 'node:assert/strict';
import {readdirSync,readFileSync} from 'node:fs';
import {test} from 'node:test';
import {createContext,runInContext} from 'node:vm';
import ts from 'typescript';
import {browserClock,browserStart,fixtureNow,passStart,reviewStart} from './browser-clock.mjs';
import {playFixture} from './play-fixture.mjs';
import {appleFixture,ok} from './apple-fixture.mjs';
import {signed,trustTestRoot} from './store-certificates.mjs';
import {verifyStoreJWS} from '../server/store-jws.mjs';
import {workerDB} from './service-fixture.mjs';
import {schema,schemaDatabase} from '../deploy/atlas-data.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {chinaDate,defaultPreferences,nextDate} from '../src/planner.ts';
import {recommendedPlan,regionalDays,regionalStays} from '../src/regionPlan.ts';
import {stayUrl} from '../src/partnerLinks.ts';
import {regionalRainOption} from '../src/rainPlans.ts';

// These measure input, compositing and frame timestamps in an unmodified
// browser. They may use monotonic time, but still cannot read today's date.
const nativeTiming = new Map([
  ['smooth-browser.mjs','drag and wheel frame intervals'],
  ['gesture-input.mjs','paced input shared by the timing suites'],
  ['gesture-layers.mjs','compositor layer capture'],
  ['gesture-trace.mjs','alignment of browser traces and input timestamps'],
]);

function clockErrors(file,source,files){
  const tree=ts.createSourceFile(file,source,ts.ScriptTarget.Latest,true,ts.ScriptKind.JS);
  const imported=tree.statements.some(s=>ts.isImportDeclaration(s)&&s.moduleSpecifier.text==='./browser-clock.mjs'
    &&s.importClause?.namedBindings?.elements?.some(e=>e.name.text==='browserClock'));
  const first=tree.statements.find(s=>!ts.isImportDeclaration(s));
  const ready=imported&&/^const\s+wall\s*=\s*browserClock\(/.test(first?.getText(tree)??'');
  const delegated=file==='operations-browser.mjs'&&source.includes('checkOperations(browser,wall)');
  const errors=[],contexts=new Set();
  function visit(node){
    const fail=reason=>errors.push(file+':'+(tree.getLineAndCharacterOfPosition(node.getStart(tree)).line+1)+' '+reason);
    // Also check supporting test modules, even when their names don't say "fixture".
    const dependency=ts.isImportDeclaration(node)||ts.isExportDeclaration(node)?node.moduleSpecifier:
      ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword?node.arguments[0]:undefined;
    if(dependency&&ts.isStringLiteral(dependency)&&/^\.\/[^/]+\.mjs$/.test(dependency.text)
      &&dependency.text!=='./browser-clock.mjs')files?.add(dependency.text.slice(2));
    if(ts.isVariableDeclaration(node)&&node.initializer?.getText(tree).startsWith('await wall.context('))
      contexts.add(node.name.getText(tree));
    if(ts.isNewExpression(node)||ts.isCallExpression(node)){
      const call=node.expression.getText(tree).replace(/^(?:globalThis|window|self)\./,''),args=node.arguments??[];
      const beforeSetup=!ready||node.getStart(tree)<first.end;
      if(beforeSetup&&(
        call==='Date.now'||call==='Date'&&(!ts.isNewExpression(node)||!args.length)||
        call==='chinaDate'&&!args.length||call==='defaultPreferences'&&(!args[2]||args[2].getText(tree)==='undefined')||
        ['defaultRegionPlan','templatePreferences'].includes(call)&&(!args[1]||args[1].getText(tree)==='undefined')||
        call==='recommendedPlan'||call==='previewRoute'&&args.length<3
      ))fail('uncontrolled calendar read '+call);
      if(/\.clock\./.test(call))fail('use the shared clock for date changes');
      if(!nativeTiming.has(file)){
        if(/\.launch$/.test(call)&&!ready)fail('start the clock before launching');
        if(/^wall\.(?:page|context|set)$/.test(call)&&!ready&&!delegated)fail('missing browserClock setup');
        if(/\.newContext$|\.launchPersistentContext$/.test(call))fail('use wall.context');
        if(call.endsWith('.newPage')&&!contexts.has(call.slice(0,-8)))fail('use wall.page or a clocked context');
      }
    }
    ts.forEachChild(node,visit);
  }
  visit(tree);
  return errors;
}

test('all browser suites and fixtures use the shared calendar before reading dates or opening pages',()=>{
  // The StoreKit signing fixture also creates time-dependent certificates.
  const errors=[],files=new Set(['store-certificates.mjs']);
  for(const file of readdirSync('tests')){
    if(!file.endsWith('.mjs')||file.endsWith('.test.mjs'))continue;
    const source=readFileSync('tests/'+file,'utf8');
    if(/(?:^|-)browser\.mjs$|fixture|^review-|shots\.mjs$/.test(file)||/['"]playwright['"]/.test(source)||nativeTiming.has(file))files.add(file);
  }
  for(const file of files)errors.push(...clockErrors(file,readFileSync('tests/'+file,'utf8'),files));
  assert.ok(files.has('helper-replan-cases.mjs'));
  for(const file of ['ios-browser.mjs','apple-delete-browser.mjs','apple-shots.mjs','apple-fixture.mjs','plan-status-fixture.mjs'])
    assert.ok(files.has(file),file);
  assert.deepEqual(errors,[]);
  for(const snippet of ['Date.now()','new Date()','Date()','globalThis.Date.now()','chinaDate()','defaultPreferences()',
    "import {browserClock} from './browser-clock.mjs'; const wall=browserClock(Date.now())",
    'await browser.newPage()','await browser.newContext()','await page.clock.setFixedTime(0)']){
    assert.ok(clockErrors('new-browser.mjs',snippet).length,snippet);
  }
  assert.ok(clockErrors('smooth-browser.mjs','Date.now()').length);
});

// Run the serialized init scripts in independent realms, including a cold
// tab and the worker response. No Playwright or listening socket is needed.
function mockBrowser(){
  let close;
  const scripts=new Set(),pages=[];
  const context={
    once(event,fn){assert.equal(event,'close');close=fn},
    async addInitScript(fn,arg){
      const script='('+fn.toString()+')('+JSON.stringify(arg)+')';
      scripts.add(script);
      return {async dispose(){assert.ok(scripts.delete(script))}};
    },
    pages:()=>pages,
    async newPage(){
      const realm=createContext({});
      for(const script of scripts)runInContext(script,realm);
      const page={context:()=>context,frames:()=>[page],read:code=>runInContext(code,realm),
        evaluate:(fn,arg)=>runInContext('('+fn.toString()+')('+JSON.stringify(arg)+')',realm)};
      pages.push(page);
      return page;
    },
    close(){close()},
  };
  return {newContext:async()=>context,newPage:()=>context.newPage(),scripts};
}

function testClock(t,start){
  const original=Date;
  t.after(()=>{globalThis.Date=original;delete globalThis[Symbol.for('china-atlas.test.clock')]});
  return browserClock(start);
}

test('the Node, page, frame, cold tab and worker dates agree while elapsed time keeps running',async t=>{
  const timers=[setTimeout,setInterval,performance.now];
  const wall=testClock(t);
  const a=mockBrowser(),b=mockBrowser();
  const page=await wall.page(a),context=await wall.context(b);
  const check=(read,when)=>{
    const before=fixtureNow(),value=read('Date.now()');
    assert.ok(value>=before&&value<=fixtureNow());
    assert.equal(read('new Date().toISOString().slice(0,10)'),when.slice(0,10));
    assert.equal(read('new Date(0).getTime()'),0);
    assert.ok(read('new Date() instanceof Date'));
    assert.equal(read('new Date(Date()).toISOString().slice(0,10)'),when.slice(0,10));
  };
  check(page.read,browserStart);
  const start=Date.now(),tick=performance.now();
  do{await new Promise(resolve=>setImmediate(resolve))}while(performance.now()-tick<32);
  assert.ok(Date.now()>start);
  assert.deepEqual([setTimeout,setInterval,performance.now],timers);
  for(const when of [reviewStart,passStart]){
    await wall.set(when);
    assert.equal(a.scripts.size,1);
    assert.equal(b.scripts.size,1);
    check(page.read,when);
    check((await context.newPage()).read,when);
    const worker=createContext({});
    runInContext(wall.worker(Buffer.from('globalThis.loaded=Date.now()')).toString(),worker);
    check(code=>runInContext(code,worker),when);
    assert.equal(new Date(worker.loaded).toISOString().slice(0,10),when.slice(0,10));
  }
  context.close();page.context().close();
  assert.equal(chinaDate(),'2026-12-25');
});

for(const kind of ['local','worker']){
  test(kind+' Apple proofs, notifications, signing certificates and session expiry follow the browser clock',async t=>{
    const wall=testClock(t,passStart),api=appleFixture(t,kind);
    trustTestRoot(t);
    const payload=jwt=>JSON.parse(Buffer.from(jwt.split('.')[1],'base64url'));
    const day=ms=>new Date(ms).toISOString().slice(0,10);
    const proof=await api.proof(),claims=payload(proof.idToken);
    assert.equal(day(claims.iat*1000),'2032-04-03');
    assert.equal(claims.exp-claims.iat,300);
    const session=await ok(await api.sync('signIn',proof));
    await ok(await api.sync('read',session));
    const tx=signed({transactionId:'12345',signedDate:fixtureNow()},'too early');
    await assert.rejects(verifyStoreJWS(tx));
    await wall.set('2032-05-05T04:00:00Z');
    assert.equal(day((await verifyStoreJWS(tx)).signedDate),'2032-04-03');
    await assert.rejects(verifyStoreJWS(tx,{phone:true}));
    assert.equal((await api.sync('read',session)).status,401);
    const next=await ok(await api.sync('signIn',await api.proof()));
    const event=api.event('consent-revoked'),notice=payload(event);
    assert.equal(day(notice.iat*1000),'2032-05-05');
    assert.equal(day(notice.events.event_time),'2032-05-05');
    await ok(await api.notify(event));
    assert.equal((await api.sync('read',next)).status,401);
  });

  test(kind+' sessions and signed Play fixture tokens follow the browser date',async t=>{
    const wall=testClock(t,passStart);
    const api=playFixture(t,kind);
    const {token}=await api.accountFor('clock@example.org');
    const claims=()=>JSON.parse(Buffer.from(api.jwt().split('.')[1],'base64url'));
    const first=claims();
    assert.equal(new Date(first.iat*1000).toISOString().slice(0,10),'2032-04-03');
    assert.equal(first.exp-first.iat,3600);
    assert.equal((await api.sync('read',{token})).status,200);
    await wall.set('2032-05-05T04:00:00Z');
    assert.equal(new Date(claims().iat*1000).toISOString().slice(0,10),'2032-05-05');
    assert.equal((await api.sync('read',{token})).status,401);
  });
}

test('parallel Henan runs keep their own hotel dates when another width finishes first',async t=>{
  const wall=testClock(t);
  const planned=Promise.withResolvers(),finished=Promise.withResolvers();
  const hotel=stay=>stayUrl('Luoyang',stay.checkIn,stay.checkOut,1);
  await Promise.all([
    wall.isolated(async()=>{
      const page=await wall.page(mockBrowser());
      await wall.set('2026-09-01T02:00:00Z');
      const plan=recommendedPlan('ha');
      plan.order.push(...[0,1,2,3].filter(i=>!plan.order.includes(i)));
      const [stay]=regionalStays(regionalDays(plan));
      assert.equal(stay.checkIn,'2026-09-15');
      planned.resolve(stay);
      await finished.promise;
      assert.equal(chinaDate(),'2026-09-01');
      assert.equal(page.read('new Date().toISOString().slice(0,10)'),'2026-09-01');
      assert.equal(new URL(hotel(stay)).searchParams.get('checkin'),stay.checkIn);
      page.context().close();
    }),
    wall.isolated(async()=>{
      const stay=await planned.promise;
      const page=await wall.page(mockBrowser());
      await wall.set('2026-12-24T02:00:00Z');
      assert.equal(chinaDate(),'2026-12-24');
      assert.equal(hotel(stay),undefined);
      page.context().close();
      finished.resolve();
    }),
  ]);
  assert.equal(chinaDate(),'2026-12-25');
});

test('the operations database captures live feedback and stops at the snapshot lease deadline',async t=>{
  const wall=testClock(t);
  const db=schemaDatabase(),spec=await schema();
  t.after(()=>db.close());
  wall.snapshotClock(db);
  const sql=workerDB(db);
  const insert=id=>db.prepare("INSERT INTO atlas_feedback(id,receipt_hash,category,message,created) VALUES(?,?,'help','fixture',?)")
    .run(id,id,fixtureNow());
  const captured=()=>db.prepare('SELECT COUNT(*) n FROM atlas_night_atlas_feedback WHERE _absent=1').get().n;
  let published=0;
  const publish=()=>{published++};
  await withSnapshot(sql,spec,fixtureNow(),async()=>{
    insert('active');
    assert.equal(captured(),1);
  },publish);
  assert.equal(published,1);
  await assert.rejects(withSnapshot(sql,spec,fixtureNow(),async()=>{
    const {expires}=db.prepare('SELECT expires FROM atlas_night_state').get();
    await wall.set(expires);
    insert('expired');
    assert.equal(captured(),0);
  },publish),/Expired nightly snapshot/);
  assert.equal(published,1);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_feedback').get().n,2);
});

test('the daily weather fixtures exercise both an open Sunday and a closed Monday in Kunming',async t=>{
  const wall=testClock(t);
  await wall.set(nextDate(defaultPreferences().start,1)+'T21:46:00+08:00');
  const sunday=recommendedPlan('yn');
  await wall.set('2027-01-10T04:20:00Z');
  const monday=recommendedPlan('yn');
  const forest=plan=>regionalDays(plan).find(d=>d.picks.includes(2)).date;
  assert.equal(forest(sunday),'2027-01-24');
  assert.equal(forest(monday),'2027-01-25');
  assert.ok(regionalRainOption(sunday,2,[],[],sunday.start).next);
  assert.deepEqual(regionalRainOption(monday,2,[],[],monday.start),{reason:'closed'});
});
