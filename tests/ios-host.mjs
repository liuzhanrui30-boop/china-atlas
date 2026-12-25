import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {compileFunction} from 'node:vm';
import React from 'react';
import ts from 'typescript';
import {toChinese} from '../src/language.ts';
import {tokens,size,spacing,radius} from '../src/themeTokens.ts';

const compiled=new Map();
// Substitute native hosts, not application logic. Match Expo's iOS replacement
// of EXPO_OS without changing global process state in the test runner.
export function load(file,bindings={},fetch=()=>assert.fail('Unexpected network request')){
  const url=new URL('../src/'+file,import.meta.url),local=createRequire(url);
  if(!compiled.has(file)){
    const {outputText}=ts.transpileModule(readFileSync(url,'utf8'),{fileName:file,compilerOptions:{
      target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.ReactJSX,
    }});
    compiled.set(file,compileFunction(outputText,['exports','require','process','fetch','requestAnimationFrame'],{filename:file}));
  }
  const result={};
  compiled.get(file)(result,id=>Object.hasOwn(bindings,id)?bindings[id]:local(id),
    {env:{EXPO_OS:'ios'}},fetch,()=>1);
  return result;
}

export function host(zh=false,{width=390,height=844,fontScale=1,dark=false,reduce=true}={}){
  let cursor,slots;
  const hooks={
    ...React,
    useState(initial){
      const values=slots,i=cursor++;
      if(!(i in values))values[i]=typeof initial==='function'?initial():initial;
      return [values[i],value=>{values[i]=typeof value==='function'?value(values[i]):value}];
    },
    useRef:value=>hooks.useState(()=>({current:value}))[0],
    useMemo:compute=>compute(),useCallback:callback=>callback,useContext:context=>context._currentValue,
    useSyncExternalStore:(_,snapshot)=>snapshot(),
    useEffect(effect,deps){
      const i=cursor++,old=slots[i];
      if(!old||!deps||deps.some((value,j)=>!Object.is(value,old.deps[j]))){
        old?.cleanup?.();
        slots[i]={deps,cleanup:effect()};
      }
    },
    useLayoutEffect:(...args)=>hooks.useEffect(...args),
  };
  function mount(component){
    const state=[];
    const render=(props={})=>{slots=state;cursor=0;return component(props)};
    render.unmount=()=>state.forEach(slot=>slot?.cleanup?.());
    return render;
  }
  const events=[],dimensions={width,height,fontScale},insets={top:47,left:0,right:0,bottom:34};
  const native={
    Platform:{OS:'ios'},StyleSheet:{create:s=>s,absoluteFill:{position:'absolute'},hairlineWidth:1},
    Keyboard:{visible:false,isVisible:()=>native.Keyboard.visible,dismiss(){this.visible=false;events.push('dismiss')}},
    Appearance:{getColorScheme:()=>dark?'dark':'light',setColorScheme:v=>events.push(v)},
    AccessibilityInfo:{sendAccessibilityEvent:(node,event)=>events.push([node,event])},
    PanResponder:{create:panHandlers=>({panHandlers})},useWindowDimensions:()=>dimensions,
    Animated:{Value:class{interpolate(){return 1}setValue(v){this.value=v}},View:'AnimatedView',
      spring:()=>({start:()=>events.push('spring')}),timing:()=>({start:fn=>{events.push('timing');fn()}})},
    ...Object.fromEntries(['Modal','Pressable','View','Image','Text','TextInput','KeyboardAvoidingView','ScrollView','StatusBar'].map(s=>[s,s])),
  };
  const t=zh?toChinese:s=>s;
  const bindings={react:hooks,'react-native':native,'react-native-safe-area-context':{useSafeAreaInsets:()=>insets},
    './language':{useLanguage:()=>zh?'zh':'en',useTranslate:()=>t,toChinese},
    './motion':{mark:()=>({}),order:()=>({}),Thumb:'Thumb',calm:()=>reduce},
    './theme':{isDark:()=>dark,palette:Object.fromEntries(Object.entries(tokens).map(([k,v])=>[k,v[dark?1:0]])),size,spacing,radius},
    './icons':{},'react-native-svg':{},'./useSheetFocus':{useSheetFocus:()=>null},'./useReducedMotion':{useReducedMotion:()=>reduce},
    './passDates':load('passDates.ts'),'./terms':load('terms.ts'),
  };
  const ui=load('ui.tsx',bindings);
  bindings['./ui']=ui;
  return {mount,ui,bindings,events,insets,dimensions,native,t};
}

export function all(node){
  if(Array.isArray(node))return node.flatMap(all);
  return React.isValidElement(node)?[node,...all(node.props.children)]:[];
}
export function press(root,caption){
  const item=all(root).find(e=>e.props.children===caption&&e.props.onPress);
  assert.ok(item&&!item.props.disabled,caption);
  item.props.onPress();
}
export function text(root){
  return all(root).flatMap(e=>[e.props.children,e.props.title,e.props.label,e.props.accessibilityLabel,
    e.props.accessibilityHint,e.props.placeholder,e.props.href,e.props.detail]).flat()
    .filter(value=>typeof value==='string').join('\n');
}
export const style=(el,pressed=false)=>Object.assign({},...[typeof el.props.style==='function'?
  el.props.style({pressed}):el.props.style].flat(5).filter(Boolean));
