import {sightTitle} from './sightTitle';
import {shortAdmission} from './notices';
import {durationText} from './durationText';
import {introPreview} from './intro';
import {useEffect, useState} from 'react';
import {hasReading, loadCityReading, topicKeys, topics, type CityReading} from './cityReading';
import {CityReadingSheet} from './CityReadingSheet';
import { Pressable, View } from 'react-native';
import { sources, type CityId, type Place } from './catalog';
import { cityPhotos } from './cityPhotos';
import {isRegionId, regionalGuide} from './regionPlan';
import { images } from './regionMedia';
import { regionIdeas } from './regional';
import { fieldNotes } from './fieldNotes';
import { SightArt } from './SightArt';
import { StopArt } from './StopArt';
import { useLanguage, useTranslate } from './language';
import { interests, templates } from './planner';
import { browseCities } from './regions';
import { Button, Callout, Chip, common, depth, EmptyState, GroupedList, IconButton, KeyFactsBar, ListRow, palette, radius, spacing, T } from './ui';
import {GuideHeader} from './GuideHeader';
import {citySections, hubs, neighbourhoods, sectionRows, type CitySection} from './guideSections';
import {GuideHeading} from './GuideHeading';
import type { resolveCity } from './cityLookup';
import {lazyPage} from './lazyPage';

// These sections are only mounted on request. Keep the overview independent
// of the airport directory, journal viewer and live hotel tools.
const AirportTransfer = lazyPage(() => import('./AirportTransfer').then(m => m.AirportTransfer));
const Dining = lazyPage(() => import('./Dining').then(m => m.Dining));
const LocalMedia = lazyPage(() => import('./LocalMedia').then(m => m.LocalMedia));
const HotelFinder = lazyPage(() => import('./LiveTools').then(m => m.HotelFinder));

export function CityPage({ onCopy,onPlanRegion,onRegion,trip,destination, catalog, section, onSection, favorite, favoritePlaces, onFavorite, onFavoritePlace, onShare, onBack, onPlace, onJournal, onShow, openUrl, onRoutes }: {
  onCopy:(value:string)=>void; onPlanRegion:(id:string)=>void;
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
  const zh = language === 'zh';
  const [expanded, setExpanded] = useState(false);
  const [reading,setReading] = useState<CityReading>();
  const [failed,setFailed] = useState(false);
  const id = city?.id;
  // CityPage is keyed by destination. Ignore late chunks after navigating away.
  useEffect(() => {
    if (!hasReading(id)) return;
    let active = true;
    void loadCityReading(id).then(value => { if (active) setReading(value); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [id]);
  const topic = topicKeys.find(key => key === section);
  const areas = neighbourhoods(places);
  const regional = !city && region && isRegionId(region.id) ? regionalGuide(region.id).data : undefined;
  const summary = city?.summary ?? browseCities[name] ?? region?.description ?? name;
  const intro = city ? (zh ? t(city.subtitle) + '。' : city.subtitle + '.') : t(region?.description ?? summary).match(/^[^.。]*[.。]?/)?.[0];
  const full = reading?.intro[zh ? 1 : 0];
  const preview = full && introPreview(full);
  const toggleIntro = expanded ? (zh?'收起':'Show less') : (zh?'展开阅读':'Read more');
  const rows = sectionRows(citySections).filter(({key}) => key !== 'Areas' || areas.length > 0);
  const selected = rows.find(({key, title}) =>
    [key, title].some(label => label.toLowerCase() === String(section).toLowerCase()))?.key;
  const regionalStops = region && ideas && <GroupedList>{[point,...[0,1,2,3].filter(i=>i!==point)].map(i=>
    <ListRow key={i} title={zh?ideas[i]!.chinese:ideas[i]!.name} subtitle={zh?ideas[i]!.name:ideas[i]!.chinese}
      leading={<StopArt stop={region.id+i} style={{width:56,height:66,borderRadius:radius.small}}/>}
      onPress={()=>onRegion(region.id,i)}/>)}</GroupedList>;
  if (!selected) return <View style={common.stack}>
    <GuideHeader city={id} openUrl={openUrl} title={name} subtitle={city ? (language === 'en' ? city.chinese : city.name) : region?.name} rawSubtitle={!!city}
      image={city ? cityPhotos[city.id] : media?.source} imageLabel={t(name)} onBack={onBack}
      actions={<>
        <IconButton name="heart" round selected={favorite} label={favorite ? 'Remove favourite' : 'Save favourite'} onPress={onFavorite} />
        {onShare && <IconButton name="share" round label="Share link" onPress={onShare} />}
      </>}>
    <View style={{paddingHorizontal: spacing.hair}}>
      <T raw>{(expanded ? full : preview) ?? intro}</T>
      {full && full!==preview && <Pressable accessibilityRole="button" accessibilityLabel={toggleIntro} accessibilityState={{expanded}}
        aria-expanded={expanded} onPress={()=>setExpanded(value=>!value)}
        style={{alignSelf:'flex-start',minWidth:44,minHeight:44,justifyContent:'center'}}>
        <T raw kind="label">{toggleIntro}</T>
      </Pressable>}
    </View>
    {region?.id === 'xz' && <T kind="label" style={{color: palette.warning}}>Check permit requirements</T>}
    {city ? <KeyFactsBar facts={[
      { icon: 'calendar', label: 'Best season', value: city.bestSeason ?? region?.bestSeason ?? 'Check locally' },
      { icon: 'timer', label: 'Suggested stay', value: city.stay },
      { icon: 'train', label: 'Main hub', value: hubs[city.id] },
    ]} /> : region && <KeyFactsBar facts={[
      {icon: 'calendar', label: 'Best season', value: region.bestSeason},
      {icon: 'timer', label: 'Suggested stay', value: region.stay},
      {icon: 'map', label: zh ? '地区' : 'Region', value: region.name},
    ]}/>}
    {!city && region && <Button icon="calendar" style={{alignSelf: 'stretch'}} onPress={() => onPlanRegion(region.id)}>Plan a trip here</Button>}
    {hasReading(id) && !failed ? <>
      <GroupedList>
        <ListRow title="Top sights" icon="landmark" onPress={() => onSection('Places')}/>
        {topicKeys.map(key => <ListRow key={key} title={topics[key][0][zh ? 1 : 0]}
          icon={topics[key][1]} onPress={() => onSection(key)}/>)}
      </GroupedList>
      <View style={common.wrap}>
        <Button mode="plain" icon="bed" onPress={() => onSection('Stay')}>Where to stay</Button>
        <Button mode="plain" icon="photo" onPress={() => onJournal(name)}>Photos</Button>
      </View>
    </> : <GroupedList>
      {rows.map(({key, title, icon}) =>
        <ListRow key={key} title={title} icon={icon} onPress={() => key === 'Photos' && city ? onJournal(name) : onSection(key)}/>)}
    </GroupedList>}
    {topic && hasReading(id) && <CityReadingSheet topic={topic} guide={reading} failed={failed}
      name={name} city={id} trip={trip} close={onBack} onSection={onSection}/>}
    </GuideHeader>
  </View>;
  return <View style={common.stack}>
    <GuideHeading name={name} title={citySections[selected][0]} onBack={onBack}/>
    {selected === 'Photos' && <>
      {!city && region && <LocalMedia id={region.id + point}/>}
      <Button icon="photo" mode="soft" onPress={() => onJournal(name)}>Travel journals</Button>
    </>}
    {regional && region && selected === 'Stay' && <>
      <T kind="card">{region.name}</T>
      <GroupedList>{regional.bases.map(base => <ListRow key={base.en} icon="bed"
        title={zh ? base.zh : base.en} subtitle={zh ? base.areaZh : base.area}/>)}</GroupedList>
    </>}
    {regional && region && selected === 'Transit' && <>
      <T kind="card">{region.name}</T>
      <T raw>{zh ? regional.travelZh : regional.travel}</T>
      <T raw selectable>{regional.gateway}</T>
    </>}
    {selected === 'Tips' && <>
      <T>{summary}</T>
      {city ? <>
        {templates.some(template => template.cities.includes(city.id)) &&
          <Button mode="soft" icon="map" onPress={() => onRoutes(city.id)}>Routes through this city</Button>}
        {region && <Button mode="plain" icon="layers" onPress={()=>onRegion(region.id)}>Explore the region</Button>}
        <T kind="heading">Insider tips</T>
        <GroupedList>{city.insiderTips?.map((tip, index) => <View key={tip} style={[common.row, { padding: 16, alignItems: 'flex-start' }]}>
          <T raw kind="heading" style={{ color: palette.accent, minWidth: 20 }}>{index + 1}</T><T style={{ flex: 1, color: palette.ink }}>{tip}</T>
        </View>)}</GroupedList>
        <View style={common.wrap}>{city.vibe?.map(tag => <T key={tag} kind="label" style={common.badge}>{tag}</T>)}</View>
      </> : region && <GroupedList>
        <ListRow icon="calendar" title="Best season" subtitle={region.bestSeason} />
        <ListRow icon="timer" title="Suggested stay" subtitle={region.stay} />
        {region.highlights.map(highlight => <ListRow key={highlight} title={highlight} icon="pin" />)}
        <ListRow icon="help" title="Travel tip" subtitle={region.travelTip} />
      </GroupedList>}
    </>}
    {!city && region && selected === 'Food' && <T>{region.signatureFood}</T>}
    {!city && selected === 'Places' && <>
      <T kind="small">Pick one highlight per day. These regional plans save in Trips, separately from automatic city itineraries.</T>
      {regionalStops}
    </>}
    {city && selected === 'Areas' && areas.map(area => <View key={area} style={common.stack}>
      <T kind="card">{area}</T>
      <GroupedList>{places.filter(place => place.zone === area).map(place =>
        <ListRow key={place.id} leading={<SightArt place={place}/>} title={sightTitle(place.name)} onPress={() => onPlace(place)}/>)}</GroupedList>
    </View>)}
    {city && selected === 'Places' && <>
        <Callout title="If you have one full day">{fieldNotes[city.id][language]}</Callout>
        <GroupedList>{fieldNotes[city.id].ids.map((id, index) => {
          const stop = places.find(item => item.id === id);
          return stop && <ListRow key={id} leading={<SightArt place={stop} />} title={sightTitle(stop.name)}
            subtitle={['Start here', 'If time allows', 'Instead'][index]} tags={[durationText(stop.minutes,zh), ...(stop.reservation ? ['Reserve ahead'] : [])]}
            onPress={() => onPlace(stop)} />;
        })}</GroupedList>
      <View style={common.wrap}>{['All places', ...interests.filter(value => places.some(place => place.interest === value))]
        .map(value => <Chip key={value} label={value} selected={value === interest} onPress={() => setInterest(value)} />)}</View>
      {places.length ? <GroupedList>{places.filter(place => interest === 'All places' || place.interest === interest).map(place =>
        <ListRow key={place.id} leading={<SightArt place={place} />}
          title={sightTitle(place.name)} subtitle={place.zone} onPress={() => onPlace(place)}
          tags={[...(place.outing?.stay?[zh?'需另订住宿':'Separate stay']:[]),durationText(place.minutes,zh)]}
          price={shortAdmission(place,trip?.days.find(d=>d.stops.includes(place.id))?.date,zh)}
          action={<IconButton name="heart" selected={favoritePlaces.includes(place.id)}
            label={(favoritePlaces.includes(place.id) ? t('Remove favourite') : t('Save favourite')) + ' · ' + t(sightTitle(place.name))} onPress={() => onFavoritePlace(place.id)} />} />)}
      </GroupedList> : <EmptyState title="No places available" icon="pin" />}
    </>}
    {city && selected === 'Food' && <>
      <T>{city.food}</T>
      <Dining city={city.id} {...{openUrl,onCopy}}/>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}>
        {city.dishes?.map(dish => <Pressable key={dish.chinese} accessibilityRole="button"
          accessibilityLabel={t('Show to server') + ' · ' + dish.chinese} onPress={() => onShow(dish.name, dish.chinese, dish.pinyin)}
          style={({ pressed }) => ({ flexBasis: 210, flexGrow: 1, minHeight: 44, padding: spacing.sm, gap: spacing.xs,
            ...depth.card, borderRadius: radius.card, backgroundColor: pressed ? palette.pale : palette.paper })}>
          <T raw kind="card">{language==='zh'?dish.chinese:dish.name}</T>{language==='en'&&<T raw>{dish.chinese}</T>}
          <T kind="label" style={{color:palette.info}}>{'Spice level: ' + dish.spice}</T>
          <T kind="small">{dish.description}</T>
        </Pressable>)}
      </View>
    </>}
    {city && selected === 'Stay' && <>
      <HotelFinder {...{city,trip,openUrl}}/>
    </>}
    {city && selected === 'Transit' && <GroupedList>
      <ListRow icon="plane" title="From the airport" subtitle={city.airport} />
      <ListRow icon="map" title="Getting around" subtitle={city.transport} />
      <ListRow icon="train" title="Rail and onward travel" subtitle="Check the departure station on your ticket and allow time for passport checks." onPress={() => openUrl(sources.railHelp)} />
    </GroupedList>}
    {city&&selected==='Transit'&&<AirportTransfer city={city} openUrl={openUrl}
      date={trip?.preferences.arrival===city.id?trip.preferences.start:undefined}/>}
  </View>;
}
