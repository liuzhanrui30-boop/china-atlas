import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {gunzipSync} from 'node:zlib';
import {attractionPoints} from './attractionPoints.ts';
import {inventory} from '../tools/point-inventory.mjs';
import {check,client,distance,match,report,shift} from '../tools/wikidata-points.mjs';

const row={city:'beijing',cityName:'Beijing',source:'test point',kind:'sight',mainland:true,
  stored:[116.39,39.91],center:[116.4,39.92],names:['Test museum','测试博物馆']};
const statement=value=>({mainsnak:{datavalue:{value}}});
function entity(id='Q1',type='Q33506',[longitude,latitude]=row.stored){
  return {id,labels:{en:{value:'Test museum'}},claims:{P625:[statement({longitude,latitude,globe:'http://www.wikidata.org/entity/Q2'})],
    P31:[statement({id:type})],P131:[statement({id:'Q956'})]}};
}
function temporary(){
  const dir='dist/review/R4c/checker-tests';
  mkdirSync(dir,{recursive:true});
  return mkdtempSync(join(dir,'run-'));
}
test('inventory includes every physical record and both languages',()=>{
  const all=inventory(),keys=new Set(all.map(r=>r.source));
  assert.equal(keys.size,all.length);
  const read=path=>JSON.parse(readFileSync('src/'+path+'.json','utf8'));
  for(const r of all){
    assert.ok(r.names.length===2&&r.names.every(n=>n?.trim())&&/[\u3400-\u9fff]/.test(r.names[1]),r.source);
    assert.ok(r.stored[0]>70&&r.stored[0]<140&&r.stored[1]>15&&r.stored[1]<55,r.source);
    assert.ok(r.center.every(Number.isFinite));
  }
  const points=read('dayPoints');
  assert.equal(Object.keys(points).length,41);
  for(const [city,entry] of Object.entries(points)){
    for(const key of ['sights','airports','hotels'])for(const id of Object.keys(entry[key]))
      assert.ok(keys.has('src/dayPoints.json#'+city+'.'+key+'.'+id));
    for(const file of ['dayEvenings','dayEveningStops'])read(file)[city].forEach((_,i)=>assert.ok(keys.has('src/'+file+'.json#'+city+'.'+i)));
  }
  for(const name of Object.keys(read('dayStations')))assert.ok(keys.has('src/dayStations.json#'+name));
  for(const id of Object.keys(read('regionLocations')))assert.ok(keys.has('src/regionLocations.json#'+id));
  for(const [region,route] of Object.entries(read('regionRoutes')))route.bases.forEach((_,i)=>assert.ok(keys.has('src/regionRoutes.json#'+region+'.bases.'+i)));
  const pending=new Set();
  for(const {id,city} of read('attractions')){
    const source='src/dayPoints.json#'+city+'.sights.'+id;
    assert.deepEqual(points[city].sights[id],attractionPoints[id],source);
    assert.equal(keys.has(source),!!attractionPoints[id],source);
    if(!attractionPoints[id])pending.add(id);
  }
  assert.equal(pending.size,11);
  for(const city of ['beijing','xian','shanghai'])for(const g of read('sightGuides/'+city)){
    const listed=keys.has('src/sightGuides/'+city+'.json#'+g.id);
    if(pending.has(g.id))assert.deepEqual([listed,g.wgs84],[false,undefined],g.id);
    else assert.ok(listed,g.id);
  }
});

test('only a unique matching place qualifies, and mainland shifts need review',()=>{
  const item=entity();
  const fit=e=>match(row,[e]);
  assert.equal(fit(item).decision,'checked');
  assert.equal(fit({...item,labels:{zh:{value:row.names[1]}}}).decision,'checked');
  assert.equal(fit({...item,labels:{en:{value:'Test museum annex'}}}).decision,'unmatched');
  for(const type of ['Q5','Q43229','Q4830453','Q55488','Q1248784','Q999999999'])
    assert.equal(fit(entity('Q9',type)).decision,'unmatched');
  assert.equal(match({...row,kind:'station'},[entity('Q9','Q55488')]).decision,'checked');
  assert.equal(match({...row,kind:'station'},[entity('Q7','Q999')],{Q999:'weather station'}).decision,'unmatched');
  assert.equal(match(row,[item,entity('Q2')]).decision,'review');
  assert.match(fit(entity('Q3',undefined,[121,31])).reason,/range/);
  assert.equal(fit(entity('Q4',undefined,[116.38,39.91])).decision,'review');
  assert.equal(match(row,[]).decision,'unmatched');
  const shifted=entity('Q5',undefined,shift(row.stored));
  assert.ok(distance(shift(row.stored),row.stored)>300);
  assert.match(fit(shifted).reason,/GCJ/);
  assert.doesNotMatch(match({...row,mainland:false},[shifted]).reason,/GCJ/);
  const otherPlanet=entity();
  otherPlanet.claims.P625[0].mainsnak.datavalue.value.globe='http://www.wikidata.org/entity/Q111';
  assert.equal(fit(otherPlanet).decision,'unmatched');
  assert.deepEqual(row.stored,[116.39,39.91]);
});

test('official API only, both searches, spaced requests, Retry-After and offline replay',async()=>{
  const cache=temporary(),calls=[];
  let clock=0;
  const wait=async ms=>{clock+=ms};
  const request=async(url,opts)=>{
    const u=new URL(url);
    assert.equal(u.origin+u.pathname,'https://www.wikidata.org/w/api.php');
    assert.equal(opts.headers['User-Agent'],'TravelPointsCheck/1.0 (one-off coordinate check)');
    assert.equal(opts.redirect,'error');
    const p=Object.fromEntries(u.searchParams);
    calls.push({clock,...p});
    if(calls.length<=2)return new Response('back off',{status:429,headers:{'Retry-After':calls.length===1?'3':new Date(9000).toUTCString()}});
    if(p.action==='wbsearchentities')return Response.json({search:[{id:'Q1'}]});
    assert.equal(p.action,'wbgetentities');
    return Response.json({entities:p.ids==='Q1'?{Q1:entity()}:{Q33506:{labels:{en:{value:'museum'}}}}});
  };
  const q=client({cache,now:()=>clock,wait,request});
  const first=await check([row,row],q);
  assert.deepEqual(calls.map(c=>c.clock),[0,3000,9000,10000,11000,12000]);
  assert.deepEqual(calls.slice(2,4).map(c=>[c.language,c.search]),[['en',row.names[0]],['zh',row.names[1]]]);
  assert.equal(first[0].decision,'checked');
  assert.deepEqual(first[0].admin,['Q956']);
  assert.equal(readdirSync(cache).length,calls.length);
  for(const f of readdirSync(cache))assert.doesNotThrow(()=>JSON.parse(gunzipSync(readFileSync(join(cache,f))).toString()));
  const noNetwork=async()=>assert.fail('unexpected request');
  assert.deepEqual(await check([row,row],client({cache,request:noNetwork})),first);
  const pending=await check([{...row,names:['Another','另一个']}],client({cache,offline:true,request:noNetwork}));
  assert.equal(pending[0].decision,'pending');
  const md=report([...first,...pending]);
  for(const s of ['2 checked','1 pending','Q956','Q33506','116.39, 39.91','test point','0 corrected'])assert.ok(md.includes(s));
});

test('no parallel lookups and a hard stop at five consecutive errors, then resume',async()=>{
  const cache=temporary();
  let calls=0,clock=1;
  const args={cache,wait:async ms=>{clock+=ms},now:()=>clock};
  const q=client({...args,request:async()=>{
    calls++;
    if(calls===1)return Response.json({search:[]});
    if(calls===2)throw Error('connection reset');
    if(calls===3)return new Response('not JSON');
    return Response.json({error:{code:'maxlag'}});
  }});
  const checking=check([row],q);
  await assert.rejects(q({action:'wbsearchentities',search:'extra'}),/Parallel/);
  await assert.rejects(checking,/Five consecutive/);
  assert.equal(calls,6);
  assert.equal(readdirSync(cache).filter(s=>s.includes('failed')).length,5);
  const retry=client({...args,request:async u=>{
    assert.equal(new URL(u).searchParams.get('language'),'zh');
    return Response.json({search:[]});
  }});
  const [r]=await check([row],retry);
  assert.equal(r.decision,'unmatched');
});
