import { useState } from 'react';
import { View } from 'react-native';
import { Button, Chip, common, Panel, Sheet, T } from './ui';
import { useLanguage } from './language';

import { guides } from './essentials';
export type GuideTopic = keyof typeof guides;
export function FieldGuide({ initial, onClose, openUrl }: { initial: GuideTopic; onClose: () => void; openUrl: (url: string) => void }) {
  const [topic, setTopic] = useState(initial);
  const language = useLanguage();
  const index = language === 'zh' ? 1 : 0;
  const guide = guides[topic];
  return <Sheet title="Travel essentials" onClose={onClose}>
    <View style={common.wrap}>{(Object.keys(guides) as GuideTopic[]).map(key => <Chip key={key} label={key} selected={topic === key} onPress={() => setTopic(key)} />)}</View>
    <T kind="heading">{guide.title[index]}</T>
    {guide.steps.map((step, i) => <Panel key={step[0]}><T kind="label">{i+1} / {guide.steps.length}</T><T>{step[index]}</T></Panel>)}
    <Button mode="outline" icon="external" onPress={() => openUrl(guide.url)}>Official instructions</Button>
  </Sheet>;
}
