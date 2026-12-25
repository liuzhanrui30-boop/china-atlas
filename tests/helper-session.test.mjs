import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {compileFunction,runInNewContext} from 'node:vm';
import ts from 'typescript';
import {discoverProviders} from '../src/providerAccess.ts';
import config from '../src/publicConfig.json' with {type:'json'};
import {signedHelper} from './helper-browser-fixture.mjs';

test('late Home discovery stays signed out until the next document restores the Helper session',async t=>{
  const syncURL=config.cloud+'/api/sync',plan=config.cloud+'/api/plan',status=plan+'/status';
  const tab='china-atlas.signin.tab.v1',storage=new Map(),routes=new Map(),replies=[];
  const sessionStorage={setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const page={
    evaluate:(fn,arg)=>runInNewContext('('+fn+')(arg)',{sessionStorage,arg}),
    route:(url,handler)=>routes.set(url,handler),
    unroute:url=>routes.delete(url),
  };
  const request=(url,headers,body)=>routes.get(url)({
    request:()=>({url:()=>url,method:()=>body?'POST':'GET',headers:()=>headers,postDataJSON:()=>body}),
    fulfill:({json})=>json,fallback:()=>null,
  });
  t.mock.method(globalThis,'fetch',async(url,init)=>{
    const headers=Object.fromEntries(new Headers(init.headers));
    const json=await request(url,headers,init.body&&JSON.parse(init.body));
    replies.push({url,headers,json});
    return Response.json(json);
  });
  // Fresh account state per document, shared tab storage, as in the two browser suites.
  const {outputText}=ts.transpileModule(readFileSync('src/account.ts','utf8'),{
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});
  const load=compileFunction(outputText,['exports','require']);
  const account=()=>{
    const client={},deps={'./endpoints':{syncURL},'./keyStore':{readKey:async()=>storage.get(tab)}};
    load(client,id=>deps[id]);
    return client;
  };
  const home=account();
  await home.restoreAccount();
  const release=await signedHelper(page);
  const {key}=JSON.parse(storage.get(tab));
  const accept='application/vnd.atlas.status+json';
  assert.equal(await request(syncURL,{}, {action:'read',token:'wrong'}),null);
  await discoverProviders(plan,()=>home.plannerAccess(plan));
  assert.equal(replies[0].url,status);
  assert.deepEqual(replies[0].headers,{accept});
  assert.equal(replies[0].json.signedIn,false);
  assert.equal(replies[0].json.member,false);
  const assistant=account();
  await assistant.restoreAccount();
  assert.equal(replies[1].url,syncURL);
  assert.equal(assistant.plannerAccess(plan),key);
  await assert.rejects(request(status,{accept}),assert.AssertionError);
  await discoverProviders(plan,()=>assistant.plannerAccess(plan));
  assert.equal(replies[2].url,status);
  assert.deepEqual(replies[2].headers,{accept,authorization:'Bearer '+key});
  assert.equal(replies[2].json.signedIn,true);
  assert.equal(replies[2].json.member,true);
  await assert.rejects(request(status,{accept}),assert.AssertionError);
  await assert.rejects(request(status,{accept,authorization:'Bearer wrong'}),assert.AssertionError);
  await release();
  assert.equal(storage.has(tab),false);
  assert.equal(routes.size,0);
});
