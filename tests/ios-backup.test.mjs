import assert from 'node:assert/strict';
import {test} from 'node:test';
import {DatabaseSync} from 'node:sqlite';
import {mkdirSync,mkdtempSync,readFileSync,rmdirSync,unlinkSync} from 'node:fs';
import {resolve} from 'node:path';
import saves from './upgrade-saves.json' with {type:'json'};
import {localDatabase,tripDatabase} from '../src/localDatabase.ts';
import {load} from './ios-host.mjs';

function adapter(db,interrupt=false){
  return {
    execSync:sql=>db.exec(sql),
    runSync(sql,...args){
      db.prepare(sql).run(...args.flat());
      if(interrupt&&sql.startsWith('DELETE'))throw Error('interrupted');
    },
    getFirstSync:(sql,...args)=>db.prepare(sql).get(...args),
    withTransactionSync(fn){
      db.exec('BEGIN');
      try{fn();db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
    },
    closeSync:()=>db.close(),
  };
}

function mount(folder,db,options={}){
  const calls=[];
  const storage=load('storage.ios.ts',{
    expo:{requireNativeModule(name){
      assert.equal(name,'AtlasBackup');
      return {prepare(){calls.push('exclude');if(options.deny)throw Error('private');return folder}};
    }},
    'expo-sqlite':{openDatabaseSync(name,config){
      assert.equal(name,'china-atlas.db');
      assert.equal(config.useNewConnection,true);
      calls.push('open');
      return adapter(db,options.interrupt);
    }},
    './storageEvents':{storageChanged:key=>calls.push(key)},
  });
  return {calls,storage};
}

function library(t){
  const root=resolve('dist/a1-fixtures');
  mkdirSync(root,{recursive:true});
  const folder=mkdtempSync(resolve(root,'ios-'));
  const files=[resolve(folder,'china-atlas.db'),resolve(folder,tripDatabase)];
  t.after(()=>{for(const f of files)unlinkSync(f);rmdirSync(folder)});
  return {folder,main:files[0]};
}

test('0.9 iPhone upgrade keeps private settings and restores only the five saved trip keys',t=>{
  const {folder,main}=library(t);
  const fixture=saves.find(s=>s.version==='0.9.0').data;
  const db=new DatabaseSync(main),old=localDatabase(adapter(db));
  const saved=['trip-v1','trips-v2','region-plans-v1','regional-days-v1','trip-focus-v1'];
  const data={...fixture,'trip-v1':fixture['trips-v2'].items[0].trip,'trip-focus-v1':'region/bj',
    'passport-country':'FR','backup-state-v1':'private','diagnostics-queue':'private','specialist-requests-v1':'private',
    'unknown':'private','review-first-open':'private','review-attempt':'private'};
  for(const [key,value] of Object.entries(data))old.write(key,typeof value==='string'?value:JSON.stringify(value));
  const {storage,calls}=mount(folder,db);
  assert.equal(storage.read('language'),'zh');
  assert.equal(storage.read('appearance'),'dark');
  assert.deepEqual(calls,['exclude','open']);
  storage.write('future','private');
  assert.equal(calls.at(-1),'future');
  assert.deepEqual(db.prepare('SELECT key FROM saved.local_state').all().map(r=>r.key).sort(),saved.slice().sort());
  assert.ok(!db.prepare('SELECT key FROM main.local_state').all().some(r=>saved.includes(r.key)));
  db.close();

  const fresh=new DatabaseSync(':memory:');
  const restored=mount(folder,fresh).storage;
  for(const key of [...Object.keys(data),'future']){
    if(saved.includes(key))assert.deepEqual(key==='trip-focus-v1'?restored.read(key):JSON.parse(restored.read(key)),data[key]);
    else assert.equal(restored.read(key),null,key);
  }
  const {loadTrips}=load('tripsStore.ts',{'./storage':restored});
  const {readRegionPlans}=load('regionStore.ts',{'./storage':restored});
  const trip=loadTrips().items[0],regional=readRegionPlans().bj;
  for(const item of [trip,regional]){
    assert.ok(item.bookings.length>0);
    assert.ok(item.spending.entries.length>0);
  }
  assert.deepEqual(trip.trip.stays,fixture['trips-v2'].items[0].trip.stays);
  restored.removeKeys(saved);
  assert.equal(fresh.prepare('SELECT count(*) AS n FROM saved.local_state').get().n,0);
  fresh.close();
});

test('failed exclusion prevents opening, and an interrupted ATTACH migration leaves the 0.9 library intact',t=>{
  const {folder,main}=library(t),db=new DatabaseSync(main),old=localDatabase(adapter(db));
  old.write('trips-v2','old-trip');old.write('appearance','dark');
  const denied=mount(folder,db,{deny:true});
  assert.throws(()=>denied.storage.write('private','no'),/private/);
  assert.deepEqual(denied.calls,['exclude']);
  assert.throws(()=>mount(folder,db,{interrupt:true}).storage.read('appearance'),/interrupted/);
  const again=new DatabaseSync(main);
  assert.equal(localDatabase(adapter(again)).read('trips-v2'),'old-trip');
  assert.equal(localDatabase(adapter(again)).read('appearance'),'dark');
  assert.equal(mount(folder,again).storage.read('trips-v2'),'old-trip');
  again.close();
});

test('folder exclusion covers SQLite sidecars, and sign-in and install keys are device-only Keychain items',async()=>{
  const swift=readFileSync('modules/atlas-backup/apple/AtlasBackupModule.swift','utf8');
  assert.match(swift,/device = documents\.appendingPathComponent\("SQLite"/);
  assert.match(swift,/trips = documents\.appendingPathComponent\("AtlasTrips"/);
  assert.match(swift,/values.isExcludedFromBackup = true[\s\S]*device.setResourceValues\(values\)/);
  assert.match(swift,/guard try device.resourceValues[\s\S]*isExcludedFromBackup == true/);
  assert.match(readFileSync('node_modules/expo-sqlite/ios/SQLiteModule.swift','utf8'),/documentDirectory\?\.appendingPathComponent\("SQLite"\)/);
  const keys=new Map();
  const secure={WHEN_UNLOCKED_THIS_DEVICE_ONLY:6,
    setItemAsync:(k,v,o)=>{assert.equal(o.keychainAccessible,6);keys.set(k,v)},
    getItemAsync:(k,o)=>{assert.equal(o.keychainAccessible,6);return keys.get(k)},
    deleteItemAsync:k=>keys.delete(k)};
  const store=load('keyStore.native.ts',{'expo-secure-store':secure});
  await store.storeKey('session');await store.storeDevice('install');
  assert.equal(await store.readKey(),'session');
  assert.equal(await store.readDevice(),'install');
  await store.storeKey();
  assert.equal(await store.readKey(),undefined);
  assert.equal(keys.size,1);
});
