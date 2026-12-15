import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View, useWindowDimensions } from 'react-native';
import { useTranslate, useLanguage, toChinese } from './language';
import { AtlasMap } from './AtlasMap';
import { cities, cityIds, type Place } from './catalog';
import { normalize, searchAtlas } from './discovery';
import type { Favorites } from './favorites';
import { SightArt } from './SightArt';
import { GroupedList, ListRow } from './ui';
import { cityPhotos } from './cityPhotos';
import { templates, tripRoute, type RouteTemplate, type Trip } from './planner';
import { tripMoment } from './journey';
import { regions } from './regions';
import {regionHit} from './regional';
import { RouteCard } from './RoutesPage';
import { Button, common, Icon, palette, Panel, radius, Sheet, spacing, T, type IconName } from './ui';

const preparation: { label: string; icon: IconName }[] = [
  { label: 'Visa', icon: 'globe' }, { label: 'Payments', icon: 'wallet' }, { label: 'Mobile data', icon: 'offline' },
];

export function Explore({ compact, onCity, onRegion, onSearch, onTemplate, onRoutes, onVisa, onPayments, onConnectivity, trip, tripName, onResume }: {
  onResume: () => void;
  compact: boolean; onCity: (name: string) => void; onRegion: (id: string) => void; trip?: Trip; tripName?: string;
  onSearch: () => void; onTemplate: (template: RouteTemplate) => void; onRoutes: () => void;
  onVisa: () => void; onPayments: () => void; onConnectivity: () => void;
}) {
  const t = useTranslate();
  const actions = [onVisa, onPayments, onConnectivity];
  const [lastCard, setLastCard] = useState(0);
  const { width } = useWindowDimensions();
  const classic = templates[0]!;
  const route = trip ? tripRoute(trip.preferences) : classic.cities;
  const today = trip && tripMoment(trip);
  const traveling = today?.phase === 'travel';
  const photo = traveling ? trip!.days[today.index]!.city : route[0]!;
  const primary = traveling ? 'Open today' : trip ? 'View itinerary' : 'Plan this route';
  return <View style={{ gap: compact ? 14 : 22 }}>
    <View style={[styles.intro, compact && { flexDirection: 'column', alignItems: 'stretch' }]}>
      {!compact && <T kind="title">Explore China</T>}
      <Pressable accessibilityRole="button" onPress={onSearch} style={styles.search}>
        <Icon name="search" /><T>Search China</T><T kind="small" numberOfLines={1} style={{ flexShrink: 1 }}>· Cities, sights & food</T>
      </Pressable>
    </View>
    <View style={{ flexDirection: compact ? 'column' : 'row', gap: compact ? 8 : 20 }}>
      <View style={!compact && { flex: 1 }}>
        <AtlasMap compact={compact} onCity={onCity} onRegion={onRegion} trip={trip} tripName={tripName} />
      </View>
      <View style={[styles.feature, !compact && { width: 318 }]}>
        {!compact && <Image source={cityPhotos[photo]} style={{ height: 202, width: '100%' }} />}
        <View style={{ gap: compact ? 10 : 15, padding: compact ? 12 : 20 }}>
          <View style={common.row}>
            {compact && <Image source={cityPhotos[photo]} style={{ width: 56, height: 52, borderRadius: 9 }} />}
            <View style={{ flex: 1, gap: 4 }}>
              <T kind="label">{trip ? traveling ? 'Today' : 'My trip' : 'First trip to China'} · {trip?.days.length ?? classic.days} {(trip?.days.length === 1) ? 'day' : 'days'}</T>
              <T kind={compact ? 'card' : 'heading'}>{traveling ? cities[photo].name : route.map(id => t(cities[id].name)).join(' → ')}</T>
            </View>
          </View>
          {!compact && <T>{trip ? trip.preferences.start + ' → ' + trip.days.at(-1)!.date : classic.description}</T>}
          <View style={{ flexDirection: compact ? 'row' : 'column', gap: 8, alignItems: 'stretch' }}>
            <Button style={[{ alignSelf: 'stretch', paddingHorizontal: 8 }, compact && { flex: 1 }]}
              onPress={trip ? onResume : () => onTemplate(classic)}>{primary}</Button>
            <Button mode="soft" style={[{ alignSelf: 'stretch', paddingHorizontal: 8 }, compact && { flex: 1 }]} onPress={onRoutes}>Compare routes</Button>
          </View>
        </View>
      </View>
    </View>
    <View style={styles.section}>
      <T kind="heading">Popular destinations</T>
      <ScrollView horizontal contentContainerStyle={styles.carousel} scrollEventThrottle={100}
        onScroll={event => { const offset = event.nativeEvent.contentOffset.x; setLastCard(n => Math.max(n, Math.ceil(offset / 232))); }}>
        {cityIds.map((id, index) => {
          const city = cities[id];
          return <Pressable key={id} accessibilityRole="button" accessibilityLabel={t(city.name)}
            onPress={() => onCity(id)} style={({ pressed }) => [styles.city, pressed && { opacity: .78 }]}>
            {index <= lastCard + Math.ceil(width / 232) ? <Image source={cityPhotos[id]} style={styles.photo} resizeMode="cover" /> : <View style={styles.photo} />}
            <View style={styles.cityCopy}>
              <T raw kind="card">{city.name}</T>
              <T raw kind="small">{city.chinese}</T>
              <T kind="small" numberOfLines={2}>{city.subtitle}</T>
              <T kind="label" style={{ marginTop: 'auto' }}>{city.stay}</T>
            </View>
          </Pressable>;
        })}
      </ScrollView>
    </View>
    <View style={styles.section}>
      <View style={[common.wrap, { justifyContent: 'space-between', alignItems: 'center' }]}>
        <T kind="heading">Curated routes</T>
        <Button mode="plain" icon="right" onPress={onRoutes}>View all 12 routes</Button>
      </View>
      <ScrollView horizontal contentContainerStyle={styles.carousel}>
        {templates.slice(0, 6).map(template => <RouteCard key={template.name} template={template} width={260} onSelect={onTemplate} />)}
        <Pressable accessibilityRole="button" onPress={onRoutes} style={styles.allRoutes}>
          <View style={common.iconTile}><Icon name="right" /></View><T kind="card">View all 12 routes</T>
        </Pressable>
      </ScrollView>
    </View>
    <View style={styles.section}>
      <T kind="heading">Before you go</T>
      <View style={[styles.carousel, { gap: 8 }]}>{preparation.map(({ label, icon }, index) => <Pressable key={label} accessibilityRole="button"
        onPress={actions[index]} style={({ pressed }) => [styles.preparation, pressed && { backgroundColor: palette.pale }]}>
        <Icon name={icon} /><T kind="label">{label}</T>
      </Pressable>)}</View>
    </View>
  </View>;
}

export function Destinations({ onRegion, onCity, onClose, catalog, favorites, onPlace, onShow }: {
  catalog: Place[]; favorites: Favorites; onPlace: (place: Place) => void;
  onShow: (english: string, chinese: string, pinyin: string) => void;
  onRegion: (id: string) => void; onCity: (name: string) => void; onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [directory,setDirectory]=useState(false);
  const t = useTranslate();
  const language = useLanguage();
  const { city, places, food, phrases } = searchAtlas(query, catalog);
  const match = normalize(query);
  const found = regions.flatMap(region => {
    const regionMatch = [region.name, region.chinese,region.signatureFood].some(name => normalize(name).includes(match)) || !!regionHit(region,match);
    const results = regionMatch ? region.cities : region.cities.filter(name => [name, toChinese(name)].some(value => normalize(value).includes(match)));
    return results.length ? [{ region, results }] : [];
  });
  return <Sheet title="Search China" detail="Regions, cities, sights, dishes and phrases" onClose={onClose}>
    <TextInput autoFocus accessibilityLabel={t('Destination search')} value={query} onChangeText={setQuery}
      placeholder={t('Try Xi’an, panda or taxi')} placeholderTextColor={palette.muted} style={common.input} />
    {!match && <SavedList {...{ favorites, catalog, onCity, onPlace }} />}
    {!!city && <GroupedList><ListRow title={city.name} subtitle="Open city guide" icon="map" onPress={() => onCity(city.id)} />
      {regions.filter(r=>r.cities.includes(city.name)).map(r=><ListRow key={r.id} title={(language==='zh'?'地区路线 · ':'Regional plan · ')+(language==='zh'?r.chinese:r.name)} icon="calendar" onPress={()=>onRegion(r.id)}/>)}</GroupedList>}
    {!city && !found.length && !places.length && !food.length && !phrases.length && <T>No matches. Try a shorter name or a Chinese character.</T>}
    {!match && <View style={common.wrap}>{['Forbidden City', 'Pandas', 'Great Wall', 'Taxi'].map(label =>
      <Button key={label} mode="soft" onPress={() => setQuery(label)}>{label}</Button>)}</View>}
    {!!places.length && <><T kind="heading">Places</T><GroupedList>{places.map(place =>
      <ListRow key={place.id} title={place.name} subtitle={cities[place.city].name} leading={<SightArt place={place} />} onPress={() => onPlace(place)} />)}</GroupedList></>}
    {!!food.length && <><T kind="heading">Food</T><GroupedList>{food.map(({ city, dish }) =>
      <ListRow key={city + dish.chinese} title={dish.name} subtitle={cities[city].name} icon="food"
        onPress={() => onShow(dish.name, dish.chinese, dish.pinyin)} />)}</GroupedList></>}
    {!!phrases.length && <><T kind="heading">Travel phrases</T><GroupedList>{phrases.map(({ group, card }) =>
      <ListRow key={group + card[0]} title={card[language === 'zh' ? 1 : 0]} subtitle={group} onPress={() => onShow(...card)} />)}</GroupedList></>}
    {!match && <Button mode="outline" icon="map" onPress={()=>setDirectory(!directory)}>{language==='zh'?(directory?'收起地区目录':'浏览全部 34 个地区'):(directory?'Hide directory':'Browse all 34 regions')}</Button>}
    {!match && directory && <View style={common.wrap}>{regions.map(r=><Button key={r.id} mode="soft" onPress={()=>onRegion(r.id)}>{r.name}</Button>)}</View>}
    {!!match && !city && found.map(({ region, results }) => <Panel key={region.id}>
      <Pressable accessibilityRole="button" onPress={() => onRegion(region.id)} style={[common.row, { minHeight: 44, justifyContent: 'space-between' }]}>
        <T kind="card">{region.name} {language === 'en' && <T raw kind="small">{region.chinese}</T>}</T><Icon name="chevron" size={16} />
      </Pressable>
      {!!regionHit(region,match)&&<Button mode="soft" icon="pin" onPress={()=>onRegion(region.id)}>{regionHit(region,match)!.name}</Button>}
      <View style={common.wrap}>{results.map(name => <Button key={name} mode="soft" onPress={() => onCity(name)}>{name}</Button>)}</View>
    </Panel>)}
  </Sheet>;
}

export function SavedList({ favorites, catalog, onCity, onPlace }: {
  favorites: Favorites; catalog: Place[]; onCity: (name: string) => void; onPlace: (place: Place) => void;
}) {
  const saved = catalog.filter(place => favorites.places.includes(place.id));
  if (!favorites.cities.length && !saved.length) return null;
  return <View style={common.stack}>
    <T kind="heading">Favorites</T>
    <GroupedList>
      {favorites.cities.map(key => <ListRow key={key} icon="heart" title={Object.values(cities).find(city => city.id === key)?.name ?? key} onPress={() => onCity(key)} />)}
      {saved.map(place => <ListRow key={place.id} leading={<SightArt place={place} />} title={place.name} subtitle={cities[place.city].name} onPress={() => onPlace(place)} />)}
    </GroupedList>
  </View>;
}

const styles = StyleSheet.create({
  feature: { overflow: 'hidden', backgroundColor: palette.paper, borderRadius: radius.card, borderWidth: 1, borderColor: palette.line },
  intro: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center', justifyContent: 'space-between' },
  search: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, borderRadius: radius.group, minHeight: 48,
    paddingHorizontal: spacing.sm, minWidth: 270, backgroundColor: palette.paper, borderWidth: 1, borderColor: palette.line },
  section: { gap: spacing.xs },
  carousel: { flexDirection: 'row', gap: spacing.sm, paddingBottom: spacing.xs },
  city: { width: 216, borderWidth: 1, borderColor: palette.line, borderRadius: radius.card, backgroundColor: palette.paper, overflow: 'hidden' },
  photo: { width: '100%', height: 124, borderRadius: radius.image, backgroundColor: palette.tint },
  cityCopy: { flex: 1, padding: spacing.sm, gap: 4 },
  allRoutes: { width: 176, padding: spacing.sm, borderRadius: radius.card, borderWidth: 1, borderColor: palette.line,
    justifyContent: 'center', gap: spacing.xs, backgroundColor: palette.paper },
  preparation: { flex: 1, minHeight: 72, alignItems: 'center', justifyContent: 'center', gap: 4,
    borderRadius: radius.group, borderWidth: 1, borderColor: palette.line, backgroundColor: palette.paper },
});
