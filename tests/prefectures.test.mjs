import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cityIds,places} from '../src/catalog.ts';
import {matchCities} from '../src/cityGroups.ts';
import {corrections,searchAtlas} from '../src/discovery.ts';
import {regionCaption} from '../src/regions.ts';
import {matchesRegion} from '../src/regionPlan.ts';
import {cityLookup} from '../src/prefectures.ts';
import {clearFilter,matchesRoute} from '../src/routeFilter.ts';
import {findRoute,previewRoute} from '../src/routeGuide.ts';

test('prefecture names open their province choices and cannot become another city by spelling',()=>{
  const jiangnan=previewRoute(findRoute('jiangnan-gardens'),places,{start:'2027-04-10'});
  for(const [query,regions] of [
    ['fuzhou',['fj','jx']],['travel to Fúzhōu',['fj','jx']],['福州市',['fj']],['抚州',['jx']],
    ['huzhou',['zj']],['湖州',['zj']],['taizhou',['js','zj']],['台州',['zj']],['泰州',['js']],
    ['wenzhou',['zj']],['温州',['zj']],['wuzhou',['gx']],['梧州',['gx']],['jining',['sd']],['济宁',['sd']],
    ['宿州',['ah']],['yichun',['hl','jx']],['伊春',['hl']],['宜春',['jx']],['yulin',['gx','sn']],
    ['Jilin',['jl']],['吉林市',['jl']],['石家庄',['he']],['Jinan',['sd']],['Shigatse',['xz']],['Lüliang',['sx']],['Zhangye',['gs']],
  ]){
    const result=searchAtlas(query,places);
    assert.equal(result.city,undefined,query);
    assert.equal(result.guess,undefined,query);
    assert.deepEqual(result.places,[],query);
    assert.deepEqual(result.provinces.map(r=>r.id).sort(),regions,query);
    assert.deepEqual(matchCities(query,cityIds),[],query);
    assert.deepEqual(corrections(query,places),[],query);
    for(const id of regions)assert.ok(matchesRegion(id,query),id+' '+query);
    for(const region of result.provinces){
      const caption=regionCaption(region,false);
      assert.equal(cityLookup(caption).provinces,undefined,caption);
      assert.ok(matchCities(caption,cityIds).length,caption);
    }
    assert.equal(matchesRoute(jiangnan,{...clearFilter,query},[]),false,query);
  }
  assert.ok(!matchesRegion('js','fuzhou'));
  assert.ok(matchesRegion('ah','Huizhou'));
  assert.ok(cityLookup('huizhou').provinces.some(p=>p.id==='gd'));
});

test('show the guessed city only on a spelling correction, including covered homonyms',()=>{
  for(const query of ['suhzou','suzho','travel to suzho']){
    assert.equal(searchAtlas(query,places).guess?.id,'suzhou');
  }
  for(const query of ['suzhou','苏州','苏州市','Sūzhōu']){
    const result=searchAtlas(query,places);
    assert.equal(result.city.id,'suzhou');
    assert.equal(result.guess,undefined);
    assert.equal(result.provinces,undefined);
  }
  assert.equal(searchAtlas('bejing',[{...places[0],name:'Bejing'}]).guess,undefined);
  for(const query of ['Dalian','大连','Ningbo','Zhengzhou'])assert.equal(cityLookup(query).provinces,undefined);
});
