import {planStatusFixture} from './plan-status-fixture.mjs';
import {browserClock} from './browser-clock.mjs';
import {signedHelper} from './helper-browser-fixture.mjs';
// Two isolated browser contexts and the real cloud gateway on disposable SQLite.
// No public endpoints, account keys, invitations or model messages leave this test.
import {chromium} from 'playwright';
import {closeHotelCard} from './day-fixture.mjs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {existsSync,statSync,readdirSync,readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {gateway} from '../server/api.mjs';
import {path as playPath,playFixture} from './play-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

const wall=browserClock();
const db=new DatabaseSync(':memory:');
const migrations=resolve('sites/china-atlas-cloud/drizzle');
for(const file of readdirSync(migrations).filter(x=>x.endsWith('.sql')).sort())db.exec(readFileSync(resolve(migrations,file),'utf8'));
const env={DB:{
  prepare(sql){
    const stmt=db.prepare(sql);
    const bind=(...args)=>({run:()=>({meta:stmt.run(...args)}),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})});
    return {...bind(),bind};
  },
  batch(queries){
    db.exec('BEGIN');
    try{const result=queries.map(q=>q.run());db.exec('COMMIT');return result;}
    catch(e){db.exec('ROLLBACK');throw e;}
  }
}};
const root=config.web+'/',dir=resolve('dist/github-pages');
const browser=await chromium.launch({channel:process.env.ATLAS_BROWSER||undefined});
const errors=[],events=[],plans=[];
const installations=new Set();
const address='测试酒店 · Sample Street';
let invitation,signOutGate;

// Exercise the future client's cross-origin service calls from the exported
// page. Only this probe receives a temporary store, account and Play replies.
async function checkMembership(p){
  const cleanup=[];
  const fixture=playFixture({after:fn=>cleanup.push(fn)},'worker');
  const endpoint=config.cloud+playPath;
  const intercept=async route=>{
    const req=route.request();
    const request=new Request(req.url(),{method:req.method(),headers:{...req.headers(),origin:new URL(root).origin},
      body:req.postData()||undefined});
    const response=await gateway(request,fixture.env,async r=>new Uint8Array(await r.arrayBuffer()),fixture.provider);
    await route.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:await response.text()});
  };
  await p.route(endpoint,intercept);
  try{
    const {token}=await fixture.accountFor('restore@example.org');
    const send=action=>p.evaluate(async({url,data})=>{
      const response=await fetch(url,{method:'POST',credentials:'omit',redirect:'error',
        headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
      return {status:response.status,body:await response.json()};
    },{url:endpoint,data:{token,action,purchaseToken:fixture.purchaseToken}});
    const verified=await send('verify');
    assert.equal(verified.status,200);
    assert.equal(verified.body.member,true);
    fixture.state.record='refunded';
    const restored=await send('restore');
    assert.equal(restored.status,200);
    assert.deepEqual(restored.body,{state:'refunded',member:false,memberUntil:null,freeQuestionsLeft:5});
    assert.equal(fixture.calls.get,2);
    assert.equal(fixture.calls.ack,1);
  }finally{
    await p.unroute(endpoint,intercept);
    for(const finish of cleanup)finish();
  }
}

async function device(width,zone){
  const p=await wall.page(browser,{viewport:{width,height:808},hasTouch:true,serviceWorkers:'block',timezoneId:zone});
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.name));
  await p.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url());
    if(url.origin===config.cloud){
      if(url.pathname==='/api/plan/status'||url.pathname==='/api/plan'){
        const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS','Access-Control-Allow-Headers':'content-type, X-Atlas-Providers'};
        if(req.method()==='OPTIONS')return r.fulfill({headers,status:204});
        if(url.pathname==='/api/plan/status')return r.fulfill({headers,json:planStatusFixture(req)});
        const body=req.postDataJSON();
        assert.deepEqual(body.messages,[{role:'user',content:'2 adults'}]);
        assert.equal(body.regional.id,'gx');
        assert.ok(!req.postData().includes(address)&&!req.postData().includes('rooms-'));
        return r.fulfill({headers,json:{content:'Updated draft for two adults.',regional:{...body.regional,people:2}}});
      }
      if(url.pathname!=='/api/sync'&&req.method()==='POST'){
        errors.push('unexpected outbound '+url.pathname);
        return r.abort();
      }
      const request=new Request(url,{method:req.method(),headers:{...req.headers(),origin:new URL(root).origin},body:req.postData()||undefined});
      const response=await gateway(request,env,async x=>new Uint8Array(await x.arrayBuffer()));
      const raw=await response.text();
      if(req.method()==='POST'){
        const body=req.postDataJSON();
        if(body.action==='create'){
          if(!/^[-a-zA-Z0-9_]{16,128}$/.test(body.device||''))errors.push('missing signup device');
          installations.add(body.device);
        }else if('device' in body)errors.push('signup device sent outside account creation');
        events.push([body.action,response.status]);
        if(body.action==='signOut'&&signOutGate)await signOutGate.promise;
        if(req.postData().includes(address)||req.postData().includes('rooms-'))errors.push('local-only data');
        if(body.action==='push')plans.push(body.code);
        if(body.action==='invite')invitation=JSON.parse(raw).invite;
      }
      return r.fulfill({status:response.status,headers:Object.fromEntries(response.headers),body:raw});
    }
    if(!url.href.startsWith(root)||req.method()!=='GET')return r.abort();
    let file=resolve(dir,decodeURIComponent(url.pathname.slice(new URL(root).pathname.length)));
    if(!file.startsWith(dir+sep)&&file!==dir||!existsSync(file))return r.fulfill({status:404});
    if(statSync(file).isDirectory())file=resolve(file,'index.html');
    return r.fulfill({path:file});
  });
  const role=(role,name)=>p.getByRole(role,{name,exact:typeof name==='string'}).first();
  const click=name=>role('button',name).click();
  const has=text=>p.getByText(text,{exact:typeof text==='string'}).first().waitFor();
  const tab=name=>role('tab',name).click();
  const commit=async name=>{await click(name);await click('Confirm · '+name)};
  const memory=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:region-plans-v1')||'{}'));
  const team=async()=>{await click('Trip options');await click('Team sync');await has('Account and settings')};
  const register=async()=>{
    await team();await role('button','Create anonymous account').waitFor();
    const hint=p.getByText('Save your sign-in key. It’s the only way back into this account.',{exact:true});
    assert.equal(await hint.count(),0);
    await click('Create anonymous account');await click('Not now');await hint.waitFor();
    await click('I saved my key');await has('Signed in');await has('Shared trip');
    assert.equal(await p.getByText(/Version 0/).count(),0);
  };
  const remove=async(member=false)=>{
    await click('Settings');
    await click('Delete account');
    await role('button','Confirm · Delete account').waitFor();
    assert.equal(await p.getByText(/Deletion removes your account, personal backups and the shared trip you own/).count(),1);
    assert.equal(await role('button','Manage Google Play subscriptions').count(),member?1:0);
    if(member)await has(/Google Play may keep charging you/);
    await click('Confirm · Delete account');
    await has('Account and shared trip deleted. Local trips remain.');
  };
  return {p,click,has,tab,role,team,commit,memory,register,remove};
}

try{
  const [a,b]=await Promise.all([device(390,'America/New_York'),device(320,'Europe/Paris')]);
  await a.p.goto(root+'routes/');
  await checkMembership(a.p);
  const releaseHelper=await signedHelper(a.p);await a.p.reload();
  await a.tab('By region');
  await a.p.getByRole('textbox').fill('Longji');
  const guangxi=a.role('button',/^View route · Guangxi /);
  const caption=(await guangxi.innerText()).replace(/\s+/g,' ').trim();
  assert.ok(caption.startsWith('Guangxi ')&&caption.includes('Longji rice terraces'));
  assert.equal(await guangxi.getAttribute('aria-label'),'View route · '+caption);
  await guangxi.click();
  await a.has('Longji rice terraces');
  await a.tab('Prepare');
  await a.p.getByRole('checkbox').first().click();
  await a.click('Toolkit');
  await a.click('Back to itinerary');
  await a.p.getByRole('checkbox',{checked:true}).waitFor();
  await a.click('Trip options');await a.click('Ask about this trip');
  const prompt=await a.p.getByRole('textbox').first().inputValue();
  assert.match(prompt,/Longji/);
  assert.equal(events.length,0);
  await a.has('AI-generated answers can be wrong. Check tickets and opening hours.');
  const promptField=a.p.getByRole('textbox').first();
  await promptField.fill('2 adults');await a.click('Send');
  await a.has('Agree');assert.equal(events.length,0);
  await a.click('Agree');
  await a.has(/Updated draft/);
  await a.click('Preview regional itinerary');
  await a.has(/2 travellers/);
  assert.deepEqual(await a.memory(),{});
  await a.click('Back');await a.click('Undo change');
  await a.has(/^5 days · 1 traveller$/);
  await a.click('Back to itinerary');
  await a.click('Save to Trips');
  await a.has('View trips');
  await a.tab('Stays');
  await a.click('Add hotel address');
  await a.p.getByLabel('Hotel name and address in Chinese').first().fill(address);
  await a.click('Save hotel address');
  await a.has(address);
  await releaseHelper();await a.p.reload();
  await a.has('Your itinerary');
  await a.click(/^Day 1 /);
  await a.click('Before you go');await a.click('Show to driver');
  await closeHotelCard(a.p,/Sample Street/);
  const stored=(await a.memory()).gx;
  assert.equal(stored.done.length,1);
  assert.deepEqual(stored.plan.order,[2,0,1]);
  assert.equal(Object.values(stored.addresses)[0],address);
  await a.register();
  await a.commit('Share current trip');
  await a.has('Shared trip saved.');await a.has('Shared trip · Version 1');
  assert.match(plans[0],/^#journey=1\.gx\.[\d-]+\.201\./);
  await a.click('Manage companions');
  await a.click('Invite companion');
  await a.has('Copy one-use invite · 24 h');
  assert.ok(invitation);
  await b.p.goto(root+'journey/yn/');
  await b.register();
  assert.equal(installations.size,2);
  await b.click('Manage companions');
  await b.p.getByPlaceholder('Invitation code').fill(invitation);
  await b.commit('Join team');
  await b.click('Preview shared trip');
  await b.has('Shared trip');
  assert.deepEqual(await b.memory(),{});
  await b.tab('Prepare');
  assert.equal(await b.p.getByRole('checkbox',{checked:true}).count(),0);
  await b.tab('Stays');
  assert.equal(await b.p.getByText(address).count(),0);
  await b.click('Edit stops');await b.click(/^Add stop/);await b.click('Apply changes');
  await b.click('Save to Trips');await b.has('View trips');
  assert.equal((await b.memory()).gx.plan.order.length,4);
  await b.team();
  await b.click('Compare plans');await b.has('Differences');
  await b.tab('Full trip');await b.has(/^This device · /);
  assert.equal(await b.p.getByText(address).count(),0);
  await b.click('Close preview');
  await b.commit('Replace shared trip');await b.has('Shared trip saved.');
  await a.commit('Replace shared trip');
  await a.has(/A companion changed this trip/);
  assert.ok(events.some(([op,status])=>op==='push'&&status===409));
  await a.click('Refresh');await a.has('Up to date.');
  await a.click('Compare plans');await a.has(/^Team · /);await a.click('Close preview');
  await a.click('Preview shared trip');await a.has('Shared trip');
  assert.deepEqual((await a.memory()).gx,stored);
  await a.click('Update trip');await a.click('Cancel');
  assert.deepEqual((await a.memory()).gx,stored);
  await a.click('Show my saved trip');await a.click('Trip options');await a.click('Stays');await a.has(address);
  await a.team();await a.click('Manage companions');await a.commit('Remove all companions');
  await a.has('Team updated.');
  await b.click('Refresh');await b.has('No shared trip yet.');
  await b.remove();
  db.prepare(`INSERT INTO atlas_entitlements SELECT 'play','fixture','member',home,'active',?,? FROM atlas_travelers`)
    .run(Date.now()+86400000,Date.now());
  await a.remove(true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_entitlements').get().n,0);
  assert.equal(events.filter(([op,status])=>op==='prepareDelete'&&status===200).length,2);
  // Hold back the server response. The page must still clear the remembered
  // sign-in. Only the test's newly generated private key can open it again.
  await a.click('Create anonymous account');
  await a.click('Keep separate');
  await a.click('Not now');
  await a.click('Remember in this tab');
  await a.p.waitForFunction(()=>!!sessionStorage.getItem('china-atlas.signin.tab.v1'));
  assert.equal(await a.p.evaluate(()=>{
    const {key,temporary}=JSON.parse(sessionStorage.getItem('china-atlas.signin.tab.v1'));
    return temporary===false&&!!key&&!Object.values(localStorage).some(value=>value.includes(key));
  }),true);
  await a.click('I saved my key');
  await a.click('Settings');
  signOutGate=Promise.withResolvers();
  const sent=a.p.waitForRequest(req=>req.url()===config.cloud+'/api/sync'&&req.method()==='POST'&&req.postDataJSON().action==='signOut');
  let generated;
  try{
    await a.click('Sign out');
    await a.has('Signed out. Trips, bookings, notes and unsynced changes stay on this device.');
    assert.equal(await a.p.evaluate(()=>sessionStorage.getItem('china-atlas.signin.tab.v1')===null),true);
    generated=(await sent).postDataJSON().token;
  }finally{signOutGate.resolve();signOutGate=undefined}
  await a.click('Sign in with key');
  await a.p.getByLabel('Sign-in key').fill(generated);
  await a.click('Sign in');
  await a.has('Signed in');
  assert.equal(await a.p.getByText(/^Signed in\.?$/).count(),1);
  await a.remove();
  assert.ok(events.some(([op,status])=>op==='signOut'&&status===200));
  for(const browserDevice of [a,b]){
    const id=await browserDevice.p.evaluate(()=>localStorage.getItem('china-atlas:signup-device'));
    assert.ok(installations.has(id));
  }

  // This phone is still on New York time. China has already begun the next day.
  const {p,click,has,role}=await device(390,'America/New_York');
  await wall.set('2031-01-03T17:00:00Z');
  await p.goto(root);
  assert.equal(await p.evaluate(()=>new Date().getDate()),3);
  const gx={plan:{id:'gx',start:'2031-01-04',order:[0,1],people:1,budget:'Comfort',edges:'smart',relaxed:false,extra:[]},
    done:[],updated:1,addresses:{'0/2031-01-04/2031-01-05':'桂林测试酒店 619','1/2031-01-05/2031-01-07':'阳朔测试酒店 907'}};
  await p.evaluate(gx=>localStorage.setItem('china-atlas:region-plans-v1',JSON.stringify({gx})),gx);
  await p.goto(root+'trips/');await click(/^Guangxi ·/);await click(/^Open today/);await click('Open today’s plan');
  await click('Before you go');await click('Show to driver');await closeHotelCard(p,/桂林测试酒店 619/);
  const taxi=async()=>{await p.goto(root+'toolkit/');await click('All tools');await click('Quick phrases');await click('Taxi')};
  const card='Show tonight’s hotel address';
  await taxi();assert.doesNotMatch(await p.locator('body').innerText(),/测试酒店/);
  await click(card);await has(/桂林测试酒店 619/);
  await wall.set('2031-01-04T17:00:00Z');
  await taxi();await click(card);await has(/阳朔测试酒店 907/);
  assert.doesNotMatch(await p.locator('body').innerText(),/桂林测试酒店/);
  await wall.set('2031-01-06T17:00:00Z');
  await taxi();assert.equal(await role('button',card).count(),0);
  assert.equal(db.prepare('SELECT count(*) n FROM atlas_travelers').get().n,0);
  assert.deepEqual(errors,[]);
  console.log('PASS · cross-timezone search, draft, opt-in assistant, hotel privacy, sharing, edit conflict, cancellation, revocation, cleanup, China date, hotel transfer and checkout');
}catch(e){
  console.error(events.map(e=>e.join('/')).join(' '),errors);
  console.error(String(e.stack).replace(/[a-f0-9]{50,}/g,'[redacted]').slice(0,740));
  process.exitCode=1;
}finally{await browser.close();db.close()}
