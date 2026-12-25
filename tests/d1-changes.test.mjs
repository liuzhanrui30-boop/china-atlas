import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {test} from 'node:test';
import ts from 'typescript';
import {schema} from '../deploy/atlas-data.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {day,quota} from '../server/access.mjs';
import {service} from './service-fixture.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {sweepBackup} from '../server/backup.mjs';

test('worker counts triggers and cascades per statement, separately from nightly rows',async t=>{
  const now=Date.now();
  t.mock.timers.enable({apis:['Date'],now});
  const {db,env:{DB}}=service(t,'worker');
  db.exec(`INSERT INTO atlas_travelers(digest,home,room) VALUES('key','home','home');
    INSERT INTO atlas_sessions VALUES('session','home',1);
    INSERT INTO atlas_challenges(digest,provider,identity,expires) VALUES('old','email','same',1);`);
  const spend=bucket=>quota(DB,bucket,day,2);
  assert.ok(await spend('existing'));
  const copy=await withSnapshot(DB,await schema(),now,async()=>{
    assert.ok(await spend('existing'));
    assert.equal(await spend('existing'),false);
    assert.ok(await spend('new'));
    assert.ok(await spend('new'));
    const insert=await DB.prepare("INSERT INTO inbox VALUES('id','feedback','first','','','now')").run();
    const batch=await DB.batch([
      DB.prepare("DELETE FROM atlas_travelers WHERE home='home'"), // Parent, session and both old values.
      DB.prepare("DELETE FROM atlas_travelers WHERE home='home'"),
      DB.prepare("UPDATE inbox SET details='second'"),
      // The BEFORE INSERT trigger can save a collision even if the insert is ignored.
      DB.prepare("INSERT OR IGNORE INTO atlas_challenges(digest,provider,identity,expires) VALUES('new','email','same',2)")
    ]);
    // 0016 adds one atlas_overview write to each successful inbox insert
    // (row + snapshot + counter) and parent delete (parent, session, two
    // snapshots + counter). Neither counter runs on the repeated delete.
    assert.deepEqual([insert,...batch].map(r=>r.meta.changes),[3,5,0,1,1]);
    const counts=db.prepare('SELECT accounts,inbox_count FROM atlas_overview WHERE id=1');
    assert.deepEqual({...counts.get()},{accounts:0,inbox_count:1});
    const ignored=await DB.batch([
      DB.prepare("INSERT OR IGNORE INTO inbox VALUES('id','feedback','ignored','','','now')"),
      DB.prepare("INSERT INTO inbox VALUES('id','feedback','upsert','','','now') ON CONFLICT(id) DO UPDATE SET details=excluded.details WHERE 0")
    ]);
    assert.deepEqual(ignored.map(r=>r.meta.changes),[0,0]);
    assert.equal(db.prepare('SELECT details FROM inbox').get().details,'second');
    assert.deepEqual({...counts.get()},{accounts:0,inbox_count:1});
    assert.equal(db.prepare('SELECT digest FROM atlas_challenges').get().digest,'old');
  },()=>{});
  // Lease, two buckets, inbox, traveller, session and challenge.
  assert.equal(copy.rowsWritten,7);
});

for(const kind of ['local','worker'])test(kind+' counts expired backup items, excluding snapshot writes',async t=>{
  const {db,env}=service(t,kind);
  const DB=env.DB??localDatabase(db);
  db.exec(`INSERT INTO atlas_travelers(digest,home,room) VALUES('key','h','h');
    INSERT INTO atlas_backup_state(account,enabled) VALUES('h',1);
    INSERT INTO atlas_backup_items VALUES('h','city','old',1,1,1,NULL);`);
  const copy=await withSnapshot(DB,await schema(),Date.now(),async()=>{
    assert.equal(await sweepBackup(DB),1);
    assert.equal(await sweepBackup(DB),0);
    assert.equal(db.prepare('SELECT version FROM atlas_backup_state').get().version,1);
  },()=>{});
  assert.equal(copy.rowsWritten,3);
});

test('server, deploy and Worker never rely on exact SQLite change counts',()=>{
  const files=['server','deploy'].flatMap(dir=>readdirSync(dir,{recursive:true})
    .filter(name=>/\.[cm]?[jt]sx?$/.test(name)).map(name=>dir+'/'+name));
  const equality=new Set(['==','===','!=','!==']);
  function isChanges(node){
    if(ts.isParenthesizedExpression(node))return isChanges(node.expression);
    if(ts.isPropertyAccessExpression(node))return node.name.text==='changes';
    if(ts.isElementAccessExpression(node))return node.argumentExpression.text==='changes';
    return ts.isIdentifier(node)&&node.text==='changes';
  }
  for(const file of [...files,'sites/china-atlas-cloud/worker.mjs']){
    const source=ts.createSourceFile(file,readFileSync(file,'utf8'),ts.ScriptTarget.Latest);
    function visit(node){
      if(ts.isBinaryExpression(node)&&equality.has(node.operatorToken.getText(source))&&
        (isChanges(node.left)||isChanges(node.right))){
        const {line}=source.getLineAndCharacterOfPosition(node.getStart(source));
        assert.fail(file+':'+(line+1)+' counts trigger and foreign-key writes. Check for a positive count or use RETURNING.');
      }
      ts.forEachChild(node,visit);
    }
    visit(source);
  }
});
