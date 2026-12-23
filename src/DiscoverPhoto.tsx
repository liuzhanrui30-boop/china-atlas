import {useEffect, useRef, useState, type ComponentRef} from 'react';
import {Image, Platform, StyleSheet, View} from 'react-native';
import {chunk} from './chunks';
import type {Cover} from './discoverMedia';
import {imageSource, type PhotoSource} from './imageSource';

const web = Platform.OS === 'web';
const classic: PhotoSource = require('../assets/sights/great-wall.jpg');
let media: Promise<typeof import('./discoverMedia')> | undefined;

// The first route can paint without the full guide photo registry. Keep one
// card ahead on the web and a bounded window of native image views on iOS.
export function DiscoverPhoto({cover, width, height, near = true}: {
  cover: Cover; width: number; height: number; near?: boolean;
}) {
  const host = useRef<ComponentRef<typeof View>>(null);
  const first = 'route' in cover && cover.route.cover === 'palace';
  const [catalog, setCatalog] = useState<typeof import('./discoverMedia')>();
  useEffect(() => {
    if (first || catalog || !web && !near) return;
    let active = true;
    const load = () => {
      media ??= chunk(() => import('./discoverMedia')).catch(error => { media = undefined; throw error; });
      void media.then(file => { if (active) setCatalog(file); }).catch(() => {
        if (active && web) window.addEventListener('online', load, {once: true});
      });
    };
    let observer: IntersectionObserver | undefined;
    if (web && host.current && typeof IntersectionObserver !== 'undefined') {
      // Only horizontal progress changes which covers a rail needs. The
      // panel moving vertically must not mount a row of images at once.
      const card = host.current as unknown as Element;
      const root = card.closest('[data-rail]');
      observer = new IntersectionObserver(entries => {
        if (!entries.some(e => e.isIntersecting)) return;
        observer?.disconnect();
        load();
      }, {root, rootMargin: root ? '0px 300px' : '180px'});
      observer.observe(card);
    } else load();
    return () => {
      active = false;
      observer?.disconnect();
      if (web) window.removeEventListener('online', load);
    };
  }, [first, near, catalog]);
  const source = first ? classic : catalog?.coverSource(cover);
  return <View ref={host} pointerEvents="none" style={StyleSheet.absoluteFill}>
    {source != null && (web && typeof source !== 'number' ?
      <img alt="" draggable={false} loading="lazy" decoding="async" width={width} height={height}
        src={typeof source === 'string' ? source : source.uri} style={{width: '100%', height: '100%', objectFit: 'cover'}}/> :
      (web || near) && <Image accessible={false} source={imageSource(source)} resizeMethod="resize" resizeMode="cover" style={[StyleSheet.absoluteFill, {width: '100%', height: '100%'}]}/>)}
  </View>;
}
