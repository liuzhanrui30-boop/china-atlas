import {useEffect} from 'react';
import {AppState, Platform} from 'react-native';
import {plannerAccess, restoreAccount, retryAccount, useAccount} from './account';
import {chunk} from './chunks';
import {planURL} from './endpoints';

const browser = Platform.OS === 'web';
// The map and full app mount separately in the same document. A handoff
// can happen while the first map is still waiting for the provider chunk.
let discoveryStarted = false;

// Both the initial map and the full application need the same account-aware status.
export function useDiscovery(handoff = false, afterPaint?: Promise<void>) {
  const account = useAccount();
  // An unreachable saved key is still pending. Only a completed read or
  // a definitive rejection lets the app choose signed or guest status.
  const waitForAccount = account.restoring || account.offline;
  useEffect(() => {
    let active = true, painted = !afterPaint, pending = false;
    const check = () => {
      // A reconnect or foreground event during startup joins the initial check.
      if (!painted) { pending = true; return; }
      if (waitForAccount) {
        void retryAccount()?.catch(() => {});
        return;
      }
      void chunk(() => import('./providerAccess'), 'start').then(m => {
        if (!active) return;
        discoveryStarted = true;
        return m.discoverProviders(planURL, () => plannerAccess(planURL), Platform.OS);
      }).catch(() => {});
    };
    if (afterPaint) void afterPaint.then(() => {
      painted = true;
      if (active && pending) check();
    });
    if (waitForAccount) discoveryStarted = false;
    else if (!handoff || !discoveryStarted) check();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') check(); });
    if (browser) window.addEventListener('online', check);
    return () => {
      active = false;
      listener.remove();
      if (browser) window.removeEventListener('online', check);
    };
  }, [waitForAccount, handoff, afterPaint]);

  // StoreKit listens from launch, even before an account has been restored.
  // On Play, check owned purchases only for a signed-in traveller.
  useEffect(()=>{
    if(Platform.OS==='web'||Platform.OS==='android'&&!account.snapshot)return;
    const verify=()=>{void chunk(()=>import('./membershipClient')).then(m=>m.checkOnOpen()).catch(()=>{})};
    verify();
    const listener=AppState.addEventListener('change',s=>{if(s==='active')verify()});
    return ()=>listener.remove();
  },[account.snapshot?.room]);
  useEffect(()=>{void restoreAccount()},[]);
  return account;
}
