import {test} from 'node:test';
import assert from 'node:assert/strict';
import {service} from './service-fixture.mjs';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import {tripCode} from '../src/transfer.ts';
import {canonicalTeamCode} from '../src/teamRoute.ts';
import {places} from '../src/catalog.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {regionFragment} from '../src/regionStore.ts';

const marker='PRIVATE留言-71';
const route=buildTrip({...defaultPreferences(5,['beijing']),start:'2031-04-06'});
route.days[1].stops=['798'];
for(const [index,d] of route.days.entries())if(index!==1)d.stops=d.stops.filter(id=>id!=='798');
route.days[1].agent={hour:8,startTime:'11:15',original:['798'],note:marker};
route.days[1].custom=[{title:marker,note:marker}];
route.preferences.private=marker;
route.stays={beijing:marker};
const timed=tripCode(route,true),classic=tripCode(route);
const region=regionFragment({...defaultRegionPlan('yn','2031-04-06'),name:marker});
const encode=value=>'#trip='+encodeURIComponent(JSON.stringify(value));
const unpack=value=>JSON.parse(decodeURIComponent(value.slice(6)));
const mutations=[
  ['preferences',v=>v.preferences=marker],
  ...['start','days','arrival','departure','budget','pace','people','extra'].map(k=>['preferences.'+k,v=>v.preferences[k]=marker]),
  ...['interests','cities','excluded','allocation'].map(k=>['preferences.'+k,v=>v.preferences[k]=[marker]]),
  ['sight',v=>v.stops[1]=[marker]],['required sight',v=>v.mustSee=[marker]],
  ['hidden in both sight lists',v=>{v.stops[1]=[marker];v.mustSee=[marker]}],
  ['custom sight',v=>v.stops[1]=[{id:'798',title:marker}]],
  ['extra',v=>v.note=marker],['unknown key',v=>v[marker]=1],['time',v=>v.times[1]=marker],
  ['time suffix',v=>v.times[1]='11:15 '+marker],['extra time',v=>v.times.push(marker)]
];
for(const kind of ['local','worker'])test(kind+' shared city and regional routes transmit only canonical choices and never free text',async t=>{
  const {db,sync}=service(t,kind);
  const ok=async(action,fields)=>{
    const response=await sync(action,fields);
    assert.equal(response.status,200,action);
    return response.json();
  };
  const owner=await ok('create'),member=await ok('create');
  const invitation=await ok('invite',{token:owner.token});
  let current=await ok('join',{token:member.token,...invitation});
  assert.equal(current.room,owner.room);
  const push=(token,code)=>sync('push',{token,code,revision:current.revision,room:current.room,note:marker,extra:{message:marker}});
  const check=async()=>{
    const row=db.prepare('SELECT code,revision FROM atlas_travelers WHERE home=?').get(owner.room);
    assert.equal(row.code,current.code);assert.equal(row.revision,current.revision);
    for(const token of [owner.token,member.token]){
      const view=await ok('read',{token});
      assert.equal(view.code,current.code);
      assert.equal(view.revision,current.revision);
      assert.ok(!decodeURIComponent(JSON.stringify(view)).includes(marker));
    }
  };
  assert.equal(unpack(timed).times[1],'11:15');
  for(const [index,code] of [classic,timed,region].entries()){
    assert.ok(!decodeURIComponent(code).includes(marker));
    assert.equal(canonicalTeamCode(code,places),code);
    const response=await push(index===1?member.token:owner.token,code);
    assert.equal(response.status,200);current=await response.json();
    assert.equal(current.code,code);await check();
  }
  const invalid=[];
  for(const code of [classic,timed])for(const [field,change] of mutations){
    const raw=unpack(code);
    if(!raw.times&&field.includes('time'))continue;
    change(raw);invalid.push(['v'+raw.v+' '+field,encode(raw)]);
  }
  const fields=region.slice(9).split('.');
  for(let i=0;i<fields.length;i++){
    const changed=[...fields];changed[i]=marker;
    invalid.push(['regional field '+i,'#journey='+changed.join('.')]);
  }
  invalid.push(['regional extra',region+'.'+marker],['link prefix','https://example.invalid/'+marker+timed],['text',marker]);
  for(const [field,code] of invalid){
    for(const token of [owner.token,member.token]){
      const response=await push(token,code);
      assert.equal(response.status,400,kind+' accepted free text in '+field);
      assert.ok(!decodeURIComponent(await response.text()).includes(marker),field);
    }
    await check();
  }
  await ok('leave',{token:member.token});
  assert.equal((await ok('read',{token:member.token})).room,member.room);
  assert.equal((await sync('join',{token:member.token,...invitation})).status,400);
  const next=await ok('invite',{token:owner.token});
  assert.equal((await ok('read',{token:member.token})).room,member.room);
  await ok('join',{token:member.token,...next});
  await ok('revoke',{token:owner.token});
  assert.equal((await ok('read',{token:member.token})).room,member.room);
  assert.equal((await sync('join',{token:member.token,...next})).status,400);
  assert.equal((await push(member.token,classic)).status,409);
});
