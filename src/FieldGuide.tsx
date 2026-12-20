import { useState } from 'react';
import { View } from 'react-native';
import { Button, SegmentedControl, Panel, Sheet, T } from './ui';
import { useLanguage } from './language';

import { guides } from './essentials';
export type GuideTopic = keyof typeof guides;
export function FieldGuide({ initial, onClose, openUrl }: { initial: GuideTopic; onClose: () => void; openUrl: (url: string) => void }) {
  const [topic, setTopic] = useState(initial);
  const language = useLanguage();
  const index = language === 'zh' ? 1 : 0;
  const guide = guides[topic];
  const combined=topic==='Payments'||topic==='Connectivity';
  return <Sheet title={combined?'Payments & SIM':topic} onClose={onClose}>
    {combined&&<SegmentedControl options={['Payments','Mobile data'] as const}
      value={topic==='Payments'?'Payments':'Mobile data'} onChange={key=>setTopic(key==='Payments'?'Payments':'Connectivity')}/>}
    <T kind="heading">{guide.title[index]}</T>
    {guide.steps.map((step, i) => <Panel key={step[0]}><T kind="label">{i+1} / {guide.steps.length}</T><T>{step[index]}</T></Panel>)}
    <Button mode="outline" icon="external" onPress={() => openUrl(guide.url)}>Official instructions</Button>
  </Sheet>;
}
