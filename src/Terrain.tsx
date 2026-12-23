import {memo, useEffect, useRef} from 'react';
import {Image, Platform, StyleSheet, View} from 'react-native';
import {palette} from './theme';
import {tokens} from './themeTokens';
import {imageSource, type PhotoSource} from './imageSource';

const terrain: PhotoSource = require('../assets/terrain.jpg');

// Keep the web night colours, but rasterize the relief once, outside the gesture.
// Native and browsers without canvas filters already have a dark veil.
function NightRelief() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current, host = canvas?.parentElement;
    if (!canvas || !host) return;
    const media = matchMedia('(prefers-color-scheme: dark)');
    const root = document.documentElement;
    let rendered = false;
    const update = () => {
      const dark = root.dataset.theme ? root.dataset.theme === 'dark' : media.matches;
      canvas.hidden = !dark;
      if (!dark || rendered) return;
      const image = host.querySelector('img');
      if (!image?.complete || !image.naturalWidth) return;
      const context = canvas.getContext('2d');
      if (!context || !('filter' in context)) return;
      canvas.width = image.naturalWidth;
      canvas.height = image.naturalHeight;
      context.filter = 'invert(1) hue-rotate(180deg) saturate(.8) brightness(.95) contrast(.92)';
      context.drawImage(image, 0, 0);
      rendered = true;
    };
    const observer = new MutationObserver(update);
    observer.observe(root, {attributes: true, attributeFilter: ['data-theme']});
    media.addEventListener('change', update);
    host.addEventListener('load', update, true);
    update();
    return () => {
      observer.disconnect();
      media.removeEventListener('change', update);
      host.removeEventListener('load', update, true);
    };
  }, []);
  return <canvas ref={ref} aria-hidden hidden style={{position: 'absolute', inset: 0, width: '100%', height: '100%', backgroundColor: tokens.mapVeil[1]}}/>;
}

export const Terrain = memo(function Terrain({x, y, scale}: {x: number; y: number; scale: number}) {
  return <View pointerEvents="none" style={{position: 'absolute', width: 1390 * scale, height: 856 * scale,
    left: (-334 - x) * scale, top: (-228 - y) * scale}}>
    {Platform.OS === 'web' && typeof terrain !== 'number' ?
      <img alt="" draggable={false} src={typeof terrain === 'string' ? terrain : terrain.uri}
        style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}}/> :
      <Image source={imageSource(terrain)} resizeMode="stretch" style={[StyleSheet.absoluteFill, {width: '100%', height: '100%'}]}/>}

    {Platform.OS === 'web' ? <NightRelief/> : <View style={[StyleSheet.absoluteFill, {backgroundColor: palette.mapVeil}]}/>}
  </View>;
});
