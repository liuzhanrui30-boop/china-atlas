import { useEffect, useMemo, useRef, useState, type PointerEvent as WebPointer } from 'react';
import { Image, PanResponder, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import {rulerFor} from './mapMeasure';
import {MapDetail,detailAt} from './MapDetail';
import {MapWater} from './MapWater';
import Svg, { G, Path } from 'react-native-svg';
import geography from '../assets/map.json';
import { classicCities, cities, type CityId } from './catalog';
import { useLanguage, useTranslate } from './language';
import { cityPoint } from './mapCities';
import {useReducedMotion} from './useReducedMotion';
import { fit, focusAreas, limit, markerLayout, national, routeBounds, type MapStop, type Box } from './mapLayout';
import { tripRoute, type Trip } from './planner';
import { regions } from './regions';
import { Button, common, depth, GroupedList, Icon, ListRow, palette, radius, Sheet, T, type IconName } from './ui';

const accent = '#0064EB';
const paper = 'rgba(255,255,255,.96)';
const terrain = require('../assets/terrain.jpg');

function curve(route: readonly [number,number][]) {
  return route.map(([x,y],index) => {
    if (!index) return 'M' + x + ' ' + y;
    const [u,v] = route[index-1]!;
    return 'Q' + ((x+u)/2 + (y-v)*.14) + ' ' + ((y+v)/2 - (x-u)*.14) + ' ' + x + ' ' + y;
  }).join(' ');
}

function Control({icon,label,action,disabled}: {icon: IconName; label: string; action: () => void; disabled?: boolean}) {
  const t = useTranslate();
  return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} disabled={disabled} onPress={action}
    style={({pressed})=>[styles.control, pressed && {backgroundColor:palette.tint}, disabled && {opacity:.35}]}>
    <Icon name={icon} color={palette.ink} size={21}/>
  </Pressable>;
}

type Drag = { id: number; x: number; y: number; box: Box; active: boolean };
type Props = {
  compact: boolean;
  trip?: Trip;
  stops?: readonly MapStop[];
  onStop?:(rank:number)=>void;
  focusRequest?:{city?:CityId};
  highlightCity?:CityId;
  preview?: readonly CityId[];
  height?: number;
  insetRight?: number;
  onSearch?: () => void;
  onRegion: (id: string) => void;
  onCity: (name: string) => void;
};
export function AtlasMap({onRegion, onCity, compact, trip, stops, onStop, focusRequest, highlightCity, preview, height, insetRight = 0, onSearch}: Props) {
  const t = useTranslate();
  const zh = useLanguage() === 'zh';
  const reduce=useReducedMotion();
  const lastRoute=useRef<string>('');
  const web = Platform.OS === 'web';
  const {height: screenHeight, fontScale} = useWindowDimensions();
  const mobile = compact && !!onSearch;
  const top = mobile ? 68 : onSearch ? 24 : trip ? 8 : 12;
  const bottom = mobile ? 56 : trip ? 30 : 15;
  const route=stops?.length?[]:trip?tripRoute(trip.preferences):(preview??classicCities);
  const points=stops?.length?stops.map(s=>s.point):route.map(cityPoint);
  const routeKey=stops?.length?stops.map(s=>s.id).join('|'):route.join('|');
  const openPin=(name:string,rank:number)=>stops?.length&&rank&&onStop?onStop(rank):onCity(name);
  const highlight=(rank:number)=>!!rank&&highlightCity!==undefined&&route[rank-1]===highlightCity;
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
  const [originX, originY, viewWidth] = box;
  const factor = size.width / viewWidth;
  const scale = factor || 1;
  const baseBox = fit(national, size.width, size.height);
  const zoomed = viewWidth < baseBox[2] * .99;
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
  const region = regions.find(item => item.id === hovered);

  function stopAnimation() {
    if (animation.current !== undefined && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(animation.current);
    animation.current = undefined;
  }

  useEffect(() => stopAnimation, []);
  useEffect(() => {
    // Changing a route while zoomed should never leave its stops off screen.
    stopAnimation();
    const bounds = routeBounds(points);
    const regional = !!stops?.length || !!trip || route.length > 1 && Math.max(bounds[2],bounds[3]) < 148;
    const box=regional?bounds:national;
    const label=regional?'Route':'All China';
    if(lastRoute.current&&lastRoute.current!==routeKey&&size.width&&size.height)focus({box,label});
    else{setView(box);setArea(label);setHovered(undefined);}
    lastRoute.current=routeKey;
  }, [routeKey,!!trip]);
  useEffect(()=>{
    if(!focusRequest||!trip||!size.width)return;
    const city=focusRequest.city;
    if(city){
      const [x,y]=cityPoint(city);
      focus({label:'Route',box:[x-48,y-48,96,96]});
    }else focus({label:'Route',box:routeBounds(points)});
  },[focusRequest,size.width]);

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
    let distance = 0;
    const pinch = (event: TouchEvent) => {
      if (event.touches.length !== 2) { distance = 0; return; }
      const a = event.touches[0]!, b = event.touches[1]!;
      const span = Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY);
      if (event.cancelable) event.preventDefault();
      if (span > 5 && distance) {
        drag.current = undefined;
        suppressClick.current = true;
        const rect = node.getBoundingClientRect();
        zoom(distance/span, ((a.clientX+b.clientX)/2-rect.left)/rect.width, ((a.clientY+b.clientY)/2-rect.top)/rect.height);
      }
      distance = span;
    };
    node.addEventListener('wheel', wheel, { passive: false });
    node.addEventListener('touchmove',pinch,{passive:false});
    node.addEventListener('touchend',pinch);
    return () => {
      node.removeEventListener('wheel', wheel);
      node.removeEventListener('touchmove',pinch);
      node.removeEventListener('touchend',pinch);
    };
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
      if (width === largest) return national;
      const height = current[3] * width / current[2];
      return limit([current[0] + (current[2] - width) * anchorX, current[1] + (current[3] - height) * anchorY, width, height]);
    });
  }

  function focus(target: typeof focusAreas[number]) {
    stopAnimation();
    setShowRegions(false);
    setArea(target.label);
    setHovered(undefined);
    if (typeof requestAnimationFrame !== 'function' || reduce) {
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
    if (!event.isPrimary || event.button !== 0) return;
    suppressClick.current = false;
    if (event.pointerType === 'touch' && !zoomed) return;
    stopAnimation();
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

  const small = size.width < 550;
  const tight=size.width/fontScale<347;
  const compactActions=size.width/fontScale<276;
  const controlRight = size.width - (mobile ? 59 : 62);
  const labels = markerLayout(box, size.width, size.height, route, t, [
    {x: 0, y: size.height - (mobile ? 14 : 55), w: 240, h: 65},
    {x: controlRight, y: size.height - (mobile ? 60 : 108), w: 68, h: 150},
    ...(onSearch && !mobile ? [{x:0,y:0,w:355,h:52}] : []),
    ...(!mobile ? [{x:controlRight,y:0,w:70,h:62}] : []),
  ], fontScale,stops);
  const activePath = curve(points);
  const openRegion = (id: string) => { setShowRegions(false); onRegion(id); };
  // Cover the search and controls too. Keep points and accessible labels
  // in the smaller interactive rectangle so overlays cannot occlude them.
  const ruler=rulerFor({x:box[0]+box[2]/2,y:box[1]+box[3]/2},scale);
  const art:Box=[originX,originY-top/scale,viewWidth+insetRight/scale,box[3]+(top+bottom)/scale];
  const map = <>
    {factor > 0 && <Image pointerEvents="none" source={terrain} resizeMode="stretch"
      style={{position:'absolute',width:1390*scale,height:856*scale,left:(-334-originX)*scale,top:(-228-originY)*scale}} />}
    <Svg style={{position:'absolute',top:-top,left:0}} width={Math.max(1,size.width+insetRight)} height={Math.max(1,size.height+top+bottom)} viewBox={art.join(' ')} preserveAspectRatio="none">
      <MapDetail scale={scale} box={art}/>
      <G stroke="rgba(255,255,255,.91)" strokeWidth={(scale<1?1.07:1.52)/scale} strokeLinejoin="round">
        {Object.entries(geography.regions).map(([id,shape]) => {
          const label = regions.find(item=>item.id === id)?.name;
          const fill = hovered === id ? 'rgba(9,106,213,.20)' : 'rgba(255,255,255,.002)';
          if(web) return <path key={id} d={shape} fill={fill} aria-label={label && t(label)} role="button" tabIndex={0}
            onMouseEnter={() => { if (!drag.current?.active) setHovered(id); }} onMouseLeave={()=>setHovered(undefined)}
            onFocus={event=>{if(event.target.matches(':focus-visible')) setHovered(id);}} onBlur={()=>setHovered(undefined)}
            style={{cursor:'pointer'}} onClick={()=>onRegion(id)} onKeyDown={event=>{
              if(event.key==='Enter'||event.key===' '){event.preventDefault();onRegion(id);}
            }} />;
          return <Path key={id} d={shape} fill={fill} onPress={()=>onRegion(id)} accessibilityLabel={label && t(label)}/>;
        })}
      </G>
      {scale<detailAt&&<MapWater scale={scale}/>}
      {points.length > 1 && [paper,accent].map((stroke,i)=><Path key={stroke} d={activePath} pointerEvents="none"
        fill="none" stroke={stroke} strokeWidth={(i ? 3.7 : 7)/scale} strokeLinecap="round" strokeLinejoin="round"/>)}
    </Svg>
    {labels.map(p=>{
      const a = p.label;
      if (!a || !p.rank) return null;
      const dx = Math.max(a.x+8, Math.min(p.x, a.x+a.w-8))-p.x;
      const dy = Math.max(a.y+5, Math.min(p.y, a.y+a.h-5))-p.y;
      const line = Math.hypot(dx,dy);
      if (line < 17) return null;
      return <View key={'leader-'+p.id} pointerEvents="none" style={{position:'absolute',height:1.3,width:line,left:p.x+(dx-line)/2,
        top:p.y+dy/2,backgroundColor:accent,transform:[{rotate:Math.atan2(dy,dx)+'rad'}]}}/>;
    })}
    {labels.map(p=><Pressable key={'pin-'+p.id} onPress={()=>openPin(p.name,p.rank)} accessibilityRole="button"
      accessibilityLabel={t('Explore')+' '+p.text} hitSlop={p.rank?6:5}
      style={[styles.dot,{left:p.x,top:p.y},!!p.rank && styles.activeDot,highlight(p.rank)&&{backgroundColor:palette.success,width:18,height:18,borderRadius:10,marginLeft:-9,marginTop:-9}]}/>)}
    {labels.map(({id,x,y,label:a,rank,name,text,fontSize})=>a && <Pressable key={id} accessibilityRole="button"
      accessibilityLabel={rank ? (zh?'第 '+rank+' 站，':'Stop '+rank+', ')+text : text}
      onPress={()=>openPin(name,rank)} hitSlop={5}
      style={({pressed})=>[styles.cityLabel,{left:a.x,top:a.y,width:a.w,height:a.h},!!rank && styles.activeLabel, pressed && {opacity:.65}]}>
      {!!rank && <View style={[styles.number,{height:a.h-6,width:a.h-6},highlight(rank)&&{backgroundColor:palette.success}]}><T raw kind="label" style={{color:palette.paper,fontSize:fontSize-1}}>{rank}</T></View>}
      {(!rank||a.w>a.h+14)&&<T raw numberOfLines={1} kind="label" style={[styles.cityText,{fontSize,lineHeight:fontSize+5},!rank && styles.halo,!!rank && {fontWeight:'700',paddingRight:4,flexShrink:1}]}>{text}</T>}
    </Pressable>)}
  </>;
  const frame = height ?? (compact ? Math.min(435,Math.max(310,screenHeight * .44)) : 465);
  const showReset=!trip&&!stops?.length&&(zoomed||!area);
  const reset = ()=>focus(focusAreas[0]!);
  return <View style={[styles.frame,{height:frame},!onSearch && {borderRadius:radius.card}]}>
    <View {...(!web && nativePan.panHandlers)} style={[StyleSheet.absoluteFill,{top,bottom,right:insetRight}]} onLayout={event=>{
      const {width,height} = event.nativeEvent.layout;
      setSize(prev=>prev.width===width && prev.height===height ? prev : {width,height});
    }}>
      {web ? <div ref={surface} style={{position:'absolute',inset:0,cursor:'grab',touchAction:zoomed?'none':'pan-y',userSelect:'none'}}
        onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerEnd} onPointerCancel={pointerEnd}
        onPointerLeave={event=>{if(!drag.current?.active)pointerEnd(event);}} onLostPointerCapture={pointerEnd}
        onClickCapture={event=>{
          if(suppressClick.current && event.detail>0){ event.stopPropagation();event.preventDefault(); }
          suppressClick.current=false;
        }}>{map}</div> : map}
    </View>
    {!!onSearch && <Pressable accessibilityRole="button" accessibilityLabel={t('Search cities, sights or food')} onPress={onSearch}
      style={({pressed})=>[styles.search, {top:mobile?12:25,left:mobile?16:28}, mobile ? {right:16} : {width:328},pressed && {opacity:.85}]}>
      <Icon name="search" color={palette.muted} size={21}/>
      <T numberOfLines={1} style={{flex:1,color:palette.muted,fontSize:16}}>Search cities, sights or food</T>
      <Icon name="chevron" color={palette.muted} size={16}/>
    </Pressable>}
    {!mobile && <View style={[styles.north,{right:insetRight+18}]} pointerEvents="none">
      <T raw kind="label" style={{fontSize:10,color:palette.ink,lineHeight:12}}>N</T>
      <Svg style={{transform:[{rotate:(ruler?.north??0)+'deg'}]}} width={16} height={22} viewBox="0 0 16 22"><Path d="M8 0L14 11H2Z" fill="#EF5547"/><Path d="M8 22L2 11H14Z" fill="#485668"/></Svg>
    </View>}
    {!!region && web && !small && <View style={[styles.pill,{position:'absolute',alignSelf:'center',right:insetRight+22,bottom:138}]} pointerEvents="none">
      <T raw kind="label" style={{color:palette.ink}}>{region.name} · {region.chinese}</T>
    </View>}
    <View style={[styles.controls,{right:insetRight+(mobile?13:18),bottom:mobile?25:23}]}>
      <Control icon="plus" label="Zoom in" action={()=>zoom(.65)} disabled={viewWidth<=baseBox[2]/16+.02}/>
      <View style={styles.separator}/>
      <Control icon="minus" label="Zoom out" action={()=>zoom(1/.65)} disabled={!zoomed}/>
    </View>
    <View style={[styles.controlRow,{bottom:mobile?25:23,left:mobile||trip||stops?.length?12:24}]}>
      <Pressable accessibilityRole="button" style={[styles.pill,(!!trip||!!stops?.length||tight)&&{paddingHorizontal:tight?9:10,gap:4}]} onPress={()=>setShowRegions(true)}>
        <Icon name="layers" size={18} color={palette.ink}/><T kind="label" style={styles.actionText}>Regions</T>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t(showReset?'Reset':'Fit route')} style={[styles.pill,(!!trip||!!stops?.length||tight)&&{paddingHorizontal:tight?9:10,gap:4}]} onPress={showReset?reset:()=>focus({label:'Route',box:routeBounds(points)})}>
        <Icon name={showReset?'reset':'route'} size={18}/>
        {!compactActions&&<T kind="label" style={{fontSize:14}}>{showReset?'Reset':'Fit route'}</T>}
      </Pressable>
    </View>
    <View pointerEvents="none" style={[styles.attribution,{right:insetRight+13,bottom:mobile?8:5}]}><T raw kind="small" style={{fontSize:10,lineHeight:12,color:'#395568'}}>Natural Earth</T></View>
    {showRegions && <Sheet title="Regions" onClose={()=>setShowRegions(false)}>
      <T kind="card">Zoom to an area</T>
      <View style={common.wrap}>
        {focusAreas.map(target=><Button key={target.label} mode={area===target.label?'primary':'outline'} onPress={()=>focus(target)}>{target.label}</Button>)}
      </View>
      <T kind="card">All 34 regions</T>
      <GroupedList>{regions.map(region=><ListRow key={region.id} title={zh?region.chinese:region.name}
        subtitle={zh?region.name:region.chinese} value={region.cities[0]} onPress={()=>openRegion(region.id)}/>)}</GroupedList>
    </Sheet>}
    {!onSearch && !trip && <View style={{position:'absolute',top:12,left:12,right:75,alignItems:'flex-start'}}>
      <ScrollView horizontal contentContainerStyle={styles.routeBar} showsHorizontalScrollIndicator={false}>
        {route.map((id,index)=><Pressable key={id+index} accessibilityRole="button" onPress={()=>onCity(id)} style={common.row}>
          {index>0 && <Icon name="chevron" size={14} color={palette.muted}/>}<T kind="label">{cities[id].name}</T>
        </Pressable>)}
      </ScrollView>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  frame: {position:'relative',overflow:'hidden',backgroundColor:'#ADD9ED'},
  dot: {position:'absolute',width:9,height:9,marginLeft:-4.5,marginTop:-4.5,borderRadius:6,backgroundColor:'#315963',borderWidth:1.6,borderColor:'#FFF',boxShadow:'0 1px 3px rgba(0,15,35,.2)'},
  activeDot: {backgroundColor:accent,width:15,height:15,marginLeft:-7.5,marginTop:-7.5,borderRadius:9,borderWidth:2.5},
  cityLabel: {position:'absolute',justifyContent:'center',alignItems:'center',flexDirection:'row',gap:4},
  number: {backgroundColor:accent,borderRadius:16,alignItems:'center',justifyContent:'center'},
  activeLabel: { ...depth.float,borderRadius:22,backgroundColor:paper},
  cityText: {color:'#192F38',letterSpacing:-.24,fontWeight:'600'},
  halo: {textShadowColor:'rgba(255,255,255,.98)',textShadowRadius:3,textShadowOffset:{width:0,height:1}},
  search: {position:'absolute',...depth.glass,...depth.float,flexDirection:'row',alignItems:'center',gap:11,minHeight:49,borderRadius:27,paddingHorizontal:16},
  controlRow: {position:'absolute',flexDirection:'row',gap:8,alignItems:'center'},
  pill: {...depth.glass,...depth.float,flexDirection:'row',alignItems:'center',gap:7,borderRadius:26,minHeight:44,paddingHorizontal:14,minWidth:44,justifyContent:'center'},
  separator: {height:1,backgroundColor:palette.separator,marginHorizontal:9},
  controls: {position:'absolute',...depth.glass,...depth.float,alignItems:'center',borderRadius:23,overflow:'hidden'},
  control:{height:44,width:44,alignItems:'center',justifyContent:'center'},
  actionText:{fontSize:14,color:palette.ink},
  attribution:{position:'absolute',paddingHorizontal:3,borderRadius:3,backgroundColor:'rgba(255,255,255,.53)'},
  north:{...depth.glass,...depth.card,alignItems:'center',justifyContent:'center',borderRadius:23,width:44,height:44,position:'absolute',top:23},
  routeBar:{...depth.glass,paddingHorizontal:14,gap:9,borderRadius:23,minHeight:44},
});
