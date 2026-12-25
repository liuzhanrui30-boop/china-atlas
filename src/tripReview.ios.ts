import {requireOptionalNativeModule} from 'expo';
import * as SecureStore from 'expo-secure-store';
import {useLayoutEffect,useRef} from 'react';
import {AppState} from 'react-native';
import {membershipBusy,recentMembership} from './membershipActivity';
import {firstOpen,reviewGate} from './tripCompletion';

type Review={isOnline:()=>Promise<boolean>;requestReview:()=>Promise<void>};
const bridge=requireOptionalNativeModule<Review>('AtlasStoreReview');
const options={keychainAccessible:SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY};
const device={
  read:(key:string)=>SecureStore.getItem('china-atlas.'+key,options),
  write:(key:string,value:string)=>SecureStore.setItem('china-atlas.'+key,value,options),
};
export const recordFirstOpen=()=>firstOpen(device,Date.now());
const ask=reviewGate(device,async()=>!!bridge&&await bridge.isOnline(),async()=>{await bridge?.requestReview()});

export function useTripReview(blocked:boolean){
  const generation=useRef(0);
  useLayoutEffect(()=>{
    const listener=AppState.addEventListener('change',()=>{generation.current++});
    return ()=>{generation.current++;listener.remove()};
  },[blocked]);
  return (finished=true)=>{
    const event=++generation.current;
    if(finished&&!blocked)void ask(()=>generation.current===event&&AppState.currentState==='active'&&
      !membershipBusy()&&!recentMembership());
  };
}
