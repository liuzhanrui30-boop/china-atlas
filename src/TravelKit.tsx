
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
const toolTheme = {
  language:palette.accent,help:palette.orange,passport:palette.violet,apps:palette.teal
} as const;
function Shortcut({kind,title,hint,onPress}:{kind:ToolArt;title:string;hint:string;onPress:()=>void}){
  const {width,fontScale}=useWindowDimensions(), wide=width>=740&&fontScale<1.3;
  const ink=toolTheme[kind];
  return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>[depth.card,
    {flex:1,borderRadius:22,padding:wide?20:width<365?12:16,paddingTop:wide?20:12,gap:wide?12:8,backgroundColor:palette.paper,
      flexDirection:wide?'row-reverse':'column',alignItems:wide?'center':'flex-start'},pressed&&{opacity:.68}]}>
    <View style={[!wide&&common.row,!wide&&{justifyContent:'space-between',width:'100%'}]}>
      <TravelSymbol {...{kind,wide}}/>
      {!wide&&<View style={{height:29,width:29,borderRadius:16,backgroundColor:palette.canvas,alignItems:'center',justifyContent:'center',alignSelf:'flex-start'}}>
        <Icon name="chevron" size={16} color={ink}/>
      </View>}
    </View>
    <View style={[{gap:3,width:'100%'},wide&&{flex:1}]}>
      <T kind="card" style={{fontSize:wide?20:width<365?16:17,lineHeight:wide?26:23,letterSpacing:-.3}}>{title}</T>
      <T kind="small" style={{lineHeight:18,fontSize:wide?15:13}}>{hint}</T>
    </View>
  </Pressable>;
}
const fieldTools={
 currency:{icon:'wallet',title:'Currency converter'},
 dietary:{icon:'food',title:'Food and allergy cards'},
 emergency:{urgent:true,icon:'alert',title:'Emergency and safety'}
} as const;
const prepTools={
 'arrival-card':{icon:'plane',title:'Arrival'},'pay-setup':{icon:'wallet',title:'Payments & SIM'},
 move:{icon:'train',title:'Trains and local transport'},leave:{icon:'trip',title:'Going home'}
} as const;
import {TransportFinder} from './TransportFinder';
import {PocketCard} from './PocketCard';
import { useEffect, useState, type ReactNode } from 'react';
import { ToolGlyph, TravelSymbol, type ToolArt } from './TravelArt';
import { Translator } from './Translator';
import type { KnowGroup, KnowId } from './knowHowIndex';
import { infoLink, supportURL, privacyURL } from './endpoints';
import { useTranslate, useLanguage } from './language';
import { Pressable, TextInput, useWindowDimensions, View } from 'react-native';
import { cities, places } from './catalog';
import { photoCredits } from './cityPhotos';
import { sightCredits } from './sightPhotos';
import { depth, GroupedList, ListRow } from './ui';
import { mark } from './motion';
import { phrases } from './phrases';
import type { SurvivalTool } from './SurvivalTools';
import { Button, common, Icon, palette, Sheet, T } from './ui';

export function TravelKit({ onSearch,onShow,hotel,regionalShelf,onGallery, onOffline, openUrl, onPhrases, onAbout, onRefresh, version, updating, available, onGuide, onTool, onRescue }: {
  onShow:(en:string,cn:string,pinyin?:string)=>void; hotel?:string;regionalShelf?:ReactNode;
  onSearch:()=>void;onRescue: () => void; onGallery:()=>void; onOffline:()=>void;
  onPhrases: () => void; openUrl: (url: string) => void; onAbout: () => void; onRefresh: () => void; version: string; updating: boolean; available: boolean; onGuide: (topic?: KnowId | KnowGroup) => void;
  onTool: (tool: SurvivalTool) => void;
}) {
  const language=useLanguage();
  const zh=language==='zh';
  const [stations,lookup]=useState(false);
  const {width}=useWindowDimensions(),wide=width>=945;
  const tool=(id:keyof typeof fieldTools)=>{const item=fieldTools[id];return <ListRow key={id} title={item.title} leading={<ToolGlyph {...item}/>} onPress={()=>onTool(id)}/>};
  const guide=(topic:keyof typeof prepTools)=><ListRow key={topic} title={prepTools[topic].title} subtitle={topic==='leave'?'Tax refund and your last day':undefined} leading={<ToolGlyph {...prepTools[topic]}/>} onPress={()=>onGuide(topic)}/>;
  const groups:[string,ReactNode][]=[
    [zh?'交通出行':'Get around',<GroupedList>
      <ListRow title={zh?'车站与机场':'Stations & airports'} leading={<ToolGlyph icon="pin"/>} onPress={()=>lookup(true)}/>
      {guide('move')}
    </GroupedList>],
    [zh?'支付与饮食':'Pay and eat',<GroupedList>{tool('currency')}{guide('pay-setup')}{tool('dietary')}</GroupedList>],
    [zh?'行前准备':'Before you go',<View style={{gap:12}}>
      {regionalShelf}
      <GroupedList>
        <ListRow title="Entry requirements" subtitle="Visa & transit" leading={<ToolGlyph icon="globe"/>} onPress={()=>onTool('visa')}/>
        <ListRow title="Essential apps" subtitle="Get set up" leading={<ToolGlyph icon="phone"/>} onPress={()=>onTool('apps')}/>
        {guide('arrival-card')}
        {guide('leave')}
      </GroupedList>
    </View>],
    [zh?'安全与离线':'Safety and offline',<GroupedList>
      {tool('emergency')}
      <ListRow title="Offline access" leading={<ToolGlyph icon="offline"/>} onPress={onOffline} />
      <ListRow title="Travel journals" leading={<ToolGlyph icon="photo"/>} onPress={onGallery} />
    </GroupedList>],
  ];
  return <View style={{gap:16}}>
    <View style={[common.wrap,{justifyContent:'space-between'}]}>
      <T kind="title">Toolkit</T>
      <ChinaTime/>
    </View>
    <Pressable accessibilityRole="button" accessibilityLabel={zh?'搜索地点和工具':'Search places and tools'} onPress={onSearch}
      style={({pressed})=>[common.row,{minHeight:48,gap:8,paddingHorizontal:16,borderRadius:999,backgroundColor:palette.track},pressed&&{opacity:.7}]}>
      <Icon name="search" size={18} color={palette.muted}/><T raw style={{color:palette.soft}}>{zh?'搜索地点和工具':'Search places and tools'}</T>
    </Pressable>
    <PocketCard onShow={onShow} hotel={hotel}/>
    <View style={{flexDirection:'row',gap:12}}>
      <Shortcut title="Translation" hint="Offline phrases" kind="language" onPress={onPhrases}/>
      <Shortcut title="Travel help" hint="Quick fixes" kind="help" onPress={onRescue}/>
    </View>
    <GroupedList>
      <ListRow title="Practical guides" subtitle="Toilets, tipping, taxis, hotels, tap water and more" leading={<ToolGlyph icon="book"/>} onPress={()=>onGuide()}/>
    </GroupedList>
    <View style={wide?{flexDirection:'row',flexWrap:'wrap',columnGap:20,rowGap:20}:{gap:20}}>
      {groups.map(([title,body])=><View key={title} {...mark('reveal')} style={[{gap:8},wide&&{flexGrow:1,flexBasis:'45%'}]}>
        <T raw kind="heading" style={{paddingLeft:4}}>{title}</T>{body}
      </View>)}
    </View>
    {stations&&<TransportFinder onClose={()=>lookup(false)} openUrl={openUrl}/>}
    <View style={[common.wrap,{justifyContent:'space-between'}]}>
      <T kind="small">Content version {version}</T>
      {available && <Button mode="plain" icon="reload" disabled={updating} onPress={onRefresh}>{updating ? 'Checking…' : 'Check for guide updates'}</Button>}
    </View>
    <View style={[common.wrap,{justifyContent:'space-between'}]}>
      <Button mode="plain" icon="message" onPress={()=>openUrl(infoLink(supportURL,language))}>Help and feedback</Button>
      <Button mode="plain" icon="privacy" onPress={onAbout}>Privacy and credits</Button>
    </View>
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
  const [gallery,setGallery]=useState(false);
  const support = process.env.EXPO_PUBLIC_SUPPORT_EMAIL?.trim();
  return <Sheet title="Privacy and credits" onClose={onClose}>
    <T kind="card">Privacy</T>
    <T raw>{zh?'预订和支出仅保存在本机。行程、酒店地址和笔记默认保存在本机。仅在你主动发布时，团队成员才可查看和替换路线。清除本地数据不会删除云端账号。':'Reservations and expenses stay on this device. Trips, addresses and notes are local by default. Team members can read and replace a route you publish. Clearing device data leaves your cloud account intact.'}</T>
    <T raw>{zh?'在线翻译会发送所选文本。菜单与路牌照片只有单独确认后才发送压缩副本和目标语言至 DeepSeek。联网助手经确认后会把近期对话和行程草稿发送给 DeepSeek。天气、地图、照片搜索和酒店平台会读取本次查询所需的目的地、日期或人数。':'Online translation uses your selected text. Menu and sign translation sends a resized photo and your chosen language to DeepSeek with separate permission. With your permission the assistant sends recent messages and a draft to DeepSeek. Weather, maps, photo search and hotel services receive the destination, dates or party size needed for your request.'}</T>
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
