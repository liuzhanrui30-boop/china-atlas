import {useMemo, useState} from 'react';
import {Pressable, TextInput, View} from 'react-native';
import {Stepper} from './CostSummary';
import {arrivalSteps, countries, entryNotes, entryRoutes, entryVerified, findCountries, type CountryCode, type EntryRoute, type Pair} from './entryCheck';
import {savePassportCountry, usePassportCountry} from './entryProfile';
import {useLanguage} from './language';
import {Button, Callout, Chip, common, GroupedList, Icon, ListRow, palette, Panel, SegmentedControl, T} from './ui';

export type EntryStay = {start: string; days: number; cities: string[]; entries: number};
const common10: CountryCode[] = ['US', 'GB', 'KR', 'JP', 'DE', 'FR', 'AU', 'CA', 'SG', 'MY', 'IN', 'ID'];

export function EntryChecker({openUrl, stay}: {openUrl: (url: string) => void; stay?: EntryStay}) {
  const zh = useLanguage() === 'zh', pick = (pair: Pair) => pair[zh ? 1 : 0];
  const country = usePassportCountry();
  const [query, setQuery] = useState('');
  const [choosing, choose] = useState(false);
  const [days, setDays] = useState(Math.min(60, stay?.days ?? 10));
  const [onward, setOnward] = useState(false);
  const found = useMemo(() => findCountries(query), [query]);
  const name = (code: CountryCode) => countries.find(c => c.code === code)![zh ? 'zh' : 'en'];
  const select = (code: CountryCode) => { savePassportCountry(code); setQuery(''); choose(false); };

  if (!country || choosing) return <>
    <T raw kind="heading">{zh ? '你持哪国护照？' : 'Which passport will you use?'}</T>
    <TextInput style={common.input} value={query} onChangeText={setQuery} autoCorrect={false} placeholderTextColor={palette.muted}
      placeholder={zh ? '搜索国家或地区' : 'Search countries'} accessibilityLabel={zh ? '搜索国家或地区' : 'Search countries'}/>
    {query.trim() ? found.length ? <GroupedList>{found.map(c =>
      <ListRow key={c.code} title={zh ? c.zh : c.en} onPress={() => select(c.code)}/>)}</GroupedList>
      : <T raw>{zh ? '没有找到，请换一种写法。' : 'No match. Try another spelling.'}</T>
      : <View style={common.wrap}>{common10.map(code => <Chip key={code} label={name(code)} selected={code === country} onPress={() => select(code)}/>)}</View>}
    <T raw kind="small">{zh ? '只保存在这台设备上。' : 'Saved only on this device.'}</T>
    {choosing && <Button mode="plain" onPress={() => choose(false)}>Cancel</Button>}
  </>;

  const input = {country, days, onward, start: stay?.start, cities: stay?.cities, entries: stay?.entries};
  const [best, ...others] = entryRoutes(input), notes = entryNotes(input);
  return <>
    <Pressable accessibilityRole="button" accessibilityLabel={zh ? '更换护照国籍' : 'Change passport country'} onPress={() => choose(true)} style={[common.row, {minHeight: 44}]}>
      <Icon name="globe"/><T raw kind="heading" style={{flex: 1}}>{zh ? name(country) + '护照' : name(country) + ' passport'}</T>
      <T raw kind="label" style={{color: palette.accent}}>{zh ? '更换' : 'Change'}</T>
    </Pressable>
    <Panel>
      <Stepper value={days} min={1} max={90} onChange={setDays} label={zh ? '在内地停留几天' : 'Days in mainland China'}/>
      <T raw kind="label">{zh ? '离开内地后去哪里？' : 'Where do you go after mainland China?'}</T>
      <SegmentedControl options={zh ? ['返回出发地', '前往另一国家或地区'] : ['Back the way I came', 'On to another place']}
        value={zh ? onward ? '前往另一国家或地区' : '返回出发地' : onward ? 'On to another place' : 'Back the way I came'}
        onChange={value => setOnward(value === '前往另一国家或地区' || value === 'On to another place')}/>
    </Panel>
    <Result route={best!} main {...{pick, openUrl, zh}}/>
    {notes.map(note => <Callout key={note[0]} tone="warning">{pick(note)}</Callout>)}
    {others.length > 0 && <>
      <T raw kind="heading">{zh ? '其他入境方式' : 'Other ways to enter'}</T>
      {others.map(route => <Result key={route.kind} {...{route, pick, openUrl, zh}}/>)}
    </>}
    <T raw kind="heading">{zh ? '所有旅客都要做的事' : 'Every visitor does this'}</T>
    {arrivalSteps.map(step => <Panel key={step.title[0]}>
      <T raw kind="card">{pick(step.title)}</T><T raw>{pick(step.body)}</T>
      {!!step.url && <Button mode="soft" icon="external" onPress={() => openUrl(step.url!)}>{zh ? '打开官方入境卡' : 'Open the official arrival card'}</Button>}
    </Panel>)}
    <T raw kind="small">{zh ? `规则核对日期 ${entryVerified}，适用于普通护照的短期访问。政策会调整，订票前请打开官方页面再确认，最终由边检决定。`
      : `Rules checked ${entryVerified} for short visits on an ordinary passport. Policies change, so open the official page before you book. Border control makes the final decision.`}</T>
  </>;
}

function Result({route, main, pick, openUrl, zh}: {route: EntryRoute; main?: boolean; pick: (pair: Pair) => string; openUrl: (url: string) => void; zh: boolean}) {
  const good = route.ok && route.kind !== 'visa';
  const color = good ? palette.success : route.ok ? palette.warning : palette.muted;
  return <Panel style={main ? {backgroundColor: good ? palette.successPale : palette.warningPale} : undefined}>
    <View style={common.row}>
      <Icon name={good ? 'done' : route.ok ? 'file' : 'close'} color={color} size={main ? 26 : 20}/>
      <View style={{flex: 1}}>
        {main && <T raw kind="label" style={{color}}>{good ? zh ? '你可以这样入境' : 'You can use' : zh ? '你需要' : 'What you need'}</T>}
        <T raw kind={main ? 'heading' : 'card'}>{pick(route.title)}</T>
      </View>
    </View>
    {route.problems.map(problem => <T raw key={problem[0]} style={{color: palette.warning}}>{pick(problem)}</T>)}
    <T raw>{pick(route.detail)}</T>
    <Button mode={main ? 'primary' : 'plain'} icon="external" onPress={() => openUrl(route.url)}>
      {route.kind === 'visa' ? zh ? '打开中国签证中心' : 'Open the visa centre' : zh ? '查看官方规定' : 'Read the official rule'}</Button>
  </Panel>;
}
