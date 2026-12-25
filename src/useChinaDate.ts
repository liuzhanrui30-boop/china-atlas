import {useEffect,useState} from 'react';
import {AppState} from 'react-native';
import {chinaDate} from './dateText';

export function useChinaDate(){
  const [date,refresh]=useState(()=>chinaDate());
  useEffect(()=>{
    const sync=()=>refresh(chinaDate());
    const timer=setInterval(sync,30000);
    const subscription=AppState.addEventListener('change',state=>{if(state==='active')sync()});
    return ()=>{clearInterval(timer);subscription.remove()};
  },[]);
  return date;
}
