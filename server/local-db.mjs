import {createHash} from 'node:crypto';
import {readFileSync,statfsSync} from 'node:fs';
import {dirname} from 'node:path';

const databases=new WeakMap();
const migration=name=>readFileSync(new URL('../sites/china-atlas-cloud/drizzle/'+name+'.sql',import.meta.url),'utf8');
const roomId=id=>createHash('sha256').update(id).digest('hex');

function transaction(db,operation) {
  db.exec('BEGIN IMMEDIATE');
  try{
    const result=operation();
    db.exec('COMMIT');
    return result;
  }catch(error){
    if(db.isTransaction)db.exec('ROLLBACK');
    throw error;
  }
}

function upgrade(db) {
  const exists=name=>db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?").get(name);
  // A Node media server can predate the gallery tag and the other shared
  // service tables. Fill only missing schema, preserving its existing rows.
  for(const sql of migration('0000_atlas').split('--> statement-breakpoint')){
    const table=sql.match(/CREATE TABLE (\w+)/)?.[1];
    if(table&&!exists(table))db.exec(sql);
  }
  if(!db.prepare('PRAGMA table_info(media)').all().some(c=>c.name==='public_tag'))db.exec(migration('0002_gallery'));
  for(const name of ['0003_support','0004_weather','0005_guides','0006_rates','0007_forecast_limit']){
    const sql=migration(name);
    if(!exists(sql.match(/CREATE TABLE (\w+)/)[1]))db.exec(sql);
  }
  if(!exists('atlas_travelers'))db.exec(migration('0001_trips'));
  if(!db.prepare('PRAGMA table_info(atlas_travelers)').all().some(c=>c.name==='free_used'))
    db.exec(migration('0008_accounts'));
  if(!exists('atlas_store_checks'))db.exec(migration('0009_store_checks'));
  if(!db.prepare('PRAGMA table_info(atlas_travelers)').all().some(c=>c.name==='store_ref'))
    db.exec(migration('0010_store_accounts'));
  if(!exists('atlas_usage'))db.exec(migration('0011_usage'));
  if(!exists('atlas_backup_items'))db.exec(migration('0012_backup'));
  if(!exists('atlas_play_passes'))db.exec(migration('0013_trip_passes'));
  if(!exists('atlas_identity_guard'))db.exec(migration('0014_identity_guard'));
  if(!exists('atlas_daily'))db.exec(migration('0015_operations'));
  if(!exists('atlas_overview'))db.exec(migration('0016_request_paths'));
  if(!db.prepare("SELECT 1 FROM sqlite_master WHERE type='index' AND name='atlas_agency_retry'").get())
    db.exec(migration('0017_agency_requests'));
  if(!exists('atlas_apple_tokens'))db.exec(migration('0018_apple_sign_in'));
  if(!exists('atlas_storekit'))db.exec(migration('0019_storekit'));
  if(!exists('atlas_apple_passes'))db.exec(migration('0020_apple_restore'));
  if(!exists('atlas_apple_pass_updates'))db.exec(migration('0021_apple_pass_updates'));
  if(exists('atlas_accounts')){
    // 0.9.0 exposed SHA-256(room) in snapshots. Preserve even a guest's own
    // route and outstanding invitation, not just the room currently in view.
    const rows=db.prepare(`SELECT a.id,a.room,r.revision,r.code,r.invite,r.expiry
      FROM atlas_accounts a LEFT JOIN atlas_rooms r ON r.id=a.id`).all();
    const add=db.prepare(`INSERT INTO atlas_travelers(digest,home,room,revision,code,invitation,expires)
      VALUES(?,?,?,?,?,?,?)`);
    for(const row of rows)add.run(row.id,roomId(row.id),roomId(row.room),row.revision,row.code,row.invite,row.expiry);
    db.exec('DROP TABLE atlas_rooms; DROP TABLE atlas_accounts');
  }
  if(exists('planner_limits')){
    const date=new Date().toISOString().slice(0,10);
    db.prepare(`INSERT INTO atlas_limits(bucket,period,used)
      SELECT 'provider',?,total FROM planner_limits WHERE date=?`).run(Date.parse(date),date);
    db.exec('DROP TABLE planner_limits');
  }
}

// Small D1 interface over node:sqlite. Keep synchronous SQLite transactions
// entirely inside batch(), never open while waiting for an external service.
export function localDatabase(db) {
  if(databases.has(db))return databases.get(db);
  transaction(db,()=>upgrade(db));
  const adapter={
    snapshotSpace(){
      const number=name=>db.prepare('PRAGMA '+name).get()[name];
      const page=number('page_size'),pages=number('page_count'),free=number('freelist_count');
      const main=db.prepare('PRAGMA database_list').all().find(row=>row.name==='main');
      const limit=(number('max_page_count')-pages)*page;
      const disk=main.file?statfsSync(dirname(main.file)):null;
      const growth=disk?Math.min(limit,disk.bavail*disk.bsize):limit;
      return {used:(pages-free)*page,available:growth+free*page};
    },
    prepare(sql){
      const query=db.prepare(sql);
      const bind=(...params)=>({
        run:()=>{
          if(!query.columns().length)return {meta:query.run(...params)};
          const results=query.all(...params);
          return {results,meta:{changes:results.length}};
        },
        first:()=>query.get(...params),
        all:()=>({results:query.all(...params)})
      });
      return {...bind(),bind};
    },
    batch(actions){return transaction(db,()=>actions.map(action=>action.run()))}
  };
  databases.set(db,adapter);
  return adapter;
}
