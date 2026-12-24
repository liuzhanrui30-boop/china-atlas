import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext,compileFunction} from 'node:vm';
import {gzipSync} from 'node:zlib';
import {packTrips,acceptTrips} from '../src/carry.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {saveTrip} from '../src/tripsStore.ts';
import {bundle} from '../deploy/bundle.mjs';
import {moveHTML} from '../deploy/carry.mjs';
import {config} from '../src/hosting.js';

const oldWeb=config.web,web='https://new.example/china-atlas';
const key='china-atlas:',names=['trips-v2','trip-v1','region-plans-v1','regional-days-v1'];
const plan=buildTrip(defaultPreferences());
const city=id=>saveTrip({items:[],activeId:''},plan,id).items[0];
const region=id=>({plan:defaultRegionPlan(id,'2031-06-16'),done:[],updated:1});
function disk(data){
  const rows=new Map(Object.entries(data).map(([name,value])=>[key+name,JSON.stringify(value)]));
  return {
    getItem(name){assert.ok(names.includes(name.slice(key.length)));return rows.get(name)??null},
    setItem(name,value){assert.ok(names.includes(name.slice(key.length)));rows.set(name,value)},
    get:name=>JSON.parse(rows.get(key+name)??'null'),rows,
  };
}

test('standalone move bundle uses only saved trips and never replaces new-site edits or families',async t=>{
  const script=await bundle("export {packTrips,acceptTrips} from './src/carry.ts'",{format:'iife',globalName:'AtlasMove',
    define:{'process.env.EXPO_PUBLIC_ATLAS_HOST':'"staging"','process.env.NODE_ENV':'"production"'}});
  const move=compileFunction(Buffer.from(script).toString()+';return AtlasMove;')();
  const detail=city('copy'),date=detail.trip.days[0].date;
  detail.trip.days[0].custom=[{id:'a1',title:'Walk',note:'Meeting point'}];
  detail.bookings=[{id:'rail',kind:'train',date,time:'09:30',title:'Booking',address:'Station',dayKey:'old'}];
  detail.spending={entries:[{id:'e-1',date,title:'Lunch',category:'food',payer:1,members:[1],amount:1234}]};
  const source=disk({
    'trips-v2':{items:[{...city('same'),trip:{...plan,checked:['checklist']}},{...detail,token:'never-send'}],activeId:'copy'},
    'region-plans-v1':{yn:region('yn'),bj:region('bj')},'regional-days-v1':{yn:[0,2],sc:[1,2]},
    'backup-state-v1':{secret:'never-send'},'signup-device':'never-send','helper-consent-v1':'yes',
  });
  const target=disk({
    'trips-v2':{items:[{...city('same'),name:'Keep this'},city('new')],activeId:'new'},
    'region-plans-v1':{yn:{...region('yn'),name:'New route'}},'regional-days-v1':{yn:[1]},
  });
  const before=Array.from(source.rows),kept=target.get('trips-v2').items;
  const rows=await move.packTrips(source);
  assert.ok(!JSON.stringify(rows).includes('never-send'));
  assert.deepEqual(await move.acceptTrips(target,rows),{added:3,kept:3});
  assert.deepEqual(target.get('trips-v2').items.slice(0,2),kept);
  assert.equal(target.get('trips-v2').activeId,'new');
  assert.equal(target.get('region-plans-v1').yn.name,'New route');
  assert.deepEqual(target.get('regional-days-v1'),{yn:[1],sc:[1,2]});
  const after=Array.from(target.rows);
  assert.deepEqual(await acceptTrips(target,rows),{added:0,kept:6});
  assert.deepEqual(Array.from(target.rows),after);
  assert.deepEqual(Array.from(source.rows),before);
  const copied=target.get('trips-v2').items[2];
  assert.equal(copied.id,'copy');
  assert.deepEqual(copied.bookings,detail.bookings);
  assert.deepEqual(copied.spending,detail.spending);
  assert.equal(copied.trip.days[0].custom[0].note,'Meeting point');
  t.diagnostic('On-demand trip library gzip bytes '+gzipSync(script).length);
});

test('legacy trip-v1, damaged storage, disallowed message data and partial quota failures',async()=>{
  const source=disk({'trip-v1':plan,'region-plans-v1':{yn:region('yn')}});
  const destination=disk({'trip-v1':buildTrip({...defaultPreferences(),people:4})});
  const rows=await packTrips(source);
  assert.equal(rows.length,2);
  const blocked=disk({'trips-v2':{damaged:true}});
  await assert.rejects(acceptTrips(blocked,rows));
  assert.deepEqual(blocked.get('trips-v2'),{damaged:true});
  for(const bad of [[{kind:'settings',id:'main',payload:{}}],[{...rows[0],payload:{...rows[0].payload,key:'no'}}],
    [{kind:'checklist',id:'city/x',payload:{checked:[]}}],[...rows,...rows]]){
    await assert.rejects(acceptTrips(destination,bad));
    assert.equal(destination.get('trips-v2'),null);
  }
  const write=destination.setItem;
  destination.setItem=(name,value)=>{
    if(name.endsWith('region-plans-v1'))throw Error('quota');
    write(name,value);
  };
  await assert.rejects(acceptTrips(destination,rows),/quota/);
  destination.setItem=write;
  await acceptTrips(destination,await packTrips(source));
  assert.equal(destination.get('trips-v2').items.length,2);
  assert.equal(destination.get('trips-v2').items[0].trip.preferences.people,4);
  assert.ok(destination.get('region-plans-v1').yn);
  assert.equal((await acceptTrips(destination,rows)).added,0);
  assert.equal(source.get('trips-v2'),null);
});

test('both message listeners require explicit consent, exact window, exact origin and a single exchange',async()=>{
  const sender=new URL(oldWeb).origin,receiver=new URL(web).origin;
  const script=readFileSync('deploy/move-page.js','utf8');
  for(const old of [true,false]){
    const events=[],controls={},target=old?receiver:sender,origin=old?sender:receiver;
    const peer={postMessage:(message,to)=>{assert.equal(to,target);events.push(message)}};
    const data=disk(old?{'trip-v1':plan}:{});
    const root={addEventListener(type,fn){this.receive=fn},open:()=>peer,opener:old?null:peer,AtlasMove:{packTrips,acceptTrips}};
    const doc={currentScript:{src:origin+'/move/atlas-move.js'},body:{dataset:{oldWeb,web}},documentElement:{},
      head:{append(node){node.onload()}},createElement:()=>({}),querySelector:name=>(controls[name]??={})};
    runInNewContext(script,{localStorage:data,navigator:{language:'zh'},location:{origin},top:root,self:root,window:root,
      document:doc,URL,crypto});
    const rows=await packTrips(disk({'trip-v1':plan}));
    const send=(source=peer,from=target,nonce='unknown')=>root.receive({source,origin:from,
      data:{type:old?'atlas:ready':'atlas:trips',nonce,rows}});
    await send();
    assert.equal(events.length,0);
    assert.equal(data.get('trips-v2'),null);
    controls.button.onclick();
    const count=events.length,nonce=events[0]?.nonce??'from-receiver';
    assert.equal(count,old?0:1);
    for(const from of [target+'.bad','null',target+':444',target.replace('https:','http:')])await send(peer,from,nonce);
    await send({},target,nonce);
    if(!old)await send(peer,target,'wrong-nonce');
    assert.equal(events.length,count);
    assert.equal(data.get('trips-v2'),null);
    await send(peer,target,nonce);await send(peer,target,nonce);
    assert.equal(events.length,count+1);
    assert.equal(events.at(-1).type,old?'atlas:trips':'atlas:done');
    if(!old)assert.equal(data.get('trips-v2').items.length,1);
    const page=moveHTML({oldWeb,web},old);
    assert.match(page,/name="referrer" content="no-referrer"/);
    assert.match(page,/default-src 'none'/);
    assert.ok(!page.includes('unsafe-eval'));
  }
});
