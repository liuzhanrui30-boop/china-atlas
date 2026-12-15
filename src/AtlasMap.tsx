import { useEffect, useMemo, useRef, useState, type PointerEvent as WebPointer } from 'react';
import { PanResponder, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import Svg, { Circle, Defs, G, Path, Pattern, Rect } from 'react-native-svg';
import geography from '../assets/map.json';
import { cityIds, classicCities, cities } from './catalog';
import { useTranslate } from './language';
import { cityPoint, markerKey } from './mapCities';
import { tripRoute, type Trip } from './planner';
import { regions } from './regions';
import { Button, common, Icon, IconButton, palette, radius, T } from './ui';

type Box = [originX: number, originY: number, viewWidth: number, viewHeight: number];
const national: Box = [95, 8, 495, 391];
const focusAreas: { label: string; box: Box }[] = [
  { label: 'All China', box: national },
  { label: 'North', box: [331, 92, 183, 155] },
  { label: 'East', box: [423, 157, 122, 181] },
  { label: 'Southwest', box: [195, 188, 219, 170] },
  { label: 'South', box: [391, 274, 118, 125] },
  { label: 'Northwest', box: [103, 52, 329, 205] },
  { label: 'Northeast', box: [437, 16, 151, 160] },
];
const markerNames = {
  beijing: 'Beijing', xian: 'Xi’an', shanghai: 'Shanghai', suzhou: 'Suzhou', hangzhou: 'Hangzhou',
  chengdu: 'Chengdu', chongqing: 'Chongqing', guangzhou: 'Guangzhou', harbin: 'Harbin',
  urumqi: 'Ürümqi', kunming: 'Kunming', lhasa: 'Lhasa', nanjing: 'Nanjing', shenzhen: 'Shenzhen',
  'hong-kong': 'Hong Kong', guilin: 'Guilin', zhangjiajie: 'Zhangjiajie', dali: 'Dali',
  lijiang: 'Lijiang', xiamen: 'Xiamen', sanya: 'Sanya', dunhuang: 'Dunhuang', kashgar: 'Kashgar', qingdao: 'Qingdao',
} satisfies Record<keyof typeof geography.markers, string>;
const featuredMarkers = new Set(cityIds.map(markerKey));
const markers = Object.entries(markerNames).map(([key, name]) => {
  const id = key as keyof typeof markerNames;
  return { id, name, point: geography.markers[id], featured: featuredMarkers.has(id) };
});
const fills = ['#B7D8C6', '#D9E7C8', '#B9D8D1', '#A3C9BC', '#D0E2D2', '#C6DDC0'];
const accent = '#B64624';

function routeBounds(points: [number, number][]): Box {
  const horizontal = points.map(point => point[0]);
  const vertical = points.map(point => point[1]);
  const left = Math.min(...horizontal);
  const top = Math.min(...vertical);
  const width = Math.max(...horizontal) - left;
  const height = Math.max(...vertical) - top;
  const margin = Math.max(26, width * .24, height * .28);
  return [left - margin, top - margin, width + margin * 2, height + margin * 2];
}

function fit(box: Box, width: number, height: number): Box {
  if (!width || !height) return box;
  const [x, y, w, h] = box;
  const fittedWidth = Math.max(w, h * width / height);
  const fittedHeight = Math.max(h, w * height / width);
  return [x - (fittedWidth - w) / 2, y - (fittedHeight - h) / 2, fittedWidth, fittedHeight];
}

function limit(box: Box): Box {
  const [x, y, w, h] = box;
  const centerX = Math.min(585, Math.max(110, x + w / 2));
  const centerY = Math.min(400, Math.max(12, y + h / 2));
  return [centerX - w / 2, centerY - h / 2, w, h];
}

type Drag = { id: number; x: number; y: number; box: Box; active: boolean };

export function AtlasMap({ onRegion, onCity, compact, trip, tripName }: {
  onRegion: (id: string) => void; onCity: (name: string) => void; compact: boolean; trip?: Trip; tripName?: string;
}) {
  const t = useTranslate();
  const web = Platform.OS === 'web';
  const screenHeight = useWindowDimensions().height;
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState(national);
  const [area, setArea] = useState<string | undefined>('All China');
  const [showRegions, setShowRegions] = useState(false);
  const [hovered, setHovered] = useState<string>();
  const surface = useRef<HTMLDivElement>(null);
  const animation = useRef<number | undefined>(undefined);
  const drag = useRef<Drag | undefined>(undefined);
  const suppressClick = useRef(false);
  const box = fit(view, size.width, size.height);
  const renderedBox = useRef(box);
  renderedBox.current = box;
  const [originX, originY, viewWidth, viewHeight] = box;
  const factor = size.width / viewWidth;
  const verticalFactor = size.height / viewHeight;
  const zoomed = viewWidth < fit(national, size.width, size.height)[2] * .99;
  const nativeOrigin = useRef<Box>(national);
  const nativePan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => !web && zoomed && Math.hypot(gesture.dx, gesture.dy) > 7,
    onPanResponderGrant: () => {
      stopAnimation();
      nativeOrigin.current = renderedBox.current;
      setArea(undefined);
    },
    onPanResponderMove: (_, gesture) => {
      if (!size.width || !size.height) return;
      const [x, y, w, h] = nativeOrigin.current;
      setView(limit([x - gesture.dx * w / size.width, y - gesture.dy * h / size.height, w, h]));
    },
  }), [web, zoomed, size.width, size.height]);
  const route = trip ? tripRoute(trip.preferences) : classicCities;
  const routeMarkers = new Set(route.map(markerKey));
  const count = routeMarkers.size;
  const region = regions.find(item => item.id === hovered);

  function stopAnimation() {
    if (animation.current !== undefined && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(animation.current);
    animation.current = undefined;
  }

  useEffect(() => stopAnimation, []);

  useEffect(() => {
    const node = surface.current;
    if (!web || !node || !size.width) return;
    const wheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? rect.height : 1;
      zoom(Math.exp(Math.max(-1, Math.min(1, event.deltaY * scale * .002))),
        (event.clientX - rect.left) / rect.width, (event.clientY - rect.top) / rect.height);
    };
    node.addEventListener('wheel', wheel, { passive: false });
    return () => node.removeEventListener('wheel', wheel);
  }, [web, size.width, size.height]);

  function zoom(scale: number, anchorX = .5, anchorY = .5) {
    stopAnimation();
    setArea(undefined);
    setHovered(undefined);
    setView(previous => {
      const current = fit(previous, size.width, size.height);
      const largest = fit(national, size.width, size.height)[2];
      const width = Math.min(largest, Math.max(largest / 16, current[2] * scale));
      if (Math.abs(width - current[2]) < .001) return previous;
      const height = current[3] * width / current[2];
      return limit([current[0] + (current[2] - width) * anchorX, current[1] + (current[3] - height) * anchorY, width, height]);
    });
  }

  function focus(target: typeof focusAreas[number]) {
    stopAnimation();
    setShowRegions(false);
    setArea(target.label);
    setHovered(undefined);
    if (typeof requestAnimationFrame !== 'function' || (web && typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)) {
      setView(target.box);
      return;
    }
    const destination = fit(target.box, size.width, size.height);
    const [fromX, fromY, fromWidth, fromHeight] = renderedBox.current;
    let start: number | undefined;
    const frame = (time: number) => {
      start ??= time;
      const progress = Math.min(1, (time - start) / 300);
      const eased = 1 - (1 - progress) ** 3;
      setView(progress === 1 ? target.box : [
        fromX + (destination[0] - fromX) * eased,
        fromY + (destination[1] - fromY) * eased,
        fromWidth + (destination[2] - fromWidth) * eased,
        fromHeight + (destination[3] - fromHeight) * eased,
      ]);
      animation.current = progress < 1 ? requestAnimationFrame(frame) : undefined;
    };
    animation.current = requestAnimationFrame(frame);
  }

  function pointerDown(event: WebPointer<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0 || (event.pointerType === 'touch' && !zoomed)) return;
    stopAnimation();
    suppressClick.current = false;
    drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, box, active: false };
  }

  function pointerMove(event: WebPointer<HTMLDivElement>) {
    const gesture = drag.current;
    if (!gesture || gesture.id !== event.pointerId || !factor) return;
    if (!gesture.active && event.buttons === 0) { drag.current = undefined; return; }
    const dx = event.clientX - gesture.x;
    const dy = event.clientY - gesture.y;
    if (!gesture.active) {
      if (Math.hypot(dx, dy) <= 6) return;
      gesture.active = true;
      suppressClick.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
      setHovered(undefined);
      setArea(undefined);
    }
    const [x, y, width, height] = gesture.box;
    setView(limit([x - dx / factor, y - dy / factor, width, height]));
  }

  function pointerEnd(event: WebPointer<HTMLDivElement>) {
    if (drag.current?.id === event.pointerId) drag.current = undefined;
  }

  const screenMarkers = factor > 0 ? markers.map(marker => ({
    ...marker, x: (marker.point[0]! - originX) * factor, y: (marker.point[1]! - originY) * verticalFactor,
    active: routeMarkers.has(marker.id),
  })).filter(marker => marker.x >= 8 && marker.x <= size.width - 8 && marker.y >= 10 && marker.y <= size.height - 10) : [];
  const occupied = screenMarkers.map(({ x, y }) => ({ x: x - 7, y: y - 7, w: 14, h: 14 }));
  const labels = [...screenMarkers].sort((a, b) => Number(b.active) - Number(a.active) || Number(b.featured) - Number(a.featured)).flatMap(marker => {
    if (!marker.featured && fit(national, size.width, size.height)[2] / viewWidth < 1.22) return [];
    const chars = [...t(marker.name)];
    const w = Math.max(30, 13 + chars.reduce((sum, char) => sum + (/[^\u0000-\u024F]/.test(char) ? 12 : 7), 0));
    const aligned = Math.max(5, Math.min(size.width - w - 5, marker.x - w / 2));
    const candidates = [[marker.x + 9, marker.y - 10], [marker.x - w - 9, marker.y - 10],
      [aligned, marker.y - 29], [aligned, marker.y + 9],
      [marker.x - w + 8, marker.y - 29], [marker.x - 8, marker.y + 9]];
    if (marker.active) candidates.push([aligned, marker.y + 21], [aligned, marker.y - 42],
      [aligned, marker.y + 35], [aligned, marker.y - 56], [aligned, marker.y + 49], [aligned, marker.y + 66]);
    const h = 21;
    const slot = candidates.find(([x, y]) => x! > 3 && y! > 3 && x! + w < size.width - 3 && y! + h < size.height - 3 &&
      !(!compact && x! + w > size.width - 182 && y! + h > size.height - 58) &&
      !(!compact && x! < 210 && y! + h > size.height - 62) &&
      !(x! < size.width * .66 && y! < 64) && !(x! + w > size.width - 55 && y! < 70) &&
      !occupied.some(rect => x! < rect.x + rect.w && x! + w > rect.x && y! < rect.y + rect.h && y! + h > rect.y));
    if (!slot) return [];
    occupied.push({ x: slot[0]!, y: slot[1]!, w, h });
    return [{ ...marker, left: slot[0]!, top: slot[1]!, width: w }];
  });

  const map = <>
    <Svg width="100%" height="100%" viewBox={box.join(' ')} preserveAspectRatio={size.width ? 'none' : 'xMidYMid meet'}>
      <Defs><Pattern id="map-grid" width="14" height="14" patternUnits="userSpaceOnUse">
        <Circle cx="2" cy="2" r=".6" fill="#97BCB7" opacity=".4" />
      </Pattern></Defs>
      <Rect x="-1500" y="-1000" width="3700" height="2400" fill="url(#map-grid)" />
      {geography.grid.map((path, index) => <Path key={index} d={path} stroke="#9FBACD" opacity=".58" strokeWidth=".65" fill="none" strokeDasharray="3 5" />)}
      <G stroke="#F5F9F2" strokeWidth={factor ? 1 / factor : 1} strokeLinejoin="round">
        {Object.entries(geography.regions).map(([id, shape], index) => {
          const label = regions.find(item => item.id === id)?.name;
          const fill = hovered === id ? '#76B5A2' : fills[index % fills.length];
          if (web) return <path key={id} d={shape} fill={fill} aria-label={label && t(label)} role="button" tabIndex={0}
            onMouseEnter={() => { if (!drag.current?.active) setHovered(id); }} onMouseLeave={() => setHovered(undefined)}
            style={{ cursor: 'pointer' }} onClick={() => onRegion(id)} onKeyDown={event => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                onRegion(id);
              }
            }} />;
          return <Path key={id} d={shape} fill={fill} onPress={() => onRegion(id)} accessibilityLabel={label && t(label)} />;
        })}
      </G>
      {route.length > 1 && ['#FFFAEC', accent].map((stroke, layer) => <Path key={stroke}
        d={route.map((id, index) => (index ? 'L' : 'M') + cityPoint(id).join(' ')).join(' ')}
        stroke={stroke} strokeWidth={(layer ? 2 : 4) / (factor || 1)} strokeLinejoin="round"
        fill="none" strokeDasharray={layer ? [6 / (factor || 1), 4 / (factor || 1)] : undefined} pointerEvents="none" />)}
    </Svg>
    {labels.filter(marker => marker.active && Math.abs(marker.top + 10 - marker.y) > 25).map(marker =>
      <View key={'line-' + marker.id} pointerEvents="none" style={{ position: 'absolute', width: 1, backgroundColor: accent,
        left: marker.x, top: Math.min(marker.y, marker.top + 10), height: Math.abs(marker.top + 10 - marker.y) }} />)}
    {screenMarkers.map(marker => <Pressable key={marker.id} accessibilityRole="button" accessibilityLabel={t('Explore') + ' ' + t(marker.name)}
      onPress={() => onCity(marker.name)} hitSlop={3} style={[styles.dot, { left: marker.x - 5, top: marker.y - 5 },
        marker.featured && { backgroundColor: palette.green }, marker.active && {
          backgroundColor: accent, width: 14, height: 14, margin: -2, borderRadius: 7, borderWidth: 2, zIndex: 1 }]} />)}
    {labels.map(marker => <Pressable key={marker.id} accessibilityRole="button" hitSlop={3} onPress={() => onCity(marker.name)}
      style={[styles.cityLabel, marker.featured && { backgroundColor: palette.paper, borderColor: palette.line },
        marker.active && { backgroundColor: palette.forest, borderColor: palette.forest },
        { left: marker.left, top: marker.top, width: marker.width }]}>
      <T raw kind="label" style={{ fontSize: 11, letterSpacing: 0, color: marker.active ? '#FFF' : marker.featured ? palette.forest : palette.soft }}>{t(marker.name)}</T>
    </Pressable>)}
  </>;

  return <View style={{ gap: 6 }}>
    <View style={[styles.frame, { height: compact ? Math.min(452, Math.max(341, screenHeight - 415)) : 446 }]}>
      <View {...(!web && nativePan.panHandlers)} style={[StyleSheet.absoluteFill, compact && { bottom: 56 }]} onLayout={event => {
        const { width, height } = event.nativeEvent.layout;
        setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
      }}>
      {web ? <div ref={surface} style={{ position: 'absolute', inset: 0, cursor: 'grab', touchAction: zoomed ? 'pinch-zoom' : 'pan-y pinch-zoom', userSelect: 'none' }}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}
        onPointerLeave={event => { if (!drag.current?.active) pointerEnd(event); }} onLostPointerCapture={pointerEnd}
        onClickCapture={event => {
          if (suppressClick.current && event.detail > 0) {
            event.stopPropagation();
            event.preventDefault();
          }
          suppressClick.current = false;
        }}>{map}</div> : map}
      </View>
      <View style={styles.north} pointerEvents="none">
        <T raw kind="label">N</T>
        <Svg width={19} height={21} viewBox="0 0 23 26"><Path d="M11.5 1 L20 23 L11.5 17 L3 23 Z" fill={palette.forest} /></Svg>
      </View>
      {region && <View style={styles.region} pointerEvents="none">
        <T raw kind="label">{region.name} · {region.chinese}</T><T kind="small">{region.cities[0]} · {region.stay}</T>
      </View>}
      <View style={styles.legend} pointerEvents="none">
        <View style={common.row}><View style={styles.legendDot} />
          {trip ? <T raw numberOfLines={1} kind="small" style={{ fontSize: 11, flexShrink: 1 }}>
            {t(tripName ?? route.map(id => cities[id].name).join(' → '))} · {count} {t(count === 1 ? 'city' : 'cities')}
          </T> : <T kind="small" style={{ fontSize: 11 }}>Classic route · 3 cities</T>}
        </View>
        <T raw kind="small" style={{ fontSize: 10 }}>Natural Earth</T>
      </View>
      <View style={styles.zoom}>
        <IconButton name="plus" label="Zoom in" onPress={() => zoom(.72)} />
        <IconButton name="minus" label="Zoom out" onPress={() => zoom(1 / .72)} />
        <Button mode="outline" onPress={() => focus(focusAreas[0]!)}>Reset</Button>
      </View>
      <View style={styles.regionPicker}>
        {showRegions && <View style={styles.regionMenu}>
          {focusAreas.map(target => <Pressable key={target.label} accessibilityRole="button" aria-pressed={area === target.label}
            onPress={() => focus(target)} style={[styles.regionOption, area === target.label && { backgroundColor: palette.tint }]}>
            <T kind="label">{target.label}</T>{area === target.label && <Icon name="check" size={14} />}
          </Pressable>)}
        </View>}
        <Pressable accessibilityRole="button" aria-expanded={showRegions} onPress={() => setShowRegions(previous => !previous)}
          style={styles.regionToggle}>
          <Icon name="map" size={16} /><T kind="label">Regions</T>
          {!compact && !!area && <T kind="small">{area}</T>}
        </Pressable>
      </View>
    </View>
    <View style={[common.row, { justifyContent: 'space-between' }]}>
      {!tripName && trip ?
      <ScrollView horizontal style={{ flex: 1 }} contentContainerStyle={common.row} showsHorizontalScrollIndicator={false}>
        {route.map((id, index) => <Pressable key={id + index} accessibilityRole="button" onPress={() => onCity(id)}
          style={[common.row, { minHeight: 44 }]}>
          {index > 0 && <Icon name="right" size={13} color={palette.muted} />}
          <T kind="label" style={{ color: palette.forest }}>{cities[id].name}</T>
        </Pressable>)}
      </ScrollView> :
      <View style={{ flexDirection: 'row', gap: 10, flex: 1, flexWrap: 'wrap' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={[styles.legendDot, { backgroundColor: palette.green }]} /><T kind="small">Trip planning</T></View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}><View style={[styles.legendDot, { backgroundColor: '#769785' }]} /><T kind="small">Overview only</T></View>
      </View>}
      <Button mode="plain" icon="map" onPress={() => focus({ label: 'Route', box: routeBounds(route.map(cityPoint)) })}>Fit route</Button>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  frame: { backgroundColor: '#EAF4F3', borderRadius: radius.card, borderColor: palette.line, borderWidth: 1, position: 'relative', overflow: 'hidden' },
  north: { position: 'absolute', right: 17, top: 13, alignItems: 'center' },
  dot: { position: 'absolute', width: 10, height: 10, borderRadius: 5, backgroundColor: '#769785', borderColor: palette.paper, borderWidth: 1.5 },
  cityLabel: { position: 'absolute', height: 21, borderRadius: 5, borderWidth: 1, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  legend: { position: 'absolute', left: 12, top: 12, maxWidth: '62%', backgroundColor: palette.paper, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  regionPicker: { position: 'absolute', left: 12, bottom: 12, gap: 6, alignItems: 'flex-start' },
  regionToggle: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: palette.paper, borderWidth: 1,
    borderColor: palette.line, borderRadius: 24, minHeight: 42, paddingHorizontal: 12 },
  regionMenu: { minWidth: 160, backgroundColor: palette.paper, borderRadius: radius.group, borderWidth: 1, borderColor: palette.line, padding: 4 },
  regionOption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 38, paddingHorizontal: 12, borderRadius: 8 },
  region: { position: 'absolute', right: 42, top: 12, maxWidth: '48%', backgroundColor: palette.paper, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 8 },
  legendDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: accent },
  zoom: { position: 'absolute', right: 9, bottom: 10, gap: 4, flexDirection: 'row', alignItems: 'center' },
});
