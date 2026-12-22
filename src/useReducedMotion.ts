import {useEffect,useState} from 'react';
import {AccessibilityInfo,Platform} from 'react-native';

export function useReducedMotion(){
  const web=Platform.OS==='web';
  const [reduce,set]=useState(()=>!web||globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches!==false);
  useEffect(()=>{
    if(web){
      const media=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
      if(!media)return;
      const update=()=>set(media.matches);
      update();
      media.addEventListener?.('change',update);
      return ()=>media.removeEventListener?.('change',update);
    }
    let active=true;
    const listen=AccessibilityInfo.addEventListener('reduceMotionChanged',set);
    void AccessibilityInfo.isReduceMotionEnabled().then(v=>{if(active)set(v)}).catch(()=>{});
    return ()=>{active=false;listen.remove()};
  },[web]);
  return reduce;
}
