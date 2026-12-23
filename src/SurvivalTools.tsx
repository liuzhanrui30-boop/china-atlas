import {GovernmentNote} from './GovernmentNote';
import {entrySources} from './entryCheck';
import {useLanguage} from './language';
import {entryRules} from './entryRules';
import { useState } from 'react';
import { sources } from './catalog';
import { Platform, View } from 'react-native';
import { useTranslate } from './language';
import { canSpeakMandarin, speakMandarin } from './speech';
import {CurrencyTool} from './CurrencyTool';
import {EntryChecker, type EntryStay} from './EntryChecker';
import { Button, Chip, common, palette, Panel, Sheet, T, type IconName } from './ui';

export { checkEntryOption, convertCurrency } from './survival';

export const survivalTools = [
  { id: 'apps', icon: 'checklist', title: 'China App Stack', description: 'Find Chinese alternatives for maps, rides, payments and more.' },
  { id: 'visa', icon: 'globe', title: 'Entry requirements', description: 'See how your passport lets you enter, then confirm it on the official page.' },
  { id: 'currency', icon: 'wallet', title: 'Currency & Price Sense', description: 'Convert RMB and compare everyday travel costs.' },
  { id: 'dietary', icon: 'translate', title: 'Dietary & Allergy Cards', description: 'Show restaurant staff your dietary needs in Chinese.' },
  { id: 'emergency', icon: 'alert', title: 'Emergency Hub & Scam Prevention', description: 'Find emergency numbers and what to do if you lose your passport.' },
] as const satisfies readonly { id: string; icon: IconName; title: string; description: string }[];
export type SurvivalTool = typeof survivalTools[number]['id'];

type Links = { openUrl: (url: string) => void };
type Copy = { onCopy: (value: string) => void };

const appStack = [
  ['Google Maps', 'Amap (高德) / Apple Maps', 'Save Chinese addresses so you can search for the correct entrance.'],
  ['Uber', 'DiDi / Alipay mini-app', 'Check the plate before getting in and use the in-app fare.'],
  ['Booking.com', 'Trip.com', 'Keep the hotel’s Chinese name, address and reservation number.'],
  ['Cash / Card', 'Alipay & WeChat Pay', 'Check card eligibility and review fees in the payment app before confirming.'],
  ['Yelp / Instagram', 'Dianping / Xiaohongshu', 'Use Dianping for restaurant listings and Xiaohongshu for recent visitor tips.'],
  ['Trains', '12306 / Trip.com', 'Book with the name on your passport and check the exact station.'],
  ['SIM / VPN', 'International roaming eSIM', 'Confirm coverage, data limits and access to the services you need with your provider.'],
];

function AppStack({ openUrl }: Links) {
  return <>
    <GovernmentNote/>
    {appStack.map(([familiar, local, detail]) => <Panel key={familiar}>
      <T kind="small">{familiar}</T><T kind="card">{local}</T><T>{detail}</T>
    </Panel>)}
    <Button mode="plain" icon="external" onPress={() => openUrl('https://english.www.gov.cn/2025special/bizexpatsinchina2025')}>Official payment instructions</Button>
  </>;
}

function VisaChecker({ openUrl, stay }: Links & { stay?: EntryStay }) {
  const [region, setRegion] = useState<string>('Mainland China');
  const zh=useLanguage()==='zh';
  const rule = entryRules.find(item => item.name === region)!;
  return <>
    <GovernmentNote/>
    <View style={common.wrap}>{entryRules.map(item => <Chip key={item.name} label={item.name} selected={region === item.name} onPress={() => setRegion(item.name)} />)}</View>
    {region === 'Mainland China' ? <>
      <View style={common.wrap}>
        <Button mode="plain" icon="external" onPress={()=>openUrl(entrySources.exemption)}>{zh?'外交部 · 免签政策':'Foreign Ministry · Visa exemptions'}</Button>
        <Button mode="plain" icon="external" onPress={()=>openUrl(entrySources.transit)}>{zh?'国家移民管理局 · 过境':'Immigration · Transit rules'}</Button>
      </View>
      <EntryChecker {...{ openUrl, stay }} />
    </> : <>
      <T>Each destination applies its own entry rules. Verify every crossing with the authorities.</T>
      <Panel>
        <T kind="card">Visit</T><T>{rule.visit}</T>
        <Button mode="outline" icon="external" onPress={() => openUrl(rule.entry)}>{rule.authority}</Button>
      </Panel>
      <Panel>
        <T kind="card">Transit stop</T><T>{rule.transit}</T>
        <Button mode="outline" icon="external" onPress={() => openUrl(rule.transfer)}>{'transitAuthority' in rule ? rule.transitAuthority : rule.authority}</Button>
      </Panel>
    </>}
  </>;
}

const diets = [
  { label: 'Vegetarian', chinese: '我吃素，不吃肉、鱼、海鲜，也不喝肉汤。' },
  { label: 'Vegan', chinese: '我吃纯素。请不要放肉、鱼、海鲜、蛋、奶、蜂蜜或任何动物制品，也不要用肉汤或猪油。' },
  { label: 'Halal', chinese: '我只吃清真食品。请不要放猪肉、猪油、酒或非清真食材。' },
  { label: 'No pork', chinese: '我不吃猪肉，请不要放猪肉、猪油或猪骨汤。' },
  { label: 'No beef', chinese: '我不吃牛肉，请不要放牛肉、牛油或牛骨汤。' },
  { label: 'No spicy', chinese: '请做成完全不辣，不放辣椒、辣油或辣酱。' },
  { label: 'Mild spicy', chinese: '请做成微辣，只放一点点辣椒。' },
  { label: 'No cilantro', chinese: '请不要放香菜。' },
  { label: 'Peanut / nut allergy', chinese: '我对花生和坚果过敏。请不要使用花生、坚果、花生油或含这些成分的食材。', allergy: true },
  { label: 'Shellfish allergy', chinese: '我对虾、蟹、贝类等过敏。请不要用这些食材，也不要用虾酱、蚝油等含这些成分的调料。', allergy: true },
  { label: 'Gluten-free', chinese: '我不能吃麸质。请不要使用小麦、大麦、黑麦、普通酱油或含麸质的调料。', allergy: true },
];

export function ChineseCard({ text, onCopy, onClose, title, pinyin }: Copy & { text: string; onClose: () => void; title: string; pinyin?: string }) {
  return <Sheet title={title} onClose={onClose} fullScreen>
    <T raw selectable kind="heading" style={{ color: palette.ink, fontSize: 34, lineHeight: 53, paddingVertical: 16 }}>{text}</T>
    {!!pinyin && <T raw selectable>{pinyin}</T>}
    <View style={common.wrap}>
      <Button mode="soft" icon="copy" onPress={() => onCopy(text)}>Copy Chinese</Button>
      {canSpeakMandarin() && <Button mode="outline" icon="translate" onPress={() => speakMandarin(text)}>Speak Mandarin</Button>}
    </View>
  </Sheet>;
}

function DietaryTool({ onClose, onCopy }: Copy & { onClose: () => void }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [show, setShow] = useState(false);
  const requirements = diets.filter(diet => selected.includes(diet.label));
  if (show) return <ChineseCard title="Show this in Chinese" text={['您好，我有以下饮食要求：', ...requirements.map(diet => diet.chinese),
    ...(requirements.some(diet => diet.allergy) ? ['请使用干净的锅具、餐具和食用油，避免与这些食材接触。请确认可以安全制作，谢谢！'] : ['谢谢！'])].join('\n')}
    onClose={() => setShow(false)} onCopy={onCopy} />;
  return <Sheet title="Dietary & Allergy Cards" onClose={onClose}>
    <T>Select all that apply. For an allergy, ask staff to confirm the ingredients and preparation before eating.</T>
    <View style={common.wrap}>{diets.map(diet => <Chip key={diet.label} label={diet.label} selected={selected.includes(diet.label)} onPress={() => {
      const opposite = diet.label === 'No spicy' ? 'Mild spicy' : diet.label === 'Mild spicy' ? 'No spicy' : undefined;
      setSelected(values => values.includes(diet.label) ? values.filter(value => value !== diet.label)
        : [...values.filter(value => value !== opposite), diet.label]);
    }} />)}</View>
    <Button disabled={!selected.length} onPress={() => setShow(true)}>Show full-screen Chinese card</Button>
  </Sheet>;
}

const emergencyNumbers = [
  ['110', 'Police'], ['120', 'Ambulance'], ['119', 'Fire'],
];
const passportSteps = [
  'Report the loss to the nearest police station and get a written incident report.',
  'Ask the local Exit-Entry Administration for a passport loss certificate.',
  'Contact your embassy or consulate for a replacement passport or emergency travel document.',
  'Ask the Exit-Entry Administration to update your immigration record or issue the entry, stay or exit document you need. Bring your lodging registration and replacement document.',
  'Update your hotel and travel provider with your new document details. Confirm your departure paperwork before rebooking.',
];
const scams = [
  ['Tea invitations and art galleries', 'Decline invitations from strangers who insist on taking you to a specific venue. Check the menu and total price before ordering.'],
  ['Unofficial airport or station rides', 'Use the signed taxi queue or book a ride in the app. Confirm the number plate and fare before departure.'],
  ['Unofficial guides', 'Use the attraction’s visitor desk to check guide credentials and agree on the price in advance.'],
  ['Ticket resellers', 'Buy through the venue, 12306 or an authorized seller. Avoid paying strangers for supposedly sold-out slots.'],
];

function EmergencyTool({ onClose, openUrl, onCopy }: Links & Copy & { onClose: () => void }) {
  const t=useTranslate();
  const [doctor, setDoctor] = useState(false);
  if (doctor) return <ChineseCard title="I need a doctor." text="我需要看医生。" pinyin="Wǒ xūyào kàn yīshēng." onClose={() => setDoctor(false)} onCopy={onCopy} />;
  return <Sheet title="Emergency Hub & Scam Prevention" onClose={onClose}>
    <GovernmentNote/>
    <T kind="card">Mainland China</T>
    <View style={common.wrap}>{emergencyNumbers.map(([number, label]) => <Panel key={number} style={{ flexGrow: 1, flexBasis: '28%', minWidth: 96, gap: 4 }}>
      <T raw kind="heading" style={{ color: palette.accent }}>{number}</T><T kind="label">{label}</T>
      <Button mode="plain" onPress={() => openUrl('tel:' + number)}>{Platform.OS==='android'?t('Call')+' '+number:'Call'}</Button>
    </Panel>)}</View>
    <T kind="card">Hong Kong and Macao</T>
    <Button icon="phone" mode="outline" onPress={() => openUrl('tel:999')}>Emergency services · 999</Button>
    <T kind="card">Taiwan</T>
    <View style={common.wrap}>
      <Button icon="phone" mode="outline" onPress={() => openUrl('tel:110')}>Police · 110</Button>
      <Button icon="phone" mode="outline" onPress={() => openUrl('tel:119')}>Ambulance and fire · 119</Button>
    </View>
    <Button icon="alert" onPress={() => setDoctor(true)}>I need a doctor.</Button>
    <Panel><T kind="card">Lost passport in mainland China</T>
      {passportSteps.map((step, index) => <T key={step}>{index + 1}. {step}</T>)}
      <Button mode="plain" icon="external" onPress={() => openUrl('https://english.beijing.gov.cn/mostrequested/list/202406/t20240606_3706609.html')}>Official passport loss guidance</Button>
    </Panel>
    <Panel><T kind="card">Common travel scams</T>{scams.map(([title, detail]) => <View key={title}>
      <T kind="label">{title}</T><T>{detail}</T>
    </View>)}</Panel>
  </Sheet>;
}

export function SurvivalSheet({ tool, onClose, openUrl, onCopy, stay }: { tool: SurvivalTool; onClose: () => void; stay?: EntryStay } & Links & Copy) {
  if (tool === 'dietary') return <DietaryTool {...{ onClose, onCopy }} />;
  if (tool === 'emergency') return <EmergencyTool {...{ onClose, openUrl, onCopy }} />;
  return <Sheet title={survivalTools.find(item => item.id === tool)!.title} onClose={onClose}>
    {tool === 'apps' && <AppStack openUrl={openUrl} />}
    {tool === 'visa' && <VisaChecker {...{ openUrl, stay }} />}
    {tool === 'currency' && <CurrencyTool />}
  </Sheet>;
}
