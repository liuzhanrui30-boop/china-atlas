import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import ts from 'typescript';
import saves from './upgrade-saves.json' with {type:'json'};
import backup from './upgrade-backup.json' with {type:'json'};
import {service} from './service-fixture.mjs';
import {places} from '../src/catalog.ts';
import {savedDays,saveDays} from '../src/regional.ts';
import {tripTasks} from '../src/planner.ts';
import {regionalTasks} from '../src/regionTasks.ts';
import {loadTrips,persistTrips,saveTrip,deleteTrip,updateCityBookings,updateSpending,TripsChanged} from '../src/tripsStore.ts';
import {readRegionPlans,replaceRegionRecord,saveRegionPlan,removeRegionPlan,readRegionFragment,regionFragment,RegionalConflict} from '../src/regionStore.ts';
import {cityBookingDays,regionBookingDays} from '../src/bookingDays.ts';
import {loadFavorites,toggleFavoriteCity} from '../src/favorites.ts';
import {loadLibrary,saveLibrary,saveRoute,rememberPage} from '../src/travelLibrary.ts';
import {readSharedTrip,tripCode} from '../src/transfer.ts';
import {capture,readState,stateKey} from '../src/backupDevice.ts';
import {decide,syncOnce} from '../src/backupSync.ts';
import * as storage from '../src/storage.ts';
import * as webKeys from '../src/keyStore.ts';
import * as tokens from '../src/themeTokens.ts';

// Fixed output of the writers at c9abaed (0.5), 22f2dc7 (0.7) and a779e3b
// (0.9), loaded from git show, not rebuilt with today's planner. Each ran
// buildTrip + addCustomItemToDay, saveTrip/persistTrips, defaultRegionPlan +
// saveRegionPlan, saveDays, favourite toggles, saveLibrary, tripCode and regionFragment.
// From 0.7, updateCityBookings/updateSpending and the regional equivalents
// also ran. App.tsx wrote language. theme.ts first wrote appearance in 0.9
// among these three snapshots. No separate diary store existed. The day
// notes, visit history and spending entries are in the trip records.
// upgrade-backup.json is the later 0.9.0 writer at c9cffbd, with these same
// 0.9 saves, decide + syncOnce, a test owner and simulated revision 3 ack.
function disk(data={}){
  const entries=new Map(Object.entries(data).map(([k,v])=>[k,typeof v==='string'?v:JSON.stringify(v)]));
  return {read:k=>entries.get(k)??null,write:(k,v)=>entries.set(k,v),removeKeys:ks=>ks.forEach(k=>entries.delete(k)),
    snapshot:()=>Object.fromEntries(entries),restart:()=>disk(Object.fromEntries(entries))};
}
function mount(t,current){
  const name='localStorage',prior=Object.getOwnPropertyDescriptor(globalThis,name);
  const key=k=>{assert.ok(k.startsWith('china-atlas:'));return k.slice(12)};
  Object.defineProperty(globalThis,name,{configurable:true,value:{
    getItem:k=>current().read(key(k)),setItem:(k,v)=>current().write(key(k),v),removeItem:k=>current().removeKeys([key(k)])}});
  t.after(()=>prior?Object.defineProperty(globalThis,name,prior):Reflect.deleteProperty(globalThis,name));
}
// Reload the actual modules, including their module-level state, with only
// the native bridge and network substituted. No native runtime is required.
function load(file,deps,request){
  const code=ts.transpileModule(readFileSync('src/'+file+'.ts','utf8'),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
  const result={};
  compileFunction(code,['require','exports','fetch'])(id=>deps[id],result,request);
  return result;
}
test('upgrade coverage includes all three release writers',()=>{
  assert.deepEqual(saves.map(s=>[s.version,s.ref]),[['0.5.0','c9abaed'],['0.7.0','22f2dc7'],['0.9.0','a779e3b']]);
});
for(const {version,ref,data,city,region,api} of saves){
  test(version+' ('+ref+') opens, saves and restarts without changing trips, personal details or links',t=>{
    let db=disk(data);
    mount(t,()=>db);
    const trips=data['trips-v2'],{trip}=trips.items[0],expected=structuredClone(data['region-plans-v1']);
    // The 0.5 all-nights check becomes one check per stay (one here).
    if(version==='0.5.0')expected.bj.done[1]='rooms-bj-0-2030-05-20-2030-05-24-1';
    for(let pass=0;pass<2;pass++){
      const before=db.snapshot(),current=loadTrips(),regions=readRegionPlans();
      assert.deepEqual(current,trips);
      assert.deepEqual(regions,expected);
      assert.deepEqual(loadFavorites(),data['favorites-v1']);
      assert.deepEqual(savedDays(),data['regional-days-v1']);
      assert.deepEqual(loadLibrary(),data['travel-library-v1']);
      assert.equal(storage.read('language'),'zh');
      const theme=load('theme',{'react-native':{Platform:{OS:'web'}},'./storage':storage,'./themeTokens':tokens});
      assert.equal(theme.savedAppearance(),data.appearance??'system');
      for(const lang of ['en','zh']){
        for(const id of trip.checked)assert.ok(tripTasks(trip,places,lang).some(task=>task.id===id),id);
        for(const id of regions.bj.done)assert.ok(regionalTasks(regions.bj.plan,lang).some(task=>task.id===id),id);
        for(const [saved,days] of [[current.items[0],cityBookingDays(trip,places,lang)],
          [regions.bj,regionBookingDays(regions.bj.plan,lang)]])
          for(const b of saved.bookings??[])assert.equal(days.find(day=>day.date===b.date)?.key,b.dayKey);
      }
      const shared=readSharedTrip(city,places);
      assert.deepEqual(shared.preferences,trip.preferences);
      assert.deepEqual(shared.days.map(day=>day.stops),trip.days.map(day=>day.stops));
      assert.equal(tripCode(shared,true),city);
      assert.deepEqual(readRegionFragment(region,'bj'),expected.bj.plan);
      assert.equal(regionFragment(expected.bj.plan),region);
      assert.deepEqual(db.snapshot(),before);
      if(!pass){
        persistTrips(current,current);
        replaceRegionRecord(regions.bj,regions.bj.updated);
        saveLibrary(loadLibrary());
        saveDays('fj',savedDays().fj);
        toggleFavoriteCity('xian');toggleFavoriteCity('xian');
        db=db.restart();
      }
    }
  });

  for(const kind of ['worker','local'])test(kind+' reads '+version+' sign-in keys and restores the upgraded backup after restart',async t=>{
    const server=service(t,kind);
    const {token,backupAccount:account}=await json(server.sync('create',{device:crypto.randomUUID(),backup:true}));
    // account.ts remember() in all three releases wrote exactly {api,key}.
    const saved=JSON.stringify({api,key:token});
    const tab=new Map([['china-atlas.signin.tab.v1',saved]]);
    const original=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
    Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:k=>tab.get(k)??null}});
    t.after(()=>original?Object.defineProperty(globalThis,'sessionStorage',original):Reflect.deleteProperty(globalThis,'sessionStorage'));
    for(const native of [false,true]){
      const secure=new Map([['china-atlas.signin.v1',saved]]);
      for(const offline of [true,false]){
        const keys=native?load('keyStore.native',{'expo-secure-store':{getItemAsync:async k=>secure.get(k)}}):webKeys;
        const client=load('account',{'./endpoints':{syncURL:api},'./keyStore':keys,
          react:{useSyncExternalStore:(_,read)=>read()}},async(url,init)=>{
          assert.equal(url,api);
          if(offline)throw Error('offline');
          return server.send('/api/sync',JSON.parse(init.body));
        });
        await client.restoreAccount();
        assert.equal(client.myKey(),token);
        assert.equal(client.useAccount().offline,offline);
        if(!offline)assert.equal(client.useAccount().snapshot.backupAccount,account);
        assert.equal(await keys.readKey(),saved);
      }
    }
    const request=body=>json(server.send('/api/backup',{token,...body}));
    const sync=db=>syncOnce({db,account,active:()=>true,request,refresh(){}});
    let source=disk(data);
    const start=await request({action:'read'});
    await request({action:'start',version:start.version});
    await request({action:'include',version:(await request({action:'read'})).version});
    if(version==='0.9.0'){
      // Seed both ends from the pre-release writer, including its saved base.
      const {base}=backup;
      const ack=await request({action:'write',version:base.version-1,changes:base.rows.map(r=>({...r,revision:0}))});
      assert.equal(ack.version,base.version);
      source.write(stateKey,JSON.stringify({...backup,owner:account,choices:{[account]:true}}));
    }else decide(source,account,true);
    const expected=capture(source);
    source=source.restart();
    assert.equal(await sync(source),'saved');
    assert.deepEqual(capture(source),expected);
    assert.equal(readState(source).base.skipped,undefined);
    const remote=await request({action:'read'});
    assert.equal(remote.rows.length,expected.size);
    if(version==='0.9.0')assert.equal(remote.version,backup.base.version);
    const restored=disk();
    decide(restored,account,true);
    assert.equal(await sync(restored),'saved');
    const restart=restored.restart();
    assert.equal(await sync(restart),'saved');
    assert.deepEqual(capture(restart),expected);
    assert.ok(!JSON.stringify(restart.snapshot()).includes(token));
  });
}
async function json(response){
  const res=await response;
  assert.equal(res.status,200);
  return res.json();
}

test('an older reader never writes over an unknown backup field or replaces a saved trip from a future link',async()=>{
  const {data,city,region}=saves[2],db=disk({...data,[stateKey]:backup});
  const before=db.snapshot();
  const future=structuredClone(backup.base.rows).map(row=>({...row,updated:1,deleted:false}));
  future[0].payload.nextVersion=true;
  const actions=[];
  await assert.rejects(syncOnce({db,account:backup.owner,active:()=>true,refresh:()=>assert.fail('changed'),
    request:async({action})=>{
      actions.push(action);
      return {...backup.base,version:4,rows:future,account:backup.owner,enabled:true};
    }}),/field/);
  assert.deepEqual(actions,['read']);
  assert.equal(readSharedTrip(city.replace('v%22%3A1','v%22%3A3'),places),undefined);
  assert.equal(readRegionFragment(region.replace('=1.','=2.'),'bj'),undefined);
  assert.deepEqual(db.snapshot(),before);
});

// Only these forward-compatibility cases add hypothetical fields. They do
// not change any of the three historical fixtures.
test('local edits keep newer fields by ID, without sharing them or undoing deletions',t=>{
  const data=structuredClone(saves[2].data);
  const trips=data['trips-v2'],regions=data['region-plans-v1'];
  for(const record of [trips.items[0],regions.bj]){
    record.future='device only';
    record.bookings[0].future='private reference';
    record.spending.entries[0].future='receipt';
  }
  trips.future=1;
  data['regional-days-v1'].xx=[1,2];
  data['favorites-v1'].future=['park'];
  data['travel-library-v1'].saved.push('future-route');
  let db=disk(data);
  mount(t,()=>db);
  const first=loadTrips(),item=first.items[0];
  assert.equal(item.future,undefined);
  assert.equal(item.bookings[0].future,undefined);
  const edited=saveTrip(first,{...item.trip,checked:[]},item.id);
  persistTrips(edited,first);
  const bj=readRegionPlans().bj;
  saveRegionPlan(bj.plan,[],{expected:bj.updated});
  toggleFavoriteCity('xian');
  saveDays('fj',[2]);
  saveLibrary(rememberPage(saveRoute(loadLibrary(),'classic-china'),'/city/beijing'));
  db=db.restart();
  const read=k=>JSON.parse(db.read(k));
  for(const record of [read('trips-v2').items[0],read('region-plans-v1').bj]){
    assert.equal(record.future,'device only');
    assert.equal(record.bookings[0].future,'private reference');
    assert.equal(record.spending.entries[0].future,'receipt');
  }
  assert.equal(read('trips-v2').future,1);
  assert.deepEqual(read('regional-days-v1'),{fj:[2],xx:[1,2]});
  assert.deepEqual(savedDays(),{fj:[2]});
  assert.deepEqual(read('favorites-v1').future,['park']);
  assert.deepEqual(read('travel-library-v1').saved,['future-route']);
  assert.deepEqual(loadLibrary().saved,[]);
  assert.deepEqual(loadTrips().items[0].trip.checked,[]);
  assert.deepEqual(readRegionPlans().bj.done,[]);
  assert.equal(tripCode(loadTrips().items[0].trip,true),saves[2].city);
  assert.equal(regionFragment(readRegionPlans().bj.plan),saves[2].region);
  const after=loadTrips();
  persistTrips(updateCityBookings(after,item.id,[]),after);
  assert.equal(read('trips-v2').items[0].bookings,undefined);
  persistTrips(deleteTrip(loadTrips(),item.id),loadTrips());
  removeRegionPlan('bj',readRegionPlans().bj.updated);
  assert.deepEqual(read('trips-v2').items,[]);
  assert.deepEqual(read('region-plans-v1'),{});
});

test('deleting the last visible booking and expense preserves newer kinds on disk only',t=>{
  const data=structuredClone(saves[2].data);
  const item=data['trips-v2'].items[0];
  const booking={...item.bookings[0],id:'b-extra',kind:'future'};
  const expense={...item.spending.entries[0],id:'e-extra',category:'future'};
  for(const row of [item,data['region-plans-v1'].bj]){
    row.bookings.push(booking);
    row.spending.entries.push(expense);
  }
  const db=disk(data);
  mount(t,()=>db);
  const old=loadTrips(),bj=readRegionPlans().bj;
  assert.equal(old.items[0].bookings.length,1);
  assert.equal(bj.spending.entries.length,1);
  const cleared=updateSpending(updateCityBookings(old,item.id,[]),item.id,{entries:[]});
  persistTrips(cleared,old);
  saveRegionPlan(bj.plan,bj.done,{expected:bj.updated,bookings:[],spending:{entries:[]}});
  for(const row of [JSON.parse(db.read('trips-v2')).items[0],JSON.parse(db.read('region-plans-v1')).bj]){
    assert.deepEqual(row.bookings,[booking]);
    assert.deepEqual(row.spending,{entries:[expense]});
  }
  for(const row of [loadTrips().items[0],readRegionPlans().bj]){
    assert.equal(row.bookings,undefined);
    assert.equal(row.spending,undefined);
  }
});

test('saving or deleting a known route leaves unreadable city and regional routes intact',t=>{
  const data=structuredClone(saves[2].data),trips=data['trips-v2'],regions=data['region-plans-v1'];
  const next=structuredClone(trips.items[0]);
  next.id='trip-future';
  next.trip.days[0].kind='future';
  trips.items.push(next);
  regions.yn={plan:{id:'yn',version:2}};
  regions.xx={plan:{id:'xx'}};
  const db=disk(data);
  mount(t,()=>db);
  const before=loadTrips();
  assert.ok(before.damaged);
  assert.equal(before.items.length,1);
  const after=persistTrips(saveTrip(before,{...before.items[0].trip,checked:[]},before.activeId),before);
  assert.equal(after.damaged,true);
  assert.equal(after.items.length,1);
  assert.throws(()=>persistTrips(before,before),TripsChanged);
  persistTrips(deleteTrip(after,after.activeId),after);
  assert.deepEqual(JSON.parse(db.read('trips-v2')).items,[next]);
  assert.deepEqual(JSON.parse(db.read('trips-recovery')),trips);
  removeRegionPlan('bj');
  assert.throws(()=>removeRegionPlan('yn'),RegionalConflict);
  assert.deepEqual(JSON.parse(db.read('region-plans-v1')),{yn:regions.yn,xx:regions.xx});
});

for(const kind of ['worker','local'])test(kind+' a 0.5 sync read and stale push cannot erase a newer timed route',async t=>{
  const {sync}=service(t,kind);
  const {token}=await json(sync('create'));
  // c9abaed src/account.ts sends no backup or catalogue version flag.
  const {room,revision}=await json(sync('read',{token}));
  const trip=readSharedTrip(saves[0].city,places);
  const day=trip.days[1];
  day.agent={hour:9,startTime:'10:15',original:[...day.stops]};
  const code=tripCode(trip,true);
  assert.equal(JSON.parse(decodeURIComponent(code.slice(6))).v,2);
  await json(sync('push',{token,room,revision,backup:true,code}));
  assert.equal((await json(sync('read',{token}))).code,code);
  assert.equal((await sync('push',{token,room,revision,code:saves[0].city})).status,409);
  const restored=await json(sync('read',{token,backup:true}));
  assert.equal(restored.revision,revision+1);
  assert.equal(restored.code,code);
  assert.equal(readSharedTrip(restored.code,places).days[1].agent.startTime,'10:15');
});
