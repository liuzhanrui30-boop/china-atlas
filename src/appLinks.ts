import {useEffect, useState} from 'react';
import {Linking} from 'react-native';
import {incomingLink, type IncomingLink} from './guideLinks';

export function useAppLink() {
  const [link, set] = useState<IncomingLink>();
  useEffect(() => {
    let initial = true;
    const open = (url:string) => {
      const next = incomingLink(url);
      if (next) set(next);
    };
    const subscription = Linking.addEventListener('url', ({url}) => {
      initial = false;
      open(url);
    });
    void Linking.getInitialURL().then(url => { if (initial && url) open(url); }).catch(() => {});
    return () => { initial = false; subscription.remove(); };
  }, []);
  return link;
}
