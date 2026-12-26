import {test} from 'node:test';
import assert from 'node:assert/strict';
import {places} from '../src/catalog';
import {searchAtlas} from '../src/discovery';
import {admissionText,shortAdmission,sightPriceLine} from '../src/notices';
import {toChinese} from '../src/language';
import {outingArt} from '../src/outingArt';

test('generic Wall searches have the three sections in order, with specific results preserved',()=>{
  for(const query of ['great wall','Great Wall of China','travel to great wall','长城','万里长城','中国长城'])
    assert.deepEqual(searchAtlas(query,[...places].reverse()).places.map(p=>p.id),['great-wall','badaling','cd-jinshanling']);
  for(const query of ['Badaling Great Wall','八达岭长城'])assert.equal(searchAtlas(query,places).places[0]!.id,'badaling');
});
const sight=(id:string)=>places.find(p=>p.id===id)!;
const prices=(id:string)=>sight(id).ticketCny!.match(/¥\d+(?:\.\d+)?/g)!;
const figures=(s:string):string[]=>s.match(/\d+(?:\.\d+)?/g)??[];
const seasons=['2030-05-06','2030-07-15','2030-10-15','2030-12-20'];

test('all 283 sight headers use brief bilingual prices and keep the tariff in booking details',()=>{
  assert.equal(places.length,283);
  for(const p of places)for(const date of [undefined,...seasons]){
    const english=shortAdmission(p,date,false);
    const tariff=p.ticketCny??p.price;
    const money=tariff.match(/(?:¥|HK\$|NT\$|MOP )[\d.]+(?:–[\d.]+)?/g)??[];
    for(const zh of [false,true]){
      const info=p.id+' '+date+' '+(zh?'zh':'en');
      const full=admissionText(p,date,zh);
      assert.equal(full,tariff,info);
      const translated=zh?toChinese(full):full;
      const label=shortAdmission(p,date,zh);
      assert.ok(label.length&&label.length<=32,info+' '+label);
      if(zh&&/[a-z]/i.test(english))assert.notEqual(label,english,info);
      if(zh)assert.doesNotMatch(label,/[a-z]/i,info);
      assert.match(label,zh?/¥|港元|澳门元|新台币|免费|低价|费用|票价|计价/:/¥|HK\$|NT\$|MOP |free|cost|fee|price|fare/i,info+' '+label);
      assert.equal(/\d/.test(label),/\d/.test(translated),info);
      if(!money.length)assert.equal(label,zh?toChinese(p.price):p.price,info);
      for(const amount of figures(label)){
        assert.ok(figures(translated).includes(amount),info+' '+amount+' missing from '+translated);
        assert.ok(money.some(fare=>figures(fare).includes(amount)),info+' '+amount+' is not a fare');
      }
      for(const [currency,cn] of [['¥','¥'],['HK$','港元'],['MOP ','澳门元'],['NT$','新台币']] as const)
        if(tariff.includes(currency))assert.ok(label.includes(zh?cn:currency),info+' '+label);
      if(zh)assert.deepEqual(figures(label),figures(english),info);
      if(date)assert.ok(sightPriceLine(p,date,zh).endsWith(' · '+label),info);
    }
  }
  for(const [id,price] of [['chimelong-safari','¥300 or ¥350'],['tiananmen-square','Free · book ahead'],['universal-beijing','From ¥350']])
    assert.equal(shortAdmission(places.find(p=>p.id===id)!,undefined,false),price);
});

test('the selected date picks standard admission at both ends of each season, including the bus for that season',()=>{
  for(const zh of [false,true]){
    for(const id of ['palace','beihai','temple-heaven','summer-palace','badaling','jiuzhaigou','huanglong']){
      const p=sight(id),fees=prices(id),first=id==='huanglong'?'06-01':'04-01';
      const last=id==='huanglong'?'12-15':id==='jiuzhaigou'?'11-15':'10-31';
      for(const day of ['01-01','03-31','04-01','05-06','05-31','06-01','10-31','11-01','11-15','11-16','12-15','12-16','12-31']){
        const peak=first<=day&&day<=last;
        const index=peak?0:id==='jiuzhaigou'?2:1;
        const bus=id==='jiuzhaigou'?(zh?' + 观光车 '+fees[index+1]:' + '+fees[index+1]+' bus'):'';
        assert.equal(shortAdmission(p,'2030-'+day,zh),fees[index]+bus,id+' '+day);
      }
    }
    for(const id of ['humble-garden','lion-grove','lingering','yuyuan','dt-yungang']){
      const [high,low]=prices(id);
      for(const date of seasons)assert.equal(shortAdmission(sight(id),date,zh),low+'–'+high!.slice(1),id);
    }
  }
});

test('adult admission excludes ages, heights, reduced fares, Express tickets and optional packages',()=>{
  for(const zh of [false,true]){
    const amounts=(id:string)=>figures(shortAdmission(sight(id),seasons[0],zh));
    for(const [id,indexes] of [
      ['shanghai-disneyland',[0]],['universal-beijing',[0]],['chimelong-safari',[0,3]],
      ['chimelong-ocean-kingdom',[0,3]],['chimelong-paradise',[0]],['wuzhen',[0,2]],
      ['ming-tombs',[5,6]],['zhangye-danxia',[0,1]],['zhouzhuang',[0,1]],['old-summer-palace',[0]],
    ] as const)assert.deepEqual(amounts(id),indexes.map(i=>prices(id)[i]!.slice(1)),id);
    const [drum,bell]=prices('drum-tower');
    assert.equal(shortAdmission(sight('drum-tower'),undefined,zh),zh?'鼓楼 '+drum+' · 钟楼 '+bell:'Drum '+drum+' · Bell '+bell);
    const [out,back]=prices('yangtze-cableway');
    assert.equal(shortAdmission(sight('yangtze-cableway'),undefined,zh),zh?'单程 '+out+' · 往返 '+back:out+' one way · '+back+' return');
    for(const [id,extra,cn] of [
      ['victoria-harbour','ferry','渡轮'],['saint-sophia','gallery','展馆'],['tj-river','wheel','摩天轮'],
      ['qd-badaguan','Huashi House','花石楼'],['hh-grassland','rides','骑马'],['cs-yuelu','academy','书院'],
      ['mo-fortress','museum','博物馆'],['zhujiajiao','sight pass','景点联票'],
    ] as const){
      const label=shortAdmission(sight(id),seasons[0],zh);
      assert.match(label,zh?/免费/:/\bfree\b/i,id);
      assert.ok(label.includes(zh?cn:extra),id);
    }
  }
});

test('short prices name the charge or the free admission without losing dated exceptions',()=>{
  const parkRange=prices('jiuzhaigou')[2]+'–'+prices('jiuzhaigou')[0]!.slice(1);
  for(const [id,en,zh] of [
    ['shanghai-disneyland',prices('shanghai-disneyland')[0]+'+ · Price depends on date',prices('shanghai-disneyland')[0]+' 起 · 票价按日期而定'],
    ['xingping','Check admission price','请核对入场费用'],
    ['great-wall',prices('great-wall')[0]+' + shuttle',prices('great-wall')[0]+' + 接驳车'],
    ['jiuzhaigou',parkRange+' + bus',parkRange+' + 观光车'],
    ['ocean-park','Check prices with the park','请向园方查询票价'],
    ['shaanxi-museum','Free general admission','普通参观免费'],
    ['small-pagoda','Free Xi’an Museum and grounds','西安博物院及园区免费'],
    ['sh-museum','Check exhibition prices','核对展览票价'],
  ] as const){
    const place=places.find(p=>p.id===id)!;
    assert.equal(shortAdmission(place,undefined,false),en);
    assert.equal(toChinese(shortAdmission(place,undefined,true)),zh);
  }
  const museum=places.find(p=>p.id==='sh-museum')!;
  assert.equal(shortAdmission(museum,'2027-05-06',false),'Paid entry unless exempt');
  assert.equal(shortAdmission(museum,'2027-05-06',true),'需购票，符合条件者免票');
});

test('all nineteen illustrations use different valid outlines for the native and web covers',()=>{
  const shapes=places.filter(p=>p.outing).map(p=>outingArt(p.id));
  assert.equal(new Set(shapes.map(art=>JSON.stringify(art))).size,19);
  for(const art of shapes)for(const shape of art){
    assert.match(shape.fill,/^#[0-9a-f]{6}$/i);
    assert.ok(shape.points.length>=6&&shape.points.length%2===0&&shape.points.every(Number.isFinite));
  }
  assert.throws(()=>outingArt('unknown'),/Missing illustration/);
});
