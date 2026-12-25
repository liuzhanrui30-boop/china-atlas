import {GovernmentNote} from './GovernmentNote';
import {useState} from 'react';
import {Pressable, TextInput, View} from 'react-native';
import {knowHow, knowVerified, type Article} from './knowHow';
import {findKnowHow, knowGroups, knowIndex, type KnowGroup, type KnowId} from './knowHowIndex';
import {useLanguage} from './language';
import type {SurvivalTool} from './SurvivalTools';
import {Button, common, GroupedList, Icon, ListRow, palette, Panel, SegmentedControl, Sheet, size, spacing, T} from './ui';

const toolLabels: Record<NonNullable<Article['tool']>, readonly [string, string]> = {
  visa: ['Check how you can enter', '查询入境方式'], currency: ['Open the currency converter', '打开汇率换算'],
  dietary: ['Make a food or allergy card', '制作饮食过敏卡'], emergency: ['Open emergency help', '打开紧急求助'], apps: ['See useful apps', '查看常用应用'],
};

/** Every practical question in one searchable place. Each article opens with its answer. */
export function KnowHowSheet({initial, onClose, openUrl, onShow, onTool}: {
  initial?: KnowId | KnowGroup; onClose: () => void; openUrl: (url: string) => void;
  onShow: (english: string, chinese: string, pinyin: string) => void; onTool: (tool: SurvivalTool) => void;
}) {
  const zh = useLanguage() === 'zh', side = zh ? 1 : 0;
  const [id, open] = useState<KnowId | undefined>(() => knowIndex.find(item => item[0] === initial)?.[0]);
  // Opened for one part of the trip, the list starts with just that part.
  const [only, narrow] = useState(() => knowGroups.find(([group]) => group === initial)?.[0]);
  const [query, setQuery] = useState('');
  const row = knowIndex.find(item => item[0] === id);
  if (row) {
    const article = knowHow[row[0]];
    const paying = row[0] === 'pay-setup' || row[0] === 'internet';
    return <Sheet key={paying ? 'pay' : row[0]} title={zh ? row[4] : row[3]} onClose={onClose}>
      {article.links?.some(([, ,url])=>url.includes('.gov.cn/'))&&<GovernmentNote/>}
      {paying && <SegmentedControl options={['Payments', 'Mobile data'] as const} value={row[0] === 'internet' ? 'Mobile data' : 'Payments'}
        onChange={value => open(value === 'Payments' ? 'pay-setup' : 'internet')}/>}
      <Panel style={{backgroundColor: palette.tint}}><T raw kind="card" style={{color: palette.deep}}>{article.answer[side]}</T></Panel>
      {article.steps.map((step, i) => <View key={step[0]} style={[common.row, {alignItems: 'flex-start'}]}>
        <T raw kind="card" style={{color: palette.accent, minWidth: 24, fontVariant: ['tabular-nums']}}>{i + 1}</T>
        <T raw style={{flex: 1}}>{step[side]}</T>
      </View>)}
      {!!article.say && <>
        <T raw kind="heading">{zh ? '出示这句中文' : 'Show this in Chinese'}</T>
        <GroupedList>{article.say.map(([english, chinese, pinyin]) => <ListRow key={english} title={zh ? chinese : english} subtitle={zh ? pinyin : chinese}
          icon="translate" onPress={() => onShow(english, chinese, pinyin)}/>)}</GroupedList>
      </>}
      {!!article.tool && <Button icon="right" onPress={() => onTool(article.tool!)}>{toolLabels[article.tool][side]}</Button>}
      {article.links?.map(([en, cn, url]) => <Button key={url} mode="outline" icon="external" onPress={() => openUrl(url)}>{zh ? cn : en}</Button>)}
      <Button mode="plain" icon="back" onPress={() => { open(undefined); narrow(undefined); setQuery(''); }}>{zh ? '全部实用指南' : 'All practical guides'}</Button>
      <T raw kind="small">{zh ? '核对日期 ' + knowVerified + '。费用和规定会变化，请以官方为准。' : 'Checked ' + knowVerified + '. Fees and rules change, so confirm with the official source.'}</T>
    </Sheet>;
  }
  const found = findKnowHow(query, 8);
  const item = (key: KnowId, title: string) => <Pressable key={key} accessibilityRole="button" accessibilityLabel={title}
    style={({pressed}) => [common.row, {minHeight: 44, paddingHorizontal: spacing.md, paddingVertical: 2}, pressed && {backgroundColor: palette.pale}]}
    onPress={() => open(key)}>
    <T raw style={{flex: 1, fontSize: size.note, lineHeight: 20}}>{title}</T>
    <Icon name="chevron" size={16}/>
  </Pressable>;
  const label = zh ? '例如：厕所、Google、退税' : 'Try toilet, Google or tax refund';
  return <Sheet title={zh ? '实用指南' : 'Practical guides'} onClose={onClose}>
    <TextInput style={common.input} value={query} onChangeText={setQuery} placeholder={label} accessibilityLabel={zh ? '搜索实用指南' : 'Search practical guides'} placeholderTextColor={palette.muted}/>
    {query.trim().length > 1 ? found.length ? <GroupedList>{found.map(f => item(f.id, f.title[side]))}</GroupedList>
      : <T raw>{zh ? '没找到结果，请缩短关键词。' : 'No results. Try a shorter search.'}</T>
      : <>{knowGroups.filter(([group]) => !only || group === only).map(([group, en, cn]) => <View key={group} style={{gap: 8}}>
        <T raw kind="heading">{zh ? cn : en}</T>
        <GroupedList>{knowIndex.filter(r => r[1] === group).map(r => item(r[0], zh ? r[4] : r[3]))}</GroupedList>
      </View>)}
      {!!only && <Button mode="plain" onPress={() => narrow(undefined)}>{zh ? '全部实用指南' : 'All practical guides'}</Button>}</>}
  </Sheet>;
}
