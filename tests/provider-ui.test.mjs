import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {readFileSync} from 'node:fs';
import ts from 'typescript';
import {providers,updateProviders} from '../src/providerChoice.ts';
import {questionLimit} from '../src/terms.ts';
import {secondary} from './provider-fixture.mjs';

function source(file,deps,fetch){
  const text=readFileSync('src/'+file,'utf8');
  const {outputText}=ts.transpileModule(text,{fileName:file,compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX
  }});
  const exports={};
  compileFunction(outputText,['exports','require','fetch'])(exports,key=>deps[key],fetch);
  return exports;
}

const a={id:'primary',name:'DeepSeek'},b={id:'b'.repeat(64),name:secondary.ATLAS_SECOND_NAME};
const dual={helper:[a,b],text:[a,b],photo:[a]};

test('Play country is requested afresh, attached only as a hint and never required for discovery',async()=>{
  const responses=['ca',null,'broken',new Error('Play unavailable')];
  const billing={country:async()=>{const v=responses.shift();if(v instanceof Error)throw v;return v}};
  const sent=[];
  const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing},'./providerChoice':{updateProviders},'./terms':{questionLimit}},
    async(url,init)=>{sent.push([url,init]);return Response.json({providers:dual})});
  for(let i=0;i<4;i++)await client.discoverProviders('/api/plan');
  assert.equal(sent.length,4);
  for(const [i,[url,init]] of sent.entries()){
    assert.equal(url,'/api/plan/status');
    assert.equal(init.cache,'no-store');assert.equal(init.credentials,'omit');
    assert.equal(init.redirect,'error');assert.equal(init.referrerPolicy,'no-referrer');
    assert.equal(init.body,undefined);
    assert.deepEqual(init.headers,{Accept:'application/vnd.atlas.providers+json',...i?{}:{'X-Atlas-Play-Country':'CA'}});
  }
  assert.deepEqual(providers(),dual);
  updateProviders({...dual,helper:[{id:'',name:'broken'}]});
  assert.deepEqual(providers(),dual);
  const web=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null}});
  assert.deepEqual(await web.playHeaders(),{});
});

test('web discovery reads the full status, preserves authorization and ignores a switched account',async()=>{
  const state=source('providerChoice.ts',{react:{useSyncExternalStore:(_,read)=>read()}});
  const calls=[];
  let token='',switchAccount=false;
  const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null},
    './providerChoice':state,'./terms':{questionLimit}},async(url,init)=>{
      calls.push({url,headers:init.headers});
      const response={providers:dual,enabled:true,signIn:{email:!!token}};
      if(switchAccount)token='';
      return Response.json(response);
    });
  const discover=()=>client.discoverProviders('/api/plan',()=>token);
  await discover();
  const Accept='application/vnd.atlas.status+json';
  assert.deepEqual(calls[0],{url:'/api/plan/status',headers:{Accept}});
  assert.equal(state.useHiddenHelper(),true);
  assert.deepEqual(state.providers().text,dual.text);
  token='test';switchAccount=true;
  await discover();
  assert.deepEqual(calls[1].headers,{Accept,Authorization:'Bearer test'});
  assert.equal(state.useHiddenHelper(),true);
  token='test';switchAccount=false;
  await discover();
  assert.equal(state.useHiddenHelper(),false);
  assert.deepEqual(state.providers(),dual);
});

test('the public terms follow changes to the limit even if the listed providers stay the same',async()=>{
  const state=source('providerChoice.ts',{react:{useSyncExternalStore:(_,read)=>read()}});
  let dailyQuestionLimit;
  const client=source('providerAccess.ts',{'../modules/atlas-play-billing':{billing:null},
    './providerChoice':state,'./terms':{questionLimit}},async()=>Response.json({providers:dual,dailyQuestionLimit}));
  for(const [value,expected] of [[37,37],[81,81],[undefined,undefined],[1,1],['12',undefined],[0,undefined]]){
    dailyQuestionLimit=value;
    await client.discoverProviders('/api/plan');
    assert.equal(state.useDailyQuestionLimit(),expected);
    assert.deepEqual(state.providers(),dual);
  }
});

for(const zh of [false,true]){
  test((zh?'Chinese':'English')+' public help uses only a positive whole daily allowance and keeps its offline fallback',async()=>{
    const handler=compileFunction(readFileSync('deploy/help.js','utf8'),['document','fetch','location','window']);
    for(const dailyQuestionLimit of [37,1,undefined,null,'37',0,-1,1.5,Number.MAX_SAFE_INTEGER+1]){
      const allowance={textContent:'fallback'},fields={category:{options:[]},'helper-faq':{},'helper-allowance':allowance};
      const document={body:{dataset:{api:'https://atlas.invalid/api/support'}},documentElement:{lang:zh?'zh-CN':'en'},
        querySelectorAll:()=>[],getElementById:id=>['ai-recipients','agency-policy'].includes(id)?null:fields[id]??={}};
      handler(document,async(url,init)=>{
        assert.equal(init.headers.Accept,'application/vnd.atlas.status+json');
        assert.equal(init.headers.Authorization,undefined);
        return Response.json({providers:dual,dailyQuestionLimit,enabled:true,signIn:{email:true},playBilling:true});
      },{search:''},{addEventListener(){}});
      await new Promise(setImmediate);
      if(dailyQuestionLimit===37||dailyQuestionLimit===1){
        assert.ok(allowance.textContent.includes(zh?'每天最多可向小助手提问 '+dailyQuestionLimit+' 次':
          'up to '+dailyQuestionLimit+' Helper '+(dailyQuestionLimit===1?'question':'questions')+' a day'));
        assert.match(allowance.textContent,/UTC/);
      }else assert.equal(allowance.textContent,'fallback');
    }
  });

  test((zh?'Chinese':'English')+' restricted navigation keeps a working Travel tools tab in place of Helper',()=>{
    const jsx=(type,props)=>({type,props}),visited=[];
    let hidden=true;
    const {TabBar,TopBar}=source('Shell.tsx',{
      'react/jsx-runtime':{jsx,jsxs:jsx},react:{useState:()=>[{},()=>{}]},
      'react-native':{Platform:{OS:'web'},StyleSheet:{create:s=>s},useWindowDimensions:()=>({fontScale:1})},
      'react-native-safe-area-context':{useSafeAreaInsets:()=>({bottom:0})},
      './motion':{mark:()=>({})},'./ui':{palette:{},radius:{},common:{}},
      './language':{useTranslate:()=>s=>s,useLanguage:()=>zh?'zh':'en'},
      './providerChoice':{useHiddenHelper:()=>hidden}
    });
    const props={current:'assistant',onTab:page=>visited.push(page)};
    for(const render of [TabBar,TopBar]){
      const tree=render(props);
      const copy=JSON.stringify(tree);
      assert.ok(copy.includes(zh?'旅行工具':'Travel tools'));
      assert.doesNotMatch(copy,/Helper|小助手/);
      const tabs=node=>Array.isArray(node)?node.flatMap(tabs):!node?.props?[]:
        node.props.accessibilityRole==='tab'?[node]:tabs(node.props.children);
      const items=tabs(tree);
      assert.equal(items.length,4);
      assert.ok(items[2].props.accessibilityState.selected);
      items[2].props.onPress();
    }
    assert.deepEqual(visited,['assistant','assistant']);
    hidden=false;
    assert.match(JSON.stringify(TabBar(props)),/Helper/);
  });

  test((zh?'Chinese':'English')+' disclosure names each recipient and offers a primary-only decision',()=>{
    const jsx=(type,props)=>({type,props}),events=[];
    let routes=dual;
    const {HelperConsent}=source('HelperConsent.tsx',{
      'react/jsx-runtime':{jsx,jsxs:jsx},'react-native':{View:'view'},'./ui':{Sheet:'sheet',Button:'button',T:'text'},
      './providerChoice':{useProviders:()=>routes},'./language':{useLanguage:()=>zh?'zh':'en'},
      './consentStore':{consent:(...args)=>events.push(args)}
    });
    const render=feature=>HelperConsent({feature,onAgree:()=>events.push('agreed'),onClose:()=>events.push('closed')});
    const sheet=render('helper'),copy=JSON.stringify(sheet);
    assert.ok(copy.includes(a.name)&&copy.includes(b.name));
    assert.match(copy,zh?/照片只发给 DeepSeek/:/Photos go only to DeepSeek/);
    assert.deepEqual(events,[]);
    const button=sheet.props.children.find(item=>item?.type==='button');
    assert.equal(button.props.children,zh?'仅使用 DeepSeek':'Use DeepSeek only');
    button.props.onPress();
    assert.deepEqual(events,[[true,dual.helper,true,false,dual.photo],'agreed']);
    routes={helper:[],text:[b],photo:[]};
    const text=JSON.stringify(render('text'));
    assert.ok(text.includes(b.name));
    assert.doesNotMatch(text,/Helper|小助手|DeepSeek|照片|photo/);
    assert.equal(render('photo'),null);
    assert.equal(render('helper'),null);
  });

  test((zh?'Chinese':'English')+' support keeps agency receipts and dates when the Helper FAQ closes',async()=>{
    const handler=compileFunction(readFileSync('deploy/help.js','utf8'),['document','fetch','location','window']);
    const endpoint='https://atlas.invalid/api/support';
    for(const hidden of [false,true]){
      const calls=[],fields={category:{options:[]},receipt:{value:'a'.repeat(64)},status:{dataset:{},scrollIntoView(){}}};
      let removed=false;
      fields['helper-faq']={remove(){removed=true}};
      const document={body:{dataset:{api:endpoint}},documentElement:{lang:zh?'zh-CN':'en'},
        getElementById:id=>['ai-recipients','agency-policy'].includes(id)?null:fields[id]??={},
        querySelectorAll:selector=>selector==='[data-helper]'?[fields['helper-faq']]:[]};
      handler(document,async(url,init)=>{
        calls.push([url,init]);
        if(url===endpoint)return Response.json({category:'agency',message:'Test',expires:new Date(2032,3,10,14,5).getTime()});
        return Response.json({providers:hidden?{...dual,helper:[]}:dual,enabled:!hidden,signIn:{email:true}});
      },{search:''},{addEventListener(){}});
      await new Promise(setImmediate);
      assert.equal(removed,hidden);
      assert.equal(calls.length,1);
      assert.equal(calls[0][0],'https://atlas.invalid/api/plan/status');
      assert.equal(calls[0][1].credentials,'omit');
      assert.equal(calls[0][1].cache,'no-store');
      assert.equal(calls[0][1].body,undefined);
      fields.lookup.onsubmit({preventDefault(){}});
      await new Promise(setImmediate);
      assert.equal(calls[1][0],endpoint);
      assert.deepEqual(JSON.parse(calls[1][1].body),{action:'read',receipt:'a'.repeat(64)});
      assert.equal(fields.ticket.hidden,false);
      assert.equal(fields.answer.textContent,zh?'旅行社会通过邮件回复。':'The agency will reply by email.');
      assert.match(fields.expires.textContent,zh?/2032年4月10日.*14:05/:/Apr 10, 2032.*14:05/);
    }
  });

  test((zh?'Chinese':'English')+' web privacy policy replaces the default with the actual regional services',async()=>{
    const recipients={textContent:a.name},calls=[],removed=[];
    const helperCopy=['device','diagnostics','questions'].map(id=>({remove:()=>removed.push(id)}));
    const document={documentElement:{lang:zh?'zh-CN':'en'},body:{dataset:{api:'https://atlas.invalid/api/support'}},
      querySelectorAll:selector=>selector==='[data-helper]'?helperCopy:[],
      getElementById:key=>key==='ai-recipients'?recipients:key==='agency-policy'?{content:{}}:undefined};
    const handler=compileFunction(readFileSync('deploy/help.js','utf8'),['document','fetch']);
    handler(document,async(url,init)=>{
      calls.push([url,init]);
      return Response.json(url.endsWith('/agency')?{agency:null}:{providers:{helper:[],text:[b],photo:[]}});
    });
    await new Promise(setImmediate);
    assert.equal(calls[0][0],'https://atlas.invalid/api/plan/status');
    assert.equal(calls[0][1].headers.Accept,'application/vnd.atlas.status+json');
    assert.equal(calls[0][1].credentials,'omit');
    assert.equal(calls[0][1].referrerPolicy,'no-referrer');
    assert.ok(recipients.textContent.includes(b.name));
    assert.deepEqual(removed,['device','diagnostics','questions']);
    assert.doesNotMatch(recipients.textContent,/Helper|小助手|DeepSeek|照片|Photo/);
  });
}
