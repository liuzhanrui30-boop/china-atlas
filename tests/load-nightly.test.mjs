import {test} from 'node:test';
import assert from 'node:assert/strict';
import {copyMeter} from '../deploy/nightly-meter.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {schema} from '../deploy/atlas-data.mjs';
import {service} from './service-fixture.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {pageReader} from './load-nightly.mjs';
import {schedule} from './load-traffic.mjs';
import {options} from './load.mjs';

test('nightly measurements never include bursts or accept a staging address',()=>{
  assert.equal([...schedule(60,false)].length,3000);
  assert.equal(options(['--nightly','--loopback']).nightly,true);
  assert.throws(()=>options(['--staging','--nightly']));
  assert.throws(()=>options(['--short','--nightly']));
});

test('nightly D1 billing sums every statement and delays a batch only once',async()=>{
  let waited=0;
  const meta={rows_read:4,rows_written:2};
  const native={bind(){return this},run:()=>({meta}),all:()=>({results:[{n:7}],meta})};
  const binding={prepare:()=>native,batch:steps=>steps.map(stmt=>{assert.equal(stmt,native);return {meta}})};
  const {db,stats}=copyMeter(binding,async()=>{waited++});
  await db.prepare('one').run();
  assert.equal((await db.prepare('two').bind('arg').first()).n,7);
  await db.batch([db.prepare('three'),db.prepare('four').bind('arg')]);
  assert.equal(waited,3);
  assert.deepEqual(stats(),{calls:3,statements:4,rowsRead:16,rowsWritten:8});
});

for(const kind of ['local','worker'])test(kind+' measures changed originals and skips new rows across snapshot page boundaries',async t=>{
  const {db,env}=service(t,kind);
  const reader=pageReader(db,env.DB??localDatabase(db)),meter=copyMeter(reader.binding);
  db.exec("INSERT INTO inbox VALUES('1','f','1','','','now'),('2','f','2','','','now'),('3','f','3','','','now')");
  const complete=await withSnapshot(meter.db,await schema(),Date.now(),async source=>{
    db.exec("UPDATE inbox SET details='new' WHERE id='2'; INSERT INTO inbox VALUES('4','f','4','','','now')");
    const read=async after=>source.page({table:'inbox',limit:2,after});
    const first=await read(null),second=await read(first.rows.at(-1)[0]);
    assert.deepEqual([...first.rows,...second.rows].map(row=>row[3]),['t1','t2','t3']);
    assert.equal(reader.counts.hits,3);
    assert.ok(reader.counts.live>=6);
    assert.ok(reader.counts.shadow>=2);
  },()=>{});
  assert.equal(complete.rowsWritten,3);
  assert.equal(meter.stats().rowsRead,null);
});
