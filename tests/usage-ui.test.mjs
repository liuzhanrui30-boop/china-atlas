import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import ts from 'typescript';
import {limitResponse} from '../src/planLimits.ts';

const source=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
function client(syncURL,account){
  const exports={};
  const {outputText}=ts.transpileModule(source('src/translationRequest.ts'),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
  });
  const deps={'./account':account,'./endpoints':{syncURL},'./planLimits':{limitResponse}};
  compileFunction(outputText,['exports','require'])(exports,id=>deps[id]);
  return exports;
}

test('only the matched Atlas translation routes receive account credentials or the installation hint',async()=>{
  for(const origin of ['','https://atlas.example']){
    const base=origin+'/api/',device=crypto.randomUUID();
    let token='',reads=0;
    const {translationHeaders}=client(base+'sync',{myKey:()=>token,installationId:async()=>{reads++;return device}});
    const plain={'Content-Type':'application/json','Accept-Language':'zh'};
    for(const name of ['language','sign']){
      token='';
      assert.deepEqual(await translationHeaders(base+name,true),{...plain,'X-Atlas-Device':device});
      token=crypto.randomUUID();
      assert.deepEqual(await translationHeaders(base+name,true),{...plain,Authorization:'Bearer '+token});
      for(const url of ['https://other.example/api/'+name,base+name+'?redirect=1',base+'support'])
        assert.deepEqual(await translationHeaders(url,true),plain);
    }
    assert.equal(reads,2);
  }
});

test('translation limits use local English or Chinese copy and ignore server text and free-question codes',async()=>{
  const {translationLimit}=client('/api/sync',{});
  for(const zh of [false,true]){
    const read=code=>translationLimit(Response.json({code,error:'Untrusted content'}),zh);
    const reasons=await Promise.all(['text_limit','photo_limit','service_limit','monthly_limit'].map(read));
    assert.equal(new Set(reasons).size,4);
    for(const message of reasons)assert.match(message,zh?/翻译|服务/:/translation|service|monthly/);
    const retry=code=>translationLimit(Response.json({code,error:'Untrusted content'},{status:409}),zh);
    assert.equal(await retry('reply_lost'),zh?'翻译结果没有送达，请重试。':'The translation didn’t reach you. Try again.');
    assert.equal(await retry('in_progress'),zh?'翻译仍在进行中，请过一分钟再试。':'Your translation is still in progress. Try again in a minute.');
    const language=zh?'zh':'en';
    assert.equal(limitResponse('in_progress',language,'question').error,zh?'这个问题还在回答中，请过一分钟再试。':
      'Your question is still being answered. Try again in a minute.');
    assert.equal(limitResponse('in_progress',language).error,zh?'请等其他问题回答完毕后重试。':
      'Wait for your other questions to finish, then try again.');
    assert.equal(await read('free_limit'),await read('busy'));
    assert.equal(await translationLimit(new Response('broken'),zh),await read('busy'));
  }
});

test('admin renders exact dollar values and warnings and never presents unknown cost as zero',()=>{
  const html=source('server/admin.html');
  const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
  compileFunction(script); // Include code outside the budget panel in the syntax check.
  const panel=script.slice(script.indexOf('const budgetLabel='),script.indexOf('async function overview()'));
  for(const language of ['zh-CN','en']){
    const budget={},lines=[];
    const nodes={budget,usage:{replaceChildren:(...rows)=>lines.splice(0,lines.length,...rows)}};
    const display=compileFunction(panel+'\nreturn spending',['navigator','document','$'])(
      {language},{createElement:()=>({})},id=>nodes[id]);
    const monthly={month:'2032-05',costNano:null,ceilingNano:null,warnings:[]};
    const daily=[{feature:'text',calls:1,limit:5,prompt:112,cached:64,completion:23,costNano:null}];
    display({monthly,daily});
    for(const label of [budget.textContent,lines[0].textContent]){
      assert.match(label,language==='en'?/Cost unknown/:/费用未知/);
      assert.ok(!label.includes('$'));
    }
    display({monthly:{...monthly,costNano:1000000000,ceilingNano:1000000000,warnings:[50,80,100]},
      daily:[{...daily[0],costNano:116625}]});
    assert.ok(budget.textContent.includes('$1.00'));
    assert.match(budget.textContent,/50%.*80%.*100%/);
    assert.ok(lines[0].textContent.includes('$0.000116625'));
    assert.doesNotMatch(budget.textContent+lines[0].textContent,/Estimated|估算/);
    display({monthly:{...monthly,costNano:233250,estimatedNano:116625},
      daily:[{...daily[0],costNano:233250,estimatedNano:116625}]});
    for(const label of [budget.textContent,lines[0].textContent]){
      assert.ok(label.includes('$0.00023325'));
      assert.match(label,language==='en'?/Estimated at current rates \$0\.000116625/:/按当前单价估算 \$0\.000116625/);
    }
    display({monthly:{...monthly,costNano:800000,estimatedNano:800000,ceilingNano:1000000,warnings:[50,80]},daily});
    assert.match(budget.textContent,language==='en'?/Estimated at current rates \$0\.0008.*Budget warning 50% \/ 80%/:
      /按当前单价估算 \$0\.0008.*预算提醒 50% \/ 80%/);
    assert.doesNotMatch(budget.textContent,/100%/);
    display({monthly:{...monthly,pending:1,unreported:1,reservedNano:224000,estimatedReserveNano:112000},daily});
    assert.doesNotMatch(budget.textContent,/Budget warning|预算提醒/);
    assert.ok(budget.textContent.includes('$0.000224'));
    assert.match(budget.textContent,language==='en'?/estimated maximum \$0\.000112/:/按单次上限估算 \$0\.000112/);
  }
});
