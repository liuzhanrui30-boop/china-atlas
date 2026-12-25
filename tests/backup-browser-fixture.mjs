import {planStatusFixture} from './plan-status-fixture.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {service} from './service-fixture.mjs';
import {defaultPreferences,buildTrip} from '../src/planner.ts';
import config from '../src/publicConfig.json' with {type:'json'};

export const backupShots=['consent','off','options','waiting','failed','backed-up','bookings','left-out','left-out-detail','download','conflict','stop','switch'];
export async function exerciseBackup(p,{lang,theme,shot:capture,beforeLogin}){
  const root=config.web+'/';
  const finish=[],errors=[],calls=[];
  const api=service({after:fn=>finish.push(fn)},'worker');
  const create=async()=>await (await api.sync('create',{device:crypto.randomUUID()})).json();
  const one=await create(),two=await create();
  const t=(en,zh)=>lang==='zh'?zh:en;
  const label=(...v)=>p.getByText(t(...v),{exact:true}).last();
  const button=(...v)=>p.getByRole('button',{name:t(...v),exact:true}).last();
  const press=async(...v)=>button(...v).click();
  const toggle=p.getByRole('switch',{name:t('Also back up bookings and notes','同时备份预订和备注')});
  const state=(...v)=>button('Trip backup · '+v[0],'行程备份 · '+v[1]);
  const stored=()=>api.db.prepare('SELECT * FROM atlas_backup_items WHERE account=?').all(one.room);
  const shot=async(name,target)=>{
    await target.waitFor();await target.scrollIntoViewIfNeeded();
    await target.evaluate(async el=>{
      await Promise.all(document.getAnimations().filter(a=>Number.isFinite(a.effect?.getComputedTiming().endTime)).map(a=>a.finished.catch(()=>{})));
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const r=el.getBoundingClientRect();
      if(r.x< -1||r.right>innerWidth+1||el.scrollWidth>el.clientWidth+1)throw Error('Clipped '+el.innerText);
      if(['button','switch'].includes(el.getAttribute('role'))&&(r.width<44||r.height<44))throw Error('Small target');
    });
    await capture(name,target);
  };
  let mode='ok';
  p.on('pageerror',e=>errors.push(e.name));
  const intercept=async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin===config.cloud){
      const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Methods':'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers':'Content-Type, Authorization, Accept-Language, X-Atlas-Device'};
      if(req.method()==='OPTIONS')return route.fulfill({status:204,headers});
      if(url.pathname==='/api/plan/status')return route.fulfill({headers,json:planStatusFixture(req)});
      if(!['/api/sync','/api/backup'].includes(url.pathname))return route.abort();
      const body=req.postDataJSON();
      if(url.pathname==='/api/backup'){
        calls.push(body.action);
        if(mode==='offline')return route.abort();
        if(mode==='error')return route.fulfill({headers,status:413,json:{}});
      }
      const res=await api.send(url.pathname,body);
      return route.fulfill({headers,status:res.status,json:await res.json()});
    }
    return route.fallback();
  };
  const apiRoute=config.cloud+'/api/**';
  await p.route(apiRoute,intercept);
  try{
    const trip=buildTrip(defaultPreferences(3,['beijing'],'2031-05-20'));
    trip.stays={beijing:'Sample hotel'};
    await p.addInitScript(({lang,theme,trip})=>{
      if(localStorage.getItem('s3-seeded'))return;
      for(const key of Object.keys(localStorage))if(key.startsWith('china-atlas:'))localStorage.removeItem(key);
      localStorage.removeItem('china-atlas.signin.session.v1');
      sessionStorage.removeItem('china-atlas.signin.tab.v1');
      localStorage.setItem('s3-seeded','1');
      for(const [key,v] of Object.entries({language:lang,appearance:theme,'trips-v2':JSON.stringify({activeId:'trip-original',
        items:[{id:'trip-original',updatedAt:'2031-01-01T00:00:00.000Z',name:'North',customName:true,trip}]})})){
        localStorage.setItem('china-atlas:'+key,v);
      }
    },{lang,theme,trip});
    const login=async acct=>{
      await press('Sign in with key','用密钥登录');
      await p.getByLabel(t('Sign-in key','登录密钥'),{exact:true}).first().fill(acct.token);
      await press('Sign in','登录');
    };
    await p.goto(root);
    await press('Account and settings','账号与设置');
    beforeLogin?.();
    await login(one);
    await shot('consent',button('Back up','备份'));
    assert.deepEqual(calls,[]);assert.equal(stored().length,0);
    await press('Not now','暂不');
    await press('Settings','设置');
    await shot('off',state('Off','已关闭'));assert.equal(stored().length,0);
    const off=state('Off','已关闭'),start=button('Back up trips','备份行程');
    assert.equal(await off.getAttribute('aria-expanded'),'false');
    assert.equal(await start.count(),0);
    assert.equal(await button('Download my data','下载我的数据').count(),0);
    await off.click();await shot('options',start);
    assert.equal(await off.getAttribute('aria-expanded'),'true');
    await start.click();
    mode='offline';await press('Back up','备份');
    await shot('waiting',state('Waiting','等待中'));
    mode='error';await press('Retry backup','重试备份');
    await shot('failed',state('Failed','备份失败'));
    mode='ok';await press('Retry backup','重试备份');
    await state('Backed up','已备份').waitFor();
    const savedStatus=state('Backed up','已备份');
    await savedStatus.click();await toggle.waitFor({state:'detached'});
    assert.equal(await button('Stop backup','停止备份').count(),0);
    await savedStatus.click();
    await shot('backed-up',toggle);assert.doesNotMatch(JSON.stringify(stored()),/Sample hotel/);
    assert.equal(await toggle.getAttribute('aria-checked'),'false');
    await toggle.click();await state('Backed up','已备份').waitFor();
    await shot('bookings',toggle);assert.match(JSON.stringify(stored()),/Sample hotel/);
    await savedStatus.click();
    const note=async value=>p.evaluate(value=>{
      const key='china-atlas:trips-v2',store=JSON.parse(localStorage.getItem(key));
      store.items[0].trip.days[0].custom=[{id:'note-1',title:'Guide',note:value}];
      localStorage.setItem(key,JSON.stringify(store));
      window.dispatchEvent(new Event('online'));
    },value);
    await note('Passport: ABC123');
    const skipped=state('Backed up, 1 item left out','已备份，1 项未备份');
    const detail=label('North · Looks like a passport number','North · 疑似护照号码');
    await shot('left-out',skipped);
    assert.equal(await detail.count(),0);
    await skipped.click();await shot('left-out-detail',detail);
    assert.doesNotMatch(await p.locator('body').innerText(),/ABC123/);
    assert.doesNotMatch(JSON.stringify(stored()),/ABC123/);
    await note('Call guide Li +86 138 1234 5678');
    await savedStatus.waitFor();await detail.waitFor({state:'detached'});
    assert.match(JSON.stringify(stored()),/Call guide Li/);
    await toggle.click();await state('Backed up','已备份').waitFor();
    assert.doesNotMatch(JSON.stringify(stored()),/Sample hotel/);
    const download=button('Download my data','下载我的数据');
    await shot('download',download);
    const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
    assert.equal(file.suggestedFilename(),'china-atlas.json');
    const data=JSON.parse(readFileSync(await file.path(),'utf8'));
    assert.ok(data.backup.rows.some(r=>r.kind==='city'&&r.payload.name==='North'));
    assert.doesNotMatch(JSON.stringify(data),/Sample hotel/);
    const c=data.backup.rows.find(r=>r.kind==='city');
    const res=await api.send('/api/backup',{action:'write',token:one.token,version:data.backup.version,
      changes:[{id:c.id,kind:c.kind,revision:c.revision,payload:{...c.payload,name:'South'}}]});
    assert.equal(res.status,200);
    await p.evaluate(()=>{
      const key='china-atlas:trips-v2',store=JSON.parse(localStorage.getItem(key));
      store.items[0].name='East';localStorage.setItem(key,JSON.stringify(store));
      window.dispatchEvent(new Event('online'));
    });
    await shot('conflict',label('Both versions saved','两个版本均已保留'));
    await press('Done','完成');
    const saved=await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items);
    assert.equal(saved.length,2);
    const copy=saved.find(v=>v.name.startsWith('East'));
    assert.ok(copy.customName);assert.equal(copy.trip.stays.beijing,'Sample hotel');
    await press('Stop backup','停止备份');
    await shot('stop',button('Stop and keep copies','停止并保留副本'));
    await press('Stop and keep copies','停止并保留副本');
    await state('Off','已关闭').waitFor();
    await press('Sign out','退出登录');
    await label('Signed out. Trips, bookings, notes and unsynced changes stay on this device.',
      '已退出登录。行程、预订、备注和未同步的更改会保留在本机。').waitFor();
    assert.deepEqual(await p.evaluate(()=>JSON.parse(localStorage.getItem('china-atlas:trips-v2')).items),saved);
    await login(two);
    await shot('switch',button('Keep separate','保持分开'));
    await press('Keep separate','保持分开');
    await press('Not now','暂不');
    assert.equal(api.db.prepare('SELECT count(*) n FROM atlas_backup_items WHERE account=?').get(two.room).n,0);
    assert.deepEqual(errors,[]);
  }finally{
    await p.unroute(apiRoute,intercept);
    for(const close of finish)close();
  }
}
