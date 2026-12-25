import {useEffect, useState} from 'react';
import {chineseReady, loadChinese} from './dictionary';

// English queries use the local catalogue. Rebuild the index once when a
// Chinese query first needs translated aliases, including after reconnection.
export function useChineseSearch(query: string) {
  const [ready, setReady] = useState(chineseReady);
  const needed = /\p{Script=Han}/u.test(query);
  useEffect(() => {
    if (ready || !needed) return;
    let active = true;
    const load = () => void loadChinese().then(() => { if (active) setReady(true); }, () => {});
    load();
    if (typeof window !== 'undefined') window.addEventListener?.('online', load);
    return () => {
      active = false;
      if (typeof window !== 'undefined') window.removeEventListener?.('online', load);
    };
  }, [ready, needed]);
  return ready;
}
