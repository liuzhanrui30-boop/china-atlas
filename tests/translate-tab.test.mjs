import assert from 'node:assert/strict';
import {test} from 'node:test';
import {compileFunction} from 'node:vm';
import {readFileSync} from 'node:fs';
import {helperBuild} from '../src/helperTab.js';
import {helperStartup} from '../deploy/home-screen.mjs';
import {all,host,load,press,style,text} from './ios-host.mjs';

const provider=[{id:'primary',name:'Fixture'}];
const offline={helper:[],text:[],photo:[]};

test('Expo and Pages accept only open, closed or an absent public Helper setting',()=>{
  const config=value=>{
    const module={},env=value===undefined?{}:{EXPO_PUBLIC_ATLAS_HELPER:value};
    compileFunction(readFileSync('app.config.js','utf8'),['module','process','require'])(module,{env},id=>{
      if(id==='./src/helperTab')return {helperBuild};
      if(id==='./src/hosting')return {config:{}};
      if(id==='./deploy/app-links.cjs')return {appLinks:()=>({platforms:{}})};
      assert.fail(id);
    });
    return module.exports({config:{}});
  };
  for(const value of [undefined,'open','closed']){
    assert.deepEqual(config(value),{});
    assert.ok(helperStartup(value).attributes.includes('data-helper="'+(value??'closed')+'"'));
  }
  for(const value of ['','OPEN','yes','0',' closed','open ','true','false','other']){
    assert.throws(()=>config(value),/EXPO_PUBLIC_ATLAS_HELPER/);
    assert.throws(()=>helperStartup(value),/EXPO_PUBLIC_ATLAS_HELPER/);
  }
});

for(const setting of ['closed','open'])for(const zh of [false,true]){
  test('HTML, offline launch, live replies and navigation · '+setting+' · '+(zh?'zh':'en'),()=>{
    const {bindings,mount,t,ui}=host(zh);
    const initial=setting==='open'?'helper':'translate',other=initial==='helper'?'translate':'helper';
    const build=helperBuild(setting),old=helperBuild(setting==='open'?'closed':'open');
    const {script,attributes}=helperStartup(setting);
    const paint=compileFunction(script,['localStorage','document']);
    const boot=stored=>{
      const store=new Map(stored===undefined?[]:[['helper-tab-v1',stored]]);
      const dataset={helper:attributes.match(/data-helper="(open|closed)"/)[1]};
      paint({getItem:key=>store.get(key.slice('china-atlas:'.length))},{documentElement:{dataset}});
      const state=load('providerChoice.ts',{...bindings,'./helperTab':{helperBuild:()=>build},
        './storage':{read:k=>store.get(k),write:(k,v)=>store.set(k,v)}});
      const word=state.initialHelperTab();
      assert.equal(dataset.helper,word==='helper'?'open':'closed');
      assert.equal(state.providers(),undefined);
      return {state,store,word};
    };
    for(const stored of [undefined,'invalid',old.helper,old.translate])assert.equal(boot(stored).word,initial);
    const {TabBar,TopBar}=load('Shell.tsx',{...bindings,'../assets/mark.png':1});
    const bars=[mount(TabBar),mount(TopBar)];
    const check=(word,current)=>{
      for(const render of bars){
        const tree=render({current,helperTab:word,onTab:()=>{}});
        const tab=all(tree).filter(node=>node.props.accessibilityRole==='tab')[2];
        const label=t(word==='helper'?'Helper':'Translate');
        assert.equal(tab.props.accessibilityLabel,label);
        assert.equal(tab.props.accessibilityState.selected,current==='assistant');
        assert.equal(tab.props['aria-selected'],current==='assistant');
        assert.equal(t(all(tab).find(node=>node.type===ui.T).props.children),label);
      }
    };
    const {state,store,word}=boot();
    check(word,'discover');
    assert.equal(state.nextHelperTab(word),word); // Offline, no reply.
    const answer=next=>state.updateProviders({...offline,helper:provider},20,{enabled:next==='helper',signIn:{email:true}});
    answer(initial);
    assert.equal(state.nextHelperTab(word),word);
    answer(other);
    check(word,'discover');
    const picked=state.nextHelperTab(word,word);
    assert.equal(picked,initial);
    check(picked,'assistant');
    assert.equal(boot(store.get(state.helperTabKey)).word,other);
    const back=state.nextHelperTab(picked);
    assert.equal(back,other);
    check(back,'discover');
    answer(initial);
    answer(other); // A new answer cancels the pending switch.
    assert.equal(state.nextHelperTab(back),other);
    answer(initial);
    assert.equal(state.nextHelperTab(back),initial);
  });
}

for(const os of ['ios','android'])for(const zh of [false,true]){
  test(os+' keeps the third tab and its accessible name at 320 px · '+(zh?'zh':'en'),()=>{
    for(const dark of [false,true])for(const fontScale of [1,2]){
      const {native,bindings,mount,t,ui}=host(zh,{width:320,height:568,dark,fontScale});
      native.Platform.OS=os;
      const store=new Map(),selected=[];
      const config={...bindings,'./storage':{read:k=>store.get(k),write:(k,v)=>store.set(k,v)}};
      const state=load('providerChoice.ts',config);
      const {TabBar}=load('Shell.tsx',{...bindings,'./providerChoice':state});
      const render=mount(TabBar);
      let word=state.initialHelperTab();
      const check=open=>{
        const tree=render({current:'assistant',helperTab:word,onTab:name=>selected.push(name)});
        const tabs=all(tree).filter(node=>node.props.accessibilityRole==='tab');
        const titles=['Discover','Trips',open?'Helper':'Translate','Toolkit'].map(t);
        assert.deepEqual(tabs.map(node=>node.props.accessibilityLabel),titles);
        assert.deepEqual(tabs.map(node=>node.props.accessibilityState.selected),[false,false,true,false]);
        if(os==='ios')assert.equal(tabs[2].props.accessibilityLargeContentTitle,titles[2]);
        assert.ok(style(tabs[2]).minHeight>=44);
        assert.equal(all(tabs[2]).find(node=>node.type===ui.Icon).props.name,open?'message':'translate');
        tabs[2].props.onPress();
        return [style(tree),...tabs.map(node=>style(node))];
      };
      const before=check(false);
      state.updateProviders({...offline,helper:provider});
      assert.deepEqual(check(false),before);
      word=state.nextHelperTab(word);
      assert.deepEqual(check(true),before);
      state.updateProviders(offline);
      assert.deepEqual(check(true),before);
      word=state.nextHelperTab(word);
      assert.deepEqual(check(false),before);
      assert.deepEqual(selected,Array(5).fill('assistant'));
      assert.equal(load('providerChoice.ts',config).useHiddenHelper(),true);
    }
  });
}

for(const zh of [false,true])test('Translate reuses the sheet content, keeps both drafts in memory and matches phrases offline · '+(zh?'zh':'en'),()=>{
  const {bindings,mount,ui,native,t}=host(zh,{width:320,fontScale:2});
  let routes=offline;
  const {Translator}=load('Translator.tsx',{...bindings,
    './providerChoice':{useProviders:()=>routes},'./storage':{read:()=> 'en',write:()=>assert.fail('Stored a draft')},
    './externalLink':{},'./HelperConsent':{},'./consentStore':{},'./Report':{},'./ConversationCard':{SpeechMark:'SpeechMark'},
    './speech':{canSpeakMandarin:()=>false},'expo-clipboard':{},'./SignReader':{},'./translationRequest':{},'./endpoints':{}});
  const {Phrasebook}=load('TravelKit.tsx',{...bindings,'./lazyPage':{lazyPage:()=>null},
    './TransportFinder':{},'./PocketCard':{},'./Translator':{Translator},'./cityPhotos':{},'./sightPhotos':{},
    './GuideHeader':{},'./GuideHeading':{},'./AgencyEntry':{},'./endpoints':{}});
  const draft={},props={draft,onShow:()=>{}},page=mount(Phrasebook);
  assert.equal(mount(Phrasebook)({...props,onClose:()=>{}}).type,ui.Sheet);
  const first=page(props);
  assert.equal(all(first).some(node=>node.type===ui.Sheet),false);
  assert.equal(all(first).find(node=>node.type===ui.TabHeading).props.title,'Translate');
  const field=tree=>all(tree).find(node=>node.type===native.TextInput).props;
  const translator=mount(Translator),view=()=>translator(all(page(props)).find(n=>n.type===Translator).props);
  assert.equal(field(view()).accessibilityLabel,zh?'要翻译的内容':'Text to translate');
  assert.ok(text(view()).includes(zh?'在线翻译暂不可用，请尝试下方离线短语。':'Online translation is unavailable. Try the offline phrases below.'));
  assert.doesNotMatch(text(view()),/Menus & signs|菜单与路牌/);
  press(page(props),'English–Chinese phrasebook');
  field(page(props)).onChangeText('taxi');
  assert.equal(field(page(props)).value,'taxi');
  field(view()).onChangeText('Where is the restroom?');
  assert.ok(text(view()).includes(zh?'离线短语':'Offline phrase'));
  field(view()).onChangeText('My draft');
  assert.equal(field(view()).value,'My draft');
  translator.unmount();page.unmount();
  routes={...offline,text:provider,photo:provider};
  const restored=mount(Phrasebook)(props);
  assert.equal(field(restored).value,'taxi');
  const result=mount(Translator)(all(restored).find(n=>n.type===Translator).props);
  assert.equal(field(result).value,'My draft');
  assert.ok(all(result).some(n=>n.type===ui.Button&&n.props.children===t('Translate')&&!n.props.disabled));
});
