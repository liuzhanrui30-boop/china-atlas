import { memo, startTransition, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode, type Ref } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions, type GestureResponderEvent } from 'react-native';
import {rulerFor} from './mapMeasure';
import {MapDetail,detailAt,loadDetail} from './MapDetail';
import {MapWater} from './MapWater';
import Svg, { G, Path } from 'react-native-svg';
import geography from './discoverGeography';
import {classicCities, tripRoute} from './homeRoutes';
import type {CityId} from './catalogTypes';
import { useLanguage, useTranslate } from './language';
import { cityPoint, markerKey } from './mapCities';
import {useReducedMotion} from './useReducedMotion';
import {mapMotion, mapSnapshot, type Point} from './mapMotion';
import {bindMapDrag} from './mapInput';
import {citySlots, markerBounds, type CitySlot} from './mapMarkers';
import {Terrain} from './Terrain';
import { markerNames, clearMapControls, desktopMapReservations, detailCoverage, fit, fitPhoneTrip, focusAreas, labelLeader, markerLayout, nearestStop, national, phoneMapReservations, routeBend, routeBounds, type MapStop, type Box } from './mapLayout';
import type {Trip} from './planner';
import { nearbyRegions, regionBox } from './regionShapes';
import {mark, nativeMotion} from './motion';
import { regionCaption, regions } from './regions';
import { Button, common, depth, GroupedList, Icon, ListRow, palette, radius, Sheet, T, type IconName } from './ui';

const accent = palette.accentFill;
const paper = palette.glassSolid;
const outlines = Object.entries(geography.regions).map(([id, shape]) => ({
  id, shape, label: regions.find(item => item.id === id)?.name,
}));

function curve(route: readonly [number,number][]) {
  return route.map(([x,y],index) => {
    if (!index) return 'M' + x + ' ' + y;
    const [cx,cy]=routeBend(route[index-1]!,[x,y]);
    return 'Q' + cx + ' ' + cy + ' ' + x + ' ' + y;
  }).join(' ');
}

function Control({icon,label,action,disabled}: {icon: IconName; label: string; action: () => void; disabled?: boolean}) {
  const t = useTranslate();
  return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} disabled={disabled} onPress={action}
    style={({pressed})=>[styles.control, pressed && {backgroundColor:palette.tint}, disabled && {opacity:.35}]}>
    <Icon name={icon} color={palette.ink} size={21}/>
  </Pressable>;
}

// Pins enter and leave the viewport when the camera settles. On web a
// button provides activation and keyboard support without a responder per pin.
function Marker({id, x, y, w = 0, h = 0, label, onPress, onTap, children, hidden}: {
  id: string;
  onTap?: (x:number,y:number)=>void;
  x: number; y: number; w?: number; h?: number; label: string; onPress: () => void; children: ReactNode; hidden?: boolean;
}) {
  // A drag can start on a marker. Keep its dot and text halo at their
  // painted size instead of starting a separate press animation.
  if (Platform.OS === 'web') return <button type="button" data-marker={id} data-still="" aria-label={label} onClick={onPress}
    hidden={hidden} style={markerBounds(x, y, w, h)}>
    {children}
  </button>;
  const width = Math.max(44, w), height = Math.max(44, h);
  const bounds = {left: x - (width - w) / 2, top: y - (height - h) / 2, width, height};
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onTap ? e=>onTap(x+e.nativeEvent.locationX-width/2,y+e.nativeEvent.locationY-height/2) : onPress}
    style={({pressed}) => [styles.markerTarget, bounds, pressed && !!w && {opacity: .65}]}>{children}</Pressable>;
}

// A pan repositions the hit targets. The contents of a surviving target
// normally stay identical, including the halo and the text metrics.
type PinStyle = {rank: number; quiet: boolean; highlighted: boolean};
const PinDot = memo(function PinDot({rank, quiet, highlighted, dx, dy, diameter}: PinStyle & {
  dx:number; dy:number; diameter?:number;
}) {
  return <View pointerEvents="none" style={[styles.dot, !!rank && styles.activeDot, !!rank && quiet && styles.numberedDot,
    highlighted && {backgroundColor: palette.successFill, width: 18, height: 18, borderRadius: radius.small},
    !!diameter && {width:diameter,height:diameter,borderWidth:diameter<6?0:1},
    (dx!==0||dy!==0) && {left:dx,top:dy}]}>
    {!!rank && quiet && <T raw kind="label" style={styles.pinNumber}>{rank}</T>}
  </View>;
});

const PinLabel = memo(function PinLabel({rank, quiet, highlighted, w, h, fontSize, text}: PinStyle & {
  w: number; h: number; fontSize: number; text: string;
}) {
  return <View style={[styles.cityLabel, {width: w, height: h}, !!rank && !quiet && styles.activeLabel]}>
    {!!rank && !quiet && <View style={[styles.number,{height:h-6,width:h-6},highlighted&&{backgroundColor:palette.successFill}]}><T raw kind="label" style={{color:palette.onPhoto,fontSize:fontSize-1}}>{rank}</T></View>}
    {(!rank||quiet||w>h+14)&&<T raw numberOfLines={1} kind="label" style={[styles.cityText,{fontSize,lineHeight:fontSize+5},(!rank||quiet) && styles.halo,!!rank && !quiet && {fontWeight:'700',paddingRight:4,flexShrink:1}]}>{text}</T>}
  </View>;
});

export type MapCamera = { zoom: (scale: number) => void; reset: () => void; browse: () => void };
type ShowRegion = (id?: string) => void;

function HoverLabel({report, right, bottom}: {report: Ref<ShowRegion>; right: number; bottom: number}) {
  const [id, show] = useState<string>();
  useImperativeHandle(report, () => show, []);
  const zh = useLanguage() === 'zh';
  const region = id && regions.find(item => item.id === id);
  return region ? <View style={[styles.pill,{position:'absolute',alignSelf:'center',right,bottom}]} pointerEvents="none">
    <T raw kind="label" style={{color:palette.ink}}>{regionCaption(region,zh)}</T>
  </View> : null;
}
type Props = {
  compact: boolean;
  trip?: Trip;
  stops?: readonly MapStop[];
  onStop?:(rank:number)=>void;
  focusRequest?:{city?:CityId};
  highlightCity?:CityId;
  preview?: readonly CityId[];
  height?: number;
  /** Fills the page. Keeps China inside the part that bars and panels leave free. */
  full?: { top: number; right: number; bottom: number; left: number; regionsWidth?: number };
  /** The region whose summary is open. */
  picked?: string;
  camera?: Ref<MapCamera>;
  memory?: { view?: Box; mapRoute?: string; fitted?: boolean };
  onAway?: (away: boolean) => void;
  onMove?: () => void;
  onRegion: (id: string) => void;
  onCity: (name: string) => void;
};
export function AtlasMap({onRegion, onCity, compact, trip, stops, onStop, focusRequest, highlightCity, preview, height, full, picked, camera, memory, onAway, onMove}: Props) {
  const t = useTranslate();
  const zh = useLanguage() === 'zh';
  const reduce=useReducedMotion();
  const lastRoute=useRef<string>('');
  const web = Platform.OS === 'web';
  const {width: screenWidth, height: screenHeight, fontScale} = useWindowDimensions();
  const mobile = compact && !!full;
  const top = full ? full.top : trip ? 8 : 12;
  const bottom = full ? full.bottom : trip ? 30 : 15;
  const left = full?.left ?? 0, insetRight = full?.right ?? 0;
  const route = useMemo(() => stops?.length ? [] : trip ? tripRoute(trip.preferences) : preview ?? classicCities, [stops, trip, preview]);
  const points = useMemo(() => stops?.length ? stops.map(s => s.point) : route.map(cityPoint), [stops, route]);
  const routeKey=stops?.length?stops.map(s=>s.id).join('|'):route.join('|');
  const savedRoute=!!trip || !!stops?.length;
  const mapRoute=(savedRoute?'trip:':'preview:')+routeKey;
  const restored=memory?.mapRoute===mapRoute ? memory.view : undefined;
  const openPin=(name:string,rank:number)=>stops?.length&&rank&&onStop?onStop(rank):onCity(name);
  const highlight=(rank:number)=>!!rank&&highlightCity!==undefined&&route[rank-1]===highlightCity;
  // A full web map already has the viewport and safe-area offsets. Let
  // onLayout reconcile fractional sizes without forcing layout during mount.
  const [size, setSize] = useState(() => web && full
    ? {width: screenWidth - left - insetRight, height: screenHeight - top - bottom}
    : {width: 0, height: 0});
  const [settled] = useState(() => mapSnapshot<{view: Box; area?: string}>({
    view: restored ?? national, area: restored && memory?.fitted ? 'Route' : 'All China',
  }));
  const [preparation, prepare] = useState<ReturnType<typeof settled.prepare>>();
  const {view, area} = useSyncExternalStore(settled.subscribe, preparation?.read ?? settled.read, settled.read);
  const [near, setNear] = useState<{x:number;y:number;ids:string[]}>();
  const [showRegions, setShowRegions] = useState(false);
  // Capture release can put a new path under the mouse. Only that path
  // and the desktop caption need to change, not the rest of the camera.
  const hoverPath = useRef<SVGPathElement | undefined>(undefined);
  const hoverLabel = useRef<ShowRegion>(null);
  const setHovered = useCallback((path?: SVGPathElement) => {
    if (hoverPath.current === path) return;
    hoverPath.current?.style.removeProperty('fill');
    hoverPath.current = path;
    if (path) path.style.fill = palette.mapPick;
    hoverLabel.current?.(path?.dataset.region);
  }, []);
  const surface = useRef<HTMLDivElement>(null), plane = useRef<HTMLDivElement>(null);
  const layer = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!web || full || !plane.current) return;
    const {width, height} = plane.current.getBoundingClientRect();
    if (width && height) setSize(old => old.width === width && old.height === height ? old : {width, height});
  }, [web, !!full, screenWidth, screenHeight, left, insetRight, top, bottom]);
  const nativePlane = useRef<ComponentRef<typeof View>>(null);
  const suppressClick = useRef(false);
  const phoneTrip=useMemo(()=>mobile && savedRoute ? fitPhoneTrip(points,size.width,size.height) : undefined,
    [mobile,savedRoute,points,size]);
  const controls=useCallback((reset:boolean)=>mobile
    ? phoneMapReservations(size.width,size.height,full.regionsWidth??0,reset)
    : desktopMapReservations(size.width,size.height,bottom,!!full),
  [size,mobile,full?.regionsWidth,bottom,!!full]);
  const frameRoute=useCallback((view:Box,area?:string)=>{
    if(area==='Route'&&phoneTrip)return phoneTrip;
    const fitted=fit(view,size.width,size.height);
    if(!full||area!=='Route'&&area!=='All China')return fitted;
    return clearMapControls(fitted,points,size.width,size.height,controls(area==='Route'));
  },[phoneTrip,!!full,points,size,controls]);
  const box = useMemo(() => frameRoute(view,area), [area,view,frameRoute]);
  const [originX, originY, viewWidth] = box;
  const factor = size.width / viewWidth;
  const scale = factor || 1;
  const baseBox = fit(national, size.width, size.height);
  const zoomed = viewWidth < baseBox[2] * .99;
  // A full map always pans. Crossing the zoom threshold must not detach
  // the window listeners that still own the two pointers.
  const panTouch = zoomed || !!full;
  const targetLabel = useRef<string | undefined>(undefined);
  const native = useMemo(() => {
    if (!nativeMotion) return;
    const {Animated} = nativeMotion;
    return {View: Animated.View, x: new Animated.Value(0), y: new Animated.Value(0), scale: new Animated.Value(1)};
  }, [web]);
  const motion = useMemo(() => mapMotion(size.width, size.height, (x, y, k) => {
    if (native) {
      native.x.setValue(x);
      native.y.setValue(y);
      native.scale.setValue(k);
    } else if (layer.current) {
      const translate = `translate3d(${x}px,${y}px,0)`;
      layer.current.style.transform = k !== 1 ? translate + ` scale(${k})` : x || y ? translate : '';
    }
  }, (next, release) => {
    setHovered(undefined);
    if (memory) { memory.view = next; memory.fitted=targetLabel.current==='Route'; }
    setNear(undefined);
    const target = {view: next, area: targetLabel.current};
    if (web && release) {
      // Let React yield between the new SVG and the marker subtrees.
      // Keep the old layer intact until the complete replacement is ready.
      const task = settled.prepare(target);
      startTransition(() => prepare(task));
      return task.cancel;
    }
    settled.publish(target);
  }, web), [native, size, web, setHovered, memory, settled]);
  useLayoutEffect(() => {
    preparation?.accept();
    motion.sync(box);
  }, [motion, box, view]);
  useLayoutEffect(() => () => {
    // A guide can open while a flick is still coasting.
    if (memory && motion.busy()) { memory.view = motion.current(); memory.fitted=false; }
    motion.stop();
  }, [memory, motion]);

  const nativePan = useMemo(() => {
    if (!nativeMotion) return;
    let left = 0, top = 0, active = false;
    let latest: Point[] = [];
    const points = (event: GestureResponderEvent) => event.nativeEvent.touches.map(touch =>
      ({x: touch.pageX - left, y: touch.pageY - top}));
    return nativeMotion.PanResponder.create({
      onMoveShouldSetPanResponderCapture: (event, gesture) => event.nativeEvent.touches.length > 1 ||
        (zoomed || !!full) && Math.hypot(gesture.dx, gesture.dy) > 7,
      onPanResponderGrant: event => {
        targetLabel.current = undefined;
        active = true;
        left = top = 0;
        latest = points(event);
        motion.begin(latest);
        nativePlane.current?.measureInWindow((x, y) => {
          if (!active) return;
          left = x;
          top = y;
          motion.begin(latest.map(p => ({x: p.x - x, y: p.y - y})));
        });
      },
      onPanResponderMove: event => {
        latest = points(event);
        if (motion.move(latest)) onMove?.();
      },
      onPanResponderEnd: event => { if (event.nativeEvent.touches.length) motion.begin(points(event)); },
      onPanResponderRelease: () => { active = false; motion.end(reduce); },
      onPanResponderTerminate: () => { active = false; motion.end(true); },
    });
  }, [web, motion, zoomed, !!full, reduce, onMove]);

  const first = useRef(!!restored);
  useLayoutEffect(() => {
    if (memory) { memory.view=view; memory.mapRoute=mapRoute; memory.fitted=area==='Route'; }
  }, [memory, view, mapRoute, area]);
  useLayoutEffect(() => {
    // Coming back from a guide returns to the same part of the map.
    if (first.current) { first.current = false; lastRoute.current = routeKey; return; }
    // The rail can finish snapping after a new map gesture has taken over.
    if (motion.dragging()) { lastRoute.current = routeKey; return; }
    // Changing a route while zoomed should never leave its stops off screen.
    motion.stop();
    const bounds = routeBounds(points);
    const regional = savedRoute || route.length > 1 && Math.max(bounds[2],bounds[3]) < 148;
    const box=regional?bounds:national;
    const label=regional?'Route':'All China';
    if(lastRoute.current&&lastRoute.current!==routeKey&&size.width&&size.height)focus({box,label});
    else {
      if (view !== box || area !== label) settled.publish({view:box,area:label});
      setHovered(undefined);
    }
    lastRoute.current=routeKey;
  }, [routeKey,!!trip]);
  useEffect(() => {
    if (!full || !size.width) return;
    if (picked) {
      const [x, y, w, h] = regionBox(picked);
      const margin = Math.max(16, w * .3, h * .3);
      focus({ label: picked, box: [x - margin, y - margin, w + margin * 2, h + margin * 2] });
    }
  }, [picked, size.width > 0]);
  useEffect(()=>{
    if(!focusRequest||!trip||!size.width)return;
    const city=focusRequest.city;
    if(city){
      const [x,y]=cityPoint(city);
      focus({label:'Route',box:[x-48,y-48,96,96]});
    }else focus({label:'Route',box:routeBounds(points)});
  },[focusRequest,size.width]);

  useLayoutEffect(() => {
    const node = surface.current, rect = plane.current;
    if (!web || !node || !rect || !size.width) return;
    const detach = bindMapDrag(node, rect, motion, {
      panTouch, reduced: reduce, direct: !!full,
      start: multiple => { suppressClick.current = multiple; },
      claim: () => {
        targetLabel.current = undefined;
        suppressClick.current = true;
        onMove?.();
      },
    });
    let wheelBounds: DOMRect;
    const wheel = (event: WheelEvent) => {
      if (!full && !event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      event.stopPropagation();
      if (!motion.busy() || !wheelBounds) wheelBounds = rect.getBoundingClientRect();
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? wheelBounds.height : 1;
      targetLabel.current = undefined;
      motion.zoom(Math.exp(Math.max(-1, Math.min(1, event.deltaY * unit * .002))),
        {x: event.clientX - wheelBounds.left, y: event.clientY - wheelBounds.top}, true, reduce);
    };
    node.addEventListener('wheel', wheel, {passive: false});
    return () => {
      node.removeEventListener('wheel', wheel);
      detach();
    };
  }, [web, motion, !!full, panTouch, reduce, onMove]);

  function zoom(scale: number) {
    targetLabel.current = undefined;
    motion.zoom(scale);
  }

  function focus(target: typeof focusAreas[number]) {
    setShowRegions(false);
    setHovered(undefined);
    setNear(undefined);
    targetLabel.current = target.label;
    const destination = frameRoute(target.box,target.label);
    if (web && !reduce && size.width / fit(destination, size.width, size.height)[2] >= detailAt) {
      // Mount the complete regional picture at focus if possible. A failed
      // preload still has the ordinary on-demand retry path in MapDetail.
      void loadDetail().catch(() => {});
    }
    motion.glide(destination, reduce ? 0 : 560);
  }

  const small = size.width < 550;
  const compactActions=size.width/fontScale<276;
  // On a phone's home screen the map stays calm: numbers sit in the pins, names are plain text.
  const quiet = mobile && !stops?.length;
  const panned = area!=='All China' && Math.abs(originX - baseBox[0]) + Math.abs(originY - baseBox[1]) > .01;
  const showReset = !trip && !stops?.length && (zoomed || panned || !area);
  const resetVisible = showReset || !!picked;
  const drawRoute = points.length > 1 && !picked && !stops?.some(s=>s.approximate);
  const labels = useMemo(() => markerLayout(box, size.width, size.height, route, t, controls(resetVisible),
    fontScale, stops, quiet, drawRoute), [box, size, route, t, controls, resetVisible, fontScale, stops, quiet, drawRoute]);
  // A cancelled transition must not change the marker pool of the picture
  // still on screen. Saved stop IDs are unbounded and never enter this cache.
  const previous = useRef<CitySlot[]>([]);
  const slots = useMemo(() => web && quiet ? citySlots(previous.current, labels)
    : labels.map(pin => ({pin, label:pin, visible:true})), [labels, web, quiet]);
  useLayoutEffect(() => { previous.current = web && quiet ? slots : []; }, [slots, web, quiet]);
  const crowded = labels.some(p=>p.rank&&(p.x!==p.target.x||p.y!==p.target.y));
  const activePath = useMemo(() => curve(points), [points]);
  const openRegion = useCallback((id: string) => { setShowRegions(false); setNear(undefined); onRegion(id); }, [onRegion]);
  // Hong Kong and Macao are a few pixels wide on a phone. A tap close to one of
  // the small regions selects it, or offers the ones that are too close to tell apart.
  const tapRegion = useCallback((id: string, clientX: number, clientY: number, margin = false) => {
    const rect = plane.current?.getBoundingClientRect();
    if (!rect || !size.width || !clientX && !clientY) {
      if (!margin) openRegion(id);
      return false;
    }
    const x = clientX - rect.left, y = clientY - rect.top;
    const live = motion.current(), unit = size.width / live[2];
    const ids = nearbyRegions(id, live[0] + x / unit, live[1] + y / unit, unit);
    if (ids.length > 1) { setHovered(undefined); setNear({ x, y, ids }); }
    else if (!margin || ids[0] !== id) openRegion(ids[0] ?? id);
    else return false;
    return true;
  }, [motion, size.width, openRegion]);
  // Cover the search and controls too. Keep points and accessible labels
  // in the smaller interactive rectangle so overlays cannot occlude them.
  const ruler=rulerFor({x:box[0]+box[2]/2,y:box[1]+box[3]/2},scale);
  // Draw an extra strip around the viewport so panning can reveal outlines immediately.
  const pad = Math.min(320, size.width);
  const art = useMemo<Box>(() => [originX - (left + pad) / scale, originY - (top + pad) / scale,
    viewWidth + (left + insetRight + pad * 2) / scale, box[3] + (top + bottom + pad * 2) / scale],
    [box, scale, left, top, insetRight, bottom, pad]);
  const lastDetail = useRef<Box | undefined>(undefined);
  const detail = scale >= detailAt ? detailCoverage(art, lastDetail.current) : undefined;
  useLayoutEffect(() => { lastDetail.current = detail; }, [detail]);
  const ordered = useMemo(() => !showRegions || zh ? regions :
    [...regions].sort((a,b) => a.name.localeCompare(b.name)), [showRegions, zh]);
  // On Discover the camera already animates between previews. Reuse the
  // stroke even on the first swipe away from a saved trip. Its entrance
  // animation would repaint the SVG for half a second after focus.
  const strokeKey = preview ? 'preview' : routeKey;
  // A pan changes the SVG viewport. The borders, hit targets and route
  // still use exactly the same map coordinates and stroke widths.
  const regionPaths = useMemo(() => outlines.map(({id, shape, label}) => {
    if(web) return <path key={id} data-region={id} d={shape} fill={palette.mapHit} aria-label={label && t(label)} role="button" tabIndex={0}
      onPointerEnter={e => { if (e.pointerType === 'mouse' && !motion.busy()) setHovered(e.currentTarget); }}
      onPointerLeave={e => { if (e.pointerType === 'mouse' && !motion.busy()) setHovered(undefined); }}
      onFocus={event=>{if(event.target.matches(':focus-visible')) setHovered(event.currentTarget);}} onBlur={()=>setHovered(undefined)}
      style={{cursor:'pointer'}} onClick={event=>tapRegion(id,event.clientX,event.clientY)} onKeyDown={event=>{
        if(event.key==='Enter'||event.key===' '){event.preventDefault();openRegion(id);}
      }} />;
    return <Path key={id} d={shape} fill={palette.mapHit} onPress={()=>openRegion(id)} accessibilityLabel={label && t(label)}/>;
  }), [web, t, tapRegion, openRegion, motion, setHovered]);
  const geographyLayer = useMemo(() => <>
      <G stroke={palette.mapEdge} strokeWidth={(scale<1?1.07:1.52)/scale} strokeLinejoin="round">
        {regionPaths}
      </G>
      {scale<detailAt&&<MapWater scale={scale} whenStill={motion.whenStill}/>}
      {!!picked && <Path d={geography.regions[picked as keyof typeof geography.regions]} pointerEvents="none" fill={palette.mapPick} stroke={palette.accent} strokeWidth={2.4/scale} strokeLinejoin="round"/>}
      {drawRoute && (web ? <g key={strokeKey} {...{'data-line':'draw'}} pointerEvents="none" fill="none" strokeLinecap="round" strokeLinejoin="round">
        {[paper,accent].map((stroke,i)=><path key={stroke} d={activePath} pathLength={1} stroke={stroke} strokeWidth={(i ? 3.7 : 7)/scale}/>)}
      </g> : [paper,accent].map((stroke,i)=><Path key={stroke} d={activePath} pointerEvents="none"
        fill="none" stroke={stroke} strokeWidth={(i ? 3.7 : 7)/scale} strokeLinecap="round" strokeLinejoin="round"/>))}
  </>, [scale, web, regionPaths, picked, drawRoute, activePath, strokeKey, motion]);
  const map = <>
    {factor > 0 && <Terrain scale={scale} x={originX} y={originY}/>}
    <Svg style={{position:'absolute',top:-top-pad,left:-left-pad}} width={Math.max(1,size.width+left+insetRight+pad*2)} height={Math.max(1,size.height+top+bottom+pad*2)} viewBox={art.join(' ')} preserveAspectRatio="none">
      {detail && <MapDetail scale={scale} box={detail} whenStill={motion.whenStill}/>}
      {geographyLayer}
    </Svg>
    {!picked && labels.map(p=>{
      const leader=labelLeader(p,quiet&&!p.diameter);
      if(!leader)return null;
      const {dx,dy,line}=leader;
      return <View key={'leader-'+p.id} pointerEvents="none" style={{position:'absolute',height:1.3,width:line,left:p.x+(dx-line)/2,
        top:p.y+dy/2,backgroundColor:accent,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;
    })}
    {slots.map(({pin:p,visible}) => <Marker key={'pin-' + p.id} id={p.id} hidden={!visible}
      x={web?p.target.x:p.x} y={web?p.target.y:p.y}
      onPress={() => openPin(p.name, p.rank)} label={t('Explore') + ' ' + p.text + (quiet && p.rank ? ' · ' + p.rank : '')}
      onTap={!web&&crowded ? (x,y)=>{
        const stop=nearestStop(labels,x,y)??p;
        openPin(stop.name,stop.rank);
      } : undefined}>
      <PinDot rank={p.rank} quiet={quiet&&!p.diameter} highlighted={highlight(p.rank)}
        dx={web?p.x-p.target.x:0} dy={web?p.y-p.target.y:0} diameter={p.diameter}/>
    </Marker>)}
    {slots.map(({pin, label, visible}) => {
      if (!label?.label) return null;
      const {id, label:a, rank, name, text, caption, fontSize} = label;
      return <Marker key={id} id={'label-'+id} {...a} hidden={!visible || !pin.label}
        label={rank && (!quiet || !!pin.diameter) ? (zh ? '行程站点 · ' : 'Stop ') + rank + ' ' + text : rank ? (zh ? '第 ' + rank + ' 站，' : 'Stop ' + rank + ', ') + text : text}
        onPress={() => openPin(name, rank)}>
        <PinLabel rank={rank} quiet={quiet} highlighted={highlight(rank)} w={a.w} h={a.h} fontSize={fontSize} text={caption}/>
      </Marker>;
    })}
  </>;
  const frame = height ?? (compact ? Math.min(435,Math.max(310,screenHeight * .44)) : 465);
  const canZoomIn=viewWidth>baseBox[2]/16+.02;
  const reset = () => focus(focusAreas[0]!);
  const resetOrFit = () => showReset || picked ? reset() : focus({label:'Route',box:routeBounds(points)});
  useImperativeHandle(camera, () => ({ zoom, reset, browse: () => setShowRegions(true) }));
  useLayoutEffect(() => onAway?.(showReset), [onAway, showReset]);
  const measure = <View ref={nativePlane} style={{position:'absolute',top,bottom,left,right:insetRight}} onLayout={event=>{
    const {width,height} = event.nativeEvent.layout;
    setSize(prev=>prev.width===width && prev.height===height ? prev : {width,height});
  }}>{native ? <native.View style={[StyleSheet.absoluteFill, {transformOrigin: 'left top', transform: [
    {translateX: native.x}, {translateY: native.y}, {scale: native.scale},
  ]}]}>{map}</native.View> : <div ref={plane} style={{position:'absolute',inset:0}}>
    <div ref={layer} data-map-layer="" style={{position:'absolute',inset:0,transformOrigin:'0 0',willChange:'transform'}}>
      {/* Bound the relief to the SVG's overscan. At high zoom the image alone
          can extend tens of thousands of pixels outside the moving layer. */}
      <div style={{position:'absolute',contain:'strict',overflow:'clip',
        top:-top-pad,left:-left-pad,bottom:-bottom-pad,right:-insetRight-pad}}>
        <div style={{position:'absolute',top:top+pad,left:left+pad,bottom:bottom+pad,right:insetRight+pad}}>{map}</div>
      </div>
    </div>
  </div>}</View>;
  const popover = near && <View {...mark('pop')} style={[styles.near,{left:left+Math.max(8,Math.min(size.width-196,near.x-94)),
    top:top+(near.y>near.ids.length*48+70?near.y-near.ids.length*48-22:near.y+18)}]}>
    {near.ids.map((id,index)=>{
      const item=regions.find(entry=>entry.id===id)!;
      return <Pressable key={id} accessibilityRole="button" onPress={()=>openRegion(id)} style={[styles.nearRow,index>0&&{borderTopWidth:StyleSheet.hairlineWidth,borderColor:palette.hairline}]}>
        <T raw kind="card" style={{flex:1,fontSize:16}}>{zh?item.chinese:item.name}</T><Icon name="chevron" size={15} color={palette.muted}/>
      </Pressable>;
    })}
  </View>;
  return <View {...mark('map-frame')} style={[styles.frame,full?StyleSheet.absoluteFill:{height:frame,borderRadius:radius.card}]}>
    <View {...nativePan?.panHandlers} style={StyleSheet.absoluteFill}>
      {web ? <div ref={surface} style={{position:'absolute',inset:0,cursor:'grab',touchAction:panTouch?'none':'pan-y',userSelect:'none'}}
        onClickCapture={event=>{
          const dragged = suppressClick.current;
          suppressClick.current = false;
          if (!event.detail) return;
          if (dragged) { event.stopPropagation(); event.preventDefault(); return; }
          // In a cluster the closest painted stop wins, even when a larger
          // transparent button or a map region received the physical tap.
          // Keyboard activation above always uses the focused button.
          if(crowded && layer.current){
            const rect=layer.current.getBoundingClientRect();
            const x=(event.clientX-rect.left)*size.width/rect.width;
            const y=(event.clientY-rect.top)*size.height/rect.height;
            const stop=nearestStop(labels,x,y);
            if(stop){
              event.stopPropagation();
              event.preventDefault();
              openPin(stop.name,stop.rank);
              return;
            }
          }
          // A 44px city target can overlap Hong Kong or Macao. Keep the
          // nearby-region chooser reachable in the transparent margin.
          if (event.target instanceof HTMLElement && event.target.hasAttribute('data-marker')) {
            const {clientX, clientY} = event;
            const rect = event.target.getBoundingClientRect();
            if (Math.abs(clientX-rect.left-rect.width/2)<12 && Math.abs(clientY-rect.top-rect.height/2)<12) return;
            const id = document.elementsFromPoint(clientX, clientY).find(el => el.hasAttribute('data-region'))?.getAttribute('data-region');
            if (id && tapRegion(id, clientX, clientY, true)) { event.stopPropagation(); event.preventDefault(); }
          }
        }}>{measure}{popover}</div> : measure}
    </View>
    {!mobile && <View style={[styles.north,{right:insetRight+18,top:full?top:23}]} pointerEvents="none">
      <T raw kind="label" style={{fontSize:12,color:palette.ink,lineHeight:12}}>N</T>
      <Svg style={{transform:[{rotate:(ruler?.north??0)+'deg'}]}} width={14} height={19} viewBox="0 0 16 22"><Path d="M8 0L14 11H2Z" fill={palette.accent}/><Path d="M8 22L2 11H14Z" fill={palette.muted}/></Svg>
    </View>}
    {web && !small && <HoverLabel report={hoverLabel} right={insetRight+22} bottom={bottom+138}/>}
    {!mobile && <View style={[styles.controls,{right:insetRight+18,bottom:full?bottom+4:23}]}>
      <Control icon="plus" label="Zoom in" action={()=>zoom(.65)} disabled={!canZoomIn}/>
      <View style={styles.separator}/>
      <Control icon="minus" label="Zoom out" action={()=>zoom(1/.65)} disabled={!zoomed}/>
    </View>}
    {!mobile && <View style={[styles.controlRow,{bottom:full?bottom+4:23},full?{right:insetRight+76}:{left:12}]}>
      <Pressable accessibilityRole="button" style={[styles.pill,!full&&{paddingHorizontal:12,gap:4}]} onPress={()=>setShowRegions(true)}>
        <Icon name="layers" size={18} color={palette.ink}/><T kind="label" style={styles.actionText}>Regions</T>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t(showReset?'Reset':'Fit route')} style={[styles.pill,!full&&{paddingHorizontal:12,gap:4}]} onPress={resetOrFit}>
        <Icon name={showReset?'reset':'route'} size={18}/>
        {!compactActions&&<T kind="label" style={{fontSize:15}}>{showReset?'Reset':'Fit route'}</T>}
      </Pressable>
    </View>}
    <View pointerEvents="none" style={[styles.attribution,full?mobile?{right:12,bottom:bottom+14,backgroundColor:'transparent',opacity:.75}:{left:left+12,bottom:bottom-16}:{right:12,bottom:5}]}><T raw kind="small" style={{fontSize:12,lineHeight:14,color:palette.mapInk}}>Natural Earth</T></View>
    {showRegions && <Sheet title="Regions" onClose={()=>setShowRegions(false)}>
      <T kind="card">Zoom to an area</T>
      <View style={common.wrap}>
        {focusAreas.map(target=><Button key={target.label} mode={area===target.label?'primary':'outline'} onPress={()=>focus(target)}>{target.label}</Button>)}
      </View>
      <T kind="card">All 34 regions</T>
      <GroupedList>{ordered.map(region=><ListRow key={region.id} title={zh?region.chinese:region.name}
        subtitle={zh?region.name:region.chinese} value={region.cities[0]} onPress={()=>openRegion(region.id)}/>)}</GroupedList>
    </Sheet>}
    {!full && !trip && <View style={{position:'absolute',top:12,left:12,right:75,alignItems:'flex-start'}}>
      <ScrollView horizontal contentContainerStyle={styles.routeBar} showsHorizontalScrollIndicator={false}>
        {route.map((id,index)=><Pressable key={id+index} accessibilityRole="button" onPress={()=>onCity(id)} style={[common.row, {minWidth:44,minHeight:44}]}>
          {index>0 && <Icon name="chevron" size={14} color={palette.muted}/>}<T kind="label">{markerNames[markerKey(id)]}</T>
        </Pressable>)}
      </ScrollView>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  frame: {position:'relative',overflow:'hidden',backgroundColor:palette.mapSea},
  markerTarget: {position:'absolute', alignItems:'center', justifyContent:'center', borderRadius:radius.round},
  dot: {width:9,height:9,borderRadius:radius.round,backgroundColor:palette.mapDot,borderWidth:1.6,borderColor:palette.onPhoto,boxShadow:`0 1px 3px ${palette.shadeLift}`},
  activeDot: {backgroundColor:accent,width:15,height:15,borderRadius:radius.small,borderWidth:2.5},
  numberedDot: {width:22,height:22,borderRadius:radius.round,borderWidth:2,alignItems:'center',justifyContent:'center'},
  pinNumber: {color:palette.onPhoto,fontSize:12,lineHeight:16,fontWeight:'700'},
  cityLabel: {justifyContent:'center',alignItems:'center',flexDirection:'row',gap:4},
  number: {backgroundColor:accent,borderRadius:16,alignItems:'center',justifyContent:'center'},
  activeLabel: { ...depth.float,borderRadius:22,backgroundColor:paper},
  cityText: {color:palette.mapInk,letterSpacing:-.24,fontWeight:'600'},
  halo: {textShadowColor:palette.mapHalo,textShadowRadius:3,textShadowOffset:{width:0,height:1}},
  near:{...depth.float,position:'absolute',width:188,backgroundColor:palette.glassSolid,borderRadius:radius.image,overflow:'hidden',cursor:'pointer'},
  nearRow:{flexDirection:'row',alignItems:'center',gap:8,minHeight:48,paddingHorizontal:16},
  controlRow: {position:'absolute',flexDirection:'row',gap:8,alignItems:'center'},
  pill: {...depth.glass,...depth.float,flexDirection:'row',alignItems:'center',gap:8,borderRadius:22,minHeight:44,paddingHorizontal:12,minWidth:44,justifyContent:'center'},
  separator: {height:1,backgroundColor:palette.separator,marginHorizontal:8},
  controls: {position:'absolute',...depth.glass,...depth.float,alignItems:'center',borderRadius:22,overflow:'hidden'},
  control:{height:44,width:44,alignItems:'center',justifyContent:'center'},
  actionText:{fontSize:15,color:palette.ink},
  attribution:{position:'absolute',paddingHorizontal:3,borderRadius:999,backgroundColor:palette.glass},
  north:{...depth.glass,...depth.card,alignItems:'center',justifyContent:'center',borderRadius:22,width:44,height:44,position:'absolute',top:23},
  routeBar:{...depth.glass,paddingHorizontal:12,gap:8,borderRadius:22,minHeight:44},
});
