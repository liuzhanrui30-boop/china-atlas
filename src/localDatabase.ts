import type {SQLiteDatabase} from 'expo-sqlite';

// Android backup works at file granularity. Only persisted trips and their
// selection may enter this file. All new keys default to the private database.
export const tripDatabase='china-atlas-trips.db';
const tripKeys=new Set(['trip-v1','trips-v2','region-plans-v1','regional-days-v1','trip-focus-v1']);

export function localDatabase(db:SQLiteDatabase, tripPath?:string){
  const columns='(key TEXT PRIMARY KEY, value TEXT NOT NULL)';
  db.execSync('CREATE TABLE IF NOT EXISTS main.local_state '+columns);
  if(tripPath){
    db.runSync('ATTACH DATABASE ? AS saved',tripPath);
    // One connection and transaction protect both halves of the 0.9.0 move.
    // A restored database already has its records and a fresh main is empty.
    db.withTransactionSync(()=>{
      db.execSync('CREATE TABLE IF NOT EXISTS saved.local_state '+columns);
      const match='key IN ('+[...tripKeys].map(()=>'?').join(',')+')';
      db.runSync('INSERT OR IGNORE INTO saved.local_state SELECT key,value FROM main.local_state WHERE '+match,[...tripKeys]);
      // If a restored file and the old installation disagree, prefer the
      // restored record and leave the distinct original in private storage.
      db.runSync('DELETE FROM main.local_state WHERE '+match+
        ' AND value=(SELECT s.value FROM saved.local_state AS s WHERE s.key=main.local_state.key)',[...tripKeys]);
    });
  }
  const table=(key:string)=>tripPath&&tripKeys.has(key)?'saved.local_state':'main.local_state';
  return {
    read(key:string):string|null{
      return db.getFirstSync<{value:string}>('SELECT value FROM '+table(key)+' WHERE key = ?',key)?.value??null;
    },
    write(key:string,value:string){
      db.runSync('INSERT INTO '+table(key)+'(key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',key,value);
    },
    removeKeys(keys:string[]){
      db.withTransactionSync(()=>{
        for(const key of keys){
          // Also clear any conflicting private copy so it cannot return on startup.
          db.runSync('DELETE FROM main.local_state WHERE key = ?',key);
          if(tripPath&&tripKeys.has(key))db.runSync('DELETE FROM saved.local_state WHERE key = ?',key);
        }
      });
    },
  };
}
