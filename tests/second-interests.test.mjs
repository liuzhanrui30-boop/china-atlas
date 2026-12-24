import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {cities,cityIds} from '../src/catalog.ts';
import {interests} from '../src/planner.ts';
import {byId,loadGuides} from '../server/knowledge.mjs';
import {hasInterest,secondInterest} from '../server/second-interests.mjs';
import {citySource} from './helper-fixture.mjs';

test('each secondary match has a verbatim sentence from that sight in the guide table',async()=>{
  const table=readFileSync(new URL('../docs/second-interests.md',import.meta.url),'utf8');
  const rows=table.split('\n').filter(s=>s.startsWith('| ')).slice(2);
  const seen=new Set();
  for(const row of rows){
    const [,city,sight,first,second,sentence,source]=row.split('|').map(c=>c.trim());
    const catalogue=source==='`src/catalog.ts` · `longjing` · `note`';
    const [,file,id,field]=catalogue?['','hangzhou','longjing','note']:source.match(/^`src\/sightGuides\/([a-z]+)\.json` · `([\w-]+)` · `(\w+)\[0\]`$/)??[];
    const p=byId.get(id);
    assert.ok(p&&!seen.has(id),source);
    if(id==='longjing')assert.match(sentence,/tea tasting/i);
    seen.add(id);
    assert.deepEqual([city,file,sight,first,second],[cities[p.city].name,p.city,p.name,p.interest,secondInterest[id]]);
    assert.ok(interests.includes(second)&&second!==first&&hasInterest(p,first)&&hasInterest(p,second));
    const text=catalogue?p.note:(await loadGuides(file))[id][field][0];
    assert.ok(text.split(/(?<=[.!?]) /).includes(sentence),source);
  }
  assert.deepEqual(seen,new Set(Object.keys(secondInterest)));
  assert.equal(secondInterest['temple-heaven'],'Nature');
  assert.equal(secondInterest.bai,'Nature');
  assert.equal(secondInterest.hefang,'History');
});

// Hash the complete serialized buildTrip result for 10–14 April 2032,
// three travellers, default preferences. Captured at 93b2a1d before R6g.
const original={
  "beijing": "5d32238f2609bb2b2b02143fbad10dda082c2ffae1a881510b9e0ab53e85fb1a",
  "xian": "beb93ae1364ff9e215e8bfa401fcac9d19d3bb80756d14363963beb383d0ee1a",
  "shanghai": "d895eec0c7fd22a648e5097fdb4d78d2af8197ad1a969939accdedc5020c5dff",
  "suzhou": "eb45d46aba6ae601c0c2408d23c68f26ef56ef9e620818fcc2767eb8600053b9",
  "hangzhou": "6f8ce67d988b09bc7862ec4365ec7c11cd650baf237f1439084ffe170f3a0122",
  "chengdu": "b121dbbc4e059275befdbbedd6625edc4887968a0ce2dedc391ac96c5a052c23",
  "chongqing": "bf52de279e7e5076c2b73af959fc951afd350d97de1772dbbd6ace897a954ca4",
  "guilin": "885f09d4bc3108533a96d1cd4b927803629649c382d7c4089618385c41d2d5cc",
  "zhangjiajie": "0d77f0219c118003a9170d2dce093bfc81ecd147640fcaaa452333d700372583",
  "lijiang": "02523c498f0d5f5336d333351f476fc3d74b5bd2571e05d0004b6339751873af",
  "guangzhou": "ff1334c76c96ec94df2f17b2a8fac5d1b8f09a8c7976d50b1035a25c8ac28aa6",
  "shenzhen": "1246fa65518598a5e80e50723810216be1ed112f81d79bfbada600b17348811d",
  "hongkong": "eb5e8996380c175c9b4621a80f68b339ff478d77114a992c52517ce20b3f1e74",
  "nanjing": "c2c9cf677f43aef087a20d7b6d3e93f8657721f0a182e5ff8d8e52e6f80e1984",
  "xiamen": "8d55bab12110da3377f007100b60dd3a6c9372021b000e9c9b721700414d23d9",
  "harbin": "89947465e5e9d1d8ccb6fc703eda2ac3c4c4d351fd5aa1eb70f4bdaeecd50d54",
  "dunhuang": "06c1dd183a0a2760a708e74f8151519f62628c8b513cd96f1504bc8c5484b6c8",
  "urumqi": "0f516a43a2ee0e4961954bb11cb25c3f13b9ba3fbd94b3448670eafcbf788b60",
  "tianjin": "7f12343d539db4c7067405f7140db851e4796ea8d12d272e1904598e29256e00",
  "qingdao": "fed7689188ed17c50e6e8a175bf60646e4af2ebd63de7b39f8eee6649d109671",
  "chengde": "3aa92942d6eab6bbbe1b8709f9f36b677a0583054b0634885205bd3c3209ffd0",
  "datong": "a04630f86cb95d4e4dd0b39617d9a723387747b8412bbda8133a6d0c0b601505",
  "pingyao": "ca0504f37ca32a6928db2222ed8e9b7102b24d87f4d56d0c0338b36b1b86ec97",
  "hohhot": "42bf752691042ad0c2758367e175536c8b0de4788f4fab9cc66e723f1af52e44",
  "luoyang": "f77aac66b7d9cc66ad8d48f91315f175d0a0c834cfe60230149b151a5ea088ed",
  "wuhan": "fed903a209c5484e735fcfdc2f791b789a7b247fd06d3f3e721d9f79df341923",
  "huangshan": "d76f416f197e5baa34c00c8c4248c0fa18b697033855f04ad96898adf9ec7f2d",
  "jingdezhen": "827c77a64d590012dc7d32438177799d5ff0026cd8762b58e9257ac557f0f030",
  "changsha": "a3f616dc49ea0a0f7a17cf16617620977e03c601b391c0fd3dbb95a00b4a4e1a",
  "guiyang": "ce347019e74e7e95f571039585ad33996666f562722a8b7e5148bcc2670fa871",
  "kunming": "3418faf8a04367f1785bcd0d106306d05c143eec5c26a3368d4a5226c51be135",
  "dali": "b93013ca88cd5fbe6082925f43827c07106f731d9db10843fea78b22175a49e3",
  "sanya": "f94a55a44c39b1834755d298bed2bee8141afc6bb3a79ea49d34933191dc0890",
  "shenyang": "b39e1a75c08203405be426df9cd41c78965a715347b4e993cbe598f92788e880",
  "yanji": "6a178e15cf656104a52911151a4b9cdb297431be467801e345e2de13e9ba0f06",
  "yinchuan": "6f0844a09a49cc3314462985ae3dfbd5b41cd25e5b431a980c59afb58dcf524a",
  "xining": "5cdfde85f22bf1c7e254bb3827490c2d6c7a0530144853771e22d89e8edee6d2",
  "lhasa": "80017c42047306e01c497fb4acafca7c237a50b19445313d680cd9cf54e0c2d0",
  "kashgar": "93837a83d38ceef3890ab297d61affcd4449d255454a9ef9fdc0b33a8a941180",
  "macao": "341afdcea0a2a7d491ce5646fe52f025582cd496f82d6914a607132b52b620e7",
  "taipei": "4df8e895ce87167a0256af5c969d43c3989a523636b70a1059fb3d5051659230"
};
test('all 41 first trips are byte-for-byte unchanged with no stated preference',()=>{
  assert.equal(cityIds.length,41);
  assert.deepEqual(Object.keys(original),cityIds);
  for(const id of cityIds){
    const json=JSON.stringify(citySource(id).item.trip);
    assert.equal(createHash('sha256').update(json).digest('hex'),original[id],id);
  }
});
