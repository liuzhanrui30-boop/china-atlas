import { useState } from 'react';
import { View } from 'react-native';
import { useLanguage } from './language';
import { Button, common, GroupedList, ListRow, Panel, Sheet, T, type IconName } from './ui';

type Incident = { icon: IconName; title: string; steps: [string, string]; card: string; meaning: string };

const incidents: Incident[] = [
  {
    title: 'Payment failed', icon: 'wallet',
    steps: ['Check the transaction in your wallet or bank app before trying again. If it is pending, ask the merchant to check their records.',
      '先查看钱包或银行的交易状态。若仍在处理中，请商家核对，不要重复付款。'],
    card: '麻烦帮我查一下这笔钱到账了吗？如果没有，可以用现金或其他方式付款吗？',
    meaning: 'Did this payment arrive? If not, can I pay another way?',
  },
  {
    title: 'No mobile data', icon: 'offline',
    steps: ['Check which SIM is selected for data. Check your plan before turning on roaming. Your saved trip and phrase cards work without a connection.',
      '检查数据使用的手机卡，开启漫游前先核对套餐。已保存的行程和短句无需联网。'],
    card: '我的手机上不了网。请问哪里有运营商服务柜台？',
    meaning: 'My mobile data is not working. Where is the carrier desk?',
  },
  {
    title: 'Find my hotel', icon: 'bed',
    steps: ['Use the Chinese name and address on the booking. If your hotel has several branches, check the district before leaving.',
      '使用订单上的酒店中文名和地址。如有多家分店，出发前核对所在区。'],
    card: '请帮我确认订单上的酒店地址和分店，谢谢。',
    meaning: 'Please help me confirm the hotel address and branch on this booking.',
  },
  {
    title: 'Train delayed or missed', icon: 'train',
    steps: ['Check the date, station and train number on your ticket. Ask the ticket desk or original seller about your options before buying again.',
      '核对票面日期、站名和车次。重新购票前，先向售票处或原购票平台确认可选方案。'],
    card: '我的行程耽误了。请问这张票能改签吗？下一班还有票吗？',
    meaning: 'Can I change this ticket? Are seats available on the next train?',
  },
  {
    title: 'Ticket or entry problem', icon: 'landmark',
    steps: ['Check the entrance, date and time on your confirmation. Ask the visitor desk about alternatives. In Trips, use Swap to find a different stop.',
      '核对预约入口、日期和时段，到游客中心询问其他选择。可在“行程”里点“替换”找备选景点。'],
    card: '请帮我核对预约时间和入口。如果不能入场，还有其他时段吗？',
    meaning: 'Please check my time and entrance. Is another slot available?',
  },
  {
    title: 'I need an interpreter', icon: 'translate',
    steps: ['Show the card, then point to the place or order you need help with. Keep private documents out of translation apps.',
      '出示卡片并指出需要帮助的地点或订单。不要向翻译应用提交私人证件。'],
    card: '我不会说中文，请问有人会说英语吗？可以把关键信息写下来吗？',
    meaning: 'Does anyone speak English? Could you write down the important details?',
  },
];

export function Rescue({ onClose, onCopy, emergency, hotel }: {
  onClose: () => void; onCopy: (value: string) => void; emergency: () => void; hotel?: string;
}) {
  const [incident, setIncident] = useState<Incident>();
  const language = useLanguage();
  const back = () => incident ? setIncident(undefined) : onClose();
  return <Sheet title={incident?.title ?? 'Travel help'} onClose={back}>
    {!incident ? <>
      <T kind="small">Choose a problem. These cards work offline.</T>
      <GroupedList>{incidents.map(item => <ListRow key={item.title} icon={item.icon} title={item.title} onPress={() => setIncident(item)} />)}</GroupedList>
      <Button mode="outline" icon="alert" onPress={emergency}>Emergency contacts</Button>
    </> : <>
      <T raw>{incident.steps[language === 'zh' ? 1 : 0]}</T>
      <Panel>
        <T kind="label">Show this in Chinese</T>
        <T raw selectable kind="heading" style={{ fontSize: 28, lineHeight: 38 }}>{incident.card}</T>
        <T raw kind="small">{incident.meaning}</T>
        {incident.icon === 'bed' && !!hotel && <T raw selectable kind="card">{hotel}</T>}
      </Panel>
      <View style={common.wrap}>
        <Button mode="plain" icon="back" onPress={back}>Back</Button>
        <Button icon="copy" onPress={() => onCopy(incident.card)}>Copy Chinese</Button>
      </View>
    </>}
  </Sheet>;
}
