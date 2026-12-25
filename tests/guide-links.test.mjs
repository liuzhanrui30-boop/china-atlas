import {publicPlaces} from '../src/publicPlaces.ts';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {existsSync, mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {compileFunction} from 'node:vm';
import ts from 'typescript';
import {appLinks, writeAppLinks} from '../deploy/app-links.cjs';
import {prepareAssets} from '../deploy/cloudflare-assets.mjs';
import {publicGuides} from '../deploy/guide-data.mjs';
import {incomingLink, tripGuide} from '../src/guideLinks.ts';
import {config} from '../src/hosting.js';
import {resolveCity} from '../src/cityLookup.ts';
import {buildTrip, defaultPreferences, templatePreferences, templates} from '../src/planner.ts';
import {routeId} from '../src/routeLookup.ts';
import {defaultRegionPlan} from '../src/regionPlan.ts';
import {regionFragment} from '../src/regionStore.ts';
import {pastedCode} from '../src/teamRoute.ts';
import {tripCode} from '../src/transfer.ts';
import {encodeRoute} from '../src/router.ts';

const web=config.web, base=web+'/guides/', read=path=>readFileSync(path,'utf8');
function load(file,bindings) {
  const {outputText}=ts.transpileModule(read(file),{compilerOptions:{
    target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,
  }});
  const api={};
  compileFunction(outputText,['exports','require'])(api,id=>bindings[id]);
  return api;
}

test('system share subjects use only public titles, and both generations of pasted trip links still work',()=>{
  const {tripLink}=load('src/preview.ts',{'./transfer':{tripCode},'./guideLinks':{tripGuide},
    './sharing':{webShare:false},'./hosting':{config}});
  for (const item of templates) {
    const trip=buildTrip(templatePreferences(item));
    trip.name='PRIVATE TITLE';trip.stays={beijing:'PRIVATE HOTEL'};
    const guide=tripGuide(trip,false);
    assert.deepEqual(guide,{path:'route/'+routeId(item),title:item.name});
    assert.doesNotMatch(tripGuide(trip,true).title,/PRIVATE/);
    const url=tripLink(trip);
    assert.equal(url,base+guide.path+'/'+tripCode(trip));
    assert.equal(pastedCode(url),tripCode(trip));
    assert.equal(pastedCode(web+'/trips/'+tripCode(trip)),tripCode(trip));
    assert.equal(incomingLink(url).hash,tripCode(trip));
    assert.doesNotMatch(decodeURIComponent(url),/PRIVATE/);
  }
  const custom=buildTrip(defaultPreferences(6,['beijing']));
  assert.deepEqual(tripGuide(custom,false),{path:'city/beijing',title:'Beijing'});
  assert.deepEqual(tripGuide(custom,true),{path:'city/beijing',title:'北京'});
  assert.equal(pastedCode(tripLink(custom)),tripCode(custom));
  const code=regionFragment(defaultRegionPlan('gx','2030-04-15'));
  for(const page of [web+'/journey/gx/',base+'journey/gx/',base+'journey/gx/zh/']){
    assert.equal(pastedCode(page+code),code);
    assert.equal(pastedCode(page+'?invite=x'+code),'');
  }
  assert.equal(pastedCode(base+'journey/js/'+code),'');
});

test('every generated guide maps to its real app destination, and explicit intents cannot choose an arbitrary URL',()=>{
  const {publicLink}=load('src/sharing.ts',{'./publicPlaces':{publicPlaces},'react-native':{Platform:{OS:'android'}},'./cityLookup':{resolveCity},
    './hosting':{config},'./router':{encodeRoute}});
  for (const guide of publicGuides()) {
    for (const lang of ['','zh/']) {
      const link=incomingLink(base+guide.path+'/'+lang+'?campaign=video-1');
      assert.equal(encodeRoute(link.route),'/'+guide.en.app);
      assert.equal(link.hash,'');
      if (link.route.name!=='journey') assert.equal(publicLink(link.route),base+guide.path+'/');
    }
  }
  assert.equal(publicLink({name:'place',id:'palace'}),web+'/place/palace/');
  for (const bad of ['broken','http:'+base.slice(6)+'city/beijing/',base+'city/private/',base+'route/no-route/',
    base+'journey/zz/',base+'journey/gx/#journey=1.js.a',base+'city/beijing/#journey=1.gx.a',
    base+'city/beijing/#trip='+'a'.repeat(9000),base+'city/beijing/?invite=x#account=token',base+'route/classic-china/more/',
    base.replace('https://','https://user@')+'city/beijing/',base.replace(/\/guides\//,'/other/guides/')+'city/beijing/',
    'https://example.org/guides/city/beijing/']) assert.equal(incomingLink(bad),undefined,bad);
});

test('cold and warm app launches use the same reader and an old initial URL cannot overwrite a new intent',async()=>{
  let open,initial,cleanup,removed=false;
  const events=[];
  const hooks=load('src/appLinks.ts',{
    react:{useEffect:fn=>{cleanup=fn()},useState:()=>[undefined,v=>events.push(v)]},
    './guideLinks':{incomingLink},
    'react-native':{Linking:{
      addEventListener:(type,cb)=>{assert.equal(type,'url');open=cb;return {remove(){removed=true}}},
      getInitialURL:()=>new Promise(resolve=>{initial=resolve}),
    }},
  });
  hooks.useAppLink();initial(base+'city/beijing/');await Promise.resolve();
  assert.equal(events[0].route.key,'beijing');
  cleanup();assert.ok(removed);
  hooks.useAppLink();
  open({url:base+'route/classic-china/#trip=code'});
  initial(base+'city/shanghai/');await Promise.resolve();
  assert.equal(events.length,2);
  assert.deepEqual(events[1],{route:{name:'route',id:'classic-china'},hash:'#trip=code'});
  cleanup();
});

test('verification files and host entitlements require real settings and use the origin root',t=>{
  const site='https://example.org/travel';
  assert.deepEqual(appLinks(site,{}),{files:{},platforms:{}});
  assert.throws(()=>appLinks(site,{androidSha256:'not-a-certificate'}),/fingerprint/);
  assert.throws(()=>appLinks(site,{appleTeamId:'team'}),/team ID/);
  const settings={androidSha256:Array(32).fill('ab').join(':'),appleTeamId:'A123456789'};
  const {platforms,files}=appLinks(site,settings);
  const filter=platforms.android.intentFilters[0];
  assert.ok(filter.autoVerify && filter.data.every(d=>d.scheme==='https'&&d.host==='example.org'));
  assert.deepEqual(filter.data.map(d=>d.pathPrefix),['city','route','journey'].map(k=>'/travel/guides/'+k+'/'));
  assert.equal(files['assetlinks.json'][0].target.package_name,'app.chinaatlas.travel');
  assert.deepEqual(files['assetlinks.json'][0].target.sha256_cert_fingerprints,[settings.androidSha256.toUpperCase()]);
  assert.deepEqual(platforms.ios.associatedDomains,['applinks:example.org']);
  assert.equal(files['apple-app-site-association'].applinks.details[0].appID,'A123456789.app.chinaatlas.travel');
  const dir=mkdtempSync(resolve('link-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const input=join(dir,'pages'),output=join(dir,'site');
  writeAppLinks(input,site,{});
  assert.ok(!existsSync(join(input,'.well-known')));
  writeAppLinks(input,site,settings);
  prepareAssets(input,output,'/travel');
  for(const [name,value] of Object.entries(files)){
    assert.deepEqual(JSON.parse(read(join(output,'.well-known',name))),value);
    assert.ok(read(join(output,'_headers')).includes('/.well-known/'+name+'\n  Content-Type: application/json'));
  }
});
