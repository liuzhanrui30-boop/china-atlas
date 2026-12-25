import {bookingPolicy} from './partnerPolicy';
import {TransportFinder} from './TransportFinder';
import {PocketCard} from './PocketCard';
import { useEffect, useState, type ReactNode } from 'react';
import { Translator } from './Translator';
import type { KnowGroup, KnowId } from './knowHowIndex';
import { infoLink, supportURL, privacyURL } from './endpoints';
import { useTranslate, useLanguage } from './language';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { cities, places } from './catalog';
import { photoCredits } from './cityPhotos';
import { sightCredits } from './sightPhotos';
import {GuideCredits} from './GuideHeader';
import { depth, GroupedList, ListRow, radius, SegmentedControl } from './ui';
import { phrases } from './phrases';
import type { SurvivalTool } from './SurvivalTools';
import { Button, common, Icon, palette, Sheet, T, TabHeading } from './ui';

import {mark} from './motion';
import {stageTools, toolGroups, tools, type ToolId} from './toolDirectory';
import {GuideHeading} from './GuideHeading';
import type {TripSource} from './tripHub';
import {AgencyEntry,AgencyPrivacy} from './AgencyEntry';

function ChinaTime(){
  const clock=()=>new Date(Date.now()+8*3600000).toISOString().slice(11,16);
  const [time,setTime]=useState(clock);
  const zh=useLanguage()==='zh';
  useEffect(()=>{
    const timer=setInterval(()=>setTime(clock()),10000);
    return ()=>clearInterval(timer);
  },[]);
  return <View style={[common.row,{gap:4,paddingTop:8}]}>
    <Icon name="time" size={16} color={palette.muted}/>
    <T raw kind="small" style={{fontSize:15,fontVariant:['tabular-nums']}}>{zh?'北京时间 ':'China '}{time}</T>
  </View>;
}

export function TravelKit({ currentTrip,onSearch,onShow,live,directory,onDirectory,onBack,initial,hotel,regionalShelf,onGallery, onOffline, openUrl, onPhrases, onAbout, onRefresh, version, updating, available, onGuide, onTool, onRescue }: {
  currentTrip?:TripSource;
  live: boolean; directory?: boolean; onDirectory: () => void; onBack: () => void; initial?: ToolId;
  onShow:(en:string,cn:string,pinyin?:string)=>void; hotel?:string;regionalShelf?:ReactNode;
  onSearch:()=>void;onRescue: () => void; onGallery:()=>void; onOffline:()=>void;
  onPhrases: () => void; openUrl: (url: string) => void; onAbout: () => void; onRefresh: () => void; version: string; updating: boolean; available: boolean; onGuide: (topic?: KnowId | KnowGroup) => void;
  onTool: (tool: SurvivalTool) => void;
}) {
  const language = useLanguage(), zh = language === 'zh';
  const [stage, setStage] = useState<'before' | 'now'>(live ? 'now' : 'before');
  const [sheet, show] = useState<'stations' | 'phrases'>();
  function launch(id: ToolId) {
    switch (id) {
      case 'stations': case 'phrases': return show(id);
      case 'translation': return onPhrases();
      case 'help': return onRescue();
      case 'offline': return onOffline();
      case 'journals': return onGallery();
      case 'guides': return onGuide();
      case 'arrival': return onGuide('arrival-card');
      case 'payments': return onGuide('pay-setup');
      case 'transport': return onGuide('move');
      case 'leave': return onGuide('leave');
      default: return onTool(id);
    }
  }
  useEffect(() => { if (initial && Object.hasOwn(tools, initial)) launch(initial); }, [initial]);
  const row = (id: ToolId) => {
    const [title, icon] = tools[id];
    return <ListRow key={id} title={title} icon={icon} onPress={() => launch(id)}/>;
  };
  return <View style={{gap: 16}}>
    {directory ? <>
      <GuideHeading title="All tools" name="Toolkit" onBack={onBack}/>
      {toolGroups.map(([title, ids]) => <View key={title} style={{gap: 8}}>
        <T kind="card">{title}</T>
        <GroupedList>{ids.map(row)}</GroupedList>
        {title === 'Before you go' && <AgencyEntry currentTrip={currentTrip} openUrl={openUrl}/>}
        {title === 'Before you go' && regionalShelf}
      </View>)}
    <View style={[common.wrap,{justifyContent:'space-between'}]}>
      <T kind="small">Content version {version}</T>
      {available && <Button mode="plain" icon="reload" disabled={updating} onPress={onRefresh}>{updating ? 'Checking…' : 'Check for guide updates'}</Button>}
    </View>
    <View style={[common.wrap,{justifyContent:'space-between'}]}>
      <Button mode="plain" icon="message" onPress={()=>openUrl(infoLink(supportURL,language))}>Help and feedback</Button>
      <Button mode="plain" icon="privacy" onPress={onAbout}>Privacy and credits</Button>
    </View>
    </> : <>
    <TabHeading title="Toolkit"><ChinaTime/></TabHeading>
    <Pressable accessibilityRole="button" accessibilityLabel={zh?'搜索地点和工具':'Search places and tools'} onPress={onSearch}
      style={({pressed})=>[common.row,{minHeight:48,gap:8,paddingHorizontal:16,borderRadius:radius.round,backgroundColor:palette.track},pressed&&{opacity:.7}]}>
      <Icon name="search" size={18} color={palette.muted}/><T raw style={{color:palette.soft}}>{zh?'搜索地点和工具':'Search places and tools'}</T>
    </Pressable>
      <SegmentedControl options={['Before the trip', 'Now in China'] as const}
        value={stage === 'now' ? 'Now in China' : 'Before the trip'}
        onChange={value => setStage(value === 'Now in China' ? 'now' : 'before')}/>
      <View {...mark('stage-tools')}><GroupedList>{stageTools[stage].map(row)}</GroupedList></View>
      <GroupedList>
        <ListRow icon="layers" title="All tools" onPress={onDirectory}/>
      </GroupedList>
    </>}
    {sheet === 'stations' && <TransportFinder onClose={() => show(undefined)} openUrl={openUrl}/>}
    {sheet === 'phrases' && <Sheet title="Quick phrases" onClose={() => show(undefined)}>
      <PocketCard onShow={onShow} hotel={hotel}/>
    </Sheet>}
  </View>;
}

export function Phrasebook({ onClose, onShow }: { onClose: () => void; onShow: (english: string, chinese: string, pinyin: string) => void }) {
  const [search, setSearch] = useState('');
  const [browse,more]=useState(false);
  const t = useTranslate();
  const normalized = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const query = normalized(search.trim());
  const groups = Object.entries(phrases).map(([group, list]) => ({
    group, items: list.filter(pair => pair.some(text => normalized(text).includes(query))),
  })).filter(group => group.items.length);
  return <Sheet title="Translation" onClose={onClose}>
    <Translator />
    <Button mode="soft" icon={browse?'up':'book'} onPress={()=>more(!browse)}>English–Chinese phrasebook</Button>
    {browse&&<>
    <T kind="card">Offline phrasebook</T>
    <TextInput value={search} onChangeText={setSearch} placeholder={t('Search English, Chinese or pinyin')} accessibilityLabel={t('Search English, Chinese or pinyin')} style={common.input} />
    {groups.length === 0 && <T>No matching phrases</T>}
    {groups.map(({group, items}) => <View key={group} style={{ gap: 8 }}>
      <T kind="label">{group}</T>{items.map(([english, chinese, pinyin]) => <Pressable
        key={english} accessibilityRole="button" accessibilityLabel={t(english)} onPress={() => onShow(english, chinese, pinyin)}
        style={[depth.card, { backgroundColor: palette.paper, borderRadius: 16, padding: 12, gap: 2 }]}>
        <T raw kind="card" style={{ fontSize: 15 }}>{english}</T><T raw kind="small">{chinese}</T><T raw kind="small">{pinyin}</T>
      </Pressable>)}
    </View>)}
    </>}
  </Sheet>;
}
export function Credits({ onClose, openUrl, onClear }: { onClear: () => void; onClose: () => void; openUrl: (url: string) => void }) {
  const language=useLanguage(),zh=language==='zh';
  const policy=bookingPolicy(zh,Platform.OS);
  const [gallery,setGallery]=useState(false);
  const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
  return <Sheet title="Privacy and credits" onClose={onClose}>
    <T kind="card">Privacy</T>
    {Platform.OS==='android'?<T raw>{zh?'安卓系统可按设备设置备份或迁移已保存的行程，包括酒店地址、笔记、预订和支出。登录凭据、对话和客服回执不参与备份。恢复后请重新登录。清除本机记录不会删除云端账号或旧备份。':'Android may back up or transfer saved trips, including addresses, notes, reservations and expenses. Sign-in credentials, chats and support receipts are excluded. Sign in again after a restore. Clearing this device leaves your account and earlier backups intact.'}</T>:
    <T raw>{zh?'行程默认保存在本机。仅在你主动发布时，团队成员才可查看和替换路线。清除本地数据不会删除云端账号。':'Trips are saved locally by default. Team members can read and replace a route you publish. Clearing device data leaves your cloud account intact.'}</T>}
    <T raw>{zh?'同意后，个人备份会将行程名称、计划、饮食和行动需求、儿童年龄、老年人人数、收藏、清单、支出和设置发送到你的账号。酒店地址、预订时间和地点、备注和支出说明默认不备份。关闭该选项后，联网时会从云端删除这些内容。请勿填写证件号。':'With your permission, China Atlas backs up trip names, plans, food and mobility needs, children and seniors in your group, children’s ages, favorites, checklists, spending and settings. Hotel addresses, booking times and places, notes and expense descriptions are off by default. Turning that option off removes those details from the cloud when connected. Leave out document numbers.'}</T>
    <T raw>{zh?'在账号设置中可下载 JSON、停止备份或删除云端副本。删除标记保留 90 天。删除账号会清除个人备份。退出登录或删除账号后，本机行程、预订、备注、未同步的更改及导出文件仍会保留。':'In account settings, download JSON, stop backup or delete cloud copies. Deletion markers last 90 days. Deleting your account removes personal backups. Signing out or deleting your account keeps trips, bookings, notes, unsynced changes and exports on this device.'}</T>
    <T raw>{zh?'在线翻译会发送所选文本。同意后，翻译菜单或路牌只发送压缩照片和目标语言至 DeepSeek。小助手会把近期消息和你询问的行程发送给 DeepSeek，包括饮食和行动需求等旅行偏好、儿童和老年人的人数以及需保留的日期，不含酒店地址、预订编号或备注。可在设置中一并撤回同意。天气、地图、照片搜索和酒店平台会读取本次查询所需的目的地、日期或人数。':'Online translation uses your selected text. Menu and sign translation sends a resized photo and your chosen language to DeepSeek when you request it. With the same permission, Helper sends recent messages and the trip you ask about to DeepSeek. We share travel preferences, including food and mobility needs, along with the numbers of children and seniors and dates to keep. Helper excludes hotel addresses, booking numbers and notes. Withdraw consent for both features in Settings. Weather, maps, photo search and hotel services receive the destination, dates or party size needed for your request.'}</T>
    <T raw>{zh?'小助手的回答由 AI 生成，可能有误。DeepSeek 是第三方 AI 服务。举报回答只会向客服提交该回答和原因。安卓应用使用系统选图器，不申请整个相册、麦克风或定位权限。':'Helper answers are generated by AI and can be wrong. DeepSeek is an external AI service. Reports send only the answer and reason to support. Android uses the system photo picker and requests no library, microphone or location access.'}</T>
    <T raw>{zh?'购买信息不进入行程备份。我们向 Google Play 核实购买，删除账号后仅保留不关联账号的通行证凭证哈希值、日期、时长和结算状态，以恢复剩余天数并防止重复使用。':'We verify purchases with Google Play and exclude them from trip backup. After account deletion we keep the pass hash, dates, duration and settlement status without an account link to restore remaining days and prevent reuse.'}</T>
    <T raw>{zh?'文字和照片翻译按账号分别计次，未登录时使用随机安装标识的哈希值。我们使用网络地址摘要防止滥用。每日用量和费用汇总不含账号或内容。':'We count text and photo translations by account or, when signed out, by a hash of a random installation ID. We use a network address hash to limit abuse. Daily usage and cost totals exclude accounts and content.'}</T>
    {policy&&<T raw>{policy.privacy}</T>}
    <AgencyPrivacy/>
    {!!support && <Button mode="plain" icon="help" onPress={() => openUrl('mailto:' + support)}>Contact support</Button>}
    <View style={common.wrap}>
      <Button mode="soft" icon="external" onPress={()=>openUrl(infoLink(privacyURL,language))}>Privacy policy</Button>
      <Button mode="soft" icon="message" onPress={()=>openUrl(infoLink(supportURL,language))}>Help and feedback</Button>
    </View>
    <Button mode="outline" onPress={onClear}>Clear travel data</Button>
    <Button mode="plain" icon="external" onPress={()=>openUrl('https://github.com/liuzhanrui30-boop/china-atlas/blob/source/TRAVEL-SOURCES.md')}>
      {zh?'交通、天气与汇率数据来源':'Transport, weather & currency sources'}
    </Button>
    <T kind="card">Map and photographs</T>
    <T raw kind="small">{zh?'示意地图使用 Natural Earth 公有领域资料。部分地名和坐标改编自 GeoNames（CC BY 4.0）及 Wikidata（CC0），部分为片区估计位置。照片为适应界面经过裁剪和压缩。':
      'Map outlines use Natural Earth public domain data. Place names and coordinates were adapted from GeoNames (CC BY 4.0) and Wikidata (CC0), with some approximate areas. Photos have been cropped and compressed.'}</T>
    <Button mode="plain" icon="external" onPress={() => openUrl('https://www.naturalearthdata.com/about/terms-of-use/')}>Natural Earth</Button>
    <Button mode="plain" icon="external" onPress={()=>openUrl('https://www.geonames.org/about.html')}>GeoNames</Button>
    <Button mode="plain" icon="external" onPress={()=>openUrl('https://creativecommons.org/licenses/by/4.0/')}>CC BY 4.0</Button>
    <Button mode="plain" icon="external" onPress={()=>openUrl('https://www.wikidata.org/wiki/Wikidata:Licensing')}>Wikidata</Button>
    <Button mode="plain" icon="external" onPress={()=>openUrl('https://github.com/liuzhanrui30-boop/china-atlas/blob/source/MAP-SOURCES.md')}>Map sources</Button>
    <Button mode="plain" icon={gallery?'up':'down'} onPress={()=>setGallery(!gallery)}>Photo credits</Button>
    {gallery&&<>
    <GuideCredits openUrl={openUrl}/>
    <T kind="card">Sight photography</T>
    <Button mode="plain" icon="external" onPress={() => openUrl('https://unsplash.com/license')}>Unsplash License</Button>
    {sightCredits.map(credit => <View key={credit.id} style={common.stack}>
      <T kind="card">{places.find(place => place.id === credit.id)?.name}</T>
      <T raw kind="small">{credit.author} · Unsplash</T>
      <Button mode="plain" icon="external" onPress={() => openUrl(credit.original)}>View original</Button>
    </View>)}
    <Button icon="external" mode="plain" onPress={()=>openUrl('https://github.com/liuzhanrui30-boop/china-atlas/blob/source/PHOTO-SOURCES.md')}>Additional photo credits</Button>
    <Button icon="external" mode="plain" onPress={()=>openUrl('https://github.com/liuzhanrui30-boop/china-atlas/blob/source/MEDIA-CREDITS.md')}>Regional media credits</Button>
    <T kind="card">City photography</T>
    {photoCredits.map(credit => <View key={credit.city} style={common.stack}>
      <T kind="card">{cities[credit.city].name}</T>
      <T raw kind="small">{credit.title} · {credit.author}</T>
      <View style={common.wrap}>
        <Button mode="plain" icon="external" onPress={() => openUrl(credit.original)}>View original</Button>
        <Button mode="plain" icon="external" onPress={() => openUrl(credit.terms)}>{credit.license}</Button>
      </View>
    </View>)}
    </>}
  </Sheet>;
}
