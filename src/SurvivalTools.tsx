import { useState } from 'react';
import { sources } from './catalog';
import { TextInput, View } from 'react-native';
import { useTranslate } from './language';
import { canSpeakMandarin, speakMandarin } from './speech';
import { convertCurrency, currencyRates, type Currency } from './survival';
import { Button, Chip, common, palette, Panel, Sheet, T, type IconName } from './ui';

export { checkEntryOption, convertCurrency } from './survival';

export const survivalTools = [
  { id: 'apps', icon: 'checklist', title: 'China App Stack', description: 'Find Chinese alternatives for maps, rides, payments and more.' },
  { id: 'visa', icon: 'globe', title: 'Entry requirements', description: 'Check official requirements for each border crossing.' },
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
    {appStack.map(([familiar, local, detail]) => <Panel key={familiar}>
      <T kind="small">{familiar}</T><T kind="card">{local}</T><T>{detail}</T>
    </Panel>)}
    <Button mode="plain" icon="external" onPress={() => openUrl('https://english.www.gov.cn/2025special/bizexpatsinchina2025')}>Official payment instructions</Button>
  </>;
}

function VisaChecker({ openUrl }: Links) {
  const [transit, setTransit] = useState(false);
  return <>
    <T>Verify each crossing with the authorities. This app cannot determine eligibility.</T>
    <View style={common.wrap}>
      <Chip label="Visit" selected={!transit} onPress={() => setTransit(false)} />
      <Chip label="Transit stop" selected={transit} onPress={() => setTransit(true)} />
    </View>
    <Panel>
      <T kind="card">Mainland China</T>
      <T>{transit ? 'Check passport eligibility, onward destination, confirmed ticket, approved ports, permitted areas and exact transit duration.'
        : 'Check passport type, nationality, visit purpose, travel dates, allowed stay and each re-entry.'}</T>
      <Button icon="external" onPress={() => openUrl('https://en.nia.gov.cn/')}>National Immigration Administration</Button>
      <Button mode="plain" icon="external" onPress={() => openUrl('https://www.visaforchina.cn/')}>Chinese Visa Application Service Centre</Button>
    </Panel>
    <Button mode="outline" icon="external" onPress={() => openUrl(sources.hongKongEntry)}>Hong Kong entry rules</Button>
  </>;
}

const prices = [
  ['Coffee', '¥18–25'], ['Metro ride', '¥4–7'], ['Bowl of noodles', '¥25–35'],
  ['Taxi starting fare', '¥14'], ['Casual sit-down meal', '¥60–100'], ['Beijing–Shanghai rail, second class', '~¥553'],
];

function CurrencyTool() {
  const [foreign, setForeign] = useState<Exclude<Currency, 'CNY'>>('USD');
  const [input, setInput] = useState<{ side: 'CNY' | 'foreign'; value: string }>({ side: 'CNY', value: '100' });
  const t = useTranslate();
  const from = input.side === 'CNY' ? 'CNY' : foreign;
  const to = input.side === 'CNY' ? foreign : 'CNY';
  const output = input.value && Number.isFinite(Number(input.value)) ? convertCurrency(Number(input.value), from, to).toFixed(2) : '';
  const amountField = (side: typeof input.side, label: Currency) => <View style={{ flex: 1, minWidth: 108, gap: 5 }}>
    <T raw kind="label">{label}</T>
    <TextInput accessibilityLabel={label + ' ' + t('Amount')} keyboardType="decimal-pad" maxLength={14}
      value={side === input.side ? input.value : output}
      onChangeText={value => { const normalized = value.replace(',', '.'); if (/^\d*\.?\d*$/.test(normalized)) setInput({ side, value: normalized }); }}
      style={common.input} />
  </View>;
  return <>
    <Panel>
      <View style={common.wrap}>{(Object.keys(currencyRates) as Currency[]).filter(currency => currency !== 'CNY').map(currency =>
        <Chip key={currency} label={currency} selected={currency === foreign} onPress={() => setForeign(currency)} />)}</View>
      <View style={common.wrap}>{amountField('CNY', 'CNY')}{amountField('foreign', foreign)}</View>
      <View style={common.wrap}>{[20, 50, 100, 300, 500].map(amount =>
        <Button key={amount} mode="soft" onPress={() => setInput({ side: 'CNY', value: String(amount) })}>{'¥' + amount}</Button>)}</View>
      <T kind="small">Uses rounded offline reference rates. Actual exchange rates and fees vary.</T>
    </Panel>
    <Panel><T kind="card">Everyday prices in China</T>
      {prices.map(([name, price]) => <View key={name} style={[common.row, { justifyContent: 'space-between' }]}>
        <T style={{ flex: 1 }}>{name}</T><T raw kind="label">{price}</T>
      </View>)}
      <T kind="small">Typical examples in RMB. Prices vary by city, venue and train.</T>
    </Panel>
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
    <T raw selectable kind="heading" style={{ color: palette.ink, fontSize: 36, lineHeight: 53, paddingVertical: 16 }}>{text}</T>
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
  const [doctor, setDoctor] = useState(false);
  if (doctor) return <ChineseCard title="I need a doctor." text="我需要看医生。" pinyin="Wǒ xūyào kàn yīshēng." onClose={() => setDoctor(false)} onCopy={onCopy} />;
  return <Sheet title="Emergency Hub & Scam Prevention" onClose={onClose}>
    <T kind="card">Mainland China</T>
    <View style={common.wrap}>{emergencyNumbers.map(([number, label]) => <Panel key={number} style={{ flexGrow: 1, minWidth: '43%' }}>
      <T raw kind="heading" style={{ color: palette.green }}>{number}</T><T kind="label">{label}</T>
      <Button mode="plain" onPress={() => openUrl('tel:' + number)}>Call</Button>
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

export function SurvivalSheet({ tool, onClose, openUrl, onCopy }: { tool: SurvivalTool; onClose: () => void } & Links & Copy) {
  if (tool === 'dietary') return <DietaryTool {...{ onClose, onCopy }} />;
  if (tool === 'emergency') return <EmergencyTool {...{ onClose, openUrl, onCopy }} />;
  return <Sheet title={survivalTools.find(item => item.id === tool)!.title} onClose={onClose}>
    {tool === 'apps' && <AppStack openUrl={openUrl} />}
    {tool === 'visa' && <VisaChecker openUrl={openUrl} />}
    {tool === 'currency' && <CurrencyTool />}
  </Sheet>;
}
