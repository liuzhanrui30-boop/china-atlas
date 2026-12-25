// Generate only synthetic rows. A fresh working copy keeps repeat runs independent.
import {DatabaseSync} from 'node:sqlite';
import {createHash,createHmac} from 'node:crypto';
import {resolve,dirname} from 'node:path';
import {mkdirSync,realpathSync,readFileSync,readdirSync,existsSync,statSync,renameSync,
  copyFileSync,constants,unlinkSync,mkdtempSync,rmdirSync} from 'node:fs';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {project} from '../src/backupSchema.ts';
import {includedRates} from '../src/rates.ts';
import {count,bearer,home,login,actors,cities,day} from './load-model.mjs';
const hash=s=>createHash('sha256').update(s).digest('hex');
// This identity namespace is public and usable only on the synthetic database.
export const fixtureSecret=hash('S6 disposable test namespace');
const tag=(...parts)=>createHmac('sha256',fixtureSecret).update(JSON.stringify(parts)).digest('hex');
const sqlText=value=>"'"+String(value).replaceAll("'","''")+"'";
const scripts=new URL('../sites/china-atlas-cloud/drizzle/',import.meta.url);
const migrations=readdirSync(scripts).filter(f=>f.endsWith('.sql')).sort().map(f=>readFileSync(new URL(f,scripts),'utf8'));
export const folder=resolve('dist','s6');
export function workspace(){
  mkdirSync(folder,{recursive:true});
  if(realpathSync(folder)!==resolve(realpathSync('.'),'dist','s6'))throw Error('Use a local dist/s6 directory.');
  return folder;
}

export function* seed(size=count){
  const trip=buildTrip({...defaultPreferences(2,['beijing']),start:'2031-05-10'});
  const payload=sqlText(JSON.stringify(project('city','one',{name:'Beijing',trip},false)));
  yield "INSERT INTO atlas_identity_guard VALUES(1,'"+tag('atlas-identity-guard-v1')+"');";
  for(let start=1;start<=size;start+=1000){
    const end=Math.min(size,start+999);
    const series=`WITH RECURSIVE ids(n) AS (VALUES(${start}) UNION ALL SELECT n+1 FROM ids WHERE n<${end})`;
    yield `${series} INSERT INTO atlas_travelers(digest,home,room)
      SELECT printf('%064x',n),'fixture-'||n,'fixture-'||n FROM ids;`;
    yield `${series} INSERT INTO atlas_backup_state(account,version,enabled) SELECT 'fixture-'||n,1,1 FROM ids;`;
    yield `${series} INSERT INTO atlas_backup_items SELECT 'fixture-'||n,'city',column1,1,1,0,${payload}
      FROM ids CROSS JOIN (VALUES('one'),('two'),('three'));`;
    yield `${series} INSERT INTO atlas_identities SELECT printf('%064x',n),'fixture-'||n,'email' FROM ids;`;
  }
  for(let i=1;i<=Math.min(size,actors+1000);i++){
    yield `UPDATE atlas_travelers SET digest='${hash(bearer(i))}' WHERE home='${home(i)}';`;
    if(i<=400){
      const {email,nonce,code}=login(i),identity=tag('email',email),id=hash(nonce);
      yield `UPDATE atlas_identities SET identity='${identity}' WHERE home='${home(i)}';`;
      yield `INSERT INTO atlas_challenges(digest,provider,identity,proof,expires)
        VALUES('${id}','email','${identity}','${tag('code',id,identity,code)}',4102444800000);`;
    }
    if(i<=actors)yield `INSERT INTO atlas_entitlements VALUES('play','subscription-${i}','fixture','${home(i)}','active',4102444800000,1);`;
  }
}
// Weather and reference rates must be fresh when a saved database is reused.
export function* references(now=Date.now()){
  const sample={...includedRates,date:new Date(now).toISOString().slice(0,10)};
  yield `INSERT INTO atlas_rates(source,payload,checked) VALUES('ecb-daily-v1',${sqlText(JSON.stringify(sample))},${now});`;
  const forecast=[{date:sample.date,from:8,to:20,mm:0,low:10,high:20}];
  for(const city of cities)yield `INSERT INTO atlas_weather(city,payload,updated,expires)
    VALUES('${city}',${sqlText(JSON.stringify(forecast))},${now},${now+day});`;
}
export function seedDatabase(){
  const path=resolve(workspace(),'s6-'+hash(migrations.join('')+seed.toString()).slice(0,12)+'.sqlite');
  const started=performance.now(),reused=existsSync(path);
  if(!reused){
    const temp=path+'.'+crypto.randomUUID();
    const db=new DatabaseSync(temp);
    try{
      db.exec('PRAGMA journal_mode=OFF; BEGIN');
      for(const sql of migrations)db.exec(sql);
      for(const sql of seed())db.exec(sql);
      db.exec('COMMIT');
      const totals=db.prepare('SELECT accounts,(SELECT COUNT(*) FROM atlas_backup_items) items FROM atlas_overview').get();
      if(totals.accounts!==count||totals.items!==3*count)throw Error('Wrong fixture size.');
      db.close();
      renameSync(temp,path);
    }finally{
      if(db.isOpen)db.close();
      if(existsSync(temp))unlinkSync(temp);
    }
  }
  if(realpathSync(path)!==path||statSync(path).size>1500000000)throw Error('Unexpected seed path or size.');
  return {path,bytes:statSync(path).size,reused,elapsedMs:Math.round(performance.now()-started)};
}
export async function usingCopy(seed,run){
  const root=mkdtempSync(resolve(workspace(),'run-')),file=resolve(root,'load.sqlite');
  if(dirname(realpathSync(root))!==folder)throw Error('Invalid fixture directory.');
  copyFileSync(seed.path,file,constants.COPYFILE_EXCL);
  const db=new DatabaseSync(file);
  try{
    db.exec('PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA busy_timeout=3000;');
    for(const sql of references())db.exec(sql);
    return await run(db);
  }finally{
    db.close();
    unlinkSync(file);
    rmdirSync(root);
  }
}
