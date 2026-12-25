import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {mkdtempSync,readFileSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {providers,updateProviders} from '../src/providerChoice.ts';
import {buildHelp} from '../deploy/store-pages.mjs';
import {playFixture,ok} from './play-fixture.mjs';

const read=path=>readFileSync(path,'utf8');
const script=file=>compileFunction(read('deploy/'+file+'.js'),['document','fetch','location','window']);
const help=script('help'),deletion=script('delete-account');
const tick=()=>new Promise(setImmediate);
const features=['helper','photo','translation','online','email','google','billing'];

// Run the shipped scripts with the actual hidden attributes and status payloads.
// Never load Google, send a code or contact a model.
async function visit(html,lang,status,methods){
  const nodes={},fields={category:{options:[]}};
  for(const match of html.matchAll(/<\w+[^>]* data-([a-z]+) hidden>/g))
    (nodes[match[1]]??=[]).push({hidden:true,remove(){this.removed=true}});
  const element=id=>fields[id]??={hidden:!!html.match(new RegExp('id="'+id+'"[^>]* hidden')),
    value:'',dataset:{},addEventListener(){},reset(){}};
  const deleting=html.includes('id="key-check"'),privacy=html.includes('id="ai-recipients"');
  if(privacy)fields['agency-policy']={content:{}};
  const document={documentElement:{lang},body:{dataset:{api:'https://test.invalid/api/'+(deleting?'sync':'support'),sync:'https://test.invalid/api/sync'}},
    getElementById:id=>['ai-recipients','agency-policy','helper-faq'].includes(id)&&!html.includes('id="'+id+'"')?null:element(id),
    querySelectorAll:selector=>nodes[selector.match(/^\[data-(\w+)\]$/)?.[1]]??[]};
  const requests=[];
  (deleting?deletion:help)(document,async(url,init)=>{
    requests.push([url,init]);
    if(url.endsWith('/agency'))return Response.json({agency:null});
    if(url.endsWith('/sync'))return Response.json(methods);
    return status===null?new Response(null,{status:503}):Response.json(status);
  },{search:''},{addEventListener(){}});
  await tick();
  for(const [url,init] of requests){
    assert.equal(init.credentials,'omit');
    if(url.endsWith('/sync'))assert.deepEqual(JSON.parse(init.body),{action:'deletionMethods'});
    else if(!url.endsWith('/agency'))assert.deepEqual(init.headers,{Accept:'application/vnd.atlas.status+json'});
  }
  return {element,nodes};
}

for(const kind of ['local','worker'])test(kind+' service controls both languages across all 32 website configurations',async t=>{
  const dir=mkdtempSync('web-mix-');
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  buildHelp(dir);
  const api=playFixture(t,kind),products=api.env.ATLAS_PLAY_PRODUCT_IDS;
  const getStatus=async()=>ok(await api.send('/api/plan/status',undefined,{headers:{accept:'application/vnd.atlas.status+json'}}));
  const getMethods=async()=>ok(await api.sync('deletionMethods'));
  for(let mix=0;mix<32;mix++){
    const mail=!!(mix&1),google=!!(mix&2),ai=!!(mix&4),ceiling=!!(mix&8),member=!!(mix&16);
    Object.assign(api.env,{ATLAS_PLAY_PRODUCT_IDS:member?products:'',ATLAS_EMAIL_SIGN_IN:'1',
      ATLAS_MAILER:mail?{send(){throw Error('Unexpected mail')}}:undefined,
      ATLAS_GOOGLE_CLIENT_ID:google?'fixture':undefined,DEEPSEEK_API_KEY:ai?'fixture':undefined,
      ATLAS_INPUT_USD_PER_MILLION:'0.001',ATLAS_OUTPUT_USD_PER_MILLION:'0.002',ATLAS_MONTHLY_USD:ceiling?'1':''});
    const status=await getStatus(),methods=await getMethods();
    assert.equal(status.enabled,ai,'An empty ceiling leaves the daily limits in effect');
    assert.deepEqual(status.signIn,{email:mail,google,apple:false});
    assert.equal(status.playBilling,member);
    assert.equal(methods.email,mail);
    assert.equal(!!methods.googleClientId,google);
    const helper=ai&&(mail||google),billing=helper&&member;
    updateProviders(status.providers,status.dailyQuestionLimit,status);
    const routes=providers();
    assert.equal(!!routes.helper.length&&!routes.questionsClosed,helper);
    assert.equal(!!routes.text.length,ai);
    assert.equal(!!routes.photo.length,ai);
    const expected={helper,photo:ai,online:ai,translation:ai,email:mail,google,billing};
    for(const lang of ['en','zh-CN']){
      const page=name=>read(join(dir,name,lang==='en'?'':'zh','index.html'));
      const seen=new Set();
      for(const name of ['support','privacy']){
        const {nodes,element}=await visit(page(name),lang,status,methods);
        for(const [key,items] of Object.entries(nodes)){
          seen.add(key);
          for(const item of items)assert.equal(!item.hidden&&!item.removed,expected[key],[mix,lang,name,key].join(' '));
        }
        if(name==='support'){
          assert.equal(/pass or subscription|通行证或订阅/.test(element('helper-allowance').textContent),billing);
          assert.match(page(name),/id="request"/);
        }else{
          const recipients=element('ai-recipients').textContent;
          assert.equal(/Helper|小助手/.test(recipients),helper);
          assert.equal(/DeepSeek/.test(recipients),ai);
        }
      }
      assert.deepEqual(seen,new Set(features));
      const {element}=await visit(page('delete-account'),lang,status,methods);
      assert.equal(element('google-start').hidden,!google);
      assert.equal(element('email-check').hidden,!mail);
      assert.equal(element('key-check').hidden,false);
      assert.equal(element('delete-account').hidden,true);
    }
  }
  // A missing web audience cannot unlock questions, even if native Google is configured.
  Object.assign(api.env,{ATLAS_MAILER:undefined,ATLAS_GOOGLE_WEB_CLIENT_ID:'wrong'});
  const privacy=read(join(dir,'privacy','index.html'));
  const stale=await getStatus(),methods=await getMethods();
  assert.equal(stale.signIn.google,true);
  assert.equal(methods.googleClientId,null);
  for(const data of [stale,null,{}, {...stale,signInPaused:true}]){
    const {nodes}=await visit(privacy,'en',data,methods);
    for(const k of ['helper','google','billing','email'])assert.ok(nodes[k].every(n=>n.hidden));
  }
});
