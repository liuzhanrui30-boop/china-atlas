import {useEffect,useState} from 'react';
import {Platform} from 'react-native';

const web=Platform.OS==='web'&&typeof window!=='undefined';
function restored(key:string,count:number){
  const current=web&&history.state?.atlasDay;
  return current?.key===key&&Number.isInteger(current.index)&&current.index>=0&&current.index<count?current.index as number:undefined;
}

// Day arrows replace the open day, so Back returns directly to the day list.
// Only the trip key and ordinal are stored in history, never a trip or address.
export function useDayPage(key:string,count:number,initial?:()=>number|undefined){
  const [selected,set]=useState(()=>restored(key,count)??initial?.());
  useEffect(()=>{
    if(!web)return;
    const pop=()=>set(restored(key,count));
    window.addEventListener('popstate',pop);
    return ()=>window.removeEventListener('popstate',pop);
  },[key,count]);
  function show(index?:number){
    if(web){
      const open=history.state?.atlasDay?.key===key;
      if(index===undefined){
        if(open){history.back();return;}
      }else{
        const state={...history.state,atlasDay:{key,index}};
        if(open)history.replaceState(state,'');
        else history.pushState(state,'');
      }
    }
    set(index);
  }
  return [selected===undefined?undefined:Math.min(selected,count-1),show] as const;
}
