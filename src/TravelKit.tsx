import { useState } from 'react';
import { Translator } from './Translator';
import type { GuideTopic } from './FieldGuide';
import { useTranslate } from './language';
import { Pressable, TextInput, View } from 'react-native';
import { cities, places } from './catalog';
import { photoCredits } from './cityPhotos';
import { sightCredits } from './sightPhotos';
import { GroupedList, ListRow, SegmentedControl } from './ui';
import { phrases } from './phrases';
import { survivalTools, type SurvivalTool } from './SurvivalTools';
import { Button, common, Icon, palette, Panel, Sheet, T, type IconName } from './ui';

export function TravelKit({ onPhrases, onAbout, onRefresh, version, updating, available, onGuide, onTool, onRescue }: {
  onRescue: () => void;
  onPhrases: () => void; openUrl: (url: string) => void; onAbout: () => void; onRefresh: () => void; version: string; updating: boolean; available: boolean; onGuide: (topic: GuideTopic) => void;
  onTool: (tool: SurvivalTool) => void;
}) {
  const [section, setSection] = useState<'On the go' | 'Prepare'>('On the go');
  return <View style={common.section}>
    <T kind="title">Toolkit</T>
    <SegmentedControl options={['On the go', 'Prepare']} value={section} onChange={setSection} />
    {section === 'On the go' ? <>
      <Button icon="help" onPress={onRescue}>Travel help</Button>
      <GroupedList>
        <ListRow title="Translation" subtitle="Offline Mandarin phrases" icon="translate" onPress={onPhrases} />
        {survivalTools.filter(tool => tool.id !== 'visa' && tool.id !== 'apps').map(tool =>
          <ListRow key={tool.id} icon={tool.icon} title={tool.title} onPress={() => onTool(tool.id)} />)}
      </GroupedList>
    </> : <>
      <GroupedList>
        <ListRow icon="globe" title="Entry requirements" onPress={() => onTool('visa')} />
        <ListRow icon="checklist" title="Essential apps" onPress={() => onTool('apps')} />
        {(['Arrival', 'Payments', 'Transport', 'Connectivity'] as const).map(topic =>
          <ListRow key={topic} title={topic} icon="book" onPress={() => onGuide(topic)} />)}
      </GroupedList>
      <T kind="small">Content version {version}</T>
      {available && <Button mode="soft" icon="offline" disabled={updating} onPress={onRefresh}>{updating ? 'Checking…' : 'Check for guide updates'}</Button>}
    </>}
    <Button mode="plain" icon="filters" onPress={onAbout}>Privacy and credits</Button>
  </View>;
}

export function Phrasebook({ onClose, onShow }: { onClose: () => void; onShow: (english: string, chinese: string, pinyin: string) => void }) {
  const [search, setSearch] = useState('');
  const t = useTranslate();
  const normalized = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const query = normalized(search.trim());
  const groups = Object.entries(phrases).map(([group, list]) => ({
    group, items: list.filter(pair => pair.some(text => normalized(text).includes(query))),
  })).filter(group => group.items.length);
  return <Sheet title="Translation" onClose={onClose}>
    <Translator />
    <T kind="card">Offline phrasebook</T>
    <TextInput value={search} onChangeText={setSearch} placeholder={t('Search English, Chinese or pinyin')} accessibilityLabel={t('Search English, Chinese or pinyin')} style={common.input} />
    {groups.length === 0 && <T>No matching phrases</T>}
    {groups.map(({group, items}) => <View key={group} style={{ gap: 6 }}>
      <T kind="label">{group}</T>{items.map(([english, chinese, pinyin]) => <Pressable
        key={english} accessibilityRole="button" accessibilityLabel={t(english)} onPress={() => onShow(english, chinese, pinyin)}
        style={{ backgroundColor: palette.paper, borderColor: palette.line, borderWidth: 1, borderRadius: 9, padding: 11, gap: 2 }}>
        <T raw kind="card" style={{ fontSize: 14 }}>{english}</T><T raw kind="small">{chinese}</T><T raw kind="small">{pinyin}</T>
      </Pressable>)}
    </View>)}
  </Sheet>;
}
export function Credits({ onClose, openUrl, onClear }: { onClear: () => void; onClose: () => void; openUrl: (url: string) => void }) {
  const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
  return <Sheet title="Privacy and credits" onClose={onClose}>
    <T kind="card">Privacy</T>
    <T raw>Optional external services receive the selected city for weather, place name for media and directions, or hotel search dates and party size. Translation services receive the text you choose to send. Team sync shares route details only when you publish them. Clearing local data does not delete your server account.</T>
    <T>With your permission, the online assistant shares recent chat messages and the current draft with DeepSeek. Stored addresses and private trip notes are not attached.</T>
    <T>China Atlas saves your itinerary and checklist on this device. Guide updates, when configured, connect to a content service. Online translation sends the entered text to MyMemory when requested. External booking and map links open their respective services and follow their privacy policies.</T>
    {!!support && <Button mode="plain" icon="help" onPress={() => openUrl('mailto:' + support)}>Contact support</Button>}
    <T kind="small">Hotel addresses, favorites and notes stay on this device. Trip summaries exclude notes and hotel addresses. Deleting local data does not recall shared copies.</T>
    {process.env.EXPO_PUBLIC_PRIVACY_URL?.startsWith('https://') && <Button mode="plain" icon="external" onPress={() => openUrl(process.env.EXPO_PUBLIC_PRIVACY_URL!)}>Privacy policy</Button>}
    {process.env.EXPO_PUBLIC_SUPPORT_URL?.startsWith('https://') && <Button mode="plain" icon="external" onPress={() => openUrl(process.env.EXPO_PUBLIC_SUPPORT_URL!)}>Support</Button>}
    <Button mode="outline" onPress={onClear}>Clear travel data</Button>
    <T kind="card">Map and photographs</T>
    <T kind="small">The development map uses Natural Earth public-domain data. City photographs are resized, compressed and cropped to fit their frames.</T>
    <Button mode="plain" icon="external" onPress={() => openUrl('https://www.naturalearthdata.com/about/terms-of-use/')}>Natural Earth</Button>
    <T kind="card">Sight photography</T>
    <Button mode="plain" icon="external" onPress={() => openUrl('https://unsplash.com/license')}>Unsplash License</Button>
    {sightCredits.map(credit => <View key={credit.id} style={common.stack}>
      <T kind="card">{places.find(place => place.id === credit.id)?.name}</T>
      <T raw kind="small">{credit.author} · Unsplash</T>
      <Button mode="plain" icon="external" onPress={() => openUrl(credit.original)}>View original</Button>
    </View>)}
    <T kind="card">City photography</T>
    {photoCredits.map(credit => <View key={credit.city} style={common.stack}>
      <T kind="card">{cities[credit.city].name}</T>
      <T raw kind="small">{credit.title} · {credit.author}</T>
      <View style={common.wrap}>
        <Button mode="plain" icon="external" onPress={() => openUrl(credit.original)}>View original</Button>
        <Button mode="plain" icon="external" onPress={() => openUrl(credit.terms)}>{credit.license}</Button>
      </View>
    </View>)}
  </Sheet>;
}
