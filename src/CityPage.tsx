import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { cities, hotelSearch, sources, type CityId, type Place } from './catalog';
import { cityPhotos } from './cityPhotos';
import { images } from './regionMedia';
import { regionIdeas } from './regional';
import { fieldNotes } from './fieldNotes';
import { SightArt } from './SightArt';
import { toChinese, useLanguage, useTranslate } from './language';
import { interests, templates } from './planner';
import { browseCities, regions } from './regions';
import { Button, Callout, Chip, common, EmptyState, ExpandableText, GroupedList, HeroHeader, IconButton, KeyFactsBar, ListRow, palette, radius, SegmentedControl, spacing, T } from './ui';

const sections = ['Overview', 'Places', 'Food', 'Stay', 'Transit'] as const;
export type CitySection = typeof sections[number];
const hubs: Record<CityId, string> = {
  beijing: 'Beijing Capital (PEK)', xian: 'Xi’an North', shanghai: 'Shanghai Hongqiao', suzhou: 'Suzhou Railway Station',
  hangzhou: 'Hangzhou East', chengdu: 'Chengdu East', chongqing: 'Chongqing North', guilin: 'Guilin Railway Station',
  zhangjiajie: 'Zhangjiajie West', lijiang: 'Lijiang Railway Station', guangzhou: 'Guangzhou South', shenzhen: 'Shenzhen North',
  hongkong: 'Hong Kong West Kowloon', nanjing: 'Nanjing South', xiamen: 'Xiamen Railway Station', harbin: 'Harbin Railway Station',
  dunhuang: 'Dunhuang Railway Station', urumqi: 'Ürümqi Railway Station',
};
const normalize = (value: string) => value.normalize('NFD').toLowerCase().replace(/[\u0300-\u036f’'\s_-]/g, '');
export function resolveCity(key: string) {
  const normalized = normalize(key);
  const city = Object.values(cities).find(item => [item.id, item.name, item.chinese].some(value => normalize(value) === normalized));
  const matches = (value: string) => [value, toChinese(value)].some(label => normalize(label) === normalized);
  const name = city?.name ?? Object.keys(browseCities).find(matches)
    ?? regions.flatMap(region => region.cities).find(matches);
  return name ? { name, city, region: regions.find(region => region.cities.includes(name)) } : undefined;
}

import {HotelFinder} from './LiveTools';
export function CityPage({ onRegion,trip,destination, catalog, section, onSection, favorite, favoritePlaces, onFavorite, onFavoritePlace, onShare, onBack, onPlace, onJournal, onShow, openUrl, onRoutes }: {
  onRoutes: (city: CityId) => void; onRegion:(id:string,focus?:number)=>void;
  trip?:import('./planner').Trip;
  destination: NonNullable<ReturnType<typeof resolveCity>>; catalog: Place[]; favorite: boolean; favoritePlaces: string[];
  section: CitySection; onSection: (section: CitySection) => void;
  onFavorite: () => void; onFavoritePlace: (id: string) => void; onShare?: () => void; onBack: () => void;
  onPlace: (place: Place) => void; onJournal: (city: string) => void;
  onShow: (english: string, chinese: string, pinyin: string) => void; openUrl: (url: string) => void;
}) {
  const { name, city, region } = destination;
  const focus:Record<string,number>={
    Guiyang:2,Haikou:1,Zhengzhou:1,Yichang:2,Changsha:1,Changchun:2,Yanji:1,Wuyuan:1,Dalian:1,Qufu:1,
    Pingyao:1,Leshan:2,Kashgar:1,Kunming:2,Dali:1,Ningbo:2,Tainan:1,Yangshuo:1,
  };
  const point=focus[name]??0;
  const ideas=region && regionIdeas(region).choices;
  const media=region&&images[region.id+point];
  const [interest, setInterest] = useState('All places');
  const t = useTranslate();
  const language = useLanguage();
  const places = catalog.filter(place => place.city === city?.id);
  const links = city && hotelSearch(city.id, city.name);
  const journal = <ListRow icon="photo" title="Travel journals" subtitle="Photos and films from travellers" onPress={() => onJournal(name)} />;
  return <View style={{ gap: spacing.sm }}>
    <HeroHeader title={name} subtitle={city ? (language === 'en' ? city.chinese : city.name) : region?.name} rawSubtitle={!!city}
      image={city ? cityPhotos[city.id] : media?.source} imageLabel={t(name)} onBack={onBack}
      actions={<>
        <IconButton name="heart" round selected={favorite} label={favorite ? 'Remove favorite' : 'Save favorite'} onPress={onFavorite} />
        {onShare && <IconButton name="share" round label="Share link" onPress={onShare} />}
      </>} />
    {city && section==='Overview' && <KeyFactsBar facts={[
      { icon: 'calendar', label: 'Best season', value: city.bestSeason ?? region?.bestSeason ?? 'Check locally' },
      { icon: 'timer', label: 'Suggested stay', value: city.stay },
      { icon: 'train', label: 'Main hub', value: hubs[city.id] },
    ]} />}
    {!city && region && ideas && <>
      <Button icon="calendar" style={{alignSelf:'stretch'}} onPress={()=>onRegion(region.id)}>Build a regional itinerary</Button>
      <T kind="small">Pick one highlight per day. These regional plans save in Trips, separately from automatic city itineraries.</T>
      <GroupedList>{[point,...[0,1,2,3].filter(i=>i!==point)].map(i=>
        <ListRow key={i} title={language==='zh'?ideas[i]!.chinese:ideas[i]!.name}
          subtitle={language==='zh'?ideas[i]!.name:ideas[i]!.chinese}
          leading={images[region.id+i]?<Image source={images[region.id+i]!.source} style={{width:56,height:66,borderRadius:10}}/>:undefined}
          onPress={()=>onRegion(region.id,i)}/>)}</GroupedList>
    </>}
    {city && <SegmentedControl options={sections} value={section} onChange={onSection} />}
    {section === 'Overview' && <>
      <ExpandableText>{city?.summary ?? browseCities[name] ?? region?.description ?? name}</ExpandableText>
      {city ? <>
        <Callout title="If you have one full day">{fieldNotes[city.id][language]}</Callout>
        <GroupedList>{fieldNotes[city.id].ids.map((id, index) => {
          const stop = places.find(item => item.id === id);
          return stop && <ListRow key={id} leading={<SightArt place={stop} />} title={stop.name}
            subtitle={['Start here', 'If time allows', 'Instead'][index]} tags={[stop.minutes + ' min', ...(stop.reservation ? ['Reserve ahead'] : [])]}
            onPress={() => onPlace(stop)} />;
        })}</GroupedList>
        {templates.some(template => template.cities.includes(city.id)) &&
          <Button mode="soft" icon="map" onPress={() => onRoutes(city.id)}>Routes through this city</Button>}
        {region && <Button mode="plain" icon="layers" onPress={()=>onRegion(region.id)}>Explore the region</Button>}
        <T kind="heading">Insider tips</T>
        <GroupedList>{city.insiderTips?.slice(0, 3).map(tip => <ListRow key={tip} title={tip} icon="pin" />)}</GroupedList>
        <View style={common.wrap}>{city.vibe?.map(tag => <T key={tag} kind="label" style={common.badge}>{tag}</T>)}</View>
      </> : region && <GroupedList>
        <ListRow icon="calendar" title="Best season" subtitle={region.bestSeason} />
        <ListRow icon="timer" title="Suggested stay" subtitle={region.stay} />
        {region.highlights.map(highlight => <ListRow key={highlight} title={highlight} icon="pin" />)}
        <ListRow icon="help" title="Travel tip" subtitle={region.travelTip} />
      </GroupedList>}
      {city && <GroupedList>{journal}</GroupedList>}
    </>}
    {city && section === 'Places' && <>
      <View style={common.wrap}>{['All places', ...interests.filter(value => places.some(place => place.interest === value))]
        .map(value => <Chip key={value} label={value} selected={value === interest} onPress={() => setInterest(value)} />)}</View>
      {places.length ? <GroupedList>{places.filter(place => interest === 'All places' || place.interest === interest).map(place =>
        <ListRow key={place.id} leading={<SightArt place={place} />}
          title={place.name} subtitle={place.zone} tags={[place.price, place.minutes + ' min']} onPress={() => onPlace(place)}
          action={<IconButton name="heart" selected={favoritePlaces.includes(place.id)}
            label={(favoritePlaces.includes(place.id) ? t('Remove favorite') : t('Save favorite')) + ' · ' + t(place.name)} onPress={() => onFavoritePlace(place.id)} />} />)}
      </GroupedList> : <EmptyState title="No places available" icon="pin" />}
    </>}
    {city && section === 'Food' && <>
      <T>{city.food}</T>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {city.dishes?.map(dish => <Pressable key={dish.chinese} accessibilityRole="button"
          accessibilityLabel={t('Show to server') + ' · ' + dish.chinese} onPress={() => onShow(dish.name, dish.chinese, dish.pinyin)}
          style={({ pressed }) => ({ width: '48%', flexGrow: 1, maxWidth: '49%', padding: spacing.sm, gap: spacing.xs,
            borderWidth: 1, borderColor: palette.line, borderRadius: radius.card, backgroundColor: pressed ? palette.pale : palette.paper })}>
          <T raw kind="card">{dish.name}</T><T raw>{dish.chinese}</T>
          <T kind="label" style={{ color: dish.spice === 'Spicy' ? palette.warning : palette.info }}>{'Spice level: ' + dish.spice}</T>
          <T kind="small">{dish.description}</T>
        </Pressable>)}
      </View>
    </>}
    {city && links && section === 'Stay' && <>
      <HotelFinder {...{city,trip,openUrl}}/>
      <Button mode="outline" icon="external" style={{alignSelf:'stretch'}} onPress={() => openUrl(links.trip)}>Search Trip.com</Button>
    </>}
    {city && section === 'Transit' && <GroupedList>
      <ListRow icon="plane" title="From the airport" subtitle={city.airport} />
      <ListRow icon="map" title="Getting around" subtitle={city.transport} />
      <ListRow icon="train" title="Rail and onward travel" subtitle="Check the departure station on your ticket and allow time for passport checks." onPress={() => openUrl(sources.railHelp)} />
    </GroupedList>}
  </View>;
}
