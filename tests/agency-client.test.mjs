import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {readAgency,submitAgency,deleteAgency} from '../src/agencyClient.ts';
import {agency,fields,settings} from './agency-fixture.mjs';
import {service} from './service-fixture.mjs';

const endpoint='https://atlas.example/api/support';
const signal=()=>new AbortController().signal;
function privateRequest(init){
  assert.equal(init.redirect,'error');
  assert.equal(init.credentials,'omit');
  assert.equal(init.referrerPolicy,'no-referrer');
  assert.equal(init.cache,'no-store');
  assert.equal(new Headers(init.headers).has('authorization'),false);
}

test('settings and privacy never render a partial or unavailable recipient',async()=>{
  for(const value of [null,{}, {agency:{legalName:agency.legalName}},{agency:{...agency,legalName:' '}},{agency}]){
    const visible=value?.agency===agency;
    const reply=async(url,init)=>{
      assert.equal(url,endpoint+'/agency');
      assert.equal(init.body,undefined);
      privateRequest(init);
      return Response.json(value);
    };
    assert.deepEqual(await readAgency(endpoint,signal(),reply),visible?agency:undefined);
    for(const lang of ['en','zh-CN']){
      const label={},section={querySelector:()=>label};
      let shown;
      const policy={content:{cloneNode:()=>section},replaceWith:node=>{shown=node}};
      const document={body:{dataset:{api:endpoint}},documentElement:{lang},getElementById:()=>policy};
      runInNewContext(readFileSync('deploy/help.js','utf8'),{document,fetch:reply,AbortController,setTimeout,clearTimeout});
      await new Promise(setImmediate);
      assert.equal(shown,visible?section:undefined);
      if(visible){
        assert.ok(label.textContent.includes(agency.legalName)&&label.textContent.includes(agency.licence));
        assert.ok(label.textContent.includes(lang==='en'?'Licence number':'许可证号'));
      }
    }
  }
  assert.equal(await readAgency(endpoint,signal(),async()=>Response.json({agency},{status:503})),undefined);
});

test('a malformed acknowledgement, failure, throttle and lost reply leave only one retry ID and no personal content',async t=>{
  const {send,db}=service(t,'worker',settings);
  const entries=new Map();
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v),removeItem:k=>entries.delete(k)}});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage});
  const form={agency,...fields},bodies=[];
  const requests=respond=>async(url,init)=>{
    assert.equal(url,endpoint);
    privateRequest(init);
    assert.equal(init.method,'POST');
    const body=JSON.parse(init.body);
    if(body.action==='create'){
      assert.deepEqual(body.request,form);
      assert.deepEqual(Object.keys(body).sort(),['action','category','consent','request','requestId']);
      bodies.push(init.body);
    }
    return respond(body);
  };
  const submit=respond=>submitAgency(endpoint,form,signal(),requests(respond));
  let original;
  for(const respond of [()=>{throw TypeError('offline')},()=>Response.json({},{status:503}),
    ()=>Response.json({},{status:429}),()=>Response.json({receipt:'local',expires:42}),
    ()=>Response.json({receipt:'a'.repeat(64)}),()=>new Response('not JSON'),
    async body=>{original=await (await send('/api/support',body)).json();throw TypeError('reply lost')}]){
    await assert.rejects(submit(respond));
    assert.deepEqual([...entries.keys()],['china-atlas:pending-agency-v1']);
    const raw=[...entries.values()][0];
    assert.deepEqual(Object.keys(JSON.parse(raw)).sort(),['id','key']);
    for(const text of Object.values(fields))assert.ok(!raw.includes(text));
    assert.ok(!raw.includes('receipt'));
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_feedback').get().n,1);
  const receipt=await submit(body=>send('/api/support',body));
  assert.equal(new Set(bodies).size,1);
  assert.equal(receipt,original.receipt);
  assert.equal(entries.size,0);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_feedback').get().n,1);
  await assert.rejects(deleteAgency(endpoint,receipt,signal(),requests(()=>Response.json({}))));
  await deleteAgency(endpoint,receipt,signal(),requests(data=>send('/api/support',data)));
  assert.equal(db.prepare('SELECT COUNT(*) n FROM atlas_feedback').get().n,0);
});
