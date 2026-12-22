import {test} from 'node:test';
import assert from 'node:assert/strict';
import {byChinese,directory,findHubs,hubForAddress,hubLabel,hubNotice,terminalFrom} from '../src/transport';
import routes from '../src/regionRoutes.json';

test('all listed stations, airports and piers can be found by display name, code and Chinese name',()=>{
  assert.ok(directory.length>=675);
  assert.equal(directory.length,byChinese.size);
  const iata=new Set<string>();
  for(const h of directory){
    for(const query of [h.en,h.zh])assert.ok(findHubs(query).some(x=>x.zh===h.zh),query);
    if(h.kind==='air'&&h.code){
      assert.match(h.code,/^[A-Z]{3}$/);
      assert.equal(iata.has(h.code),false,h.code);
      iata.add(h.code);
      assert.equal(findHubs(h.code)[0]?.zh,h.zh,h.code);
    }
    if(h.kind==='rail'&&/^[a-z]+$/.test(h.code)){
      assert.ok(findHubs(h.code).slice(0,2).some(x=>x.zh===h.zh),h.code);
    }
  }
  for(const [id,r] of Object.entries(routes)){
    if(id==='bj'||id==='xz')continue; // City-level arrival suggestions only.
    for(const entry of r.gateway.split(' / ')){
      const name=entry.split(' · ').at(-1)!;
      assert.ok(byChinese.has(name),name);
      assert.equal(findHubs(name)[0]?.zh,name,name);
    }
  }
});

test('a traveler can disambiguate airport rail stations, shared pinyin and ferry piers',()=>{
  const top=(s:string)=>findHubs(s)[0]?.zh;
  assert.equal(top('Shànghǎi Hóngqiáo Railway Station'),'上海虹桥站');
  assert.equal(top('上海虹橋機場'),'上海虹桥机场');
  assert.equal(top('Xi’an North'),'西安北站');
  assert.equal(top('大兴机场站'),'大兴机场站');
  assert.equal(top('大兴机场'),'北京大兴机场');
  assert.equal(top('Tainan HSR'),'高鐵台南站');
  assert.equal(top('Tainan TRA'),'臺南車站');
  assert.equal(top('厦门邮轮中心厦鼓码头'),'厦门东渡客运码头');
  assert.equal(top('Xiagu'),'厦门东渡客运码头');
  assert.equal(findHubs('Gulangyu','other').length,6);
  assert.ok(findHubs('Gulangyu','rail').length===0);
  const nan=findHubs('nanjing','rail').slice(0,2);
  assert.deepEqual(new Set(nan.map(h=>h.zh)),new Set(['南京站','南靖站']));
  assert.ok(nan.every(h=>hubNotice(h,false)?.text.includes('Jiangsu')));
  assert.equal(top('江苏南京站'),'南京站');
  assert.equal(top('福建南靖站'),'南靖站');
  assert.equal(findHubs('','all',['武汉站'])[0]?.zh,'武汉站');
  assert.equal(top('?!?!'),undefined);
});

test('terminal and airport move checks never silently invent a terminal',()=>{
  for(const query of ['PVGT2','PVG T2','PVG Terminal 2','ＰＶＧ Ｔ２','上海浦东机场2号航站楼']){
    const h=findHubs(query)[0]!;
    assert.equal(h.code,'PVG',query);
    const addr=hubLabel(h,terminalFrom(query));
    assert.equal(addr,'上海浦东机场 T2航站楼');
    assert.equal(hubForAddress(addr)?.code,'PVG');
  }
  assert.equal(terminalFrom('PEK-T3A'),'3A');
  assert.equal(terminalFrom('G102'),undefined);
  assert.equal(terminalFrom('T32'),undefined);
  for(const t of ['0','26','A','T3A',''])assert.equal(hubLabel(findHubs('PEK')[0]!,t),'北京首都机场');
  assert.equal(hubLabel(byChinese.get('北京南站')!,'3'),'北京南站');
  const xmn=findHubs('XMN');
  assert.deepEqual(xmn.map(h=>h.zh),['厦门高崎机场','厦门翔安国际机场']);
  assert.ok(xmn.every(h=>hubNotice(h,false)?.source?.includes('fujian')||hubNotice(h,false)?.source?.includes('fj.gov.cn')));
  assert.equal(findHubs('白塔机场')[0]?.code,'HET');
});
