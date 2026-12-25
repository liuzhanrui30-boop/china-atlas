import {useEffect, useRef, useState, type ComponentRef, type ReactNode} from 'react';
import {Image, Platform, StyleSheet, View, type ViewStyle} from 'react-native';
import {chunk} from './chunks';
import type {CardPhoto, Cover} from './discoverMedia';
import {imageSource, type PhotoSource} from './imageSource';
import {useLanguage} from './language';
import {waitForCover} from './railPhotos';

const web = Platform.OS === 'web';
const classic: PhotoSource = require('../assets/sights/great-wall.jpg');
let media: Promise<typeof import('./discoverMedia')> | undefined;

// The first route can paint without the full guide photo registry.
export function DiscoverPhoto({cover, width, height, near = true, style, children, full}: {
  cover: Cover; width?: number; height?: number; near?: boolean; style?: ViewStyle; children?: ReactNode; full?: boolean;
}) {
  const host = useRef<ComponentRef<typeof View>>(null);
  const zh = useLanguage() === 'zh';
  const first = 'route' in cover && cover.route.cover === 'palace' && cover.scheduled === undefined && !!width;
  const key = 'city' in cover ? cover.city : 'place' in cover ? cover.place.id :
    'route' in cover ? cover.route.cover + '/' + cover.scheduled : cover.region + '/' + cover.photo;
  const [loaded, set] = useState<{key: string; photo?: CardPhoto}>();
  const photo = loaded?.key === key ? loaded.photo : undefined;
  useEffect(() => {
    if (first || loaded?.key === key || !web && !near) return;
    let active = true;
    let stop: (() => void) | undefined;
    const load = () => {
      media ??= chunk(() => import('./discoverMedia')).catch(error => { media = undefined; throw error; });
      void media.then(file => {
        if (!active) return;
        const hostElement = web ? host.current as unknown as HTMLElement : undefined;
        stop = file.whenVisible(hostElement,
          () => file.cardPhoto(cover, web && !full ? process.env.EXPO_PUBLIC_PAGES_BASE : undefined),
          photo => set({key, photo}));
      }).catch(() => {
        if (active && web) window.addEventListener('online', load, {once: true});
      });
    };
    const cancel = web && host.current ? waitForCover(host.current as unknown as HTMLElement, load) : load();
    return () => {
      active = false;
      stop?.();
      cancel?.();
      if (web) window.removeEventListener('online', load);
    };
  }, [first, near, loaded, key, width, full]);
  const source = first ? classic : photo?.source;
  const caption = zh ? photo?.captionZh : photo?.captionEn;
  const objectPosition = photo?.focus?.map(n => n + '%').join(' ');
  return <View ref={host} pointerEvents="none" testID={web && !first && loaded?.key !== key ? 'pending-card-photo' : undefined}
    style={style ? [style, {overflow: 'hidden'}] : StyleSheet.absoluteFill}>
    {source == null ? children : web && typeof source !== 'number' ?
      <img alt={caption ?? ''} draggable={false} decoding="async" width={width} height={height}
        onError={first ? undefined : () => set({key})}
        src={typeof source === 'string' ? source : source.uri} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition}}/> :
      (web || near) && <Image accessible={!!caption} accessibilityLabel={caption} source={imageSource(source)}
        resizeMethod="resize" resizeMode="cover" style={[StyleSheet.absoluteFill, {width: '100%', height: '100%'}]}/>}
  </View>;
}
