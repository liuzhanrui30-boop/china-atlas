import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {inventory} from '../tools/point-inventory.mjs';
import {attractionPoints} from './attractionPoints.ts';
import {localStops} from '../src/dayLocal.ts';
import {terminal} from '../src/dayTravel.ts';
import {distance,report,shift} from '../tools/wikidata-points.mjs';

const review=readFileSync('docs/point-review.md','utf8');
const content=readFileSync('docs/content-to-check.md','utf8');
const table=(heading)=>review.split('## '+heading+'\n')[1].trim().split('\n\n')
  .find(s=>s.startsWith('| ')).split('\n').slice(2).map(line=>line.slice(2,-2).split(' | '));
const corrections=table('Corrected points');
const open=table('Open points');
const original=table('All points');
const records=inventory();
const points=new Map(records.map(p=>[p.source,p.stored]));
const coords=s=>s.split(', ').map(Number);

test('the 45 approved single places use the unshifted Wikidata reference and an independent check within 300 m',()=>{
  const approved=new Set([
    'ice-snow-world','mogao','tj-museum','cd-putuo','cd-puning','dt-hanging','dt-museum','py-shuanglin',
    'hh-museum','ly-longmen','gy-museum','sys-industry','yj-museum','yc-zhenbeibu','yc-museum','xn-kumbum',
    'xn-museum','kg-id-kah','urumqi.0','yanji.1',
    '北京朝阳站','西安北站','重庆西站','重庆北站','重庆东站','桂林西站','张家界西站','深圳北站','福田站',
    '厦门北站','哈尔滨西站','敦煌站','乌鲁木齐站','天津站','承德南站','大同南站','呼和浩特东站','武汉站',
    '黄山北站','景德镇北站','贵阳北站','大理站','银川站','西宁站','珠海站',
  ]);
  const sources=new Set(),possibleShift=[];
  for(const [record,,old,value,metres,wikidata,confirmation,residual] of corrections){
    const source=record.slice(1,-1);
    const key=source.split(/#|\.sights\./).at(-1);
    assert.ok(approved.delete(key),source);
    const a=coords(old),b=coords(value);
    assert.ok(distance(a,b)>300);
    assert.equal(Math.round(distance(a,b)),Number(metres));
    assert.match(wikidata,/^\[(Q\d+)\]\(https:\/\/www\.wikidata\.org\/wiki\/\1\) /);
    assert.ok(/^\d+$/.test(confirmation)&&Number(confirmation)<=300);
    assert.equal(records.find(p=>p.source===source).mainland,true,source);
    const remaining=Math.min(distance(shift(a),b),distance(a,shift(b)));
    assert.equal(Math.round(remaining),Number(residual));
    if(remaining<100)possibleShift.push(key);
    assert.deepEqual(points.get(source),b,source);
    sources.add(source);
  }
  assert.equal(approved.size,0);
  assert.equal(sources.size,45);
  assert.deepEqual(possibleShift,['武汉站']);
  // The automatic scan is the pre-review inventory. Check every field,
  // including base areas, regional records, weather and duplicate names.
  assert.equal(original.length,1299);
  // The unchanged scan predates eight new points and four guide copies.
  assert.equal(points.size,original.length+12);
  for(const [,,source,stored,,reference] of original){
    assert.deepEqual(points.get(source),coords(sources.has(source)?reference:stored),source);
  }
});

test('all new inventory keys are the eight approved Wikidata points or matching walk copies',()=>{
  const added=new Set(points.keys());
  for(const row of original)assert.ok(added.delete(row[2]));
  const approved=table('L3 mapped places');
  assert.equal(approved.length,8);
  const ids=new Set(Object.keys(attractionPoints));
  const checks={
    'shanghai-disneyland':['Q865312',260],
    'universal-beijing':['Q18233530',189],
    'tiananmen-square':['Q164055',205],
    'ming-tombs':['Q41135',273],
    'hong-kong-disneyland':['Q605959',243],
    'chimelong-paradise':['Q2963655',268],
    'chimelong-safari':['Q10566319',32],
    'chimelong-ocean-kingdom':['Q16258099',44],
  };
  for(const [record,name,value,link,metres,offset] of approved){
    const source=record.slice(1,-1);
    const [city,id]=source.split('#')[1].split('.sights.');
    assert.ok(ids.delete(id));
    const [q,m]=checks[id];
    assert.equal(link,'['+q+'](https://www.wikidata.org/wiki/'+q+')');
    assert.equal(Number(metres),m);
    assert.ok(m<=300);
    assert.deepEqual(coords(value),attractionPoints[id]);
    const sources=[source];
    if(city==='beijing'||city==='shanghai')sources.push('src/sightGuides/'+city+'.json#'+id);
    for(const key of sources){
      assert.ok(added.delete(key),key);
      const row=records.find(r=>r.source===key);
      assert.equal(row.seed,q);
      assert.deepEqual(row.stored,attractionPoints[id]);
      assert.equal(row.mainland,city!=='hongkong');
      assert.equal(offset,row.mainland?String(Math.round(distance(row.stored,shift(row.stored)))):'–');
      assert.equal(row.names.join(' · '),name);
      if(id==='ming-tombs')assert.deepEqual(row.names,['Sacred Way · Ming Tombs','明十三陵神路']);
      if(id==='chimelong-ocean-kingdom')assert.equal(row.cityName,'Zhuhai');
    }
  }
  assert.equal(ids.size,0);
  assert.deepEqual([...added],[]);
  assert.ok(!review.includes('Q1493369'));
});

test('terminal lookups and evening walks use the corrected point in either language',()=>{
  for(const [record,,,value] of corrections){
    const [file,key]=record.slice(1,-1).split('#');
    if(file==='src/dayStations.json'){
      for(const name of [key,'Station · '+key])assert.deepEqual(terminal(undefined,name,false).point,coords(value),name);
    }
    if(file==='src/dayEvenings.json'){
      const [city,i]=key.split('.');
      for(const lang of ['en','zh']){
        const walk=localStops(city,lang).find(s=>s.id==='walk-'+city+'-'+i);
        assert.deepEqual(walk.point,coords(value),key);
      }
    }
  }
});

test('open records and the 835 unchecked keys remain explicit, including rejected station and entrance candidates',()=>{
  const pending=new Set(open.map(([record,,decision])=>{
    assert.equal(decision,'open');
    return record.slice(1,-1);
  }));
  assert.equal(pending.size,75);
  for(const id of ['km-museum','shenzhen-bay','yangguan','yc-rock','reed-flute','dt-yungang',
    'baofeng','sun-yat-sen','tianchi','xiamen-botanic','km-stone-forest']){
    assert.ok([...pending].some(key=>key.endsWith('.sights.'+id)),id);
  }
  for(const station of ['喀什站','平遥古城站','昆明站'])assert.ok(pending.has('src/dayStations.json#'+station));
  assert.ok(pending.has('src/dayEveningStops.json#shenyang.0'));
  const unchecked=original.filter(r=>r[7]==='unmatched').map(r=>r[2]);
  const listed=content.split('## Unchecked coordinates')[1].split('### ').slice(1).flatMap(section=>{
    const [file,...keys]=[...section.matchAll(/`([^`]+)`/g)].map(m=>m[1]);
    return keys.map(key=>file+'#'+key);
  });
  assert.equal(unchecked.length,835);
  assert.deepEqual(listed.sort(),unchecked.sort());
});

test('refreshing the automated report preserves the manual decisions exactly once',()=>{
  const block=review.match(/<!-- point decisions -->[\s\S]*?<!-- end point decisions -->/)[0];
  const first=report([],review);
  assert.ok(first.includes(block));
  assert.equal(first.split(block).length,2);
  assert.equal(report([],first),first);
  assert.ok(!first.includes('1299 records'));
});
