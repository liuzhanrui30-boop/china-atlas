import {useEffect, useState, type ComponentType} from 'react';
import {View} from 'react-native';
import {chunk, type ChunkGroup} from './chunks';
import {useLanguage} from './language';
import {EmptyState, Sheet, Skeleton} from './ui';

type Loader<P> = () => Promise<ComponentType<P>>;
type Lazy<P> = ComponentType<P> & {preload: () => Promise<unknown>};

function Placeholder() {
  return <View testID="atlas-page-loading" accessibilityLabel={useLanguage()==='zh'?'正在加载…':'Loading…'} accessibilityRole="progressbar" style={{gap: 16, paddingVertical: 8}}>
    <Skeleton height={34} width="56%"/>
    <Skeleton height={210} round={22}/>
    <Skeleton height={20} width="82%"/>
    <Skeleton height={20} width="64%"/>
    <Skeleton height={132} round={22}/>
  </View>;
}

/** Loads a screen when it is first opened. Once it is here, it renders without a gap. */
export function lazyPage<P extends object>(load: Loader<P>, sheet = false, group?: ChunkGroup): Lazy<P> {
  let Screen: ComponentType<P> | undefined, pending: Promise<unknown> | undefined;
  const preload = () => pending ??= chunk(load,group).then(found => { Screen = found; }).catch(error => { pending = undefined; throw error; });
  function Page(props: P) {
    const zh = useLanguage() === 'zh';
    const [, ready] = useState(!!Screen);
    const [failed, fail] = useState(false);
    const [attempt, retry] = useState(0);
    useEffect(() => {
      if (Screen) return;
      let open = true;
      preload().then(() => { if (open) ready(true); }, () => { if (open) fail(true); });
      return () => { open = false; };
    }, [attempt]);
    if (Screen) return <Screen {...props}/>;
    if (!failed) return sheet ? null : <Placeholder/>;
    const problem = <EmptyState icon="disconnected" title={zh ? '页面未能加载' : 'Couldn’t load this page'}
      detail={zh ? '请检查网络后重试。已保存的行程不受影响。' : 'Check your connection and try again. Your saved trips are safe.'}
      action={{label: zh ? '重试' : 'Try again', onPress: () => { fail(false); retry(n => n + 1); }}}/>;
    const close = (props as {onClose?: () => void}).onClose;
    return sheet && close ? <Sheet title={zh ? '暂时无法打开' : 'Couldn’t open'} onClose={close}>{problem}</Sheet> : problem;
  }
  Page.preload = preload;
  return Page;
}
