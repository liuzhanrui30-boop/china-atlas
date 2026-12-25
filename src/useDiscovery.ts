import {useEffect} from 'react';
import {AppState, Platform} from 'react-native';
import {plannerAccess, restoreAccount, useAccount} from './account';
import {chunk} from './chunks';
import {planURL} from './endpoints';

const browser = Platform.OS === 'web';

// Both the initial map and the full application need the same account-aware status.
export function useDiscovery(handoff = false) {
  const account = useAccount();
  const {restoring} = account;
  const waitForAccount=browser&&restoring;
  useEffect(()=>{
    if(waitForAccount)return;
    const check=()=>void chunk(()=>import('./providerAccess')).then(m=>
      m.discoverProviders(planURL,browser?()=>plannerAccess(planURL):undefined)).catch(()=>{});
    if (!handoff) check();
    const listener=AppState.addEventListener('change',state=>{if(state==='active')check()});
    if(browser)window.addEventListener('online',check);
    return ()=>{listener.remove();if(browser)window.removeEventListener('online',check)};
  },[waitForAccount]);

  useEffect(()=>{void restoreAccount()},[]);
  return account;
}
