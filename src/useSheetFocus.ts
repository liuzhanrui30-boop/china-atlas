import {useLayoutEffect,useRef,type ComponentRef} from 'react';
import {Platform,type View} from 'react-native';

type Layer={portal:HTMLElement;trigger:HTMLElement|null};
const layers:Layer[]=[];
const hidden=new Map<HTMLElement,{inert:boolean;aria:string|null}>();

// RN Web creates a portal for every native Modal. Keep only the top portal
// interactive, including for assistive technologies that ignore aria-modal.
function updateLayers(){
  const active=layers.at(-1)?.portal;
  const root=document.getElementById('root');
  const below=new Set(layers.slice(0,-1).map(l=>l.portal));
  if(active&&root&&!root.contains(active))below.add(root);
  for(const [node,state] of hidden){
    if(below.has(node))continue;
    node.inert=state.inert;
    if(state.aria===null)node.removeAttribute('aria-hidden');
    else node.setAttribute('aria-hidden',state.aria);
    hidden.delete(node);
  }
  for(const node of below){
    if(hidden.has(node))continue;
    hidden.set(node,{inert:node.inert,aria:node.getAttribute('aria-hidden')});
    node.inert=true;
    node.setAttribute('aria-hidden','true');
  }
}

export function useSheetFocus(title:string){
  const ref=useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(()=>{
    if(Platform.OS!=='web'||typeof document==='undefined'||!ref.current)return;
    let portal=ref.current as unknown as HTMLElement;
    while(portal.parentElement&&portal.parentElement!==document.body)portal=portal.parentElement;
    if(portal.id==='root'||!portal.parentElement)return;
    const layer:Layer={portal,trigger:document.activeElement instanceof HTMLElement?document.activeElement:null};
    layers.push(layer);
    // Give the framework a chance to capture the previous focus first.
    queueMicrotask(updateLayers);
    return ()=>{
      const index=layers.indexOf(layer);
      if(index!==-1)layers.splice(index,1);
      updateLayers();
      queueMicrotask(()=>{
        const parent=layers.at(-1)?.portal;
        if(layer.trigger?.isConnected&&(!parent||parent.contains(layer.trigger)))layer.trigger.focus({preventScroll:true});
      });
    };
  },[]);
  useLayoutEffect(()=>{
    if(Platform.OS!=='web'||!ref.current)return;
    const node=ref.current as unknown as HTMLElement;
    node.parentElement?.closest('[aria-modal="true"]')?.setAttribute('aria-label',title);
  },[title]);
  return ref;
}
