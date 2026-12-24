// Two isolated browser contexts and the real cloud gateway on disposable SQLite.
// No public endpoints, account keys, invitations or model messages leave this test.
import {chromium} from 'playwright';
import {closeHotelCard} from './day-fixture.mjs';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {existsSync,statSync,readdirSync,readFileSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import {gateway} from '../server/cloud.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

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
let invitation;
async function device(width,zone){
  const p=await browser.newPage({viewport:{width,height:808},hasTouch:true,serviceWorkers:'block',timezoneId:zone});
  p.setDefaultTimeout(6500);
  p.on('pageerror',e=>errors.push(e.name));
  await p.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url());
    if(url.origin===config.cloud){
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
  const register=async()=>{await team();await click('Create anonymous account');await click('I saved my key');await has('Signed in')};
  const remove=async()=>{await click('Settings');await commit('Delete account and owned route');await has('Account and owned route deleted. Local trips remain.')};
  return {p,click,has,tab,role,team,commit,memory,register,remove};
}

try{
  const [a,b]=await Promise.all([device(390,'America/New_York'),device(320,'Europe/Paris')]);
  await a.p.goto(root+'routes/');
  await a.tab('By region');
  await a.p.getByRole('textbox').fill('Longji');
  await a.click('View route · Guangxi');
  await a.has('Longji rice terraces');
  await a.tab('Prepare');
  await a.p.getByRole('checkbox').first().click();
  await a.click('Traveler toolkit');
  await a.click('Back to itinerary');
  await a.p.getByRole('checkbox',{checked:true}).waitFor();
  await a.click('Trip options');await a.click('Ask about this trip');
  const prompt=await a.p.getByRole('textbox').first().inputValue();
  assert.match(prompt,/Longji/);
  assert.equal(events.length,0);
  const promptField=a.p.getByRole('textbox').first();
  await promptField.fill('2 adults');await a.click('Send');
  await a.has(/Updated draft/);
  await a.click('Preview regional itinerary');
  await a.has(/2 travelers/);
  assert.deepEqual(await a.memory(),{});
  await a.click('Back');await a.click('Undo change');
  await a.has(/^5 days · 1 traveler$/);
  await a.click('Back to itinerary');
  await a.click('Save to Trips');
  await a.has('View trips');
  await a.tab('Stays');
  await a.click('Add hotel address');
  await a.p.getByLabel('Hotel name and address in Chinese').first().fill(address);
  await a.click('Save hotel address');
  await a.has(address);
  await a.p.reload();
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
  await a.has('Shared version saved.');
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
  await b.click('Preview team route');
  await b.has('Shared itinerary');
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
  await b.commit('Replace team route');await b.has('Shared version saved.');
  await a.commit('Replace team route');
  await a.has(/A companion changed this trip/);
  assert.ok(events.some(([op,status])=>op==='push'&&status===409));
  await a.click('Refresh');await a.has('Up to date.');
  await a.click('Compare plans');await a.has(/^Team · /);await a.click('Close preview');
  await a.click('Preview team route');await a.has('Shared itinerary');
  assert.deepEqual((await a.memory()).gx,stored);
  await a.click('Update trip');await a.click('Cancel');
  assert.deepEqual((await a.memory()).gx,stored);
  await a.click('Show my saved trip');await a.click('Trip options');await a.click('Stays');await a.has(address);
  await a.team();await a.click('Manage companions');await a.commit('Remove all companions');
  await a.has('Team updated.');
  await b.click('Refresh');await b.has('No shared route yet.');
  await b.remove();await a.remove();
  for(const browserDevice of [a,b]){
    const id=await browserDevice.p.evaluate(()=>localStorage.getItem('china-atlas:signup-device'));
    assert.ok(installations.has(id));
  }

  // This phone is still on New York time. China has already begun the next day.
  const {p,click,has,role}=await device(390,'America/New_York');
  await p.clock.setFixedTime(new Date('2031-01-03T17:00:00Z'));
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
  await p.clock.setFixedTime(new Date('2031-01-04T17:00:00Z'));
  await taxi();await click(card);await has(/阳朔测试酒店 907/);
  assert.doesNotMatch(await p.locator('body').innerText(),/桂林测试酒店/);
  await p.clock.setFixedTime(new Date('2031-01-06T17:00:00Z'));
  await taxi();assert.equal(await role('button',card).count(),0);
  assert.equal(db.prepare('SELECT count(*) n FROM atlas_travelers').get().n,0);
  assert.deepEqual(errors,[]);
  console.log('PASS · cross-timezone search, draft, opt-in assistant, hotel privacy, sharing, edit conflict, cancellation, revocation, cleanup, China date, hotel transfer and checkout');
}catch(e){
  console.error(events.map(e=>e.join('/')).join(' '),errors);
  console.error(String(e.stack).replace(/[a-f0-9]{50,}/g,'[redacted]').slice(0,740));
  process.exitCode=1;
}finally{await browser.close();db.close()}
