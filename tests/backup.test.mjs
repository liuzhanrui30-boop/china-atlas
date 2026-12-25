import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import {readdirSync,readFileSync} from 'node:fs';
import {migrations,migrate,service} from './service-fixture.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {digest} from '../server/access.mjs';
import {buildTrip,defaultPreferences,templates,templatePreferences} from '../src/planner.ts';
import {defaultRegionPlan,regionalDays,regionalStays} from '../src/regionPlan.ts';
import {addressKey} from '../src/regionStore.ts';
import {regionalTasks} from '../src/regionTasks.ts';
import {loadTrips} from '../src/tripsStore.ts';
import {capture,readState,selectAccount,useCopy,copies} from '../src/backupDevice.ts';
import {command,decide,scheduler,syncOnce} from '../src/backupSync.ts';
import {project} from '../src/backupSchema.ts';
import {checkedBooking} from '../src/bookings.ts';

const day=86400000,now=Date.parse('2031-01-01T08:00:00Z');
const trial=async res=>{assert.equal(res.status,200);return res.json()};
const make=async api=>trial(await api.sync('create',{device:crypto.randomUUID(),backup:true}));
const row=(kind,id,payload,revision=0)=>({kind,id,payload,revision});
const mapRow=(db,account)=>db.prepare('SELECT * FROM atlas_backup_items WHERE account=? ORDER BY kind,item_id').all(account);
const request=(api,acct)=>async body=>api.send('/api/backup',{token:acct.token,...body});
const send=(api,acct)=>async body=>trial(await request(api,acct)(body));
function disk(){
  const data=new Map();
  return {data,read:key=>data.get(key)??null,removeKeys:keys=>keys.forEach(k=>data.delete(k)),write:(key,value)=>data.set(key,value),
    get:key=>JSON.parse(data.get(key)??'null'),put:(key,v)=>data.set(key,JSON.stringify(v))};
}
function session(api,acct,db=disk()){
  const account=acct.backupAccount;
  const context={db,account,active:()=>true,refresh:()=>{},request:send(api,acct)};
  return {db,account,allow:()=>decide(db,account,true),action:a=>command(db,account,a),
    sync:(opts={})=>syncOnce({...context,...opts}),call:context.request};
}
const trip=()=>buildTrip({...defaultPreferences(4,['beijing']),start:'2031-05-10',people:4,foodNeeds:['noSpice'],
  mobility:'limited',childAges:[7],seniors:1,arrivalPoint:'Private gate',departurePoint:'Private exit'});
function city(id='trip-local'){
  const route=trip();
  route.days[0].custom=[{id:'note-a',title:'Private title',note:'Private contact'}];
  route.days[1].agent={hour:9,original:route.days[1].stops,note:'Private agent'};
  route.days[0].timing={breakfast:{minutes:30,at:510}};
  route.checked=['passport'];
  route.stays={beijing:'Private hotel'};
  const date=route.days[0].date;
  return {id,trip:route,updatedAt:new Date(now).toISOString(),name:'My trip',customName:true,
    bookings:[{id:'b-1',kind:'train',date,time:'09:30',title:'Private booking',address:'Private station',dayKey:'old'}],
    spending:{entries:[{id:'e-1',date,title:'Private meal',category:'food',payer:1,members:[1,2],amount:1234,
      original:{amount:175,currency:'USD',source:'entered'}}],limit:9800}};
}
const first=db=>db.get('trips-v2').items[0];
function edit(db,fn){
  const store=db.get('trips-v2');
  fn(store.items[0]);
  db.put('trips-v2',store);
}
function seed(db){
  db.put('trips-v2',{activeId:'trip-local',items:[city()]});
  const plan=defaultRegionPlan('gx','2031-04-01');
  const stay=regionalStays(regionalDays(plan))[0];
  db.put('region-plans-v1',{gx:{name:'Longji',customName:true,plan,updated:1,done:[regionalTasks(plan)[0].id],
    addresses:{[addressKey(stay)]:'Private lodge'},bookings:city().bookings,
    times:{[plan.start]:{breakfast:{at:540,minutes:35}}}}});
  db.put('regional-days-v1',{gx:[2,0,1],yn:[1,2]});
  db.put('favorites-v1',{cities:['beijing'],places:['palace']});
  db.put('travel-library-v1',{saved:['region-gx'],recent:['Private history'],enabled:true});
  db.put('money-v1',{currency:'USD',custom:{'USD/CNY':7}});
  db.write('language','en');db.write('appearance','dark');db.write('translate-language','fr');
  db.write('helper-consent-v1','yes');db.write('passport-country','US');
}

test('a generated regional copy ID cannot be mistaken for a payment number during the next backup',async t=>{
  const api=service(t,'worker'),owner=await make(api),a=session(api,owner),b=session(api,owner);
  seed(a.db);
  a.allow();await a.sync();
  const gx=capture(a.db).get('region/gx');
  a.db.put('backup-copies-v1',[{...gx,id:'gx~other-trip',payload:{...gx.payload,name:'Other'}}]);
  // The first three groups begin with 13 digits that pass the payment check.
  const uuid=t.mock.method(crypto,'randomUUID',()=>'11191238-6949-4a3c-aa13-33d62ce5547b');
  try{useCopy(a.db,'region/gx~other-trip',false)}finally{uuid.mock.restore()}
  await a.sync();
  b.allow();await b.sync();
  assert.equal(b.db.get('region-plans-v1').gx.name,'Other');
  assert.ok(copies(b.db).some(v=>v.payload.name.startsWith('Longji')));
  assert.equal(readState(a.db).base.skipped,undefined);
});

test('0012 applies to empty and populated databases through both paths',t=>{
  const file='0012_backup.sql',older=readdirSync(migrations).filter(f=>f.endsWith('.sql')&&f<file).sort();
  for(const path of ['worker','local'])for(const filled of [false,true]){
    const db=new DatabaseSync(':memory:');t.after(()=>db.close());
    if(filled){
      migrate(db,older);
      db.exec("INSERT INTO atlas_travelers(digest,home,room,revision,code) VALUES('d','a','a',11,'team')");
      db.exec("INSERT INTO atlas_sessions VALUES('s','a',42)");
    }
    if(path==='local')localDatabase(db);else migrate(db,filled?[file]:undefined);
    assert.equal(db.prepare('SELECT count(*) AS n FROM atlas_backup_items').get().n,0);
    if(filled)assert.deepEqual(Object.values(db.prepare('SELECT revision,code FROM atlas_travelers').get()),[11,'team']);
    assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
  }
});

for(const kind of ['local','worker']){
  test(kind+' S3c overfull expense union stays on both devices until there is space',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);
    edit(a.db,v=>{
      const e=v.spending.entries[0];
      v.spending.entries=Array.from({length:239},(_,i)=>({...e,id:'e-'+i}));
    });
    a.allow();await a.sync();b.allow();await b.sync();
    for(const [device,id] of [[a,'e-a'],[b,'e-b']])
      edit(device.db,v=>v.spending.entries.push({...v.spending.entries[0],id}));
    await a.sync();await b.sync();
    assert.equal(b.db.get('trips-v2').items.length,1);
    assert.equal(readState(b.db).base.skipped[0].reason,'capacity');
    assert.ok(first(b.db).spending.entries.some(e=>e.id==='e-b'));
    assert.ok(first(a.db).spending.entries.some(e=>e.id==='e-a'));
    edit(b.db,v=>v.spending.entries.shift());await b.sync();await a.sync();
    for(const device of [a,b]){
      const entries=first(device.db).spending.entries;
      assert.equal(entries.length,240);
      assert.deepEqual(entries.filter(e=>/^e-[ab]$/.test(e.id)).map(e=>e.id).sort(),['e-a','e-b']);
      assert.equal(readState(device.db).base.skipped,undefined);
    }
  });

  test(kind+' S3c selecting older favourite and settings copies reuses the existing slots',async t=>{
    const api=service(t,kind),a=session(api,await make(api));
    seed(a.db);a.allow();await a.sync();
    const {version}=await a.call({action:'read'}),id='main~old-device';
    await a.call({action:'write',version,changes:[
      row('settings',id,{language:'zh',name:'Saved',customName:true}),
      row('favourites',id,{cities:[],places:['beihai'],routes:[],name:'Saved',customName:true})
    ]});
    await a.sync();
    for(const kind of ['settings','favourites'])useCopy(a.db,kind+'/'+id,false);
    await a.sync();
    assert.equal(a.db.read('language'),'zh');assert.deepEqual(a.db.get('favorites-v1').places,['beihai']);
    assert.deepEqual(copies(a.db).map(v=>v.id),[id,id]);
    assert.equal(mapRow(api.db,a.account).filter(r=>r.item_id.includes('~')).length,2);
  });

  test(kind+' S3c a reversed currency pair is still a single setting after a stale write',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    a.db.put('money-v1',{currency:'EUR',custom:{'USD/CNY':7.2,'EUR/CNY':8}});
    b.db.put('money-v1',{currency:'USD',custom:{'CNY/USD':0.14}});
    await a.sync();await b.sync();await a.sync();
    for(const d of [a,b]){
      assert.deepEqual(d.db.get('money-v1').custom,{'CNY/USD':0.14,'EUR/CNY':8});
      assert.equal(d.db.get('money-v1').currency,'EUR');
      assert.deepEqual(copies(d.db),[]);
    }
    a.db.put('money-v1',{currency:'EUR',custom:{'USD/CNY':7.1,'EUR/CNY':8}});
    b.db.put('money-v1',{currency:'EUR',custom:{'CNY/USD':0.13,'EUR/CNY':8}});
    await a.sync();await b.sync();await a.sync();
    for(const d of [a,b])assert.deepEqual(d.db.get('money-v1').custom,{'CNY/USD':0.13,'EUR/CNY':8});
  });

  test(kind+' S3c a label accepted by a previous release cannot stall reads or withdrawal',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();a.action('include');await a.sync();
    // This exact value passed S3. Recreate the stored record and device
    // baseline from before the stricter ID-label check was introduced.
    const key='backup-state-v1',state=readState(a.db);
    const old=state.base.rows.find(r=>r.kind==='city');
    old.payload.name='ID: AB123';delete state.base.version;a.db.put(key,state);
    api.db.prepare("UPDATE atlas_backup_items SET payload=? WHERE kind='city'").run(JSON.stringify(old.payload));
    edit(a.db,v=>v.name=old.payload.name);
    a.db.put('favorites-v1',{places:['beihai'],cities:[]});
    await a.sync();assert.equal(readState(a.db).base.skipped.length,1);
    b.allow();await b.sync();assert.deepEqual(b.db.get('favorites-v1').places,['beihai']);
    assert.equal(b.db.get('trips-v2')?.items.length??0,0);
    a.action('exclude');await a.sync();
    assert.doesNotMatch(JSON.stringify(mapRow(api.db,a.account)),/Private/);
    edit(a.db,v=>v.name='Park');await a.sync();await b.sync();
    assert.equal(first(b.db).name,'Park');assert.equal(first(b.db).spending.entries[0].amount,1234);
    assert.equal(first(a.db).trip.stays.beijing,'Private hotel');
  });

  test(kind+' S3c regional ticks merge, including when a different plan invalidates a tick',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    const change=(device,fn)=>{
      const plans=device.db.get('region-plans-v1');
      fn(plans.gx);device.db.put('region-plans-v1',plans);
    };
    const tasks=regionalTasks(a.db.get('region-plans-v1').gx.plan).map(v=>v.id);
    change(a,v=>v.done=[tasks[1]]);change(b,v=>v.done.push(tasks[2]));
    await a.sync();await b.sync();await a.sync();
    for(const device of [a,b]){
      assert.deepEqual(new Set(device.db.get('region-plans-v1').gx.done),new Set(tasks.slice(1,3)));
      assert.deepEqual(copies(device.db),[]);
    }
    change(a,v=>{v.plan.start='2031-06-07';v.done=[];delete v.addresses;delete v.times});
    change(b,v=>v.done.push(tasks[3]));
    await a.sync();await b.sync();await a.sync();
    for(const device of [a,b]){
      assert.equal(device.db.get('region-plans-v1').gx.plan.start,'2031-06-07');
      const copy=copies(device.db).find(v=>v.kind==='region');
      assert.ok(copy);
      assert.ok(capture(device.db).get('checklist/region/'+copy.id).payload.checked.includes(tasks[3]));
    }
  });

  test(kind+' S3c fresh additions survive removal of a whole list and a lost reply',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    for(const key of ['favorites-v1','travel-library-v1'])a.db.removeKeys([key]);
    edit(a.db,v=>delete v.spending);
    b.db.put('travel-library-v1',{saved:['region-gx','region-yn']});
    edit(b.db,v=>v.spending.entries.push({...v.spending.entries[0],id:'e-new',amount:71}));
    await a.sync();
    await assert.rejects(b.sync({request:async q=>{
      const response=await b.call(q);
      if(q.action==='write')throw Error('lost');
      return response;
    }}),/lost/);
    await b.sync();await a.sync();
    for(const device of [a,b]){
      assert.deepEqual(device.db.get('travel-library-v1').saved,['region-yn']);
      assert.deepEqual(device.db.get('favorites-v1'),{cities:[],places:[]});
      assert.deepEqual(first(device.db).spending.entries.map(e=>e.id),['e-new']);
      assert.equal(first(device.db).spending.limit,undefined);
      assert.equal(device.db.get('trips-v2').items.length,1);
      assert.deepEqual(copies(device.db),[]);
    }
  });

  test(kind+' S3c marker expiry invalidates the conditional read and allows reusing the item ID',async t=>{
    t.mock.timers.enable({apis:['Date'],now});
    const api=service(t,kind),a=session(api,await make(api));
    a.db.write('language','zh');a.allow();await a.sync();
    a.db.removeKeys(['language']);await a.sync();
    const {version,rows}=await a.call({action:'read'});
    assert.ok(rows[0].deleted);
    t.mock.timers.tick(90*day);
    const fresh=await a.call({action:'read',version});
    assert.ok(fresh.version>version);
    assert.deepEqual(fresh.rows,[]);
    a.db.write('language','en');await a.sync();
    assert.equal((await a.call({action:'read'})).rows[0].payload.language,'en');
  });
  test(kind+' S3c ordinary phone, ticket and trip names do not interrupt backup',async t=>{
    const api=service(t,kind),a=session(api,await make(api));
    seed(a.db);edit(a.db,v=>{
      v.name='Tour 987654321';
      v.trip.days[0].custom[0].note='Call guide Li +86 138 1234 5678';
      v.trip.days[0].custom[0].title='Ticket 987654321';
    });
    a.allow();await a.sync();a.action('include');await a.sync();
    const saved=JSON.parse(mapRow(api.db,a.account).find(r=>r.kind==='city').payload);
    assert.equal(saved.name,first(a.db).name);
    assert.deepEqual(saved.trip.days[0].custom,first(a.db).trip.days[0].custom);
  });

  test(kind+' S3c a refused expense leaves its row alone while the rest of the trip syncs',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();a.action('include');await a.sync();
    const spending=()=>mapRow(api.db,a.account).find(r=>r.kind==='spending');
    const old=spending();
    edit(a.db,v=>{v.spending.entries[0].title='ID: AB123';v.name='River';v.trip.checked.push('data')});
    await a.sync();assert.deepEqual(spending(),old);
    assert.equal(readState(a.db).base.skipped[0].name,'River');
    assert.equal(readState(a.db).base.skipped[0].reason,'id');
    b.allow();await b.sync();assert.equal(first(b.db).name,'River');
    assert.deepEqual(first(b.db).trip.checked,['passport','data']);
    assert.equal(first(b.db).spending.entries[0].title,'Private meal');
    edit(a.db,v=>v.spending.entries[0].title='Breakfast');await a.sync();await b.sync();
    assert.equal(first(b.db).spending.entries[0].title,'Breakfast');
  });

  test(kind+' S3c whole-record writes preserve unrecognised local fields during reconciliation',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner);
    seed(a.db);a.allow();await a.sync();
    const {version,rows}=await a.call({action:'read'});
    const changes=rows.filter(r=>['city','favourites','spending','settings'].includes(r.kind)).map(({kind,id,payload,revision})=>{
      if(kind==='city')payload.name='New name';
      if(kind==='favourites')payload.places.push('beihai');
      if(kind==='spending')payload.entries[0].amount=4545;
      if(kind==='settings')payload.translate='de';
      return row(kind,id,payload,revision);
    });
    await a.call({action:'write',version,changes});
    edit(a.db,v=>{
      v.future='local only';v.trip.days[0].future=true;
      v.spending.future=1;v.spending.entries[0].future='keep';
    });
    for(const key of ['favorites-v1','money-v1'])a.db.put(key,{...a.db.get(key),future:true});
    await a.sync();await a.sync();
    const saved=first(a.db);
    assert.equal(saved.name,'New name');assert.equal(saved.future,'local only');assert.equal(saved.trip.days[0].future,true);
    assert.equal(saved.spending.future,1);assert.equal(saved.spending.entries[0].future,'keep');
    assert.equal(saved.spending.entries[0].amount,4545);
    for(const key of ['favorites-v1','money-v1'])assert.equal(a.db.get(key).future,true);
    assert.doesNotMatch(JSON.stringify(mapRow(api.db,a.account)),/future|local only/);
  });
  test(kind+' S3c isolates a refused trip across restore, account switch, withdrawal and erase',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();a.action('include');await a.sync();
    const saved=mapRow(api.db,a.account).find(r=>r.kind==='city');
    const store=a.db.get('trips-v2'),bad=city('trip-local-only');
    bad.name='Weekend P12345678';
    store.items.push(bad);a.db.put('trips-v2',store);
    edit(a.db,v=>v.trip.days[0].custom[0].note='Passport: ABC123');
    a.db.put('favorites-v1',{places:['beihai'],cities:[]});
    const sent=[];
    assert.equal(await a.sync({request:q=>{sent.push(q);return a.call(q)}}),'saved');
    assert.doesNotMatch(JSON.stringify(sent),/ABC123|P12345678/);
    const rows=()=>mapRow(api.db,a.account);
    assert.deepEqual(rows().find(r=>r.kind==='city'),saved);
    assert.ok(!rows().some(r=>r.item_id.includes('local-only')));
    const skipped=readState(a.db).base.skipped;
    assert.equal(skipped.length,2);assert.doesNotMatch(JSON.stringify(skipped),/ABC123|P12345678/);
    assert.equal(skipped[0].reason,'passport');
    b.allow();await b.sync();
    assert.deepEqual(b.db.get('favorites-v1').places,['beihai']);
    assert.equal(b.db.get('trips-v2').items.length,1);
    assert.equal(first(b.db).trip.days[0].custom[0].note,'Private contact');
    const other=session(api,await make(api),a.db);
    selectAccount(a.db,other.account,false,false);other.allow();await other.sync();
    assert.equal(mapRow(api.db,other.account).length,0);
    selectAccount(a.db,a.account,false,false);await a.sync();
    assert.equal(first(a.db).trip.days[0].custom[0].note,'Passport: ABC123');
    assert.equal(a.db.get('trips-v2').items[1].name,bad.name);
    a.action('exclude');await a.sync();
    assert.equal(readState(a.db).base.skipped.length,1);
    assert.doesNotMatch(JSON.stringify(rows()),/Private|ABC123|P12345678|local-only/);
    assert.equal(first(a.db).trip.days[0].custom[0].note,'Passport: ABC123');
    const third=session(api,owner);third.allow();await third.sync();
    assert.equal(third.db.get('trips-v2').items.length,1);
    a.action('erase');assert.equal(await a.sync(),'off');
    assert.equal(rows().length,0);assert.equal(a.db.get('trips-v2').items[1].name,bad.name);
    a.allow();await a.sync();assert.equal(rows().filter(r=>r.kind==='city').length,1);
    const fixed=a.db.get('trips-v2');fixed.items[1].name='Weekend';a.db.put('trips-v2',fixed);
    await a.sync();await a.sync();
    assert.equal(rows().filter(r=>r.kind==='city').length,2);
    assert.equal(readState(a.db).base.skipped?.length??0,0);
    assert.equal(readState(a.db).notice,undefined);
  });

  test(kind+' S3c correcting a skipped name still detects a concurrent cloud plan edit',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    edit(a.db,v=>v.name='North P12345678');
    edit(b.db,v=>v.name='South');await b.sync();await a.sync();await a.sync();
    assert.equal(first(a.db).name,'North P12345678');
    edit(a.db,v=>v.name='North');await a.sync();await b.sync();
    assert.deepEqual(b.db.get('trips-v2').items.map(v=>v.name),['South','North (from another device)']);
  });

  test(kind+' S3c phone and ticket prose survives the forms and both projections, labelled and checked numbers stay out',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner);
    a.allow();await a.sync();a.action('include');await a.sync();
    const v=city(),payload=project('city',v.id,v,true);
    const post=async(name,revision=0)=>request(api,owner)({action:'write',version:revision||2,changes:[
      row('city',v.id,{...payload,name},revision)]});
    for(const name of ['Passport no. 987654321','Passport987654321','ID: A65B9','Passport: X 12345678',
      '护照号码：AB1234','身份证号 1234567','P12345678',
      '11010519491231002X','4111 1111 1111 1111','４１１１１１１１１１１１１１１１']){
      assert.throws(()=>project('city',v.id,{...payload,name},true),/document/,name);
      assert.equal((await post(name)).status,400,name);
    }
    let rev=0;
    for(const name of ['Tour 987654321','Ticket 987654321','Call guide Li +86 138 1234 5678','+1 (212) 555-1234',
      '+8613812345678','1234567','123456789012','11010519491231003X','4111-1111-1111-1112','Bring passport tomorrow']){
      assert.doesNotThrow(()=>project('city',v.id,{...payload,name},true),name);
      rev=(await trial(await post(name,rev))).version;
    }
    const phone='Call guide Li +86 138 1234 5678';
    v.name='Tour 987654321';v.trip.days[0].custom[0].note=phone;v.bookings[0].title='Ticket 987654321';
    assert.ok(checkedBooking(v.bookings[0]));
    const data=project('city',v.id,v,true);
    await a.call({action:'write',version:rev,changes:[row('city',v.id,data,rev)]});
    assert.equal(JSON.parse(mapRow(api.db,a.account)[0].payload).trip.days[0].custom[0].note,phone);
  });

  test(kind+' S3c three-way ticks, favourites and expense entries converge without copying a trip',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    for(const [d,label] of [[a,'a'],[b,'b']]){
      edit(d.db,v=>{
        v.trip.checked=d===a?['visa']:['passport','data'];
        v.spending.entries.push({...v.spending.entries[0],id:'e-'+label,amount:d===a?35:46});
        if(d===b)v.spending.entries[0].amount=81;
      });
      d.db.put('favorites-v1',{cities:d===a?['shanghai']:['beijing','xian'],places:d===a?['palace','beihai']:[]});
    }
    await a.sync();await b.sync();await a.sync();await b.sync();
    for(const d of [a,b]){
      assert.equal(d.db.get('trips-v2').items.length,1);
      assert.deepEqual(first(d.db).trip.checked.sort(),['data','visa']);
      assert.deepEqual(d.db.get('favorites-v1').cities.sort(),['shanghai','xian']);
      assert.deepEqual(d.db.get('favorites-v1').places,['beihai']);
      assert.deepEqual(first(d.db).spending.entries.map(v=>v.amount).sort(),[35,46,81]);
      assert.deepEqual(copies(d.db),[]);assert.equal(readState(d.db).notice,undefined);
    }
    assert.equal(first(a.db).spending.entries.find(v=>v.id==='e-1').title,'Private meal');
    assert.doesNotMatch(JSON.stringify(mapRow(api.db,a.account)),/Private/);
    edit(a.db,v=>v.trip.checked=[]);edit(b.db,v=>v.trip.checked.push('rail'));
    await a.sync();await b.sync();await a.sync();
    assert.deepEqual(first(a.db).trip.checked,['rail']);assert.equal(a.db.get('trips-v2').items.length,1);
  });

  test(kind+' S3c simultaneous changes to one expense keep both versions and tell the user once',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    edit(a.db,v=>v.spending.entries[0].amount=123);
    edit(b.db,v=>v.spending.entries[0].amount=456);
    await a.sync();await b.sync();await a.sync();await b.sync();
    assert.equal(readState(b.db).notice,true);
    for(const d of [a,b]){
      const items=d.db.get('trips-v2').items;
      assert.deepEqual(items.flatMap(v=>v.spending.entries.map(e=>e.amount)).sort(),[123,456]);
      assert.equal(items.length,2);assert.match(items[1].name,/from another device/);
    }
  });

  test(kind+' S3c first join keeps device choices, then settings follow server write order per field',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();
    b.db.write('language','zh');b.db.write('appearance','light');
    b.db.put('money-v1',{custom:{'EUR/CNY':8}});
    b.allow();await b.sync();await b.sync();await a.sync();
    assert.equal(b.db.read('language'),'zh');assert.equal(b.db.read('appearance'),'light');
    assert.equal(a.db.read('language'),'en');assert.equal(a.db.read('appearance'),'dark');
    assert.equal(b.db.read('translate-language'),'fr');assert.equal(b.db.get('money-v1').currency,'USD');
    assert.deepEqual(b.db.get('money-v1').custom,{'USD/CNY':7,'EUR/CNY':8});
    a.db.write('translate-language','de');b.db.write('appearance','system');
    await a.sync();await b.sync();await a.sync();
    assert.equal(b.db.read('language'),'zh');assert.equal(b.db.read('translate-language'),'de');
    assert.equal(a.db.read('appearance'),'system');
    a.db.write('appearance','light');b.db.write('appearance','dark');
    await a.sync();await b.sync();await a.sync();
    for(const d of [a,b]){
      assert.equal(d.db.read('appearance'),'dark');
      assert.deepEqual(copies(d.db),[]);assert.equal(readState(d.db).notice,undefined);
    }
    assert.equal(mapRow(api.db,a.account).filter(r=>r.kind==='settings').length,1);
  });

  test(kind+' S3c the optional fields match the booking form and bilingual disclosures',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner);
    seed(a.db);a.allow();await a.sync();a.action('include');await a.sync();
    const rows=mapRow(api.db,a.account),v=JSON.parse(rows.find(r=>r.kind==='city').payload);
    assert.equal(v.bookings[0].time,'09:30');assert.equal(v.bookings[0].address,'Private station');
    assert.equal(v.trip.stays.beijing,'Private hotel');assert.equal(v.trip.days[0].custom[0].note,'Private contact');
    assert.equal(JSON.parse(rows.find(r=>r.kind==='spending').payload).entries[0].title,'Private meal');
    assert.equal(checkedBooking({...v.bookings[0],title:'Booking number: 12345'}),undefined);
    for(const file of ['src/Backup.tsx','src/TravelKit.tsx','deploy/store-pages.mjs','docs/google-play.md']){
      const line=readFileSync(file,'utf8').split('\n').find(l=>l.includes('酒店地址')&&l.includes('支出说明'));
      assert.ok(line,file);assert.match(line,/酒店地址、预订时间和地点、.*备注.*支出说明/,file);
      assert.doesNotMatch(line,/预订号|联系方式|booking numbers|contact details/i,file);
      if(!file.startsWith('docs'))assert.match(line,/hotel addresses, booking times and places, notes and expense descriptions/i,file);
    }
  });

  test(kind+' S3c conditional read reuses the acknowledged version, including after a restart',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner);
    seed(a.db);a.allow();await a.sync();
    const read=request(api,owner);
    const full=await (await read({action:'read'})).text(),{version}=JSON.parse(full);
    const cached=await (await read({action:'read',version})).text();
    assert.deepEqual(JSON.parse(cached),{version,unchanged:true});
    t.diagnostic(kind+' fixture read bytes, full '+Buffer.byteLength(full)+', unchanged '+Buffer.byteLength(cached));
    const opened=session(api,owner,a.db),calls=[];
    await opened.sync({request:async q=>{const value=await opened.call(q);calls.push([q,value]);return value}});
    assert.deepEqual(calls,[[{action:'read',version},{version,unchanged:true}]]);
    edit(a.db,v=>v.name='Later');await opened.sync();
    const newer=await a.call({action:'read',version});
    assert.equal(newer.rows.find(r=>r.kind==='city').payload.name,'Later');
    assert.equal(newer.version,version+1);
    assert.equal((await request(api,owner)({action:'read',version:-1})).status,400);
    assert.equal((await request(api,owner)({action:'download',version})).status,400);
  });

  test(kind+' 0.9.0 sign-in, separate consent, full clean restore, private switch and stored rows',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    const legacy=trip();legacy.checked=['passport'];
    a.db.put('trip-v1',legacy);
    const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
    Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
      getItem:k=>a.db.read(k.slice(12)),setItem:(k,v)=>a.db.write(k.slice(12),v)}});
    try{assert.equal(loadTrips().items.length,1)}finally{
      if(old)Object.defineProperty(globalThis,'localStorage',old);else delete globalThis.localStorage;
    }
    const migrated=first(a.db);
    seed(a.db);
    const store=a.db.get('trips-v2');store.items.push(migrated);a.db.put('trips-v2',store);
    const signed=await trial(await api.sync('read',{token:owner.token,backup:true}));
    assert.equal(signed.backupAccount,a.account);
    assert.equal(mapRow(api.db,a.account).length,0);
    decide(a.db,a.account,false);
    assert.equal(await a.sync({request:()=>assert.fail('sign-in is not consent')}),'off');
    a.allow();assert.equal(await a.sync(),'saved');
    const list=()=>mapRow(api.db,a.account);
    const raw=()=>JSON.stringify(list());
    assert.doesNotMatch(raw(),/Private|passport-country|helper-consent|currencyPair|recent/);
    assert.match(raw(),/My trip/);
    assert.deepEqual(new Set(list().map(v=>v.kind)),new Set(['city','region','checklist','spending','settings','favourites']));
    assert.equal(list().filter(r=>r.kind==='city').length,2);
    b.allow();await b.sync();
    assert.equal(b.db.get('trips-v2').items.length,2);
    assert.ok(b.db.get('trips-v2').items.some(r=>r.id===migrated.id));
    const restored=b.db.get('trips-v2').items.find(r=>r.id==='trip-local');
    assert.deepEqual(restored.trip.checked,['passport']);assert.equal(restored.customName,true);
    assert.deepEqual(restored.trip.days[0].timing,city().trip.days[0].timing);
    for(const k of ['childAges','seniors','foodNeeds','mobility'])assert.deepEqual(restored.trip.preferences[k],legacy.preferences[k]);
    assert.equal(restored.spending.entries[0].amount,1234);
    assert.equal(restored.spending.entries[0].original.currency,'USD');
    assert.equal(restored.spending.entries[0].title,undefined);assert.equal(restored.bookings,undefined);
    assert.deepEqual(b.db.get('region-plans-v1').gx.times,a.db.get('region-plans-v1').gx.times);
    assert.deepEqual(b.db.get('region-plans-v1').gx.done,a.db.get('region-plans-v1').gx.done);
    for(const k of ['regional-days-v1','favorites-v1'])assert.deepEqual(b.db.get(k),a.db.get(k));
    assert.deepEqual(b.db.get('travel-library-v1').saved,['region-gx']);
    assert.equal(b.db.get('money-v1').currency,'USD');assert.equal(b.db.get('money-v1').custom['USD/CNY'],7);
    assert.equal(b.db.read('appearance'),'dark');assert.equal(b.db.read('translate-language'),'fr');
    assert.equal(b.db.read('helper-consent-v1'),null);assert.equal(b.db.read('passport-country'),null);
    a.action('include');await a.sync();
    for(const field of ['booking','hotel','lodge','meal','agent','contact','gate','exit','station'])assert.ok(raw().includes('Private '+field),field);
    await b.sync();assert.equal(b.db.get('trips-v2').items.find(r=>r.id==='trip-local').bookings[0].title,'Private booking');
    assert.equal(copies(b.db).length,0,'empty region address maps are not conflicting edits');
    const data=await a.call({action:'download'});
    assert.equal(data.backup.rows.length,list().length);
    assert.doesNotMatch(JSON.stringify(data),new RegExp(owner.token));
    a.action('exclude');await a.sync();assert.doesNotMatch(raw(),/Private/);
    await b.sync();assert.doesNotMatch(raw(),/Private/);
    assert.equal(first(a.db).spending.entries[0].title,'Private meal');
    assert.equal(api.db.prepare('SELECT notes FROM atlas_backup_state').get().notes,0);
    const {version,rows}=await a.call({action:'read'});
    const item=rows.find(r=>r.id==='trip-local'&&r.kind==='city');
    for(const extra of [{bookings:city().bookings},{document:'forbidden'},{trip:{...item.payload.trip,stays:{beijing:'x'}}},
      {trip:{...item.payload.trip,preferences:{...item.payload.trip.preferences,newField:'Private'}}}]){
      const r=await request(api,owner)({action:'write',version,changes:[row('city',item.id,{...item.payload,...extra},item.revision)]});
      assert.equal(r.status,400);
    }
    assert.equal(api.db.prepare('SELECT code FROM atlas_travelers').get().code,null);
    a.action('stop');await a.sync();assert.ok(list().length);assert.equal(await b.sync(),'off');
    a.allow();await a.sync();a.action('erase');await a.sync();assert.equal(list().length,0);
    assert.ok(first(a.db));assert.equal(await b.sync(),'off');
  });

  test(kind+' two devices, offline edits, clock skew, conflicts, interrupted writes, markers and account deletion',async t=>{
    t.mock.timers.enable({apis:['Date'],now});
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    edit(a.db,v=>{v.name='East';v.updatedAt=new Date(now+day).toISOString()});
    edit(b.db,v=>{v.name='West';v.updatedAt=new Date(now-day).toISOString();v.bookings=city().bookings});
    await assert.rejects(b.sync({request:async()=>{throw Error('offline')}}),/offline/);
    assert.equal(first(b.db).name,'West');
    await a.sync();
    await assert.rejects(b.sync({request:async q=>{
      if(q.action==='write')throw Error('interrupted');
      return b.call(q);
    }}),/interrupted/);
    assert.ok(readState(b.db).base.pending);
    const names=b.db.get('trips-v2').items.map(x=>x.name);
    assert.deepEqual(names,['East','West (from another device)']);
    const [,copy]=b.db.get('trips-v2').items;
    assert.equal(copy.customName,true);assert.equal(copy.bookings[0].title,'Private booking');
    assert.equal(first(b.db).bookings,undefined);
    await b.sync();await b.sync();await a.sync();
    assert.equal(a.db.get('trips-v2').items.length,2);
    assert.equal(first(a.db).bookings[0].title,'Private booking');
    edit(b.db,v=>v.name='Third');
    await assert.rejects(b.sync({request:async q=>{
      const result=await b.call(q);
      if(q.action==='write')throw Error('lost');
      return result;
    }}),/lost/);
    edit(b.db,v=>v.name='Fourth');await b.sync();await a.sync();
    assert.equal(first(a.db).name,'Fourth');assert.equal(a.db.get('trips-v2').items.length,2);
    const store=a.db.get('trips-v2');store.items.shift();a.db.put('trips-v2',store);
    await a.sync();await b.sync();
    assert.equal(b.db.get('trips-v2').items.length,1);
    const markers=()=>mapRow(api.db,a.account).filter(r=>r.deleted);
    assert.equal(markers().length,3);assert.ok(markers().every(r=>r.payload===null));
    t.mock.timers.tick(90*day-1);await b.sync();assert.equal(markers().length,3);
    t.mock.timers.tick(1);await b.sync();assert.equal(markers().length,0);
    await trial(await api.sync('delete',{token:owner.token}));
    assert.equal(mapRow(api.db,a.account).length,0);
    assert.equal(api.db.prepare('SELECT count(*) AS n FROM atlas_backup_state').get().n,0);
    assert.equal((await request(api,owner)({action:'read'})).status,401);
  });

  test(kind+' expiry during a backup write keeps the batch and private trip until the same account returns',async t=>{
    t.mock.timers.enable({apis:['Date'],now});
    const api=service(t,kind),owner=await make(api),device=session(api,owner);
    seed(device.db);device.allow();await device.sync();
    const issue=async()=>{
      const token=randomBytes(32).toString('hex');
      api.db.prepare('INSERT INTO atlas_sessions VALUES(?,?,?)').run(await digest(token),owner.room,Date.now()+day);
      return token;
    };
    const sendWithSession=request(api,{token:await issue()});
    edit(device.db,item=>item.name='Waiting for a connection');
    const original=device.db.get('trips-v2');
    await assert.rejects(device.sync({request:async body=>{
      if(body.action==='write')t.mock.timers.tick(day+1);
      const response=await sendWithSession(body);
      if(response.status===401)throw Error('expired');
      return trial(response);
    }}),/expired/);
    assert.deepEqual(device.db.get('trips-v2'),original);
    assert.ok(readState(device.db).base.pending);
    assert.doesNotMatch(JSON.stringify(mapRow(api.db,owner.room)),/Waiting for a connection/);
    const fresh=await issue();
    const snapshot=await trial(await api.sync('read',{token:fresh,backup:true}));
    assert.equal(snapshot.backupAccount,owner.room);
    const resumed=session(api,{...snapshot,token:fresh},device.db);
    await resumed.sync();
    assert.equal(readState(device.db).base.pending,undefined);
    assert.deepEqual(device.db.get('trips-v2'),original);
    const saved=JSON.stringify(mapRow(api.db,owner.room));
    assert.match(saved,/Waiting for a connection/);
    assert.doesNotMatch(saved,/Private hotel|Private booking/);
    await trial(await api.sync('signOutAll',{token:fresh}));
    assert.equal(JSON.stringify(mapRow(api.db,owner.room)),saved);
    assert.deepEqual(device.db.get('trips-v2'),original);
  });

  test(kind+' switches keep libraries separate, expiry waits, team membership never selects the backup account',async t=>{
    const api=service(t,kind),one=await make(api),two=await make(api),a=session(api,one),b=session(api,two,a.db);
    seed(a.db);a.allow();await a.sync();
    const invite=await trial(await api.sync('invite',{token:one.token}));
    const joined=await trial(await api.sync('join',{token:two.token,...invite,backup:true}));
    assert.equal(joined.room,one.room);assert.equal(joined.backupAccount,two.room);
    edit(a.db,v=>v.name='Unsent');
    const expired='a'.repeat(64);
    api.db.prepare('INSERT INTO atlas_sessions VALUES(?,?,?)').run(await digest(expired),one.room,Date.now()-day);
    assert.equal((await request(api,{token:expired})({action:'read'})).status,401);
    await assert.rejects(a.sync({active:()=>false}),/account/);
    await assert.rejects(b.sync(),/account/);
    assert.equal(first(a.db).name,'Unsent');
    selectAccount(a.db,two.room,false,false);b.allow();await b.sync();
    assert.equal(mapRow(api.db,b.account).length,0);
    assert.equal(capture(b.db).size,0);
    selectAccount(a.db,one.room,false,false);await a.sync();
    assert.equal(first(a.db).name,'Unsent');
    selectAccount(a.db,two.room,true,false);await b.sync();
    const own=mapRow(api.db,b.account);
    assert.match(JSON.stringify(own),/Unsent/);assert.doesNotMatch(JSON.stringify(own),/Private/);
    await trial(await api.sync('delete',{token:two.token}));
    assert.equal(mapRow(api.db,b.account).length,0);assert.ok(mapRow(api.db,a.account).length);
  });

  test(kind+' two tabs, stale revisions, duplicate requests, strict documents, independent bucket',async t=>{
    const api=service(t,kind,{ATLAS_REQUESTS_PER_ADDRESS_MINUTE:2,ATLAS_BACKUP_PER_ADDRESS_MINUTE:15});
    const owner=await make(api),a=session(api,owner),sendRequest=request(api,owner);
    a.allow();await a.sync();
    const change=row('settings','main',{language:'zh'});
    const data={action:'write',version:1,changes:[change]};
    for(const res of await Promise.all([sendRequest(data),sendRequest(data)]))assert.equal(res.status,200);
    assert.equal((await a.call({action:'read'})).version,2);
    assert.equal((await sendRequest({...data,version:2})).status,409);
    const changed=row('settings','main',{appearance:'dark'},2);
    const v={action:'write',version:2,changes:[changed]};
    assert.equal((await sendRequest(v)).status,200);
    assert.equal((await sendRequest(data)).status,409);
    assert.equal((await sendRequest({action:'write',version:3,changes:[row('city','x',{name:'P12345678',trip:trip()})]})).status,400);
    for(let i=0;i<8;i++)await sendRequest({action:'read'});
    assert.equal((await sendRequest({action:'read'})).status,429);
    assert.equal((await api.sync('read',{token:owner.token})).status,200);
    assert.equal(api.db.prepare("SELECT count(*) n FROM atlas_limits WHERE bucket LIKE 'provider%' OR bucket LIKE 'ai:%'").get().n,0);
  });

  test(kind+' two tabs share a disk, interrupted comparison and a day behind never overwrite a newer change',async t=>{
    const api=service(t,kind),owner=await make(api),firstTab=session(api,owner),second=session(api,owner,firstTab.db);
    const {db}=firstTab;
    seed(db);firstTab.allow();await firstTab.sync();
    const started=Promise.withResolvers(),release=Promise.withResolvers();
    edit(db,v=>v.name='First window');
    const saving=firstTab.sync({request:async body=>{
      const result=await firstTab.call(body);
      if(body.action==='write'){started.resolve();await release.promise}
      return result;
    }});
    await started.promise;
    edit(db,v=>{v.name='Second window';v.updatedAt=new Date(now-day).toISOString()});
    await second.sync();release.resolve();await saving;await firstTab.sync();
    assert.equal(first(db).name,'Second window');assert.equal(db.get('trips-v2').items.length,1);
    assert.equal((await second.call({action:'read'})).rows.find(r=>r.kind==='city').payload.name,'Second window');
    const stale=Promise.withResolvers(),arrived=Promise.withResolvers();
    let active=true;
    const waiting=firstTab.sync({active:()=>active,request:async body=>{
      const result=await firstTab.call(body);
      arrived.resolve();await stale.promise;return result;
    }});
    await arrived.promise;active=false;
    const other=await make(api);selectAccount(db,other.room,false,false);stale.resolve();
    await assert.rejects(waiting,/account/);
    assert.equal(capture(db).size,0);assert.equal(mapRow(api.db,other.room).length,0);
  });

  test(kind+' Chinese regional copies can be re-opened while favourites and settings reconcile in place',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.db.write('language','zh');a.allow();await a.sync();b.allow();await b.sync();
    for(const [device,name,appearance,place] of [[a,'南方','light','palace'],[b,'北方','system','beihai']]){
      const region=device.db.get('region-plans-v1');
      region.gx.name=name;
      region.gx.times[region.gx.plan.start].breakfast.minutes=device===a?40:50;
      device.db.put('region-plans-v1',region);device.db.write('appearance',appearance);
      device.db.put('favorites-v1',{places:[place],cities:[]});
    }
    await a.sync();await b.sync();
    const alternatives=copies(b.db);
    assert.equal(alternatives.length,1);
    assert.deepEqual(b.db.get('favorites-v1'),{cities:[],places:['beihai']});
    assert.equal(b.db.read('appearance'),'system');
    for(const v of alternatives){
      assert.equal(v.payload.customName,true);assert.match(v.payload.name,/（来自另一台设备）$/);
    }
    const alternate=alternatives.find(v=>v.kind==='region');
    assert.match(alternate.payload.name,/北方/);assert.equal(b.db.get('region-plans-v1').gx.name,'南方');
    useCopy(b.db,'region/'+alternate.id,true);await b.sync();await a.sync();
    assert.match(a.db.get('region-plans-v1').gx.name,/北方/);
    assert.ok(copies(a.db).some(v=>v.payload.name.startsWith('南方')));
    assert.match(JSON.stringify(mapRow(api.db,a.account)),/北方/);
  });

  test(kind+' deletion racing a checklist or spending edit preserves the edited trip and a deletion marker',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();b.allow();await b.sync();
    edit(b.db,v=>{v.spending.entries[0].amount=2323;v.trip.checked.push('data')});
    a.db.put('trips-v2',{items:[],activeId:''});await a.sync();await b.sync();await a.sync();
    assert.equal(first(a.db).spending.entries[0].amount,2323);
    assert.deepEqual(first(a.db).trip.checked,['passport','data']);
    assert.match(first(a.db).name,/from another device/);
    assert.equal(mapRow(api.db,a.account).find(r=>r.item_id==='trip-local').deleted,1);
  });

  test(kind+' 100 continuous device saves in one minute use two debounced reads and two writes',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner);
    seed(a.db);a.allow();await a.sync();
    t.mock.timers.enable({apis:['setTimeout']});
    const calls=[];
    let time=0,flight;
    const queue=scheduler(()=>{
      flight=a.sync({request:q=>{calls.push(q.action);return a.call(q)}}).then(()=>true);
      return flight;
    },()=>time);
    t.after(()=>queue.close());
    const tick=async ms=>{time+=ms;t.mock.timers.tick(ms);await flight};
    for(let i=1;i<=100;i++){
      edit(a.db,v=>v.name='Change '+i);
      queue.edit();await tick(600);
    }
    await tick(1800);
    assert.deepEqual(calls,['read','write','read','write']);
    assert.equal((await a.call({action:'read'})).rows.find(r=>r.kind==='city').payload.name,'Change 100');
    t.diagnostic('100 local edits at 600 ms intervals, '+calls.length+' backup requests including trailing flush');
  });

  test(kind+' an offline privacy withdrawal survives Stop, and erasing copies cannot wipe or replay another library',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    seed(a.db);a.allow();await a.sync();a.action('include');await a.sync();b.allow();await b.sync();
    a.action('exclude');
    await assert.rejects(a.sync({request:async()=>{throw Error('offline')}}),/offline/);
    a.action('stop');assert.equal(await a.sync(),'off');
    assert.doesNotMatch(JSON.stringify(mapRow(api.db,a.account)),/Private/);
    assert.ok(first(a.db).bookings);
    a.allow();await a.sync();a.action('erase');await a.sync();
    edit(b.db,v=>v.name='Still offline');
    a.db.put('trips-v2',{items:[],activeId:''});a.allow();await a.sync();
    assert.equal(await b.sync(),'off');
    assert.equal(first(b.db).name,'Still offline');
    assert.ok(first(b.db).bookings);
    assert.doesNotMatch(JSON.stringify(mapRow(api.db,b.account)),/Still offline/);
    b.allow();await b.sync();
    assert.match(JSON.stringify(mapRow(api.db,b.account)),/Still offline/);
  });

  test(kind+' a failed switch rolls back all six kinds before another upload',async t=>{
    const api=service(t,kind),a=session(api,await make(api)),other=await make(api);
    seed(a.db);a.allow();await a.sync();
    const before=capture(a.db),original=a.db.write;
    let failed=false;
    a.db.write=(key,value)=>{
      if(key==='trips-v2'&&!failed){failed=true;throw Error('storage full')}
      original(key,value);
    };
    assert.throws(()=>selectAccount(a.db,other.room,false,false),/storage full/);
    assert.ok(failed);assert.equal(readState(a.db).owner,a.account);
    assert.deepEqual(JSON.parse(JSON.stringify([...capture(a.db)])),JSON.parse(JSON.stringify([...before])));
    await a.sync();assert.equal(mapRow(api.db,other.room).length,0);
  });

  test(kind+' first upload keeps unrelated cloud trips, both names on collision and local-only notes through a replan',async t=>{
    const api=service(t,kind),owner=await make(api),a=session(api,owner),b=session(api,owner);
    const original=city('trip-shared');
    a.db.put('trips-v2',{activeId:original.id,items:[original,city('trip-cloud')]});
    a.allow();await a.sync();
    const fromHere={...city('trip-shared'),name:'From here'};
    b.db.put('trips-v2',{activeId:fromHere.id,items:[fromHere,city('trip-device')]});
    b.allow();await b.sync();await a.sync();
    assert.equal(b.db.get('trips-v2').items.length,4);
    assert.equal(a.db.get('trips-v2').items.length,4);
    assert.ok(b.db.get('trips-v2').items.some(v=>v.name==='From here (from another device)'&&v.bookings));
    edit(b.db,v=>v.trip=buildTrip({...defaultPreferences(2,['beijing']),start:'2031-09-03'}));
    await b.sync();await a.sync();
    const protectedCopy=a.db.get('trips-v2').items.find(v=>v.name==='My trip (from another device)');
    assert.equal(protectedCopy.trip.days[0].custom[0].note,'Private contact');
    assert.equal(first(a.db).trip.preferences.start,'2031-09-03');
    assert.doesNotMatch(JSON.stringify(mapRow(api.db,a.account)),/Private/);
  });

  test(kind+' concurrent account item and UTF-8 byte limits admit only one writer',async t=>{
    const api=service(t,kind),account=await make(api),call=send(api,account),post=request(api,account);
    await call({action:'start',version:0});
    const set=i=>row('settings','main~'+String(i).padStart(8,'0'),{language:'en'});
    const race=async(version,a,b)=>{
      const results=await Promise.all([a,b].map(change=>post({action:'write',version,changes:[change]})));
      assert.deepEqual(results.map(r=>r.status).sort(),[200,409]);
      assert.equal((await post({action:'write',version:version+1,changes:[[b,a][results.findIndex(r=>r.ok)]]})).status,413);
    };
    await call({action:'write',version:1,changes:Array.from({length:199},(_,i)=>set(i))});
    await race(2,set(200),set(201));
    assert.equal(mapRow(api.db,account.room).length,200);
    await call({action:'erase',version:3});await call({action:'start',version:4});await call({action:'include',version:5});
    const large=(i,size=31800)=>{
      const v=city();v.trip.days[0].custom[0].note='旅'.repeat(size);
      return row('city','trip-'+i,project('city','trip-'+i,v,true));
    };
    assert.equal((await post({action:'write',version:6,changes:[large(0,34000)]})).status,413);
    await call({action:'write',version:6,changes:Array.from({length:19},(_,i)=>large(i))});
    await race(7,large(20),large(21));
    const bytes=api.db.prepare('SELECT sum(length(CAST(payload AS BLOB))) n FROM atlas_backup_items').get().n;
    assert.ok(bytes<=2000000&&bytes>1900000);
  });
}

test('all template routes and helper baselines pass both projections without leaking nested fields',()=>{
  for(const template of templates){
    const route=buildTrip({...templatePreferences(template),start:'2031-05-10'});
    const needs={children:0,seniors:0,lessWalking:false,wheelchair:false,rain:false,interests:['Food'],foodNeeds:[]};
    const base={trip:{...route,stays:{beijing:'Private'}}};
    const helper={needs,areas:{},frozen:{dates:[route.days[0].date],base}};
    const item={name:template.name,trip:{...route,helper}};
    for(const notes of [false,true]){
      const data=project('city','example',item,notes);
      assert.equal(data.trip.days.length,route.days.length);
      assert.doesNotMatch(JSON.stringify(data),/Private/);
      assert.deepEqual(project('city','example',data,notes,true),data);
    }
  }
  const plan=defaultRegionPlan('gx','2031-04-01');
  assert.deepEqual(project('region','gx',{plan,times:{}},false).times,{});
});

test('retry delay doubles, edits respect it and closing cancels outstanding work',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  let time=0,calls=0;
  const queue=scheduler(async()=>{calls++;return false},()=>time);
  const tick=async ms=>{time+=ms;t.mock.timers.tick(ms);await Promise.resolve();await Promise.resolve()};
  await queue.flush();assert.equal(calls,1);
  queue.edit();await tick(2999);assert.equal(calls,1);
  await tick(1);assert.equal(calls,2);
  queue.edit();await tick(5999);assert.equal(calls,2);
  await tick(1);assert.equal(calls,3);
  queue.close();await tick(120000);assert.equal(calls,3);
});

test('device allowlist is closed recursively and documents are refused even in allowed text',()=>{
  const data=city();data.future='Secret';data.trip.days[0].future='Secret';
  data.trip.preferences.future='Secret';data.bookings[0].future='Secret';
  for(const include of [false,true]){
    const safe=project('city',data.id,data,include);
    assert.doesNotMatch(JSON.stringify(safe),/Secret/);
    assert.throws(()=>project('city',data.id,{...safe,future:1},include,true));
    assert.throws(()=>project('city',data.id,{...safe,name:'护照号 E12345678'},include,true),/document/);
  }
});

test('bilingual consent, privacy and Play disclosures name the data in personal backup',()=>{
  for(const file of ['src/Backup.tsx','src/TravelKit.tsx','deploy/store-pages.mjs','docs/google-play.md']){
    const s=readFileSync(file,'utf8');
    const line=s.split('\n').find(l=>l.includes('行程名称')&&l.includes('备份'));
    assert.ok(line,file);assert.match(line,/饮食.*行动.*儿童.*老年/);
    if(!file.startsWith('docs'))assert.match(line,/trip names.*food.*mobility.*children.*senior/i);
  }
});
