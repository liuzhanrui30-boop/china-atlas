import {createElement, useEffect, useRef, useState, type ReactNode} from 'react';
import {Platform, StyleSheet, View, type StyleProp, type ViewStyle} from 'react-native';
import {flushSync} from './flush';
import {useReducedMotion} from './useReducedMotion';
import {radius} from './themeTokens';

// Every animation in the app uses these durations and springs.
export const duration = {press: 120, small: 260, page: 400, hero: 480} as const;
const web = Platform.OS === 'web';
// On web both effects below use CSS. Avoid initializing Animated or its
// virtualized list wrappers when the map loads.
export const nativeMotion = Platform.OS === 'web' ? undefined :
  require('react-native') as Pick<typeof import('react-native'), 'Animated' | 'PanResponder'>;
const Animated = nativeMotion?.Animated;
const canvas = web && typeof document !== 'undefined';

// A damped spring written as a CSS easing curve. Browsers without linear() use the fallback.
function curve(damping: number, turns: number) {
  const root = Math.sqrt(1 - damping * damping), omega = turns * 2 * Math.PI, points: string[] = [];
  for (let i = 0; i <= 28; i++) {
    const t = i / 28;
    const value = 1 - Math.exp(-damping * omega * t) * (Math.cos(root * omega * t) + damping / root * Math.sin(root * omega * t));
    points.push(i === 28 ? '1' : value.toFixed(4));
  }
  return 'linear(' + points.join(',') + ')';
}
// moveTo sets data-move before the first snapshot and removes it after
// the last one. The resting bars don't need separate transition surfaces.
const css = `html[data-move] [data-page]{view-transition-name:page}html[data-move] [data-tabbar]{view-transition-name:tabbar}html[data-move] [data-topbar]{view-transition-name:topbar}
:root{--ease:cubic-bezier(.22,1,.36,1);--spring:var(--ease);--bounce:var(--ease)}
@supports(transition-timing-function:linear(0,1)){:root{--spring:${curve(.86, 1.35)};--bounce:${curve(.62, 1.9)}}}
*{-webkit-tap-highlight-color:transparent}
:focus{outline:none!important}
:root[data-keyboard] :focus-visible:not([role=dialog],[aria-modal=true],[data-dialog],[data-sheet],[tabindex="-1"]){outline:3px solid var(--accent)!important;outline-offset:-3px}
:root[data-keyboard] svg path[role=button]:focus-visible{stroke:var(--accent);vector-effect:non-scaling-stroke;stroke-width:3;outline:none!important}
input:focus,textarea:focus{border-color:var(--accent-line)}
@media(prefers-reduced-transparency:reduce){[data-search],[data-tabbar],[data-topbar]{background-color:var(--paper)!important}}
/* Clip at the frame and at the artwork's overscan. The input surface
   shares the frame's bounds. Keep the layer's transform at rest. */
[data-map-frame]{overflow:clip!important;contain:strict}
[data-map-layer]{contain:layout style;transform:translate3d(0,0,0)}
/* An inactive button retains its content without a box or focus target. */
button[data-marker]{position:absolute;display:flex;align-items:center;justify-content:center;cursor:pointer;border-radius:${radius.round}px;padding:0;margin:0;border:0;appearance:none;background:transparent}
button[data-marker][hidden]{display:none}
/* Each button keeps its 44px target. Above neighbouring transparent margins
   the middle 24px always belongs to this marker, even on a dense route. */
button[data-marker]::after{content:"";position:absolute;inset:0;margin:auto;width:24px;height:24px;z-index:1}
[data-discover-panel]{isolation:isolate}
/* The transparent spacer passes input to the map. A touch on the sheet can
   chain vertically from either rail, even close to the old half/full stops. */
[data-detents]{contain:strict;transform:none!important;overscroll-behavior-y:contain;scrollbar-width:none;pointer-events:none!important}
[data-detents]>div,[data-detents] [data-spacer]{pointer-events:none!important}
[data-detents] [data-live]{pointer-events:auto!important}
/* Let the scroll nodes handle the two rails without RN Web's additional
   translateZ on every nested ScrollView. */
[data-rail]{transform:none!important;touch-action:manipulation!important;overscroll-behavior-x:contain;overscroll-behavior-y:auto}
[data-snap]{scroll-snap-type:x mandatory;scroll-padding-inline:16px}
[data-snap] [data-photo-card]{scroll-snap-align:start}
/* Both rails and their cards have explicit dimensions. Keep the layout
   stable when a whole row crosses the bottom edge of the phone. */
[data-rail],[data-rail] [data-photo-card]{contain:strict}
/* Distant cards keep their layout, snap offsets and accessible controls.
   Paint them on approach or immediately when a control receives focus. */
[data-rail] [data-photo-card]{overflow:clip!important;transition-property:scale,background-color,border-color,box-shadow!important}
/* Only unloaded cards beyond the preload margin get this mark. Leave
   their named controls in the tab order. The decorative gradient and
   rounded clip can wait until approach or keyboard focus. */
[data-rail] [data-offrail]:not(:focus-within){opacity:0!important;border-radius:0!important}
[data-rail] [data-offrail]:not(:focus-within)>[aria-hidden=true]{display:none}
@media(hover:none){[data-rail] [data-photo-card],[data-rail] [data-photo-card] [role=button]{scale:none!important}}
[data-line=draw] path{stroke-dasharray:1;stroke-dashoffset:0}
[data-skeleton]{background-image:linear-gradient(100deg,transparent 30%,var(--glass-line) 50%,transparent 70%);background-size:240% 100%}
::view-transition-group(*){animation-duration:.4s;animation-timing-function:var(--ease)}
::view-transition-old(root),::view-transition-new(root){animation:none;mix-blend-mode:normal}
@media(prefers-reduced-motion:no-preference){
button,a,div[role=button],div[role=tab],div[role=checkbox],[role=radio],[data-card]{transition:scale .42s var(--bounce),background-color .22s ease,border-color .22s ease,opacity .2s ease,box-shadow .3s ease}
button:active:not([aria-disabled=true],[data-still]),div[role=button]:active:not([data-still]),div[role=tab]:active,[role=radio]:active{scale:.965;transition-duration:.12s;transition-timing-function:ease-out}
[data-card]:has(>button:active,>a:active){scale:.98;transition-duration:.14s}
[data-card]>button:active{scale:1!important}
@media(hover:hover){[data-card] img,[data-card] [data-zoom]{transition:scale .7s var(--ease)}[data-card]:hover img{scale:1.035}}
[data-thumb]{transition:transform .46s var(--spring),width .46s var(--spring),height .3s var(--ease)}
circle{transition:stroke-dasharray .7s var(--ease),stroke .3s ease}
[data-turn]{transition:transform .38s var(--spring)}
[data-fade]{transition:opacity .26s ease,translate .36s var(--ease)}
[data-sheet]{animation:sheet-up .5s var(--spring) both}
[data-dialog]{animation:dialog-in .36s var(--spring) both}
[data-scrim]{animation:fade-in .28s ease both}
[data-leave=sheet]{animation:sheet-away .24s cubic-bezier(.4,0,.9,.6) forwards}
[data-leave=dialog]{animation:dialog-away .2s ease forwards}
[data-leave=scrim]{animation:fade-out .22s ease forwards}
[data-pop]{animation:pop-in .42s var(--bounce) both}
/* The natural end state is identical. Release the scale/opacity effect
   after entry instead of retaining it across every subsequent map frame. */
[data-map-controls] [data-pop],[data-tabbar] [data-pop]{animation-fill-mode:backwards}
[data-rise]{animation:rise-in .52s var(--ease) both;animation-delay:calc(var(--order,0)*45ms)}
[data-roll]{animation:roll-in .34s var(--spring)}
[data-toast]{animation:toast-in .46s var(--bounce) both}
[data-check] svg :is(path,polyline){stroke-dasharray:32;animation:draw .34s .04s var(--ease) both}
[data-line=draw] path{animation:line-draw 1s .1s var(--ease) both}
[data-pulse]{animation:pulse 2.4s ease-out infinite}
[data-typing]>*{animation:typing 1.1s calc(var(--order,0)*140ms) ease-in-out infinite}
[data-skeleton]{animation:shimmer 1.5s linear infinite}
@supports(animation-timeline:view()){
[data-parallax]>img,[data-parallax]>div>img,[data-parallax]>[data-photo]{animation:parallax linear both;animation-timeline:scroll(nearest block);animation-range:0 380px}
[data-reveal]{animation:reveal linear both;animation-timeline:view(block);animation-range:entry 0% entry 42%}
}
html[data-move=push]::view-transition-new(page){animation:push-in .44s var(--ease) both;z-index:2}
html[data-move=push]::view-transition-old(page){animation:push-away .44s var(--ease) both}
html[data-move=pop]::view-transition-old(page){animation:pop-out .4s var(--ease) both;z-index:2}
html[data-move=pop]::view-transition-new(page){animation:pop-back .4s var(--ease) both}
html[data-move=tab]::view-transition-old(page){animation:fade-out .12s ease both}
html[data-move=tab]::view-transition-new(page){animation:tab-in .32s var(--ease) both}
html[data-move=hero]::view-transition-old(page){animation:fade-out .24s ease both}
html[data-move=hero]::view-transition-new(page){animation:fade-in .3s .06s ease both}
::view-transition-group(photo){animation-duration:.48s;animation-timing-function:var(--spring);border-radius:22px;overflow:clip;z-index:3}
::view-transition-old(photo),::view-transition-new(photo){height:100%;width:100%;object-fit:cover;overflow:clip}
}
@media(prefers-reduced-motion:reduce){::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation:none!important}[data-sheet],[data-dialog]{animation:fade-in .15s ease both}}
@keyframes sheet-up{from{translate:0 100%}}
@keyframes sheet-away{to{translate:0 100%}}
@keyframes dialog-away{to{opacity:0;scale:.95}}
@keyframes dialog-in{from{opacity:0;scale:.94;translate:0 14px}}
@keyframes fade-in{from{opacity:0}}
@keyframes fade-out{to{opacity:0}}
@keyframes pop-in{from{opacity:0;scale:.6}}
@keyframes rise-in{from{opacity:0;translate:0 18px}}
@keyframes roll-in{from{opacity:0;translate:0 .55em}}
@keyframes toast-in{from{opacity:0;scale:.86;translate:0 26px}}
@keyframes draw{from{stroke-dashoffset:32}to{stroke-dashoffset:0}}
@keyframes line-draw{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
@keyframes pulse{0%{scale:1;opacity:.5}70%,100%{scale:2.7;opacity:0}}
@keyframes typing{0%,60%,100%{opacity:.35;translate:0 0}30%{opacity:1;translate:0 -4px}}
@keyframes shimmer{from{background-position:120% 0}to{background-position:-120% 0}}
@keyframes parallax{to{translate:0 26%;scale:1.12}}
@keyframes reveal{from{opacity:.25;translate:0 26px;scale:.985}}
@keyframes push-in{from{translate:100% 0}}
@keyframes push-away{to{translate:-26% 0;filter:brightness(.86)}}
@keyframes pop-out{to{translate:100% 0}}
@keyframes pop-back{from{translate:-26% 0;filter:brightness(.86)}}
@keyframes tab-in{from{opacity:0;scale:.985}}`;
if (canvas && !document.getElementById('atlas-motion')) {
  const sheet = document.createElement('style');
  sheet.id = 'atlas-motion';
  sheet.textContent = css;
  document.head.append(sheet);
  // Text editors can match :focus-visible even on touch. Only keyboard
  // navigation opts in, including focus restored after closing a sheet.
  const root = document.documentElement;
  document.addEventListener('keydown', event => {
    if (event.key === 'Tab' || event.key === 'Escape' || event.key.startsWith('Arrow')) {
      if (!root.hasAttribute('data-keyboard')) root.dataset.keyboard = '';
    }
  }, true);
  document.addEventListener('pointerdown', () => { delete root.dataset.keyboard; }, true);
}

/** Adds data-* hooks for the rules above. Native views ignore them. */
export function mark(...names: (string | false | undefined)[]): object {
  if (!web) return {};
  const dataSet: Record<string, string> = {};
  for (const name of names) if (name) { const [key, value = ''] = name.split('='); dataSet[key!] = value; }
  return {dataSet};
}
/** Delay for item n of a list that rises into place. */
export const order = (n: number) => (web ? {'--order': String(Math.min(n, 9))} : {}) as ViewStyle;

export type Move = 'push' | 'pop' | 'tab';
type Transition = {finished: Promise<void>; ready: Promise<void>; updateCallbackDone: Promise<void>};
type Stage = Document & {startViewTransition?: (update: () => void) => Transition};
let photo: HTMLElement | undefined;
let turn = 0;
export const calm = () => !canvas || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches !== false;

/** Remember the photograph that was tapped, so the next page can grow out of it. */
export function pickPhoto(event: {currentTarget?: unknown; target?: unknown} | undefined) {
  if (!canvas) return;
  const node = event?.currentTarget ?? event?.target;
  const card = node instanceof HTMLElement ? node.closest<HTMLElement>('[data-photo-card]') ?? node : undefined;
  photo = card?.querySelector('img')?.parentElement ?? undefined;
}
/** Change the page. The browser animates between the two states; everything else just updates. */
export function moveTo(kind: Move, update: () => void) {
  const stage = canvas ? document as Stage : undefined;
  const from = photo;
  photo = undefined;
  if (!stage?.startViewTransition || calm() || document.visibilityState !== 'visible') { update(); return; }
  const root = document.documentElement, id = ++turn;
  const shared = kind === 'push' && from?.isConnected && innerWidth < 945 ? from : undefined;
  if (shared) shared.style.setProperty('view-transition-name', 'photo');
  root.dataset.move = shared ? 'hero' : kind;
  const transition = stage.startViewTransition(() => {
    shared?.style.removeProperty('view-transition-name');
    flushSync(update);
    if (shared) document.querySelector<HTMLElement>('[data-hero]')?.style.setProperty('view-transition-name', 'photo');
  });
  transition.ready.catch(() => {});
  transition.updateCallbackDone.catch(() => {});
  void transition.finished.catch(() => {}).then(() => {
    if (shared) document.querySelector<HTMLElement>('[data-hero]')?.style.removeProperty('view-transition-name');
    if (id === turn) delete root.dataset.move;
  });
}

/** Native entrance: the browser versions are CSS above. */
export function Rise({children, index = 0, style}: {children: ReactNode; index?: number; style?: StyleProp<ViewStyle>}) {
  const reduce = useReducedMotion();
  const value = useRef(Animated && new Animated.Value(0)).current;
  useEffect(() => {
    if (!Animated || !value) return;
    if (reduce) { value.setValue(1); return; }
    const spring = Animated.spring(value, {toValue: 1, damping: 22, stiffness: 190, delay: Math.min(index, 9) * 45, useNativeDriver: true});
    spring.start();
    return () => spring.stop();
  }, [reduce, value]);
  if (!Animated || !value) return createElement(View, {...mark('rise'), style: [order(index), style]}, children);
  return createElement(Animated.View, {style: [{opacity: value, transform: [{translateY: value.interpolate({inputRange: [0, 1], outputRange: [18, 0]})}]}, style]}, children);
}

/** The highlight that slides between segments and tabs. */
export function Thumb({x, y = 0, width, height, style}: {x: number; y?: number; width: number; height: number; style?: StyleProp<ViewStyle>}) {
  const reduce = useReducedMotion();
  const left = useRef(Animated && new Animated.Value(x)).current, span = useRef(Animated && new Animated.Value(width)).current;
  useEffect(() => {
    if (!Animated || !left || !span) return;
    if (reduce) { left.setValue(x); span.setValue(width); return; }
    const settings = {damping: 24, stiffness: 260, useNativeDriver: false};
    const move = Animated.parallel([Animated.spring(left, {toValue: x, ...settings}), Animated.spring(span, {toValue: width, ...settings})]);
    move.start();
    return () => move.stop();
  }, [x, width, reduce, left, span]);
  const base = [StyleSheet.absoluteFill, {right: undefined, bottom: undefined, top: y, height}, style] as const;
  if (!Animated || !left || !span) return createElement(View, {...mark('thumb'), 'aria-hidden': true, pointerEvents: 'none', style: [...base, {width, transform: [{translateX: x}]}]} as object);
  return createElement(Animated.View, {pointerEvents: 'none', style: [...base, {width: span, transform: [{translateX: left}]}]});
}

/** True once content has scrolled past the point. Re-renders only when it changes. */
export function usePast(limit: number) {
  const [past, set] = useState(false);
  const now = useRef(false);
  const report = (y: number) => {
    const next = y > limit;
    if (next !== now.current) { now.current = next; set(next); }
  };
  return [past, report] as const;
}
