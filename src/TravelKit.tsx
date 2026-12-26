import {useDailyQuestionLimit,useProviders} from './providerChoice';
import {lazyPage} from './lazyPage';
import {membershipTerms} from './terms';
import {bookingPolicy} from './partnerPolicy';
import {TransportFinder} from './TransportFinder';
import {PocketCard} from './PocketCard';
import { useEffect, useState, type ReactNode } from 'react';
import { Translator, type TranslationDraft } from './Translator';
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

const Licences=lazyPage(()=>import('./Licences').then(file=>file.Licences));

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

export function Phrasebook({ onClose, onShow, draft }: { onClose?: () => void; onShow: (english: string, chinese: string, pinyin: string) => void; draft?:TranslationDraft }) {
  const [search, setSearch] = useState(draft?.search??'');
  const [browse,more]=useState(draft?.browse??false);
  useEffect(()=>{if(draft)Object.assign(draft,{search,browse})},[draft,search,browse]);
  const t = useTranslate();
  const normalized = (text: string) => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const query = normalized(search.trim());
  const groups = Object.entries(phrases).map(([group, list]) => ({
    group, items: list.filter(pair => pair.some(text => normalized(text).includes(query))),
  })).filter(group => group.items.length);
  const content=<>
    <Translator draft={draft}/>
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
  </>;
  return onClose?<Sheet title="Translate" onClose={onClose}>{content}</Sheet>:
    <View style={{gap:16}}><TabHeading title="Translate">{null}</TabHeading>{content}</View>;
}
type LegalProps={openUrl:(url:string)=>void;billing?:boolean;questions?:boolean;appleTerms?:boolean};
export function LegalDetails({openUrl,billing=true,questions=true,appleTerms}:LegalProps){
  const language=useLanguage(),zh=language==='zh';
  const dailyQuestionLimit=useDailyQuestionLimit();
  const policy=bookingPolicy(zh,Platform.OS);
  const [section,show]=useState<'terms'|'licences'>();
  const operator=process.env.EXPO_PUBLIC_OPERATOR_NAME?.trim();
  const address=process.env.EXPO_PUBLIC_OPERATOR_ADDRESS?.trim();
  const support=process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
  return <>
    <T raw kind="card">China Atlas</T>
    {!!operator&&<T raw selectable>{(zh?'运营方 · ':'Operator · ')+operator}</T>}
    {!!address&&<T raw selectable>{(zh?'联系地址 · ':'Address · ')+address}</T>}
    {!!support&&<>
      <T raw selectable>{support}</T>
      <Button mode="row" icon="message" onPress={()=>openUrl('mailto:'+support)}>Contact support</Button>
    </>}
    <Button mode="row" icon="external" onPress={()=>openUrl(infoLink(supportURL,language))}>Help and feedback</Button>
    <Button mode="row" icon="external" onPress={()=>openUrl(infoLink(privacyURL,language))}>Privacy policy</Button>
    <Button mode="row" icon={section==='terms'?'up':'down'} onPress={()=>show(section==='terms'?undefined:'terms')}>
      {zh?'使用条款':'Terms of use'}</Button>
    {section==='terms'&&<>
      <T raw>{zh?'你可以免费浏览地图、规划和保存行程。出发前请向主管部门和服务方核对入境要求、开放时间和订单。'+(questions?'小助手和翻译的回答可能有误。':''):
        'You can explore the map, plan and save trips for free. Check entry rules, opening hours and bookings with the authorities and providers before travelling.'+(questions?' Helper answers and translations can be wrong.':'')}</T>
      <T raw>{zh?'仅分享你有权分享的内容。请勿发送证件号码、他人隐私或有害内容。可在回答或影像旁举报问题，也可联系支持。':
        'Share only content you have permission to share. Leave out document numbers, other people’s private details and harmful content. Report problems beside an answer or photo, or contact support.'}</T>
      {billing&&<T raw>{membershipTerms(zh,dailyQuestionLimit,appleTerms)}</T>}
      {policy&&<T raw>{policy.terms}</T>}
    </>}
    <Button mode="row" icon={section==='licences'?'up':'down'} onPress={()=>show(section==='licences'?undefined:'licences')}>
      {Platform.OS==='android'?(zh?'软件许可':'Software licences'):(zh?'开源许可':'Open-source licences')}</Button>
    {section==='licences'&&<Licences openUrl={openUrl}/>}
  </>;
}

export function Credits({ onClose, openUrl, onClear, billing=true, questions=true, appleTerms }: LegalProps & { onClear: () => void; onClose: () => void }) {
  const language=useLanguage(),zh=language==='zh';
  const policy=bookingPolicy(zh,Platform.OS);
  const routes=useProviders(),hidden=!questions||routes?.helper.length===0;
  const translations=Platform.OS==='web'?!!routes?.text.length:routes?.text.length!==0;
  const recipient=routes?.text[0]?.name??'DeepSeek',backup=routes?.text[1]?.name;
  const photo=routes?.photo.map(p=>p.name).join(zh?' 或 ':' or ')??recipient;
  const [gallery,setGallery]=useState(false);
  return <Sheet title="Privacy and credits" onClose={onClose}>
    <LegalDetails openUrl={openUrl} billing={billing} questions={!hidden} appleTerms={appleTerms}/>
    <T kind="card">Privacy</T>
    {Platform.OS==='ios'&&<T raw>{zh?'通过 Apple 登录时，我们不索取姓名或邮箱。我们保存加密令牌，用于在删除账号时撤销授权。':'When you sign in with Apple, we don’t ask for your name or email. We keep an encrypted token to revoke access when you delete your account.'}</T>}
    {Platform.OS==='ios'?<T raw>{zh?'iCloud 或电脑备份可包含已保存的行程和当前选择，包括酒店地址、备注、预订和支出。设置、对话和客服回执不在其中。登录密钥保存在本机钥匙串。清除本机数据不会删除账号或旧备份。':
      'iCloud or computer backups can include your saved trips and selection, including hotel addresses, notes, bookings and expenses. They exclude settings, chats and support receipts. Sign-in keys stay in this device’s Keychain. Clearing this device leaves your account and earlier backups intact.'}</T>:
    Platform.OS==='android'?<T raw>{zh?'安卓系统可按设备设置备份或迁移已保存的行程，包括酒店地址、笔记、预订和支出。登录凭据、对话和客服回执不参与备份。恢复后请重新登录。清除本机记录不会删除云端账号或旧备份。':'Android may back up or transfer saved trips, including addresses, notes, reservations and expenses. Sign-in credentials, chats and support receipts are excluded. Sign in again after a restore. Clearing this device leaves your account and earlier backups intact.'}</T>:
    <T raw>{zh?'行程默认保存在本机。仅在你主动发布时，团队成员才可查看和替换共享行程。清除本地数据不会删除云端账号。':'Trips are saved locally by default. Team members can read and replace a trip you share. Clearing device data leaves your cloud account intact.'}</T>}
    <T raw>{zh?'同意后，个人备份会将行程名称、计划、饮食和行动需求、儿童年龄、老年人人数、收藏、清单、支出和设置发送到你的账号。酒店地址、预订时间和地点、备注和支出说明默认不备份。关闭该选项后，联网时会从云端删除这些内容。请勿填写证件号。':'With your permission, China Atlas backs up trip names, plans, food and mobility needs, children and seniors in your group, children’s ages, favourites, checklists, spending and settings. Hotel addresses, booking times and places, notes and expense descriptions are off by default. Turning that option off removes those details from the cloud when connected. Leave out document numbers.'}</T>
    <T raw>{zh?'在账号设置中可下载 JSON、停止备份或删除云端副本。删除标记保留 90 天。删除账号会清除个人备份。退出登录或删除账号后，本机行程、预订、备注、未同步的更改及导出文件仍会保留。':'In account settings, download JSON, stop backup or delete cloud copies. Deletion markers last 90 days. Deleting your account removes personal backups. Signing out or deleting your account keeps trips, bookings, notes, unsynced changes and exports on this device.'}</T>
    {!hidden&&<T raw>{zh?'同意后，小助手会把问题、近期消息和你询问的行程发送给 '+recipient+'，包括饮食和行动需求等旅行偏好、儿童和老年人的人数以及需保留的日期，不含酒店地址、预订编号或备注。回答由 AI 生成，可能有误。':'With your permission, Helper sends your question, recent messages and the trip you ask about to '+recipient+'. We share travel preferences, including food and mobility needs, the numbers of children and seniors and dates to keep. We exclude hotel addresses, booking numbers and notes. AI-generated answers can be wrong.'}</T>}
    {translations&&<>
      <T raw>{zh?'在线翻译经你同意后，会将所选文字和语种发送给第三方 AI 服务 '+recipient+'。':'With your permission, online translation sends your text and languages to '+recipient+', an external AI service.'}</T>
      {backup&&<T raw>{zh?'若服务超时或出错，经你同意后，可能将同一请求发给 '+backup+'。':'If the service times out or has a server error, we may send the same request to '+backup+' with your permission.'}</T>}
      {!!photo&&<T raw>{zh?'确认后，压缩照片和目标语言会发给 '+photo+'。':'After you confirm, the resized photo and target language go to '+photo+'.'}</T>}
      <T raw>{zh?'可在“账号与设置”中撤回同意。举报只发送回答和原因。':'Withdraw consent in Account and settings. Reports send only the answer and reason to support.'}</T>
    </>}
    {Platform.OS==='ios'&&<T raw>{zh?'我们向 Apple 提供不含个人资料的账号标识。我们核验设备提供的签名交易，向 Apple 查询状态，不保存签名交易。我们保存标识符的哈希值、商品、账号关联、状态和日期。购买信息不进入行程备份。删除账号后只保留不关联账号的通行证交易哈希值、日期、时长和结算状态，以恢复剩余天数并防止重复使用。':'We give Apple an opaque account ID. We check the signed transaction from your device and ask Apple for its status. We store hashed IDs, products, account links, status and dates. We don’t save the signed transaction or include purchases in trip backups. After deletion we keep only the pass transaction hash, dates, duration and settlement status without an account link to restore remaining days and prevent reuse.'}</T>}
    {Platform.OS==='ios'?<T raw>{zh?'我们按网络所在国家和已知的 App Store 国家选择服务，不将国家存入账号或日志。天气、地图、照片搜索和酒店平台会收到查询所需的目的地、日期或人数。系统选图器只提供你选中的照片。我们不申请相机、麦克风、定位或跟踪权限。':
      'We use the network country and App Store country, if known, to choose a service. We keep neither in accounts or logs. Weather, maps, photo search and hotel services receive the destination, dates or party size needed for your request. The system picker shares only the photo you choose. We don’t ask for camera, microphone, location or tracking access.'}</T>:<>
    <T raw>{zh?'服务按网络所在国家和已知的 Google Play 国家选择。我们不将国家存入账号或日志。天气、地图、照片搜索和酒店平台会读取查询所需的目的地、日期或人数。安卓应用使用系统选图器，不申请整个相册、麦克风或定位权限。':'We use the network country and Google Play country, if known, to choose a service. We keep neither in accounts or logs. Weather, maps, photo search and hotel services receive the destination, dates or party size needed for your request. Android uses the system photo picker and requests no library, microphone or location access.'}</T>
    {billing&&<T raw>{zh?'购买信息不进入行程备份。我们向 Apple 或 Google Play 核实购买，删除账号后仅保留不关联账号的通行证凭证哈希值、日期、时长和结算状态，以恢复剩余天数并防止重复使用。':'Purchases stay out of trip backups. For Apple and Google Play, after account deletion we keep only the pass hash, dates, duration and settlement status without an account link to restore remaining days and prevent reuse.'}</T>}
    </>}
    {translations&&<T raw>{zh?'翻译按类型和账号分别计次，未登录时使用随机安装标识的哈希值。我们使用网络地址摘要防止滥用。每日用量和费用汇总不含账号或内容。':'We count translations by type and account or, when signed out, by a hash of a random installation ID. We use a network address hash to limit abuse. Daily usage and cost totals exclude accounts and content.'}</T>}
    {policy&&<T raw>{policy.privacy}</T>}
    <AgencyPrivacy/>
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
