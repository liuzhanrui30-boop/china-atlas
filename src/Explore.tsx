import {useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode} from 'react';
import {Image, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {AtlasMap, type MapCamera, type MapStatus} from './AtlasMap';
import {cities, cityIds, type CityId} from './catalog';
import {cityPhotos} from './cityPhotos';
import {tripRange} from './dates';
import type {Favorites} from './favorites';
import {tripMoment} from './journey';
import {useLanguage, useTranslate} from './language';
import type {Box} from './mapLayout';
import {calm, mark, pickPhoto} from './motion';
import {formatDate, templatePreferences, templates, tripRoute, type RouteTemplate, type Trip} from './planner';
import {images} from './regionMedia';
import type {RegionalPreferences} from './regionPlan';
import {regions} from './regions';
import {routeCover} from './routeCover';
import {tabHeight} from './Shell';
import {regionalFeature} from './tripHub';
import {Button, common, depth, GroupedList, Icon, IconButton, ListRow, OnPhoto, palette, PhotoShade, radius, spacing, T, type IconName} from './ui';
import {read, write} from './storage';
import {useChinaDate} from './useChinaDate';

const highlights: CityId[] = ['beijing', 'shanghai', 'zhangjiajie', 'chengdu', 'guilin', 'xian', 'lijiang', 'chongqing'];
const showcase = [...new Set([...highlights, ...cityIds])];
const web = Platform.OS === 'web';
const grabber = 24;
const hintKey = 'map-hint';

export type HomeMemory = {selection: number; card: number; view?: Box; offset?: number; picked?: string};
type Card = {key: string; title: string; cities: string; note: string; image: number; saved?: boolean};

function Glass({icon, label, text, onPress, disabled}: {icon: IconName; label: string; text?: string; onPress: () => void; disabled?: boolean}) {
  const t = useTranslate();
  return <Pressable {...mark('glass')} accessibilityRole="button" accessibilityLabel={t(label)} onPress={onPress} disabled={disabled} style={[styles.glassButton, !!text && styles.glassLabel, disabled && {opacity: .45}]}>
    <Icon name={icon} size={20} color={palette.ink}/>
    {!!text && <T raw kind="label" style={{color: palette.ink, fontSize: 15}}>{text}</T>}
  </Pressable>;
}

/** The four things a new visitor most often needs, named in words. */
function Start({items}: {items: {icon: IconName; title: string; color: string; onPress: () => void}[]}) {
  return <View style={{flexDirection: 'row', gap: 4, paddingHorizontal: 12}}>
    {items.map(({icon, title, color, onPress}) => <Pressable key={title} accessibilityRole="button" onPress={onPress} style={({pressed}) => [styles.start, pressed && {opacity: .7}]}>
      <View style={[styles.startIcon, {backgroundColor: color}]}><Icon name={icon} size={22} color={palette.onAccent}/></View>
      <T raw kind="label" numberOfLines={2} style={{color: palette.ink, textAlign: 'center', lineHeight: 17}}>{title}</T>
    </Pressable>)}
  </View>;
}

/** What a tap on the map says about a region before the full guide is opened. */
function RegionCard({id, onOpen, onClose}: {id: string; onOpen: () => void; onClose: () => void}) {
  const t = useTranslate(), zh = useLanguage() === 'zh';
  const region = regions.find(item => item.id === id)!;
  const cover = [0, 1, 2, 3].map(i => images[id + i]).find(Boolean);
  const count = region.cities.length;
  return <View key={id} {...mark('rise', 'photo-card')} style={{gap: 16, paddingHorizontal: 16}}>
    <View style={{flexDirection: 'row', gap: 16, alignItems: 'center'}}>
      <View style={{width: 104, height: 104, borderRadius: radius.image, overflow: 'hidden', backgroundColor: palette.skeleton}}>
        {cover && <Image source={cover.source} style={styles.fill} resizeMode="cover" accessible={false}/>}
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

export function Explore({memory, compact: phone, onCity, onRegion, onSearch, onTemplate, onGuide, onRoutes, onVisa, onPayments, onTranslate,
  trip, savedRegion, onStop, onResume, favorites, onFavorite, onSaved, onPlan, actions, top}: {
  memory: HomeMemory; onResume: () => void; favorites: Favorites; onFavorite: (id: string) => void; onSaved: () => void; onPlan: () => void;
  compact: boolean; onCity: (name: string) => void; onRegion: (id: string) => void; trip?: Trip; savedRegion?: RegionalPreferences; onStop: (index: number) => void;
  onSearch: () => void; onTemplate: (template: RouteTemplate) => void; onGuide: (template: RouteTemplate) => void; onRoutes: (index?: number) => void;
  onVisa: () => void; onPayments: () => void; onTranslate: () => void; actions: ReactNode; top: number;
}) {
  const t = useTranslate(), lang = useLanguage(), zh = lang === 'zh';
  const {bottom, left} = useSafeAreaInsets();
  const {width, height, fontScale} = useWindowDimensions();
  const day = useChinaDate();
  const [selected, select] = useState(memory.selection);
  const [picked, pick] = useState(memory.picked);
  const [status, report] = useState<MapStatus>({canZoomIn: true, canZoomOut: false, away: false});
  const camera = useRef<MapCamera>(null);

  // A sheet over the map on phones and small tablets. A side panel on wide screens and on a phone held sideways.
  const compact = phone && !(width >= 600 && height < 520);
  const edge = phone ? 8 : 16;
  const panelWidth = compact ? width : Math.min(420, Math.max(phone ? 300 : 360, width * (phone ? .42 : .3)));
  const tabs = phone ? tabHeight + bottom : 0;
  const peek = 116, half = Math.round(Math.max(300, Math.min(440, height * .5)) * Math.min(1.25, Math.max(1, fontScale)));
  const visible = Math.min(half, height - tabs - 190);
  const spacer = height - tabs - peek;
  const stops = {peek: 0, half: visible - peek, full: spacer - top - 72};
  const sheet = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(memory.offset ?? stops.half);
  const slide = useCallback((y: number, animated = true) => sheet.current?.scrollTo({y, animated: animated && !calm()}), []);
  useLayoutEffect(() => { if (compact) slide(offset.current, false); }, [compact]);
  const [raised, raise] = useState(false);
  // Shown until the first tap on the map, then never again.
  const [hint, setHint] = useState(() => { try { return read(hintKey) !== '1'; } catch { return false; } });
  const learned = () => { if (!hint) return; setHint(false); try { write(hintKey, '1'); } catch { /* It may show again next time. */ } };

  const today = trip && tripMoment(trip, day);
  const regional = savedRegion && regionalFeature(savedRegion, lang, day);
  const withTrip = !!(trip && today?.phase !== 'past' || regional && regional.end >= day);
  const traveling = !!trip && today?.phase === 'travel';
  const live = traveling || !!regional && regional.active >= 0;
  const cards = useMemo<Card[]>(() => {
    const list: Card[] = templates.map((template, index) => {
      const route = tripRoute(templatePreferences(template));
      return {key: template.name, title: index ? t(template.name) : t('Classic China'), image: routeCover(template)!, cities: route.map(id => t(cities[id].name)).join(' → '),
        note: template.days + ' ' + t(template.days === 1 ? 'day' : 'days')};
    });
    if (withTrip) {
      const city = trip && (traveling ? trip.days[today!.index]!.city : tripRoute(trip.preferences)[0]!);
      list.unshift(regional ? {key: 'mine', saved: true, title: regional.title, image: images[regional.id + regional.photoIndex]!.source, cities: regional.bases.join(' → '), note: tripRange(regional.start, regional.end, lang)}
        : {key: 'mine', saved: true, title: traveling ? t(cities[city!].name) : t('My trip'), image: cityPhotos[city!], cities: tripRoute(trip!.preferences).map(id => t(cities[id].name)).join(' → '),
          note: formatDate(trip!.preferences.start, false, lang) + ' – ' + formatDate(trip!.days.at(-1)!.date, false, lang)});
    }
    return list;
  }, [withTrip, trip, regional?.id, regional?.start, traveling, lang]);
  const selection = Math.min(selected, cards.length - 1);
  const mine = withTrip && selection === 0;
  const index = Math.max(0, selection - (withTrip ? 1 : 0));
  const template = templates[index]!;
  const preview = useMemo(() => tripRoute(templatePreferences(template)), [template]);
  const primary = mine ? live ? 'Open today' : 'View itinerary' : 'Plan this route';

  // The route on the map follows the card that comes to rest.
  const cardWidth = Math.min(compact ? 420 : panelWidth - 32, panelWidth - (compact ? 56 : 32));
  const step = cardWidth + 12;
  const rail = useRef<ComponentRef<typeof ScrollView>>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);
  useLayoutEffect(() => { if (selection) rail.current?.scrollTo({x: selection * step, animated: false}); }, [step]);
  const change = (next: number) => {
    const target = (next + cards.length) % cards.length;
    memory.selection = target;
    select(target);
    rail.current?.scrollTo({x: target * step, animated: !calm() && Math.abs(target - selection) === 1});
  };
  const open = (id?: string) => {
    if (id) learned();
    memory.picked = id;
    pick(id);
    if (id) { if (compact) slide(stops.half); }
    else camera.current?.reset();
  };

  const cityWidth = compact ? Math.min(190, Math.round(width * .4)) : 172;
  const preparation = [
    {label: 'Entry requirements', detail: 'Passports and visas', icon: 'globe' as const, action: onVisa, color: palette.accentFill},
    {label: 'Payments & SIM', detail: 'Cards, cash, SIMs and roaming', icon: 'wallet' as const, action: onPayments, color: palette.tealFill},
  ];
  const content = <View style={{gap: 24, paddingBottom: compact ? tabs + 24 : 24}}>
    {picked ? <RegionCard id={picked} onOpen={() => onRegion(picked)} onClose={() => open()}/> : <View style={{gap: 12}}>
      <Start items={[
        {icon: 'calendar', title: zh ? '规划行程' : 'Plan a trip', color: palette.accentFill, onPress: onPlan},
        {icon: 'globe', title: zh ? '签证入境' : 'Visa & entry', color: palette.violetFill, onPress: onVisa},
        {icon: 'wallet', title: zh ? '支付和网络' : 'Pay & SIM', color: palette.tealFill, onPress: onPayments},
        {icon: 'translate', title: zh ? '翻译' : 'Translate', color: palette.orangeFill, onPress: onTranslate},
      ]}/>
      <View style={[common.row, {justifyContent: 'space-between', paddingLeft: 20, paddingRight: 12, minHeight: 44}]}>
        <T kind="heading">{mine ? live ? 'Today' : 'Coming up' : 'Featured routes'}</T>
        <View style={{flexDirection: 'row', gap: 4}}>
          <IconButton tone="bare" name="back" label="Previous route" onPress={() => change(selection - 1)}/>
          <IconButton tone="bare" name="chevron" label="Next route" onPress={() => change(selection + 1)}/>
        </View>
      </View>
      <ScrollView ref={rail} {...mark('snap')} horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={step} scrollEventThrottle={32}
        contentContainerStyle={{paddingHorizontal: 16, gap: 12}} onScroll={({nativeEvent: {contentOffset: {x}}}) => {
          clearTimeout(settle.current);
          const next = Math.max(0, Math.min(cards.length - 1, Math.round(x / step)));
          if (next !== memory.selection) settle.current = setTimeout(() => { memory.selection = next; select(next); }, 110);
        }}>
        {cards.map((card, i) => {
          const near = Math.abs(i - selection) <= 2;
          return <View key={card.key} {...mark('card', 'photo-card')} style={[styles.route, {width: cardWidth, height: Math.max(150, Math.min(196, visible - 236))}]}>
            <View style={StyleSheet.absoluteFill}>{near && <Image source={card.image} style={styles.fill} resizeMode="cover" accessible={false}/>}</View>
            <PhotoShade id={'route-light-' + i} strong/>
            <Pressable accessibilityRole="button" accessibilityLabel={card.saved ? t(primary) : (zh ? '浏览攻略 · ' : 'View guide · ') + card.title}
              onPress={event => { pickPhoto(event); if (card.saved) onResume(); else onGuide(templates[i - (withTrip ? 1 : 0)]!); }} style={styles.routePress}>
              <View {...mark('glass')} style={styles.duration}><Icon name="calendar" color={palette.onPhoto} size={14}/><T raw kind="label" style={{color: palette.onPhoto}}>{card.note}</T></View>
              <View style={{gap: 4}}>
                <T raw kind="heading" style={styles.white}>{card.title}</T>
                <T raw numberOfLines={2} style={[styles.white, {fontSize: 15, lineHeight: 20, fontWeight: '500'}]}>{card.cities}</T>
              </View>
            </Pressable>
          </View>;
        })}
      </ScrollView>
      <View style={{flexDirection: 'row', gap: 12, paddingHorizontal: 16}}>
        <Button style={{flex: 1}} onPress={mine ? onResume : () => onTemplate(template)}>{primary}</Button>
        <Button mode="soft" style={{flex: 1}} onPress={() => onRoutes(mine ? undefined : index)}>Compare routes</Button>
      </View>
    </View>}
    <View style={{gap: 12}}>
      <View style={[common.row, {justifyContent: 'space-between', paddingHorizontal: 20}]}>
        <T kind="heading">Explore cities</T>
        <Button mode="plain" icon="heart" onPress={onSaved}>Favorites</Button>
      </View>
      <CityRail {...{memory, cityWidth, favorites, onFavorite, onCity}}/>
    </View>
    <View style={{gap: 12, paddingHorizontal: 16}}>
      <View style={[common.wrap, {justifyContent: 'space-between', paddingHorizontal: 4}]}>
        <T kind="heading">Before you go</T>
        <Button mode="plain" icon="plus" onPress={onPlan}>Build a trip</Button>
      </View>
      <GroupedList>
        {preparation.map(({label, detail, icon, action, color}) => <ListRow key={label} title={label} subtitle={detail} onPress={action}
          leading={<View style={[common.iconTile, {backgroundColor: color}]}><Icon name={icon} size={20} color={palette.onAccent}/></View>}/>)}
        <ListRow title={zh ? '全部 34 个地区' : 'All 34 regions'} subtitle={zh ? '按列表浏览' : 'Browse as a list'} onPress={() => camera.current?.browse()}
          leading={<View style={[common.iconTile, {backgroundColor: palette.violet}]}><Icon name="layers" size={20} color={palette.paper}/></View>}/>
      </GroupedList>
    </View>
  </View>;

  const search = <Pressable {...mark('glass')} accessibilityRole="button" accessibilityLabel={t('Search cities, sights or food')} onPress={onSearch} style={styles.search}>
    <Icon name="search" color={palette.muted} size={20}/>
    <T numberOfLines={1} style={{flex: 1, color: palette.muted}}>{phone ? 'Search China' : 'Search cities, sights or food'}</T>
  </Pressable>;
  const tip = hint && !picked && <View {...mark('glass', 'rise')} style={[styles.hint, compact ? {top: top + 66} : {top: top + edge + 8, left: left + panelWidth + edge * 2 + 8}]}>
    <Icon name="pin" size={18}/>
    <T raw kind="label" style={{color: palette.ink, flexShrink: 1}}>{zh ? '点一个地区或城市，查看攻略' : 'Tap a region or city to see its guide'}</T>
    <IconButton tone="bare" name="close" label={zh ? '知道了' : 'Got it'} onPress={learned}/>
  </View>;
  const inset = compact ? {top: top + (tip ? 116 : 66), right: 0, left: 0, bottom: tabs + visible - 8} : {top: top + edge + 8, right: 0, left: left + panelWidth + edge + 8, bottom: tabs + edge + 8};
  return <View style={{flex: 1}}>
    <AtlasMap compact={compact} full={inset} camera={camera} memory={memory} picked={picked} onStatus={report} onCity={name => { learned(); onCity(name); }} onRegion={open} trip={mine ? trip : undefined} preview={preview}
      stops={mine ? regional?.stops : undefined} onStop={rank => { const stop = regional?.stops[rank - 1]; if (stop) onStop(stop.index); }}/>
    {compact ? <>
      <ScrollView ref={sheet} {...mark('detents')} pointerEvents="box-none" showsVerticalScrollIndicator={false} scrollEventThrottle={48} style={StyleSheet.absoluteFill}
        snapToOffsets={[stops.peek, stops.half, stops.full]} snapToEnd={false} decelerationRate="fast"
        onScroll={({nativeEvent: {contentOffset: {y}}}) => { offset.current = y; memory.offset = y; raise(y > stops.full - 40); }}
        contentContainerStyle={{pointerEvents: 'box-none', alignItems: 'center'}}>
        <View style={{height: spacer, width: '100%', pointerEvents: 'none'}}>
          {web && [stops.peek, stops.half, stops.full].map(y => <View key={y} {...mark('detent')} style={{position: 'absolute', top: y, height: 1, width: 1}}/>)}
        </View>
        <View style={styles.controlRow}>
          <View {...mark('live')} style={{flexDirection: 'row', gap: 8}}>
            <Glass icon="layers" label="Regions" text={zh ? '全部地区' : 'All regions'} onPress={() => camera.current?.browse()}/>
            {(status.away || !!picked) && <View {...mark('pop')}><Glass icon="reset" label="Reset" onPress={() => picked ? open() : camera.current?.reset()}/></View>}
          </View>
          <View {...mark('live')} style={{flexDirection: 'row', gap: 8}}>
            {status.canZoomOut && <Glass icon="minus" label="Zoom out" onPress={() => camera.current?.zoom(1 / .6)}/>}
            <Glass icon="plus" label="Zoom in" disabled={!status.canZoomIn} onPress={() => camera.current?.zoom(.6)}/>
          </View>
        </View>
        <View {...mark('live')} style={[styles.sheet, {minHeight: height}]}>
          <Pressable accessibilityRole="button" accessibilityLabel={raised ? zh ? '收起面板，显示地图' : 'Lower the panel to see the map' : zh ? '展开面板' : 'Raise the panel'}
            onPress={() => slide(offset.current > stops.full - 40 ? stops.half : offset.current < stops.half - 40 ? stops.half : stops.full)} style={styles.grabberArea}><View style={styles.grabber}/></Pressable>
          {content}
        </View>
      </ScrollView>
      <View style={[styles.topRow, {top: top + 8}]}>{search}{actions}</View>
      {tip}
    </> : <View {...mark('glass')} style={[styles.panel, {width: panelWidth, top: top + edge, left: left + edge, bottom: tabs + edge}]}>
      <View style={{padding: phone ? 12 : 16, paddingBottom: 8, flexDirection: 'row', gap: 8}}>{search}{phone && actions}</View>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{paddingTop: 8}}>{content}</ScrollView>
    </View>}
    {!compact && tip}
  </View>;
}

function CityRail({memory, cityWidth, favorites, onFavorite, onCity}: {
  memory: HomeMemory; cityWidth: number; favorites: Favorites; onFavorite: (id: string) => void; onCity: (name: string) => void;
}) {
  const t = useTranslate(), zh = useLanguage() === 'zh';
  const [last, setLast] = useState(memory.card);
  const strip = useRef<ComponentRef<typeof ScrollView>>(null);
  const stride = cityWidth + 12;
  useLayoutEffect(() => { if (memory.card) strip.current?.scrollTo({x: memory.card * stride, animated: false}); }, []);
  return <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{paddingHorizontal: 16, gap: 12}} scrollEventThrottle={100}
    onScroll={({nativeEvent: {contentOffset: {x}}}) => {
      memory.card = Math.max(0, Math.round(x / stride));
      setLast(shown => Math.max(shown, memory.card));
    }}>
    {showcase.map((id, i) => {
      const city = cities[id], marked = favorites.cities.includes(id);
      return <View key={id} {...mark('card', 'photo-card')} style={[styles.city, {width: cityWidth, height: Math.round(cityWidth * 1.24)}]}>
        <View style={StyleSheet.absoluteFill}>{i <= last + 3 && <Image source={cityPhotos[id]} style={styles.fill} resizeMode="cover" accessible={false}/>}</View>
        <PhotoShade id={'light-' + id}/>
        <Pressable accessibilityRole="button" accessibilityLabel={t(city.name)} onPress={event => { pickPhoto(event); onCity(id); }} style={[StyleSheet.absoluteFill, {justifyContent: 'flex-end', padding: 16}]}>
          <T kind="card" numberOfLines={1} style={[styles.white, {fontSize: 20, lineHeight: 26}]}>{city.name}</T>
          <T raw kind="small" style={styles.white}>{zh ? city.name : city.chinese}</T>
        </Pressable>
        <View style={{position: 'absolute', top: 8, right: 8}}><OnPhoto.Provider value>
          <IconButton name="heart" label={(zh ? marked ? '取消收藏' : '收藏' : marked ? 'Unsave ' : 'Save ') + t(city.name)} onPress={() => onFavorite(id)} selected={marked}/>
        </OnPhoto.Provider></View>
      </View>;
    })}
  </ScrollView>;
}

const styles = StyleSheet.create({
  fill: {...StyleSheet.absoluteFill, width: '100%', height: '100%', backgroundColor: palette.skeleton},
  white: {color: palette.onPhoto, textShadowColor: palette.photoShadow, textShadowRadius: 6, textShadowOffset: {width: 0, height: 1}},
  route: {borderRadius: radius.card, overflow: 'hidden', backgroundColor: palette.night},
  routePress: {...StyleSheet.absoluteFill, padding: 16, justifyContent: 'space-between'},
  duration: {alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32, paddingHorizontal: 12, borderRadius: radius.round, backgroundColor: palette.photoGlass},
  city: {borderRadius: radius.card, overflow: 'hidden', backgroundColor: palette.night},
  fact: {flex: 1, gap: 4, padding: 12, borderRadius: radius.image, backgroundColor: palette.paper},
  topRow: {position: 'absolute', left: 12, right: 12, zIndex: 3, flexDirection: 'row', alignItems: 'center', gap: 8, maxWidth: 640},
  search: {...depth.glass, ...depth.float, flex: 1, minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: radius.round, paddingHorizontal: 16},
  glassButton: {...depth.glass, ...depth.float, width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: radius.round},
  glassLabel: {width: 'auto', paddingHorizontal: 16, flexDirection: 'row', gap: 8},
  hint: {...depth.glass, ...depth.float, position: 'absolute', alignSelf: 'center', zIndex: 2, minHeight: 44, maxWidth: '92%', flexDirection: 'row', alignItems: 'center', gap: 8, paddingLeft: 16, borderRadius: radius.round},
  start: {flex: 1, minHeight: 76, alignItems: 'center', gap: 8, paddingTop: 4},
  startIcon: {width: 48, height: 48, borderRadius: radius.image, alignItems: 'center', justifyContent: 'center'},
  controlRow: {width: '100%', maxWidth: 640, height: 0, marginTop: 0, transform: [{translateY: -58}], paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between', pointerEvents: 'box-none', zIndex: 1},
  sheet: {...depth.float, width: '100%', maxWidth: 640, backgroundColor: palette.canvas, borderTopLeftRadius: radius.card, borderTopRightRadius: radius.card},
  grabberArea: {height: grabber, alignItems: 'center', justifyContent: 'center', width: '100%'},
  grabber: {width: 38, height: 5, borderRadius: radius.round, backgroundColor: palette.control, opacity: .6},
  panel: {...depth.glass, ...depth.float, position: 'absolute', borderRadius: radius.card, overflow: 'hidden'},
});
