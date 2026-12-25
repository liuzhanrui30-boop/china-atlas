import {CitySearchHint} from './CitySearchHint';
import {regionCaption} from './regions';
import {cityLookup} from './prefectures';
import {useState} from 'react';
import {TextInput, View} from 'react-native';
import {cities, cityIds, type CityId} from './catalog';
import {cityGroups, matchCities} from './cityGroups';
import {useLanguage} from './language';
import {Chip, common, palette, T} from './ui';

/** Forty-odd cities as chips: grouped by area, with a search box to skip the scrolling. */
export function CityChoices({ids = cityIds, isSelected, isDisabled, onToggle}: {
  ids?: readonly CityId[]; isSelected: (id: CityId) => boolean; isDisabled?: (id: CityId) => boolean; onToggle: (id: CityId) => void;
}) {
  const zh = useLanguage() === 'zh';
  const [query, setQuery] = useState('');
  const chips = (list: readonly CityId[]) => <View style={common.wrap}>{list.map(id =>
    <Chip key={id} label={zh ? cities[id].chinese : cities[id].name} selected={isSelected(id)} disabled={isDisabled?.(id)} onPress={() => onToggle(id)}/>)}</View>;
  const {guess,provinces}=cityLookup(query);
  const found = matchCities(query, ids), label = zh ? '搜索城市' : 'Search cities';
  return <View style={{gap: 16}}>
    <TextInput style={common.input} value={query} onChangeText={setQuery} autoCorrect={false} maxLength={60} placeholder={label} accessibilityLabel={label} placeholderTextColor={palette.muted}/>
    <CitySearchHint guess={guess&&found.includes(guess.id)?guess:undefined} provinces={provinces} choose={r=>setQuery(regionCaption(r,false))}/>
    {provinces?null:query.trim() ? found.length ? chips(found) : <T raw>{zh ? '没找到城市。请换个写法，或在首页地图上查找。' : 'No cities found. Try another spelling or use the map.'}</T>
      : cityGroups.map(({name, ids: members}) => {
        const list = members.filter(id => ids.includes(id));
        return list.length > 0 && <View key={name[0]} style={{gap: 8}}><T raw kind="label">{name[zh ? 1 : 0]}</T>{chips(list)}</View>;
      })}
  </View>;
}
