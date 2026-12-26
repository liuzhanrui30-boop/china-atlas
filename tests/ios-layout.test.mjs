import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import React from 'react';
import {host,load,all,style,text} from './ios-host.mjs';
import {places} from '../src/catalog.ts';
import {buildTrip,defaultPreferences} from '../src/planner.ts';
import saves from './upgrade-saves.json' with {type:'json'};

const windows=[
  {width:320,height:568,fontScale:3.1,dark:true}, // small compatibility window
  {width:390,height:844,fontScale:1,dark:false},
  {width:844,height:390,fontScale:2.4,dark:true},
];
function swipe(props,{x=6,dx=100,dy=2,cancel=false,pinch=false}={}){
  const start={pageX:x,pageY:112};
  props.onStartShouldSetPanResponderCapture({nativeEvent:{touches:[start]}});
  const move={dx,dy,numberActiveTouches:1};
  const captured=props.onMoveShouldSetPanResponderCapture(null,move);
  if(!captured)return false;
  if(pinch)props.onPanResponderStart(null,{numberActiveTouches:2});
  if(cancel)props.onPanResponderTerminate();
  props.onPanResponderRelease({nativeEvent:{changedTouches:[{pageX:x+dx,pageY:112+dy}]}});
  return true;
}

for(const zh of [false,true])test('iOS home, tab order, phone targets and unclipped calendar rows · '+(zh?'zh':'en'),()=>{
  for(const dimensions of windows){
    const {bindings,mount,t,ui,insets}=host(zh,dimensions);
    const large=dimensions.fontScale>1.4;
    const shell=load('Shell.tsx',bindings);
    const tabs=mount(shell.TabBar)({current:'discover',helperTab:'helper'});
    const buttons=all(tabs).filter(node=>node.props.accessibilityRole==='tab');
    assert.deepEqual(buttons.map(e=>e.props.accessibilityLabel),['Discover','Trips','Helper','Toolkit'].map(t));
    assert.equal(style(tabs).height-insets.bottom,shell.tabHeight(dimensions.fontScale));
    for(const item of buttons){
      assert.ok(style(item).minHeight>=44);
      assert.equal(item.props.accessibilityLargeContentTitle,item.props.accessibilityLabel);
      assert.equal(item.props.accessibilityShowsLargeContentViewer,true);
    }
    const {Explore}=load('Explore.tsx',{...bindings,'./AtlasMap':{},'./DiscoverPhoto':{DiscoverPhoto:'Photo'},
      './Shell':shell,'./useChinaDate':{useChinaDate:()=>'2030-05-20'},'./tripHub':{}});
    const home=mount(Explore)({memory:{selection:0,card:0},compact:true,top:insets.top,favorites:{cities:[]}});
    const shortcuts=all(home).find(e=>e.props.items?.length===4);
    const start=mount(shortcuts.type)(shortcuts.props);
    const shortcutsInOrder=all(start).filter(e=>e.props.accessibilityRole==='button');
    assert.equal(shortcutsInOrder.length,4);
    assert.deepEqual(shortcutsInOrder.map(e=>e.props.accessibilityLabel),
      zh?['规划行程','签证入境','支付和网络','翻译']:['Plan a trip','Visa & entry','Pay & SIM','Translate']);
    assert.ok(shortcutsInOrder.every(e=>style(e).minHeight>=44));
    if(large)assert.equal(style(start).flexWrap,'wrap');
    const guides=all(home).filter(e=>e.props.accessibilityLabel?.startsWith(zh?'浏览攻略 · ':'View guide · '));
    assert.equal(guides.length,6);
    for(const guide of guides){
      const [title,note]=guide.props.children.map(child=>child.props.children);
      assert.ok(title&&note);
      assert.equal(guide.props.accessibilityLabel,(zh?'浏览攻略 · ':'View guide · ')+title+' '+note);
    }
    if(large)for(const guide of guides)assert.equal(style(guide).flexGrow,1);
    const {TravelDates}=load('TravelDates.tsx',bindings);
    const render=mount(TravelDates);
    let selected;
    const view=()=>render({start:'2030-05-20',past:true,onChange:v=>{selected=v}});
    all(view()).find(e=>e.type==='Pressable').props.onPress();
    const dates=all(view()).filter(e=>e.type==='Pressable'&&e.props.accessibilityState);
    assert.equal(dates.length,31);
    for(const button of dates){
      assert.ok(button.props.accessibilityLabel);
      assert.ok(style(button).minHeight>=44);
      if(large)assert.equal(style(button).width,'100%');
    }
    dates[24].props.onPress();
    assert.equal(selected,'2030-05-25');
    assert.ok(!all(view()).some(e=>e.type===ui.Sheet));
  }
});

test('the outing title fade meets the backing exactly and keeps white text readable over even a white cover',()=>{
  for(const zh of [false,true])for(const dark of [false,true]){
    const {bindings,mount,t}=host(zh,{width:320,dark});
    const theme=load('theme.ts',{...bindings,'./storage':{read:()=>null}});
    const ui=load('ui.tsx',{...bindings,'./theme':theme,'react-native-svg':{
      default:'Svg',Stop:'Stop',LinearGradient:'LinearGradient',Defs:'Defs',Rect:'Rect',
    }});
    for(const place of places.filter(p=>p.outing)){
      const title=t(place.name);
      const hero=mount(ui.HeroHeader)({title,illustrated:true,artwork:'Cover'});
      const base=all(hero).find(el=>el.props.id==='hero-fade');
      assert.ok(all(base).filter(el=>el.type==='Stop'&&+el.props.offset>=.3).every(el=>el.props.stopOpacity===0));
      const panel=all(hero).find(el=>el.props.testID==='illustrated-title');
      const heading=all(panel).find(el=>el.props.kind==='title');
      assert.equal(heading.props.children,title);
      assert.equal(style(heading).color,'#FFFFFF');
      const fade=all(panel).find(el=>el.type==='View'&&style(el).position==='absolute');
      const {top,height,left,right}=style(fade);
      assert.ok(height>0&&top===-height&&left===0&&right===0);
      const [start,end]=all(fade).filter(el=>el.type==='Stop').map(el=>el.props);
      assert.deepEqual([+start.offset,start.stopOpacity,+end.offset],[0,0,1]);
      assert.equal(start.stopColor,end.stopColor);
      const rgb=end.stopColor.slice(1).match(/../g).map(hex=>parseInt(hex,16));
      const backing=style(panel).backgroundColor.slice(5,-1).split(',').map(Number);
      assert.deepEqual([...rgb,end.stopOpacity],backing);
      const [r,g,b]=rgb.map(value=>((1-end.stopOpacity*(1-value/255)+.055)/1.055)**2.4);
      assert.ok(1.05/(.05+.2126*r+.7152*g+.0722*b)>=4.5,place.id);
    }
  }
});

test('iPhone photo headers clear the status bar and expose the full title after scrolling',()=>{
  const root=readFileSync('App.tsx','utf8');
  assert.match(root,/compact&&!past&&\(toolTone==='photo'\|\|Platform\.OS==='ios'&&!!journey/);
  assert.match(root,/\|\|photoBar\?'light':'dark'/);
  assert.ok(root.includes("Platform.OS==='ios'&&photoBar&&<PhotoStatusShade top={insets.top}/>"));
  for(const zh of [false,true])for(const dimensions of windows){
    const {bindings,mount,ui,insets}=host(zh,dimensions);
    const {PhotoStatusShade}=load('ui.tsx',{...bindings,'react-native-svg':{default:'Svg',Stop:'Stop',LinearGradient:'LinearGradient',Defs:'Defs',Rect:'Rect'}});
    const shade=mount(PhotoStatusShade)({top:insets.top});
    assert.equal(shade.props.pointerEvents,'none');
    assert.equal(shade.props.accessibilityElementsHidden,true);
    const height=style(shade).height;
    assert.ok(height>insets.top);
    const stops=all(shade).filter(e=>e.type==='Stop').map(e=>e.props);
    assert.deepEqual(stops.map(s=>+s.offset),[0,.6,1]);
    assert.equal(stops.at(-1).stopOpacity,0);
    for(const {stopColor,stopOpacity} of stops.slice(0,2)){
      // White status icons on the lightest possible sky, even without the hero shade.
      const [r,g,b]=stopColor.slice(1).match(/../g).map(hex=>{
        const v=1-stopOpacity*(1-parseInt(hex,16)/255);
        return ((v+.055)/1.055)**2.4;
      });
      assert.ok(1.05/(.05+.2126*r+.7152*g+.0722*b)>=4.5);
    }
    const {PageBar}=load('Shell.tsx',{...bindings,'./providerChoice':{useHiddenHelper:()=>false}});
    const title=zh?'我的北京行程':'My Beijing trip';
    const props={title,onBack:()=>{},onTop:()=>{}};
    ui.Bleed._currentValue={x:16,top:insets.top+12};
    const hero=mount(ui.HeroHeader)({...props,image:1});
    const back=all(hero).find(e=>e.type===ui.IconButton&&e.props.name==='back');
    const actions=all(hero).find(e=>e.type==='View'&&e.props.children?.[0]===back);
    assert.ok(back&&style(actions).paddingTop>=insets.top);
    const bar=mount(PageBar);
    assert.equal(bar({...props,shown:false}),null);
    const pinned=bar({...props,shown:true});
    assert.equal(style(pinned).paddingTop,insets.top);
    const top=all(pinned).find(e=>e.props.onPress===props.onTop);
    assert.equal(top.props.accessibilityLabel,(zh?'回到顶部 · ':'Scroll to top · ')+title);
    assert.ok(style(top).minWidth>=44&&style(top).minHeight>=44);
    if(dimensions.fontScale>1.4){
      assert.equal(top.props.accessibilityLargeContentTitle,title);
      assert.ok(all(top).some(e=>e.type===ui.Icon&&e.props.name==='up'));
    }
  }
});

test('iPhone sheets isolate VoiceOver, focus their heading, keep the action scrollable and close only once',()=>{
  for(const zh of [true,false])for(const dimensions of windows){
    const {ui,mount,events,native,t}=host(zh,dimensions);
    const footer=React.createElement('Save'),body=React.createElement('Form');
    const sheet=mount(ui.Sheet)({title:'Account and settings',fullScreen:true,children:body,footer,form:true,onClose:()=>events.push('close')});
    const elements=all(sheet),modal=elements.find(e=>e.props.accessibilityViewIsModal);
    assert.equal(sheet.props.animationType,'none');
    assert.equal(elements.find(e=>e.type==='KeyboardAvoidingView').props.behavior,'padding');
    const swipeArea=elements.find(e=>e.type==='KeyboardAvoidingView').props;
    const scroll=elements.find(e=>e.type==='ScrollView');
    assert.equal(scroll.props.keyboardDismissMode,'interactive');
    assert.ok(all(scroll).indexOf(footer)>all(scroll).indexOf(body));
    const heading=elements.find(e=>e.props.textRef);
    assert.equal(elements.find(e=>e.type==='StatusBar').props.barStyle,dimensions.dark?'light-content':'dark-content');
    const title=mount(ui.T)(heading.props);
    assert.equal(title.props.accessibilityRole,'header');
    assert.equal(text(title),t('Account and settings'));
    heading.props.textRef.current='heading';
    sheet.props.onShow();
    const close=mount(ui.IconButton)(elements.find(e=>e.type===ui.IconButton).props);
    assert.equal(close.props.accessibilityLabel,zh?'关闭':'Close');
    assert.equal(style(close).width,44);assert.equal(style(close).height,44);
    native.Keyboard.visible=true;
    const handle=elements.find(e=>e.props.onPanResponderMove);
    handle.props.onPanResponderRelease(null,{dy:12,vy:0});
    modal.props.onAccessibilityEscape();
    swipe(swipeArea,{dx:25});
    swipe(swipeArea,{cancel:true});
    swipe(swipeArea,{pinch:true});
    assert.equal(swipe(swipeArea,{x:90}),false);
    assert.equal(swipe(swipeArea,{dy:120}),false);
    assert.deepEqual(events,[['heading','focus'],'dismiss']);
    swipe(swipeArea);
    close.props.onPress();
    assert.deepEqual(events,[['heading','focus'],'dismiss','close']);
  }
});

test('iOS safe areas and control labels survive a landscape window and larger system text',()=>{
  for(const zh of [true,false]){
    const {mount,ui,bindings,insets,events,t}=host(zh,windows[2]);
    Object.assign(insets,{left:55,right:55,top:0,bottom:21});
    const {AppFrame}=load('AppFrame.ios.tsx',{...bindings,'./tripReview.ios':{recordFirstOpen:()=>{}}});
    const layout=mount(AppFrame)({onAccessibilityEscape:()=>events.push('back')});
    assert.equal(style(layout).marginLeft,55);
    assert.equal(style(layout).marginRight,55);
    assert.ok(swipe(layout.props,{x:60}));
    assert.equal(events.at(-1),'back');
    const picker=mount(ui.SegmentedControl)({options:['System','Light','Dark'],value:'Dark'});
    assert.ok(all(picker).some(e=>e.type==='ScrollView'&&e.props.horizontal));
    const options=all(picker).filter(e=>e.props.accessibilityRole==='tab');
    assert.deepEqual(options.map(e=>e.props.accessibilityLabel),['System','Light','Dark'].map(t));
    assert.ok(options.every(e=>style(e).minHeight>44&&style(e).minWidth>=44));
    const chip=mount(ui.Chip)({label:'Cancel',selected:false});
    const button=mount(ui.Button)({children:'Cancel',mode:'plain'});
    for(const control of [chip,button]){
      assert.equal(control.props.accessibilityLabel,zh?'取消':'Cancel');
      assert.ok(style(control).minHeight>=44&&style(control).minWidth>=44);
    }
  }
});

test('iPhone edge back collapses the current day detail before closing the sheet and restores the underlying planner',async()=>{
  const {bindings,mount,ui,events,native}=host(false,windows[0]);
  const {DayPage}=load('DayPage.tsx',{...bindings,'./VisitNotices':load('VisitNotices.tsx',bindings),'./BookingWallet':{},
    './Navigate':{},'./RegionalOutlook':{},'./StopArt':{StopArt:'StopArt'},'./sendFile':{},'./sightGuides':{loadSightGuides:async()=>({})}});
  const page=mount(DayPage),source={trip:buildTrip({...defaultPreferences(),start:'2030-05-20'}),catalog:places};
  const props={source,index:1,onClose:()=>events.push('close'),onSelect:()=>events.push('step')};
  page(props);await Promise.resolve();
  const timeline=mount(page(props).type),view=()=>timeline(page(props).props);
  const row=()=>all(view()).find(e=>e.props.testID?.startsWith('day-item-visit:'));
  row().props.onPress();
  assert.equal(row().props['aria-expanded'],true);
  const sheet=mount(ui.Sheet);
  const modal=()=>all(sheet(view().props)).find(e=>e.props.accessibilityViewIsModal).props;
  swipe(all(sheet(view().props)).find(e=>e.type==='KeyboardAvoidingView').props);
  assert.equal(row().props['aria-expanded'],false);
  assert.deepEqual(events,[]);
  modal().onAccessibilityEscape();
  assert.deepEqual(events,['close']);

  const {AppFrame}=load('AppFrame.ios.tsx',{...bindings,'./tripReview.ios':{recordFirstOpen:()=>events.push('first')}});
  const frame=mount(AppFrame);
  assert.equal(frame({}).props.onMoveShouldSetPanResponderCapture,undefined);
  const back=()=>events.push('planner');
  native.Keyboard.visible=true;
  frame({onAccessibilityEscape:back}).props.onAccessibilityEscape();
  swipe(frame({onAccessibilityEscape:back}).props);
  assert.deepEqual(events,['close','first','dark','dismiss','planner']);
});

test('iOS Helper keeps the keyboard, large text and send control separate from scrolling prompts',()=>{
  const trip=saves.find(s=>s.version==='0.9.0').data['trips-v2'].items[0];
  for(const zh of [false,true])for(const dimensions of windows){
    const {mount,bindings}=host(zh,dimensions);
    const status={identityVerified:true,signedIn:true,enabled:true,freeQuestionsLeft:2,member:false,playBilling:false,signIn:{email:true}};
    const {AIPlanner}=load('AIPlanner.tsx',{...bindings,'./account':{useAccount:()=>({snapshot:{}}),plannerAccess:()=>''},
      './helperStatus':{useHelperStatus:()=>({status})},'./AssistantAccess':{useMethods:()=>status.signIn,canSignIn:()=>true},
      './Membership':{},'./AssistantTools':{},'./DraftStrip':{},'./DraftPreview':{},'./ProposalCard':{},'./HelperConsent':{},
      './Report':{},'./CostSummary':{},'./regionMedia':{},'./TravelArt':{},'./consentStore':{agreed:()=>true},
      './endpoints':{planURL:'/api/plan'},'./tripHub':{hubTitle:()=>trip.name},'./helperApply':{proposalState:()=>({})},
      './helperTrip':{...createRequire(import.meta.url)('../src/helperTrip.ts'),tripContext:()=>undefined}});
    const actions=[];
    const render=mount(AIPlanner),view=()=>render({initialText:'',onText(){},device:{row:{key:'city/'+trip.id},launch:kind=>actions.push(kind)},
      session:{lines:[]},catalog:places});
    assert.equal(view().props.behavior,'padding');
    all(view()).find(e=>e.props.onLayout&&e.type==='View').props.onLayout({nativeEvent:{layout:{height:280}}});
    const elements=all(view());
    const scroll=elements.find(e=>e.props.testID==='helper-conversation');
    assert.match(text(scroll),zh?/还可免费提问 2 次/:/2 free questions left/);
    const reminder=zh?'回答由 AI 生成，可能有误。':'AI-generated answers can be wrong.';
    assert.ok(text(scroll).includes(reminder));
    assert.equal(text(view()).split(reminder).length,2);
    status.enabled=false;
    assert.ok(!text(view()).includes(reminder));
    assert.ok(text(view()).includes(zh?'提问暂未开放':'Questions aren’t open yet.'));
    all(view()).find(node=>node.props.children===(zh?'离线短语':'Offline phrases')&&node.props.onPress).props.onPress();
    assert.deepEqual(actions,['translate']);
    status.enabled=true;
    const composer=elements.find(e=>e.props.testID==='helper-composer');
    assert.ok(!all(scroll).includes(composer));
    const controls=all(composer).filter(e=>e.type==='TextInput'||e.type==='Pressable');
    assert.deepEqual(controls.map(e=>e.props.accessibilityLabel),zh?['旅行工具','行程或问题','发送']:['Travel tools','Your trip or question','Send']);
    for(const button of controls.filter(e=>e.type==='Pressable')){
      assert.equal(style(button).width,44);assert.equal(style(button).height,44);
    }
    assert.equal(style(controls[1]).minHeight,44);
    assert.equal(scroll.props.keyboardDismissMode,'interactive');
  }
});

test('the first iPhone planning step fills all six padded cards and clears space for Next',()=>{
  for(const zh of [false,true]){
    const {bindings,native,mount,ui}=host(zh,{width:402,height:874,dark:zh});
    const edges={position:'absolute',left:0,right:0,top:0,bottom:0};
    native.StyleSheet.absoluteFill=edges;
    const photos=load('imageSource.ts');
    const {PlanCities}=load('PlanCities.tsx',{...bindings,
      './imageSource':photos,'./DiscoverPhoto':{DiscoverPhoto:'Photo'},'./CitySearchHint':{},
      './prefectures':{cityLookup:()=>({})},'./cityGroups':{},
    });
    const screen=mount(PlanCities)({answers:{cities:[]},catalog:[]});
    const cards=all(screen).filter(el=>el.type==='Pressable');
    assert.equal(cards.length,6);
    for(const card of cards){
      assert.equal(style(card).padding,12);
      const photo=all(card).find(el=>el.type==='Photo');
      assert.deepEqual(style(photo),{...edges,width:'auto',height:'auto'});
    }
    // Before the change the bottom 7 points of the 52-point action were
    // below the tab bar. Four smaller gaps keep the full target above it.
    assert.ok(4*(ui.common.stack.gap-style(screen).gap)>=12);
  }
});
