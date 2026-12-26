import {useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode} from 'react';
import {Image, Platform, StyleSheet, View, type ViewStyle} from 'react-native';
import {cardPreview, whenVisible} from './cardMedia';
import {afterHomePaint, afterHomePhotos, chunk} from './chunks';
import type {CardPhoto, Cover} from './discoverMedia';
import {imageSource, type PhotoSource} from './imageSource';
import {useLanguage} from './language';
import {waitForCover} from './railPhotos';
import {palette} from './theme';

const web = Platform.OS === 'web';
const homeCovers = web && typeof document !== 'undefined'
  ? Array.from(document.querySelectorAll<HTMLImageElement>('[data-home-cover]'), img => ({
      source: img.getAttribute('src')!, captionEn: img.dataset.en, captionZh: img.dataset.zh,
      focus: img.dataset.focus?.split(',').map(Number),
    })) : [];
const classic: PhotoSource = require('../assets/sights/great-wall.jpg');
let media: Promise<typeof import('./discoverMedia')> | undefined;

function registry() {
  return media ??= chunk(() => import('./discoverMedia'), 'start').catch(error => { media = undefined; throw error; });
}

async function readCard(cover: Cover, full: boolean, wall: boolean): Promise<CardPhoto | undefined> {
  await afterHomePhotos();
  if (!full) await afterHomePaint();
  if (wall) return {source: classic};
  const base = web && !full ? process.env.EXPO_PUBLIC_PAGES_BASE : undefined;
  if (base && ('city' in cover || 'theme' in cover)) {
    const card = await cardPreview(base, 'city' in cover ? 'city/' + cover.city : 'theme/' + cover.theme);
    if (card) return card;
    // Retry online instead of substituting an unrelated city cover.
    if ('theme' in cover) throw Error('Theme preview unavailable');
    const source = (await registry()).coverSource(cover);
    return source == null ? undefined : {source};
  }
  return (await registry()).cardPhoto(cover, base);
}

export function DiscoverPhoto({cover, width, height, near = true, style, children, full = false, homeIndex}: {
  homeIndex?: number;
  cover: Cover; width?: number; height?: number; near?: boolean; style?: ViewStyle; children?: ReactNode; full?: boolean;
}) {
  const host = useRef<ComponentRef<typeof View>>(null);
  const zh = useLanguage() === 'zh';
  const wall = 'route' in cover && (cover.scheduled === 'great-wall' ||
    cover.route.cover === 'palace' && cover.scheduled === undefined);
  // The first Discover card and the open route header are already in view.
  const first = wall && (full || !!width);
  const key = 'theme' in cover ? 'theme-' + cover.theme :
    'city' in cover ? 'city-' + cover.city : 'place' in cover ? 'place-' + cover.place.id :
    'route' in cover ? 'route-' + cover.route.cover + '-' + (cover.scheduled === undefined ? 'default' : cover.scheduled ?? 'city') :
      'region-' + cover.region + '-' + (cover.photo ?? 'first');
  const [loaded, set] = useState<{key: string; photo?: CardPhoto}>();
  const [retry, setRetry] = useState(false);
  const preview = !retry && homeIndex !== undefined ? homeCovers[homeIndex] : undefined;
  const photo = preview ?? (loaded?.key === key ? loaded.photo : undefined);
  useLayoutEffect(() => {
    if (preview || first || loaded?.key === key || !web && !near) return;
    const element = web ? host.current as unknown as HTMLElement : undefined;
    let stop: (() => void) | undefined;
    const load = () => {
      stop = whenVisible(element, async () => ({key, photo: await readCard(cover, full, wall)}), result => {
        if (result) set(result);
        else if (children) set({key});
        else if (web) window.addEventListener('online', load, {once: true});
      });
    };
    const cancel = element ? waitForCover(element, load) : load();
    return () => {
      stop?.();
      cancel?.();
      if (web) window.removeEventListener('online', load);
    };
  }, [preview, first, near, loaded, key, width, full, wall]);
  const source = preview?.source ?? (first ? classic : photo?.source);
  const caption = zh ? photo?.captionZh : photo?.captionEn;
  const objectPosition = photo?.focus?.map(n => n + '%').join(' ');
  return <View ref={host} pointerEvents="none" testID={'card-photo-' + key}
    style={[style ?? StyleSheet.absoluteFill, {overflow: 'hidden', backgroundColor: palette.photoLoading}]}>
    {source == null ? loaded?.key === key && children : web && typeof source !== 'number' ?
      <img alt={caption ?? ''} draggable={false} decoding="async" width={width} height={height}
        onError={preview ? () => setRetry(true) : first ? undefined : () => set({key})}
        src={typeof source === 'string' ? source : source.uri} style={{width: '100%', height: '100%', objectFit: 'cover', objectPosition}}/> :
      (web || near) && <Image accessible={!!caption} accessibilityLabel={caption} source={imageSource(source)}
        onError={children ? () => set({key}) : undefined}
        resizeMethod="resize" resizeMode="cover" style={[StyleSheet.absoluteFill, {width: '100%', height: '100%'}]}/>}
  </View>;
}
