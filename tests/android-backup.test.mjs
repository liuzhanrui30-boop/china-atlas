import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mkdirSync,mkdtempSync,unlinkSync,rmdirSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {localDatabase,tripDatabase} from '../src/localDatabase.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {isTrip} from '../src/tripsStore.ts';

// Execute the native store's SQL with real SQLite. Only the Expo method names
// and the boundary around a transaction are adapted for Node.
function adapter(db){
  return {
    execSync:sql=>db.exec(sql),
    runSync:(sql,...params)=>db.prepare(sql).run(...params.flat()),
    getFirstSync:(sql,...params)=>db.prepare(sql).get(...params),
    withTransactionSync(task){
      db.exec('BEGIN');
      try{task();db.exec('COMMIT')}catch(error){db.exec('ROLLBACK');throw error}
    },
  };
}
const saved=['trip-v1','trips-v2','region-plans-v1','regional-days-v1','trip-focus-v1'];
const privateKeys=['appearance','language','translate-language','passport-country','money-v1','starred-phrases-v1',
  'guided-plans-v1','favorites-v1','travel-library-v1','blocked-photographers-v1','catalog-v1','specialist-requests-v1',
  'trips-recovery','unknown-future-key'];
const keys=(db,table)=>db.prepare('SELECT key FROM '+table+'.local_state ORDER BY key').all().map(row=>row.key);

test('0.9.0 moves only saved trips to the backup file and a restore works with empty device storage',t=>{
  const root=resolve('dist/g1');
  mkdirSync(root,{recursive:true});
  const folder=mkdtempSync(resolve(root,'backup-')),file=resolve(folder,tripDatabase);
  const original=new DatabaseSync(':memory:');
  const legacy=localDatabase(adapter(original));
  const trip=buildTrip({...defaultPreferences(),start:'2030-05-20'});
  for(const k of [...saved,...privateKeys])legacy.write(k,'old '+k);
  legacy.write('trip-v1',JSON.stringify(trip));
  legacy.write('trips-v2',JSON.stringify({activeId:'local',items:[{id:'local',trip}]}));
  const current=localDatabase(adapter(original),file);
  assert.deepEqual(keys(original,'saved'),saved.slice().sort());
  assert.deepEqual(keys(original,'main'),privateKeys.slice().sort());
  for(const k of privateKeys)assert.equal(current.read(k),'old '+k);
  current.write('trip-focus-v1','new selection');
  current.write('future-private','device only');
  original.close();

  const fresh=new DatabaseSync(':memory:');
  t.after(()=>{fresh.close();unlinkSync(file);rmdirSync(folder)});
  const restored=localDatabase(adapter(fresh),file);
  assert.ok(isTrip(JSON.parse(restored.read('trip-v1'))));
  assert.ok(isTrip(JSON.parse(restored.read('trips-v2')).items[0].trip));
  assert.equal(restored.read('trip-focus-v1'),'new selection');
  for(const k of ['regional-days-v1','region-plans-v1'])assert.equal(restored.read(k),'old '+k);
  for(const k of [...privateKeys,'future-private'])assert.equal(restored.read(k),null);
  restored.write('language','zh');
  restored.removeKeys([...saved,'language']);
  assert.deepEqual(keys(fresh,'saved'),[]);
  assert.deepEqual(keys(fresh,'main'),[]);
});

test('a conflicting restore preserves the old private copy until the user clears travel data',t=>{
  const root=resolve('dist/g1');
  mkdirSync(root,{recursive:true});
  const folder=mkdtempSync(resolve(root,'conflict-')),file=resolve(folder,tripDatabase);
  const old=new DatabaseSync(':memory:'),backup=new DatabaseSync(file);
  localDatabase(adapter(old)).write('trips-v2','old copy');
  localDatabase(adapter(backup)).write('trips-v2','restored copy');
  backup.close();
  t.after(()=>{old.close();unlinkSync(file);rmdirSync(folder)});
  const current=localDatabase(adapter(old),file);
  assert.equal(current.read('trips-v2'),'restored copy');
  assert.equal(old.prepare('SELECT value FROM main.local_state').get().value,'old copy');
  current.removeKeys(['trips-v2']);
  assert.deepEqual(keys(old,'main'),[]);
  assert.deepEqual(keys(old,'saved'),[]);
});

test('a failed migration leaves the old trip and private preferences intact',()=>{
  const db=new DatabaseSync(':memory:');
  const legacy=localDatabase(adapter(db));
  legacy.write('trips-v2','previous trip');legacy.write('appearance','dark');
  const sql=adapter(db);
  assert.throws(()=>localDatabase({...sql,runSync(statement,...args){
    const result=sql.runSync(statement,...args);
    if(statement.startsWith('DELETE'))throw Error('interrupted');
    return result;
  }},':memory:'),/interrupted/);
  assert.equal(legacy.read('trips-v2'),'previous trip');
  assert.equal(legacy.read('appearance'),'dark');
  db.close();
});

test('the native account and support flows have no SQLite credential writer',()=>{
  const read=file=>readFileSync('src/'+file,'utf8');
  assert.match(read('storage.native.ts'),/Platform\.OS==='android'/);
  assert.match(read('keyStore.native.ts'),/SecureStore\.getItemAsync/);
  assert.match(read('keyStore.native.ts'),/SecureStore\.setItemAsync/);
  assert.match(read('account.ts'),/await readKey\(\)/);
  for(const f of ['account.ts','keyStore.native.ts','reports.ts','Report.tsx','Cloud.tsx','AIPlanner.tsx'])
    assert.doesNotMatch(read(f),/from ['"]\.\/(?:storage|localDatabase)['"]/);
});
