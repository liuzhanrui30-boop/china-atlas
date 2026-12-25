import {CitySearchHint} from './CitySearchHint';
import {useHiddenHelper} from './providerChoice';
import {sightTitle} from './sightTitle';
import { useMemo, useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { cities, type Place } from './catalog';
import {useChineseSearch} from './useChineseSearch';
import {findSections, guideIndex, type GuideLink, type LibraryLink} from './guideSearch';
import { ranked, searchText, searchWords } from './searchWords';
import { corrections, searchAtlas, suggestedTools, type Shortcut } from './discovery';
import type { Favorites } from './favorites';
import { toChinese, useLanguage, useTranslate } from './language';
import { findKnowHow, type KnowId } from './knowHowIndex';
import { topicGuide } from './topicGuide';
import { regionHit, regionIdeas } from './regional';
import { browseCities, regions } from './regions';
import { SightArt } from './SightArt';
import { Button, common, GroupedList, Icon, IconButton, ListRow, palette, Panel, Sheet, T, type IconName } from './ui';

export function Destinations({ initial,onQuery,onLink,onLibrary,onTripOptions,onShortcut,onGuide, onAsk, onFocus, onRegion, onCity, onClose, catalog, favorites, onPlace, onShow }: {
  onLibrary: (link: LibraryLink) => void; onLink: (link: GuideLink) => void; onTripOptions: () => void;
  initial:string; onQuery:(value:string)=>void;
  onShortcut:(topic:Shortcut)=>void; onGuide:(id:KnowId)=>void; onAsk:(value:string)=>void; onFocus:(id:string,index:number)=>void;
  catalog: Place[]; favorites: Favorites; onPlace: (place: Place) => void;
  onShow: (english: string, chinese: string, pinyin: string) => void;
  onRegion: (id: string) => void; onCity: (name: string) => void; onClose: () => void;
}) {
  const hidden=useHiddenHelper();
  const [query, setQuery] = useState(initial);
  const [directory,setDirectory]=useState(false);
  const t = useTranslate();
  const language = useLanguage();
  const [limit,more]=useState(8);
  const change=(value:string)=>{setQuery(value);onQuery(value);more(8)};
  const input=searchText(query);
  const results=searchAtlas(input,catalog),{city}=results;
  const guides=findKnowHow(input,3);
  const ready = useChineseSearch(query);
  const searching = !!input&&!results.provinces;
  const index = useMemo(() => searching ? guideIndex(catalog) : [], [catalog, ready, searching]);
  const sections = findSections(index, input).filter(({target}) =>
    !('article' in target && guides.some(guide => guide.id === target.article)));
  // The same subject should not appear as both a tool and a guide.
  const tools=suggestedTools(input).filter(tool=>!(guides.length&&Object.hasOwn(topicGuide,tool.topic)));
  const places=results.places.slice(0,limit),food=results.food.slice(0,limit),phrases=results.phrases.slice(0,limit);
  const {key:match,score} = searchWords(input);
  const found = regions.flatMap(region => {
    const rank = Math.max(score([region.name,region.chinese,region.signatureFood]),regionHit(region,match)?3:0);
    if(rank)return [{region,results:region.cities,rank}];
    const hits=ranked(region.cities,name=>score([name,toChinese(name)]));
    return hits.length ? [{region,results:hits.map(hit=>hit.item),rank:hits[0]!.score}] : [];
  }).sort((a,b)=>b.rank-a.rank);
  const empty=!sections.length&&!!match&&!city&&!found.length&&!places.length&&!food.length&&!phrases.length&&!tools.length&&!guides.length;
  const guesses=empty?corrections(input,catalog,regions.flatMap(r=>[r.name,...r.cities])):[];
  const total=Math.max(sections.length,places.length&&results.places.length,food.length&&results.food.length,phrases.length&&results.phrases.length,match&&!city?found.length:0);
  return <Sheet title="Search China" detail="Regions, cities, sights, dishes and phrases" onClose={onClose}>
    <View style={common.row}>
      <TextInput maxLength={120} autoCorrect={false} autoFocus={!initial} accessibilityLabel={t('Destination search')} value={query} onChangeText={change}
        placeholder={t('Try Xi’an, panda or taxi')} placeholderTextColor={palette.muted} style={[common.input,{flex:1,fontSize:16}]} />
      {!!query&&<IconButton round name="close" label="Clear search" onPress={()=>change('')}/>}
    </View>
    <CitySearchHint guess={results.guess} provinces={results.provinces} choose={r=>onRegion(r.id)}/>
    {!results.provinces&&<>
    {!!tools.length&&<GroupedList>{tools.map(tool=><ListRow key={tool.topic} title={tool.label} subtitle="Toolkit" icon={tool.icon} onPress={()=>onShortcut(tool.topic)} />)}</GroupedList>}
    {!!guides.length&&<GroupedList>{guides.map(guide=><ListRow key={guide.id} title={guide.title[language==='zh'?1:0]} subtitle="Practical guides" icon={guide.icon as IconName} onPress={()=>onGuide(guide.id)}/>)}</GroupedList>}
    {!match && <SavedList {...{ favorites, catalog, onCity, onPlace }} />}
    {!!city && <GroupedList><ListRow title={city.name} subtitle="Open city guide" icon="map" onPress={() => onCity(city.id)} />
      {regions.filter(r=>r.cities.includes(city.name)).map(r=><ListRow key={r.id} title={(language==='zh'?'地区路线 · ':'Regional plan · ')+(language==='zh'?r.chinese:r.name)} icon="calendar" onPress={()=>onRegion(r.id)}/>)}</GroupedList>}
    {empty&&<>
      {guesses.length?<><T kind="card">Did you mean…</T><View style={common.wrap}>{guesses.map(name=><Button key={name} mode="soft" onPress={()=>change(name)}>{name}</Button>)}</View></>:<T>No matches. Try a shorter name or a Chinese character.</T>}
      {!hidden&&<><Button icon="message" onPress={()=>onAsk(query.trim())}>Ask Helper</Button>
      <T kind="small">Review your question before sending.</T></>}
    </>}
    {!match && <View style={common.wrap}>{['Forbidden City', 'Pandas', 'Great Wall', 'Taxi', 'Alipay', 'Toilet', 'Tax refund'].map(label =>
      <Button key={label} mode="soft" onPress={() => change(t(label))}>{t(label)}</Button>)}</View>}
    {!!sections.length && <GroupedList>{sections.slice(0, limit).map(({title, chinese, name, icon, target}, i) =>
      <ListRow key={i} title={language === 'zh' && chinese ? chinese : title} subtitle={name} icon={icon} onPress={() => {
        if ('article' in target) onGuide(target.article);
        else if ('library' in target) onLibrary(target.library);
        else if ('tripOptions' in target) onTripOptions();
        else onLink(target.tool === 'journals' ? {route: {name: 'journals'}} : target);
      }}/>)}</GroupedList>}
    {!!places.length && <><T kind="heading">Places</T><GroupedList>{places.map(place =>
      <ListRow key={place.id} title={sightTitle(place.name)} subtitle={place.outing?.stay?place.zone:cities[place.city].name} leading={<SightArt place={place} />} onPress={() => onPlace(place)} />)}</GroupedList></>}
    {!!food.length && <><T kind="heading">Food</T><GroupedList>{food.map(({ city, dish }) =>
      <ListRow key={city + dish.chinese} title={language==='zh'?dish.chinese:dish.name} subtitle={cities[city].name} icon="food"
        onPress={() => onShow(dish.name, dish.chinese, dish.pinyin)} />)}</GroupedList></>}
    {!!phrases.length && <><T kind="heading">Travel phrases</T><GroupedList>{phrases.map(({ group, card }) =>
      <ListRow key={group + card[0]} title={card[language === 'zh' ? 1 : 0]} subtitle={group} onPress={() => onShow(...card)} />)}</GroupedList></>}
    {!match && <Button mode="outline" icon="map" onPress={()=>setDirectory(!directory)}>{language==='zh'?(directory?'收起地区目录':'浏览全部 34 个地区'):(directory?'Hide directory':'Browse all 34 regions')}</Button>}
    {!match && directory && <View style={common.wrap}>{regions.map(r=><Button key={r.id} mode="soft" onPress={()=>onRegion(r.id)}>{r.name}</Button>)}</View>}
    {!!match && !city && found.slice(0,limit).map(({ region, results }) => <Panel key={region.id}>
      <Pressable accessibilityRole="button" onPress={() => onRegion(region.id)} style={[common.row, { minHeight: 44, justifyContent: 'space-between' }]}>
        <T kind="card">{region.name} {language === 'en' && <T raw kind="small">{region.chinese}</T>}</T><Icon name="chevron" size={16} />
      </Pressable>
      {!!regionHit(region,match)&&<Button mode="soft" icon="pin" onPress={()=>onFocus(region.id,regionIdeas(region).choices.findIndex(v=>v.name===regionHit(region,match)?.name))}>{sightTitle(regionHit(region,match)!.name)}</Button>}
      <View style={common.wrap}>{results.map(name => <Button key={name} mode="soft" onPress={() => onCity(name)}>{name}</Button>)}</View>
    </Panel>)}
    {total>limit&&<Button mode="soft" onPress={()=>more(limit+16)}>Show more results</Button>}
    </>}
  </Sheet>;
}

export function SavedList({ favorites, catalog, onCity, onPlace }: {
  favorites: Favorites; catalog: Place[]; onCity: (name: string) => void; onPlace: (place: Place) => void;
}) {
  const saved = catalog.filter(place => favorites.places.includes(place.id));
  if (!favorites.cities.length && !saved.length) return null;
  return <View style={common.stack}>
    <T kind="heading">Favourites</T>
    <GroupedList>
      {favorites.cities.map(key => <ListRow key={key} icon="heart" title={Object.values(cities).find(city => city.id === key)?.name ?? key} onPress={() => onCity(key)} />)}
      {saved.map(place => <ListRow key={place.id} leading={<SightArt place={place} />} title={sightTitle(place.name)} subtitle={place.outing?.stay?place.zone:cities[place.city].name} onPress={() => onPlace(place)} />)}
    </GroupedList>
  </View>;
}

export function CityDirectory({onCity, onClose}: {onCity: (key: string) => void; onClose: () => void}) {
  const t = useTranslate(), zh = useLanguage() === 'zh';
  const citiesByName = new Map(Object.values(cities).map(city => [city.name, city]));
  const names = [...new Set([...citiesByName.keys(), ...Object.keys(browseCities), ...regions.flatMap(r => r.cities)])];
  return <Sheet title="Cities" onClose={onClose} expanded>
    <GroupedList>{names.sort((a, b) => t(a).localeCompare(t(b), zh ? 'zh' : 'en')).map(name => {
      const city = citiesByName.get(name);
      return <ListRow key={name} title={name} icon="map" onPress={() => onCity(city?.id ?? name)}/>;
    })}</GroupedList>
  </Sheet>;
}
