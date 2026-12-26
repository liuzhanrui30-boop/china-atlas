import {memo, startTransition, useCallback, useDeferredValue, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ComponentRef, type ReactNode, type Ref} from 'react';
import {Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AtlasMap, type MapCamera} from './AtlasMap';
import type {CityId} from './catalogTypes';
import {markerKey} from './mapCities';
import {DiscoverPhoto} from './DiscoverPhoto';
import {bindDiscoverScroll} from './discoverScroll';
import type {Cover} from './discoverMedia';
import {tripRange} from './dateText';
import type {Favorites} from './favorites';
import type {tripMoment} from './journey';
import {useLanguage, useTranslate} from './language';
import {markerNames, phoneControls, type Box} from './mapLayout';
import {mapSnapshot} from './mapMotion';
import {calm, mark, pickPhoto, usePast} from './motion';
import {homeCities, previewCities, templates, tripRoute, type RouteTemplate} from './homeRoutes';
import type {Trip} from './planner';
import {regions} from './regions';
import {tabHeight} from './Shell';
import {cardShade} from './themeTokens';
import type {regionalFeature} from './tripHub';
import {Button, common, depth, GroupedList, ListRow, Icon, IconButton, OnPhoto, palette, PhotoShade, radius, size, T, type IconName} from './ui';
import {takeHomeIntent} from './homeLaunch';
import type {PrimaryRoute} from './router';

const showcase = Object.keys(homeCities) as (keyof typeof homeCities)[];
const cityName = (id: CityId) => markerNames[markerKey(id)];
const web = Platform.OS === 'web';

export type HomeMemory = {selection: number; previewing?: boolean; card: number; view?: Box; offset?: number; picked?: string};
type Card = {key: string; title: string; note: string; image: Cover};

// The rail's resting index belongs to home memory. The map reads the exact
// index. On web the panel only needs to know if the saved trip is selected.
function routeChoice(memory: HomeMemory) {
  const listeners = new Set<() => void>();
  return {
    read: () => memory.selection,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    select(index: number) {
      if (memory.selection === index) return;
      memory.selection = index;
      memory.previewing = true;
      listeners.forEach(listener => listener());
    },
  };
}

// A measured control width only changes the map's label reservations.
// Keep the sheet, rails and responders out of that first layout update.
function PreviewMap({choice, count, map, measured}: {
  measured: ReturnType<typeof mapSnapshot<number>>;
  choice: ReturnType<typeof routeChoice>; count: number; map: ComponentProps<typeof AtlasMap>;
}) {
  const selection = useSyncExternalStore(choice.subscribe, choice.read, choice.read);
  const template = templates[Math.min(selection, count - 1)]!;
  const preview = useMemo(() => previewCities(template), [template]);
  const regionsWidth = useSyncExternalStore(measured.subscribe, measured.read, measured.read);
  const full = map.compact && map.full ? {...map.full, regionsWidth} : map.full;
  return <AtlasMap {...map} full={full} preview={preview}/>;
}

function RailShade({id, strong = false}: {id: string; strong?: boolean}) {
  return web ? <div aria-hidden style={{position: 'absolute', inset: 0, pointerEvents: 'none', backgroundImage: cardShade(strong)}}/>
    : <PhotoShade id={id} strong={strong}/>;
}

function MapButton({icon, label, text, onPress, disabled, onWidth}: {icon: IconName; label: string; text?: string; onPress: () => void; disabled?: boolean; onWidth?: (width: number) => void}) {
  const t = useTranslate();
  return <Pressable accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} disabled={disabled}
    onLayout={onWidth && (event => onWidth(event.nativeEvent.layout.width))}
    style={[styles.glassButton, !!text && styles.glassLabel, disabled && {opacity: .45}]}>
    <Icon name={icon} size={20} color={palette.ink}/>
    {!!text && <T raw kind="label" style={{color: palette.ink, fontSize: size.note}}>{text}</T>}
  </Pressable>;
}

/** The four things a new visitor most often needs, named in words. One quiet card, one colour. */
function Start({items}: {items: {icon: IconName; title: string; onPress: () => void}[]}) {
  const {fontScale}=useWindowDimensions();
  const large=Platform.OS!=='web'&&fontScale>1.3;
  return <View {...mark('shortcuts')} style={[styles.start,large&&{flexWrap:'wrap'}]}>
    {items.map(({icon, title, onPress}) => <Pressable key={title} accessibilityRole="button" accessibilityLabel={Platform.OS==='ios'?title:undefined} onPress={onPress} style={({pressed}) => [styles.startItem, large&&{flexBasis:'50%',paddingVertical:12}, pressed && {backgroundColor: palette.tint}]}>
      <Icon name={icon} size={24}/>
      <T raw kind="label" numberOfLines={large?undefined:2} style={{color: palette.ink, textAlign: 'center', fontWeight: '500'}}>{title}</T>
    </Pressable>)}
  </View>;
}

/** What a tap on the map says about a region before the full guide is opened. */
function RegionCard({id, onOpen, onClose}: {id: string; onOpen: () => void; onClose: () => void}) {
  const t = useTranslate(), zh = useLanguage() === 'zh';
  const region = regions.find(item => item.id === id)!;
  const count = region.cities.length;
  return <View key={id} {...mark('rise', 'photo-card')} style={{gap: 16, paddingHorizontal: 16}}>
    <View style={{flexDirection: 'row', gap: 16, alignItems: 'center'}}>
      <View style={{width: 104, height: 104, borderRadius: radius.image, overflow: 'hidden', backgroundColor: palette.skeleton}}>
        <DiscoverPhoto cover={{region: id}} width={104} height={104}/>
      </View>
      <View style={{flex: 1, gap: 4}}>
        <T raw kind="heading">{zh ? region.chinese : region.name}</T>
        <T raw kind="small">{zh ? region.name : region.chinese} · {t(region.stay)}</T>
        <T raw kind="small" style={{color: palette.soft}} numberOfLines={3}>{region.highlights.slice(0, 2).map(t).join(' · ')}</T>
      </View>
      <View style={{alignSelf: 'flex-start'}}><IconButton name="close" label={zh ? '返回全国地图' : 'Back to all of China'} onPress={onClose}/></View>
    </View>
    <View style={{flexDirection: 'row', gap: 12}}>
      <View style={styles.fact}><T raw kind="small">{zh ? '最佳季节' : 'Best time'}</T><T kind="card" numberOfLines={3} style={{fontSize: 15, lineHeight: 20}}>{region.bestSeason}</T></View>
      <View style={styles.fact}><T raw kind="small">{zh ? '目的地' : 'Places to base yourself'}</T><T raw kind="card" numberOfLines={2} style={{fontSize: 15, lineHeight: 20}}>{region.cities.slice(0, 3).map(t).join(', ') + (count > 3 ? ' +' + (count - 3) : '')}</T></View>
    </View>
    <Button icon="map" style={{alignSelf: 'stretch'}} onPress={onOpen}>{zh ? '打开' + region.chinese + '攻略' : 'Open ' + region.name + ' guide'}</Button>
  </View>;
}

export function Explore({memory, compact: phone, onTab, onCity, onRegion, onSearch, onTemplate, onGuide, onRoutes, onVisa, onPayments, onTranslate,
  firstPaint, trip, today, regional, tripName, onStop, onResume, favorites, onFavorite, onSaved, onCities, onPlan, onAccount, top}: {
  firstPaint?: Promise<void>;
  onTab: (page: PrimaryRoute) => void; memory: HomeMemory; onResume: () => void; favorites: Favorites; onFavorite: (id: string) => void; onSaved: () => void; onCities: () => void; onPlan: () => void;
  compact: boolean; onCity: (name: string) => void; onRegion: (id: string) => void; trip?: Trip; today?: ReturnType<typeof tripMoment>; regional?: ReturnType<typeof regionalFeature>; tripName?: string; onStop: (index: number) => void;
  onSearch: (initial?: string) => void; onTemplate: (template: RouteTemplate) => void; onGuide: (template: RouteTemplate) => void; onRoutes: (index?: number) => void;
  onVisa: () => void; onPayments: () => void; onTranslate: () => void; onAccount: () => void; top: number;
}) {
  const t = useTranslate(), lang = useLanguage(), zh = lang === 'zh';
  const insets=useSafeAreaInsets(),bottom=insets.bottom,left=Platform.OS==='ios'?0:insets.left;
  const {width, height, fontScale} = useWindowDimensions();
  const choice = useMemo(() => routeChoice(memory), [memory]);
  const [picked, pick] = useState(memory.picked);
  const [measured] = useState(() => mapSnapshot(150));
  const [away] = useState(() => mapSnapshot(false));
  const camera = useRef<MapCamera>(null);
  useEffect(() => {
    if (web) takeHomeIntent({onSearch, onGuide, onTemplate, onRoutes, onVisa, onPayments,
      onTranslate, onPlan, onAccount, onTab, onRegions: () => camera.current?.browse()});
  }, []);

  // A sheet over the map on phones and small tablets. A side panel on wide screens and on a phone held sideways.
  const compact = phone && !(width >= 600 && height < 520);
  const edge = phone ? 8 : 16;
  const panelWidth = compact ? width : Math.min(420, Math.max(phone ? 300 : 360, width * (phone ? .42 : .3)));
  const tabs = phone ? tabHeight(fontScale) + bottom : 0;
  const peek = 116, half = Math.round(Math.max(300, Math.min(440, height * .5)) * Math.min(1.25, Math.max(1, fontScale)));
  // Keep the minimum space for Search and the map below the safe area.
  const visible = Math.min(half, height - tabs - top - 190);
  const spacer = height - tabs - peek;
  const stops = {half: visible - peek, full: spacer - top - 72};
  const sheet = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(memory.offset ?? stops.half);
  const slide = useCallback((y: number, animated = true) => sheet.current?.scrollTo({y, animated: animated && !calm()}), []);
  useLayoutEffect(() => { if (compact) slide(offset.current, false); }, [compact]);
  const reportHeight = useRef<(y: number) => void>(null);
  const rememberPanel = useCallback((y: number) => {
    offset.current = memory.offset = y;
    reportHeight.current?.(y);
  }, [memory]);

  // App's trip hub already filters previous regional trips using its China
  // clock. A new visitor needs neither a second clock nor a date formatter.
  const withTrip = !!(trip && today?.phase !== 'past' || regional);
  const traveling = !!trip && today?.phase === 'travel';
  const live = traveling || !!regional && regional.active >= 0;
  const cards = useMemo<Card[]>(() => {
    // The rail stays short. The rest are one tap away under See all.
    return templates.slice(0, 6).map((template, index) => ({key: template.name, title: index ? t(template.name) : t('Classic China'), image: {route: template},
        note: template.days + (zh ? ' 天 · ' : template.days === 1 ? ' day · ' : ' days · ') + template.cities.length + (zh ? ' 座城市' : template.cities.length === 1 ? ' city' : ' cities')}));
  }, [lang]);
  // The preview follows the saved trip until a different route settles.
  const panelIndex = () => web ? Number(withTrip && memory.previewing) : choice.read();
  const selected = useSyncExternalStore(choice.subscribe, panelIndex, panelIndex);
  const selection = Math.min(choice.read(), cards.length - 1);
  const mine = withTrip && !memory.previewing;
  const city = trip && (traveling ? trip.days[today!.index]!.city : tripRoute(trip.preferences)[0]!);
  const upcoming = withTrip && (regional ? {
    image: {region: regional.id, photo: regional.photoIndex}, title: regional.title, dates: tripRange(regional.start, regional.end, lang),
  } : trip && city && {
    image: {city}, title: traveling ? t(cityName(city)) : tripRoute(trip.preferences).map(id => t(cityName(id))).join(' → '),
    dates: (trip.preferences.flexible ? zh?'暂定 · ':'Tentative · ' : '') +
      tripRange(trip.preferences.start, trip.days.at(-1)!.date, lang),
  });

  // The route on the map follows the card that comes to rest.
  const cardWidth = Math.min(compact ? 420 : panelWidth - 32, panelWidth - (compact ? 56 : 32));
  const large=Platform.OS!=='web'&&fontScale>1.3;
  const flexibleCards=Platform.OS==='ios'&&large;
  const cardHeight = flexibleCards?undefined:large?Math.ceil(192*fontScale):Math.max(164, Math.min(compact ? 184 : 200, visible - 250));
  const step = cardWidth + 12;
  const rail = useRef<ComponentRef<typeof ScrollView>>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const touching = useRef(false);
  const routeOffset = useRef(selection * step);
  const settleRoute = () => {
    clearTimeout(settle.current);
    const next = Math.max(0, Math.min(cards.length - 1, Math.round(routeOffset.current / step)));
    if (!touching.current && next !== memory.selection) {
      settle.current = setTimeout(() => choice.select(next), 120);
    }
  };
  useEffect(() => () => clearTimeout(settle.current), [step, picked, cards.length]);
  useLayoutEffect(() => {
    if (picked) return;
    routeOffset.current = selection * step;
    choice.select(selection);
    if (selection) rail.current?.scrollTo({x: routeOffset.current, animated: false});
  }, [step, picked, cards.length]);
  const change = (next: number) => {
    const target = (next + cards.length) % cards.length;
    const previous = choice.read();
    choice.select(target);
    rail.current?.scrollTo({x: target * step, animated: !calm() && Math.abs(target - previous) === 1});
  };
  const open = (id?: string) => {
    memory.picked = id;
    pick(id);
    if (id) { if (compact) slide(stops.half); }
    else camera.current?.reset();
  };

  // Web covers track their own horizontal viewport. Snapping to another
  // route changes the preview on the map without rebuilding the cards.
  const nativeSelection = web ? 0 : selected;
  const routeCards = useMemo(() => cards.map((card, i) => {
    const near = web || Math.abs(i - nativeSelection) <= 2;
    const route = templates[i]!;
    return <View key={card.key} {...mark('card', 'photo-card')} style={[styles.route, {width: cardWidth, height: cardHeight}]}>
      <DiscoverPhoto cover={card.image} width={cardWidth} height={cardHeight} near={near} homeIndex={i}/>
      <RailShade id={'route-light-' + i} strong/>
      <Pressable accessibilityRole="button" accessibilityLabel={(zh ? '浏览攻略 · ' : 'View guide · ') + card.title + ' ' + card.note}
        onPress={event => { pickPhoto(event); onGuide(route); }} style={[flexibleCards?{padding:16,paddingTop:112,gap:4,flexGrow:1,justifyContent:'flex-end'}:styles.routePress,large&&{paddingBottom:72}]}>
        <T raw kind="heading" style={[styles.white, {paddingRight: 12}]}>{card.title}</T>
        <T raw kind="small" style={[styles.white, styles.routeNote, {paddingRight: large?0:80}]}>{card.note}</T>
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={(zh ? '规划 · ' : 'Plan · ') + card.title}
        onPress={() => onTemplate(route)} style={({pressed}) => [styles.routePlan, pressed && {opacity: .75}]}>
        <View style={styles.planPill}><T raw kind="label" style={{color: palette.accentFill, fontSize: 15}}>{zh ? '规划' : 'Plan'}</T></View>
      </Pressable>
    </View>;
  }), [cards, cardWidth, cardHeight, flexibleCards, large, nativeSelection, zh, onGuide, onTemplate]);
  const cityWidth = large ? Math.min(panelWidth-48,260) : compact ? Math.min(190, Math.round(width * .4)) : 172;
  const content = <View style={{gap: 32, paddingBottom: compact ? tabs + 32 : 24}}>
    {picked ? <RegionCard id={picked} onOpen={() => onRegion(picked)} onClose={() => open()}/> : <View style={{gap: 16}}>
      <View style={{paddingHorizontal: 20, gap: 4}}>
        <T raw kind="heading">{zh ? '探索中国' : 'Explore China'}</T>
      </View>
      <Start items={[
        {icon: 'calendar', title: zh ? '规划行程' : 'Plan a trip', onPress: onPlan},
        {icon: 'globe', title: zh ? '签证入境' : 'Visa & entry', onPress: onVisa},
        {icon: 'wallet', title: zh ? '支付和网络' : 'Pay & SIM', onPress: onPayments},
        {icon: 'translate', title: zh ? '翻译' : 'Translate', onPress: onTranslate},
      ]}/>
      {upcoming && <View {...mark('upcoming')} style={{paddingHorizontal: 16, gap: 8}}>
        <T kind="card" style={{paddingLeft: 4}}>{live ? 'Today' : 'Coming up'}</T>
        <GroupedList><ListRow rawTitle title={tripName??upcoming.title} subtitle={upcoming.dates} onPress={onResume}
          leading={<View style={{width: 56, height: 56, borderRadius: radius.small, overflow: 'hidden'}}>
            <DiscoverPhoto cover={upcoming.image} width={56} height={56}/>
          </View>}/></GroupedList>
      </View>}
      <Title text="Featured routes">
        {!phone && <IconButton tone="bare" name="back" label="Previous route" onPress={() => change(choice.read() - 1)}/>}
        {!phone && <IconButton tone="bare" name="chevron" label="Next route" onPress={() => change(choice.read() + 1)}/>}
        <Button mode="plain" onPress={() => onRoutes()}>See all</Button>
      </Title>
      <ScrollView ref={rail} {...mark('rail', 'snap')} style={{height: cardHeight, flexGrow: 0, flexShrink: 0}} horizontal directionalLockEnabled showsHorizontalScrollIndicator={false}
        decelerationRate="fast" snapToInterval={web ? undefined : step} scrollEventThrottle={32}
        onTouchStart={() => { touching.current = true; clearTimeout(settle.current); }}
        onTouchEnd={() => { touching.current = false; settleRoute(); }}
        onTouchCancel={() => { touching.current = false; settleRoute(); }}
        contentContainerStyle={{paddingHorizontal: 16, gap: 12}} onScroll={({nativeEvent: {contentOffset: {x}}}) => {
          routeOffset.current = x;
          settleRoute();
        }}>
        {firstPaint && compact && !selection && width <= step * 2
          ? <FirstRoutes paint={firstPaint} cards={routeCards} width={cardWidth} height={cardHeight!}/>
          : routeCards}
      </ScrollView>
    </View>}
    <View style={{gap: 12}}>
      <Title text="Cities">
        <IconButton tone="bare" name="heart" label="Favorites" onPress={onSaved}/>
        <Button mode="plain" onPress={onCities}>See all cities</Button>
      </Title>
      <CityRail paint={compact && !memory.card && !memory.offset ? firstPaint : undefined}
        {...{memory, cityWidth, favorites, onFavorite, onCity, rememberPanel}}/>
    </View>
  </View>;

  const search = <View {...mark('search')} style={styles.search}>
    <Pressable accessibilityRole="button" accessibilityLabel={t('Search cities, sights or food')} onPress={() => onSearch()} style={styles.searchPress}>
      <Icon name="search" color={palette.muted} size={20}/>
      <T numberOfLines={1} style={{flex: 1, color: palette.muted}}>{phone ? 'Search China' : 'Search cities, sights or food'}</T>
    </Pressable>
    {phone && <IconButton tone="bare" name="account" label="Account and settings" onPress={onAccount}/>}
  </View>;
  const inset = compact ? {top: top + 68, right: 0, left: 0, bottom: tabs + visible - phoneControls.sheetInset} : {top: top + edge + 8, right: 0, left: left + panelWidth + edge + 8, bottom: tabs + edge + 8};
  return <View style={{flex: 1}}>
    <PreviewMap choice={choice} count={cards.length} measured={measured} map={{
      compact, full: inset, camera, memory, picked, onAway: compact ? away.publish : undefined, onCity, onRegion: open,
      trip: mine ? trip : undefined, stops: mine ? regional?.stops : undefined,
      onStop: rank => { const stop = regional?.stops[rank - 1]; if (stop) onStop(stop.index); },
    }}/>
    {compact ? <>
      <ScrollView ref={sheet} {...mark('detents')} pointerEvents="box-none" showsVerticalScrollIndicator={false} scrollEventThrottle={48} style={StyleSheet.absoluteFill}
        directionalLockEnabled
        onScroll={({nativeEvent: {contentOffset: {y}}}) => rememberPanel(y)}
        contentContainerStyle={{pointerEvents: 'box-none', alignItems: 'center'}}>
        <View {...mark('spacer')} pointerEvents="none" style={{height: spacer, width: '100%'}}/>
        <View style={styles.controlRow}>
          <View {...mark('live', 'map-controls')} style={{flexDirection: 'row', gap: phoneControls.gap}}>
            <MapButton icon="layers" label="Regions" text={Platform.OS==='ios'&&large?undefined:zh ? '全部地区' : 'All regions'} onWidth={measured.publish} onPress={() => camera.current?.browse()}/>
            <MapReset position={away} picked={!!picked} onPress={() => picked ? open() : camera.current?.reset()}/>
          </View>
        </View>
        <View {...mark('live')} style={[styles.sheet, {minHeight: height}]}>
          <PanelHandle report={reportHeight} limit={stops.full - 40} initial={offset.current}
            onPress={() => slide(offset.current > stops.full - 40 ? stops.half : offset.current < stops.half - 40 ? stops.half : stops.full)}/>
          {content}
        </View>
      </ScrollView>
      <View style={[styles.topRow, {top: top + 8}]}>{search}</View>
    </> : <View {...mark('discover-panel')} style={[styles.panel, {width: panelWidth, top: top + edge, left: left + edge, bottom: tabs + edge}]}>
      <View style={{padding: phone ? 12 : 16, paddingBottom: 8, flexDirection: 'row', gap: 8}}>{search}</View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingTop: 8}}>{content}</ScrollView>
    </View>}
  </View>;
}

// The first pan only reveals this button. Updating Explore here would rebuild
// the map, every city and all the featured routes in a second React commit.
function MapReset({position, picked, onPress}: {position: ReturnType<typeof mapSnapshot<boolean>>; picked: boolean; onPress: () => void}) {
  const away = useSyncExternalStore(position.subscribe, position.read, position.read);
  // On the first pan, avoid mounting a Pressable and SVG inside the
  // camera's layout effect. display:none also excludes it from focus and AT.
  const button = useMemo(() => <MapButton icon="reset" label="Reset" onPress={onPress}/>, [onPress]);
  if (!web && !away && !picked) return null;
  return <View {...mark('pop')} style={!away && !picked && {display:'none'}}>{button}</View>;
}

// Crossing the threshold only changes this control's accessible name.
function PanelHandle({limit, report, initial, onPress}: {
  limit: number; report: Ref<(y: number) => void>; initial: number; onPress: () => void;
}) {
  const zh = useLanguage() === 'zh';
  const [raised, update] = usePast(limit);
  useImperativeHandle(report, () => update);
  useLayoutEffect(() => { update(initial); }, [limit, initial]);
  return <Pressable accessibilityRole="button" accessibilityLabel={raised ? zh ? '收起面板，显示地图' : 'Lower the panel to see the map' : zh ? '展开面板' : 'Raise the panel'}
    onPress={onPress} style={styles.grabberArea}><View style={styles.grabber}/></Pressable>;
}

function Title({text, children}: {text: string; children: ReactNode}) {
  const {fontScale}=useWindowDimensions();
  const stack=Platform.OS==='ios'&&fontScale>1.3;
  return <View style={[common.row, {justifyContent: 'space-between', paddingHorizontal: 20, minHeight: 44, gap: 4, marginBottom: -8},stack&&{alignItems:'flex-start',flexDirection:'column'}]}>
    <T kind="heading" style={{flexShrink: 1}}>{text}</T>
    <View style={{flexDirection: 'row',flexWrap:stack?'wrap':'nowrap'}}>{children}</View>
  </View>;
}

// Only a fresh phone overview has hidden cards to defer. Reserve the exact
// scroll range and fill it after paint even if the visitor never scrolls.
function useRailReady(paint?:Promise<void>){
  const [ready,setReady] = useState(!paint);
  useEffect(()=>{
    if(!paint || ready)return;
    let live=true;
    void paint.then(()=>{if(live)startTransition(()=>setReady(true))});
    return ()=>{live=false};
  },[paint,ready]);
  return !paint || ready;
}

function FirstRoutes({paint,cards,width,height}: {paint:Promise<void>;cards:ReactNode[];width:number;height:number}){
  const ready=useRailReady(paint);
  return <>{cards.map((card,i)=>ready||i<2?card:
    <View key={i} {...mark('card','photo-card')} style={[styles.route,{width,height}]}/>)}</>;
}

const CityRail = memo(function CityRail({paint,memory, cityWidth, favorites, onFavorite, onCity, rememberPanel}: {
  paint?:Promise<void>;
  memory: HomeMemory; cityWidth: number; favorites: Favorites; onFavorite: (id: string) => void; onCity: (name: string) => void;
  rememberPanel: (y: number) => void;
}) {
  const t = useTranslate(), zh = useLanguage() === 'zh';
  const [first, setFirst] = useState(memory.card);
  // Reserve the whole strip immediately. React can fill cards beyond the
  // preload band at lower priority. Always restore a scrolled rail in full.
  const ready = useRailReady(paint);
  const count = useDeferredValue(ready ? showcase.length : 0, ready ? web && !memory.card ? 5 : showcase.length : 0);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const stride = cityWidth + 12, height = Math.round(cityWidth * 1.24);
  useLayoutEffect(() => { if (memory.card) strip.current?.scrollTo({x: memory.card * stride, animated: false}); }, []);
  const rememberCity = useCallback((x: number) => {
    const next = Math.max(0, Math.round(x / stride));
    if (next === memory.card) return;
    memory.card = next;
    if (!web) setFirst(next);
  }, [memory, stride]);
  useLayoutEffect(() => {
    if (web && strip.current) return bindDiscoverScroll(strip.current as unknown as HTMLElement, rememberCity, rememberPanel);
  }, [rememberCity, rememberPanel]);
  return <ScrollView ref={strip} {...mark('rail')} style={{height, flexGrow: 0, flexShrink: 0}} horizontal directionalLockEnabled showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal: 16, gap: 12}} scrollEventThrottle={100}
    onScroll={({nativeEvent: {contentOffset: {x}}}) => rememberCity(x)}>
    {showcase.map((id, i) => {
      if (i >= count) return <View key={id} {...mark('card', 'photo-card')} style={[styles.city, {width: cityWidth, height}]}/>;
      const city = {name: cityName(id), chinese: homeCities[id]}, marked = favorites.cities.includes(id);
      return <View key={id} {...mark('card', 'photo-card')} style={[styles.city, {width: cityWidth, height}]}>
        <DiscoverPhoto cover={{city: id}} width={cityWidth} height={height} near={i >= first - 2 && i <= first + 4}/>
        <RailShade id={'light-' + id}/>
        <Pressable accessibilityRole="button" accessibilityLabel={t(city.name)} onPress={event => { pickPhoto(event); onCity(id); }} style={[StyleSheet.absoluteFill, {justifyContent: 'flex-end', padding: 16}]}>
          <T kind="card" style={[styles.white, {fontSize: size.card, lineHeight: 22}]}>{city.name}</T>
          <T raw kind="small" style={styles.white}>{zh ? city.name : city.chinese}</T>
        </Pressable>
        <View style={{position: 'absolute', top: 8, right: 8}}><OnPhoto.Provider value>
          <IconButton name="heart" label={(zh ? marked ? '取消收藏' : '收藏' : marked ? 'Unsave ' : 'Save ') + t(city.name)} onPress={() => onFavorite(id)} selected={marked}/>
        </OnPhoto.Provider></View>
      </View>;
    })}
  </ScrollView>;
});

const styles = StyleSheet.create({
  white: {color: palette.onPhoto, textShadowColor: palette.photoShadow, textShadowRadius: 6, textShadowOffset: {width: 0, height: 1}},
  route: {borderRadius: radius.card, overflow: 'hidden', backgroundColor: palette.night},
  routePress: {...StyleSheet.absoluteFill, padding: 16, justifyContent: 'flex-end', gap: 4},
  routeNote: {minHeight: 32, paddingTop: 6, fontWeight: '500'},
  routePlan: {position: 'absolute', right: 12, bottom: 8, minHeight: 44, justifyContent: 'center'},
  planPill: {minHeight: 34, minWidth: 68, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center', borderRadius: radius.round, backgroundColor: palette.onPhoto},
  city: {borderRadius: radius.card, overflow: 'hidden', backgroundColor: palette.night},
  fact: {flex: 1, gap: 4, padding: 12, borderRadius: radius.image, backgroundColor: palette.paper},
  topRow: {position: 'absolute', left: 12, right: 12, zIndex: 3, flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 640},
  search: {...depth.glass, ...depth.float, backgroundColor: palette.glassSolid, flex: 1, flexDirection: 'row', alignItems: 'center', borderRadius: radius.round, paddingRight: 4},
  searchPress: {flex: 1, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16},
  glassButton: {...depth.glass, ...depth.float, width: phoneControls.button, height: phoneControls.button, alignItems: 'center', justifyContent: 'center', borderRadius: radius.round},
  glassLabel: {width: 'auto', paddingHorizontal: 16, flexDirection: 'row', gap: 8},
  start: {...depth.card, flexDirection: 'row', marginHorizontal: 16, padding: 4, borderRadius: radius.card, backgroundColor: palette.paper},
  startItem: {flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 8, borderRadius: radius.image},
  controlRow: {width: '100%', maxWidth: phoneControls.maxWidth, height: 0, marginTop: 0, ...(web ? {top:-phoneControls.lift} : {transform: [{translateY: -phoneControls.lift}]}), paddingHorizontal: phoneControls.side, flexDirection: 'row', pointerEvents: 'box-none', zIndex: 1},
  sheet: {...depth.float, width: '100%', maxWidth: 640, backgroundColor: palette.canvas, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card},
  grabberArea: {height: 44, marginBottom: -20, paddingBottom: 20, zIndex: 1, alignItems: 'center', justifyContent: 'center', width: 132, alignSelf: 'center'},
  grabber: {width: 38, height: 5, borderRadius: radius.round, backgroundColor: palette.control, opacity: .6},
  panel: {...depth.glass, ...depth.float, backgroundColor: palette.glassSolid, position: 'absolute', borderRadius: radius.card, overflow: 'hidden'},
});
