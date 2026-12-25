import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {service,nodeRequest} from './service-fixture.mjs';
import {agency,fields,settings,submission,planningRanges,privateDetails,travelNotes} from './agency-fixture.mjs';
import {fieldIssue} from '../src/agency.ts';
import {day,digest} from '../server/access.mjs';
import {adminCookie} from '../server/api.mjs';
import {localSupport} from '../server/sync.mjs';
import {localDatabase} from '../server/local-db.mjs';
import {maintain} from '../server/operations.mjs';
import {schema,schemaDatabase,sqliteQuery} from '../deploy/atlas-data.mjs';
import {scheduledCopy} from '../deploy/nightly-copy.mjs';
import {withSnapshot} from '../deploy/nightly-snapshot.mjs';
import {restoreNightly} from '../deploy/nightly.mjs';
import {agencyTrip} from '../src/agencyTrip.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';

const secret=()=>randomBytes(32).toString('hex');
const path='/api/support',config=path+'/agency';
async function json(response,status=200){
  const result=await response;
  assert.equal(result.status,status);
  return result.json();
}
function fixture(t,kind,extra={}){
  const api=service(t,kind,{...settings,ATLAS_ADMIN_KEY:secret(),...extra});
  const post=body=>api.send(path,body);
  async function manage(data,overrides={}){
    if(kind==='local')return nodeRequest(localSupport,api.db,api.env,null,'/manage/support',data);
    const origin='https://atlas.example';
    const cookie=(await adminCookie(api.env.ATLAS_ADMIN_KEY,origin)).split(';')[0];
    return api.send('/manage/support',data,{headers:{origin,cookie,'x-atlas-admin':'1',...overrides}});
  }
  const count=()=>api.db.prepare('SELECT count(*) n FROM atlas_feedback').get().n;
  return {...api,post,manage,count};
}

test('agency client recognises dates and times in any planning field without masking adjacent private details',()=>{
  for(const key of ['dates','group','priorities','budget']){
    for(const value of travelNotes)assert.equal(fieldIssue(key,value),undefined,value);
    for(const value of privateDetails)assert.equal(fieldIssue(key,value),'private',value);
  }
  for(const {dates,budget} of planningRanges){
    assert.equal(fieldIssue('dates',dates),undefined,dates);
    assert.equal(fieldIssue('budget',budget),undefined,budget);
  }
});

for(const kind of ['worker','local']){
  test(kind+' agency keeps flight notes and rejects private details next to dates',async t=>{
    const {post,manage,count,send}=fixture(t,kind);
    for(const key of ['group','priorities'])for(const value of privateDetails)
      await json(post(submission({[key]:value})),400);
    assert.equal(count(),0);
    for(const [i,note] of travelNotes.entries())await json(send(path,
      submission({priorities:note,group:note,dates:note,budget:note}),{ip:'192.0.2.'+(i+1)}));
    const {rows}=await json(manage({action:'list'}));
    assert.deepEqual(rows.map(row=>row.request.priorities).sort(),[...travelNotes].sort());
  });
  test(kind+' agency recognises only complete date and budget ranges in the appropriate fields',async t=>{
    const {post,manage,count,send}=fixture(t,kind);
    for(const key of ['dates','budget'])for(const value of privateDetails)
      await json(post(submission({[key]:value})),400);
    for(const invalid of [{dates:'20270229-20270320'},{dates:'15000000-20000000 IDR'},
      {budget:'20270310-20270320'},{group:'20270310-20270320'},{priorities:'15000000-20000000 IDR'}])
      await json(post(submission(invalid)),400);
    assert.equal(count(),0);
    // Keep the four original requests together. The extra examples use a
    // second traveller so the submission limit remains in force.
    for(const [i,range] of planningRanges.entries()){
      const body=submission(range);
      await json(i<4?post(body):send(path,body,{ip:'192.0.2.11'}));
    }
    const {rows}=await json(manage({action:'list'}));
    assert.equal(rows.length,planningRanges.length);
    for(const {dates,budget} of planningRanges)
      assert.ok(rows.some(({request})=>request.dates===dates&&request.budget===budget));
  });

  test(kind+' agency off without the switch and both verified fields, no stale consent or hidden payload',async t=>{
    const {send,post,env,count}=fixture(t,kind);
    for(const key of Object.keys(settings)){
      for(const invalid of [undefined,'','  ',true,'\ninvalid']){
        env[key]=invalid;
        assert.deepEqual(await json(send(config)),{agency:null});
        await json(post(submission()),404);
      }
      env[key]=settings[key];
    }
    const result=await send(config);
    assert.match(result.headers.get('cache-control'),/no-store/);
    assert.deepEqual(await result.json(),{agency});
    await json(send(config+'?query=1'),400);
    await json(send(config,{}),405);
    await json(send(config,undefined,{headers:{origin:'https://outside.invalid'}}),403);
    await json(post(submission({agency:{...agency,licence:'FAKE-TEST-REPLACED'}})),409);
    const data=submission(),day={date:'2032-04-10',destination:'Beijing',stops:['Palace Museum']};
    for(const invalid of [{...data,consent:false},{...data,created:0},{...data,token:'secret'},
      {...data,requestId:'local'},{...data,message:'unseen'},{...data,request:null},
      submission({email:'bad'}),submission({email:'x@host..example'}),submission({email:'x@-invalid.example'}),
      submission({email:'x@example.org\r\nBcc:other@example.org'}),
      submission({agency:{...agency,address:'private'}}),submission({group:'  '}),submission({dates:[]}),
      submission({priorities:'booking reference AB12345'}),submission({priorities:'a'.repeat(601)}),
      submission({budget:'x'.repeat(81)}),submission({notes:'secret'}),submission({trip:{}}),
      ...[[],Array(31).fill(day),[null],[{...day,stops:['private note']}],[{...day,destination:'Hotel address'}],
        [{...day,date:'2032-02-31'}],[{...day,bookings:[]}],[{...day,name:'visitor'}],[day,day]].map(trip=>submission({trip}))]){
      await json(post(invalid),400);
    }
    assert.equal(count(),0);
  });

  test(kind+' agency takes only the displayed catalogue stops on city and regional trips in both languages',async t=>{
    const {post,manage}=fixture(t,kind);
    const personal={name:'PRIVATE name',bookings:[{note:'PRIVATE booking'}],addresses:{a:'PRIVATE address'},
      spending:{entries:[{description:'PRIVATE bill'}]},customName:true,helper:{notes:'PRIVATE notes'}};
    const trip=buildTrip({...defaultPreferences(),start:'2032-04-10'});
    trip.stays={beijing:'PRIVATE address'};
    trip.days[0].custom=[{title:'PRIVATE stop',note:'PRIVATE note'}];
    trip.days[0].agent={note:'PRIVATE note'};
    for(const lang of ['en','zh'])for(const source of [
      {kind:'city',item:{...personal,trip}},
      {kind:'region',item:{...personal,plan:defaultRegionPlan('yn','2032-04-10')}},
    ]){
      const days=agencyTrip(source,lang);
      assert.ok(days.some(d=>d.stops.length));
      assert.equal(days[0].date,'2032-04-10');
      assert.doesNotMatch(JSON.stringify(days),/PRIVATE|booking|address|note|name|hotel/i);
      for(const d of days)assert.deepEqual(Object.keys(d),['date','destination','stops']);
      if(source.kind==='city')assert.equal(days[0].destination,lang==='zh'?'北京':'Beijing');
      const data=submission({trip:days});
      await json(post(data));
      const {rows}=await json(manage({action:'list'}));
      assert.ok(rows.some(r=>JSON.stringify(r.request)===JSON.stringify(data.request)));
    }
  });

  test(kind+' agency lost reply, race, real receipt, rate limit, server time and separate 90-day expiry',async t=>{
    const now=Date.parse('2032-02-02T02:02:02Z');
    t.mock.timers.enable({apis:['Date'],now});
    const {post,db,env,manage,admin,count}=fixture(t,kind);
    const data=submission();
    const [first,second]=await Promise.all([json(post(data)),json(post(data))]);
    assert.deepEqual(second,first);
    assert.match(first.receipt,/^[a-f0-9]{64}$/);
    assert.equal(first.expires,now+90*day);
    assert.equal(count(),1);
    const row=db.prepare('SELECT * FROM atlas_feedback').get();
    assert.equal(row.receipt_hash,await digest(first.receipt));
    assert.equal(row.created,now);
    for(const key of [data.requestId,first.receipt])assert.ok(!JSON.stringify(row).includes(key));
    assert.equal((await admin()).pending,1);
    await json(post({...data,request:{...data.request,budget:'Other'}}),409);
    await json(post({action:'read',receipt:'0'.repeat(64)}),404);
    const lookup={action:'read',receipt:first.receipt};
    const status=await json(post(lookup));
    assert.equal(status.expires,first.expires);
    assert.equal(status.message,agency.legalName);
    assert.ok(!JSON.stringify(status).includes(fields.email));
    const normal=await json(post({action:'create',category:'help',message:'Travel help',consent:true}));
    assert.equal(normal.expires,now+30*day);
    t.mock.timers.setTime(now+30*day);
    await json(post({action:'read',receipt:normal.receipt}),404);
    assert.deepEqual(await json(post(data)),first);
    for(let i=0;i<6;i++)await json(post(submission()));
    await json(post(submission()),429);
    assert.deepEqual(await json(post(data)),first);
    assert.equal(count(),7);
    t.mock.timers.setTime(now+90*day-1);
    assert.equal((await admin()).pending,7);
    assert.deepEqual(await json(post(lookup)),status);
    t.mock.timers.setTime(now+90*day);
    assert.equal((await admin()).pending,6);
    await json(post(lookup),404);
    await json(manage({action:'export',id:row.id}),400);
    assert.equal(count(),6);
    await maintain(env.DB??localDatabase(db),now+120*day);
    assert.equal(count(),0);
  });

  test(kind+' protected owner list, formula-safe CSV, answer by email, owner and traveller deletion even when disabled',async t=>{
    const mails=[];
    const {env,db,manage,admin,post,count}=fixture(t,kind,{ATLAS_MAILER:{
      send:m=>mails.push(m),sendBudgetWarning:m=>mails.push(m)}});
    const data=submission({dates:'=1+2',priorities:'\u200b＋1,"garden"\n=1+1',group:'-1',budget:'+1',email:'+test@example.invalid'});
    const {receipt}=await json(post(data));
    const id=db.prepare('SELECT id FROM atlas_feedback').get().id;
    if(kind==='worker')for(const action of ['list','answered','export','delete']){
      for(const invalid of [{cookie:''},{origin:'https://outside.invalid'},{'x-atlas-admin':''}]){
        const result=await manage({action,id},invalid);
        assert.ok([400,403,404].includes(result.status));
        assert.ok(!(await result.text()).includes(data.request.email));
      }
    }
    const list=await json(manage({action:'list',pending:true}));
    assert.equal(list.rows.length,1);
    assert.deepEqual(list.rows[0].request,data.request);
    assert.equal(list.counts[0].pending,1);
    assert.ok(!JSON.stringify(list).includes(receipt));
    assert.ok(!JSON.stringify(list).includes('retry'));
    await json(manage({action:'reply',id,reply:'not an email'}),400);
    const {csv}=await json(manage({action:'export',id}));
    assert.equal(csv.split('\r\n').length,3);
    for(const value of ['=1+2','\u200b＋1','-1','+1',data.request.email])assert.ok(csv.includes('"\''+value));
    assert.ok(csv.includes('""garden""'));
    assert.ok(!csv.includes(receipt));
    assert.deepEqual(await json(manage({action:'answered',id})),{answered:true});
    assert.equal((await admin()).pending,0);
    assert.equal((await json(manage({action:'list',pending:true}))).rows.length,0);
    assert.ok((await json(post({action:'read',receipt}))).answered);
    assert.deepEqual(await json(post(data)),{receipt,expires:list.rows[0].created+90*day});
    const next=await json(post(submission()));
    env.ATLAS_AGENCY_ENABLED='0';
    await json(manage({action:'delete',id}));
    await json(post({action:'read',receipt}),404);
    await json(post({action:'delete',receipt:next.receipt}));
    assert.equal(count(),0);
    assert.deepEqual(mails,[]);
    for(const table of ['atlas_limits','atlas_faults','atlas_daily','atlas_latency','atlas_challenges','atlas_budget_alerts']){
      assert.ok(!JSON.stringify(db.prepare('SELECT * FROM '+table).all()).includes('example.invalid'));
    }
  });
}

test('a D1 trigger write alone never produces a planning receipt, including during a nightly snapshot',async t=>{
  const {db,post,env,count}=fixture(t,'worker');
  const data=submission();
  db.exec(`CREATE TRIGGER ignore_agency BEFORE INSERT ON atlas_feedback WHEN NEW.category='agency'
    BEGIN UPDATE atlas_overview SET accounts=accounts WHERE id=1; SELECT RAISE(IGNORE); END;`);
  await json(post(data),503);
  assert.equal(count(),0);
  db.exec('DROP TRIGGER ignore_agency');
  await withSnapshot(env.DB,await schema(),Date.now(),async()=>{
    const result=await json(post(data));
    assert.deepEqual(await json(post(data)),result);
    assert.equal(count(),1);
    assert.equal(db.prepare('SELECT count(*) n FROM atlas_night_atlas_feedback WHERE _absent=1').get().n,1);
  },()=>{});
});

test('encrypted restore keeps active agency requests past day 30 and replays deletions and day 90 expiry',async t=>{
  const files=new Map();
  const ARCHIVES={
    async get(key){return files.has(key)?new Response(files.get(key)):null},
    async put(key,value){files.set(key,Uint8Array.from(value))},
    async delete(keys){keys.forEach(key=>files.delete(key))},
    async list({prefix}){return {objects:[...files.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false}},
  };
  const {post,env,db,sync,manage}=fixture(t,'worker',{ATLAS_ARCHIVE_KEY:secret(),ATLAS_IDENTITY_SECRET:secret(),ARCHIVES});
  const now=Date.now(),id=new Date(now).toISOString().slice(0,10);
  await json(sync('create'));
  const requests=[submission(),submission(),submission(),submission()];
  const receipts=[];
  for(const request of requests)receipts.push((await json(post(request))).receipt);
  const ids=db.prepare('SELECT id FROM atlas_feedback ORDER BY rowid').all().map(r=>r.id);
  const age=db.prepare('UPDATE atlas_feedback SET created=? WHERE id=?');
  age.run(now-40*day,ids[0]);age.run(now-89*day,ids[1]);
  await scheduledCopy(env,await schema(),now);
  await json(post({action:'delete',receipt:receipts[2]}));
  await json(manage({action:'delete',id:ids[3]}));
  for(const value of files.values())assert.ok(!Buffer.from(value).includes(fields.email));
  const restored=schemaDatabase();
  t.after(()=>restored.close());
  const result=await restoreNightly({env,id,query:sqliteQuery(restored),now:now+day});
  assert.equal(result.report.atlas_feedback.count,4);
  assert.equal(result.applied,2);
  assert.equal(result.counts.atlas_feedback,1);
  assert.equal(restored.prepare('SELECT id FROM atlas_feedback').get().id,ids[0]);
});
