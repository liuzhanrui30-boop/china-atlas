import { sourceLabel } from './venueUpdates';
import {infoLink,supportURL} from './endpoints';
import { useState } from 'react';
import { View,Pressable } from 'react-native';
import { cities, type Place } from './catalog';
import { SightArt } from './SightArt';
import { sightAttribution } from './sightPhotos';
import { Button, common, HeroHeader, Icon, IconButton, Panel, palette, spacing, T, SegmentedControl, ListRow, GroupedList } from './ui';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

import {destination,regionalKey} from './visit';

import {VisitHours} from './VisitHours';
import {pairing} from './services';
import {useChinaDate} from './useChinaDate';
import {openOn,formatDate} from './planner';
import {GatePicker} from './GatePicker';
import {wayfinding} from './wayfinding';
import {Gallery} from './LiveTools';
import { Navigate } from './Navigate';
import { useLanguage,useTranslate } from './language';
export function PlacePage({ requested,chooseDate,onRefresh,updating,catalog,trip,onPlace,place, favorite, onFavorite, onShare, onBack, onShow, onCopy, openUrl }: {
  requested?:string;chooseDate:(date:string)=>void;
  onRefresh?:()=>void;updating:boolean;
  catalog:Place[];trip?:import('./planner').Trip;onPlace:(p:Place)=>void;
  place: Place; favorite: boolean; onFavorite: () => void; onShare?: () => void; onBack: () => void;
  onShow: (label: string, chinese: string) => void; onCopy: (text: string) => void; openUrl: (url: string) => void;
}) {
  const [navigation, setNavigation] = useState(false);
  const [gate,changeGate]=useState<string>(),[picking,pick]=useState(false);
  const [tab,select]=useState<'Overview'|'Tickets'|'Nearby'>('Overview');
  const city=cities[place.city];
  const lang=useLanguage(),zh=lang==='zh',tr=useTranslate(),t=(en:string,cn:string)=>zh?cn:en;
  const today=useChinaDate();
  const planned=trip?.days.find(d=>d.stops.includes(place.id)&&d.date>=today);
  const date=requested&&requested>=today?requested:planned?.date??today;
  const credit=sightAttribution(place);
  const base=destination(place.id,place.address),address=gate??base;
  const gateInfo=wayfinding(address,zh);
  const key=regionalKey(place.id);
  const title=place.id==='palace'&&!zh?'Forbidden City':place.name;
  const area=place.id==='palace'&&!zh?'Palace Museum · Beijing':tr(city.name)+' · '+tr(place.zone);
  const pair=pairing(place,catalog);
  const elsewhere=catalog.filter(p=>p.city===place.city&&p.id!==place.id&&!pair.includes(p));
  const length=(m:number)=>m>=60?Math.floor(m/60)+t(' hr',' 小时')+(m%60?' '+m%60+t(' min',' 分钟'):''):m+t(' min',' 分钟');
  const duration=length(place.minutes);
  const caption=duration+'  ·  '+tr(place.price);
  const official=<Button mode="soft" icon="external" style={{alignSelf:'stretch'}} onPress={()=>openUrl(place.url)}>{sourceLabel(place)}</Button>;
  return <View style={{gap:spacing.sm}}>
    <HeroHeader title={title} eyebrow={area} rawSubtitle subtitle={caption} artwork={<SightArt place={place} hero/>}
      onBack={onBack} actions={<>
        <IconButton name="heart" round selected={favorite} label={favorite?'Remove favorite':'Save favorite'} onPress={onFavorite}/>
        {onShare && <IconButton name="share" round label="Share link" onPress={onShare}/>}
      </>}/>
    <SegmentedControl options={['Overview','Tickets','Nearby'] as const} value={tab} onChange={select}/>
    {tab==='Overview'&&<>
      <Panel style={{gap:11}}>
        <View style={common.row}>
          <Icon name="pin" size={20}/>
          <View style={{flex:1,gap:3}}>
            {!!gateInfo?.choice&&<T raw kind="small">{gateInfo.choice.list[gateInfo.index??0]?.[lang]}</T>}
            <T raw selectable kind="card">{address}</T>
          </View>
          <IconButton name="copy" label="Copy destination" onPress={()=>onCopy(address)}/>
        </View>
        {address!==place.address&&!gateInfo?.choice&&<T raw kind="small" selectable>{place.address}</T>}
        {!!gateInfo?.choice&&<Button mode="outline" icon="ticket" onPress={()=>pick(true)}>{t('Match your ticket','对照票面选入口')}</Button>}
        <View style={[common.row,{gap:7}]}>
          <Button icon="navigate" style={{flex:1,paddingHorizontal:6}} onPress={()=>setNavigation(true)}>Navigate</Button>
          <Button mode="soft" style={{flex:1,paddingHorizontal:6}} onPress={()=>onShow(place.name,'请带我去 '+address+'，谢谢！')}>Show to driver</Button>
        </View>
      </Panel>
      <Pressable accessibilityRole="button" accessibilityLabel={tr('Tickets & hours')} onPress={()=>select('Tickets')}
        style={({pressed})=>[common.row,{gap:13,borderRadius:21,padding:16,backgroundColor:place.reservation?palette.warningPale:palette.tint,opacity:pressed?.72:1}]}>
        <View style={{padding:10,borderRadius:15,backgroundColor:palette.paper}}>
          <Icon name={place.reservation?'ticket':'time'} color={place.reservation?palette.warning:palette.green} size={24}/>
        </View>
        <View style={{flex:1,gap:4}}>
          <T kind="card">{place.reservation?'Reserve ahead':'Tickets & hours'}</T>
          <T kind="small">{place.ticketCny??place.price}</T>
          {place.closure!==undefined&&<T kind="small" style={{color:palette.warning}}>Usually closed · {weekdays[place.closure]}</T>}
          {planned&&<T raw kind="label">{t('In your trip · ','已安排 · ')+formatDate(planned.date,true,lang)}</T>}
        </View>
        <Icon name="chevron" size={18} color={palette.soft}/>
      </Pressable>
      <Panel style={{gap:10}}>
        {!!place.bestTime&&<>
          <View style={common.row}><Icon name="time" size={17}/><T kind="label">Best time to visit</T></View>
          <T>{place.bestTime}</T>
          <View style={common.rule}/>
        </>}
        <View style={common.row}><Icon name="explore" size={17}/><T kind="label">Insider tip</T></View>
        <T>{place.insiderTip??place.note}</T>
        {!!place.insiderTip&&place.note!==place.insiderTip&&<T kind="small">{place.note}</T>}
        {gateInfo&&<><View style={common.rule}/><T raw kind="small">{gateInfo.tip}</T></>}
      </Panel>
      <Gallery key={place.id} photo={key} tag={place.id} query={place.name+' '+city.name}/>
    {place.id==='longmenhao'&&<T raw kind="small">{zh?'封面实景 · 从南滨路上方眺望东水门大桥，2025 年 5 月':'Cover · Night view over Nanbin Road towards Dongshuimen Bridge, May 2025'}</T>}
    {credit ? <View style={common.wrap}>
      <Button mode="plain" icon="photo" onPress={()=>openUrl(credit.original)}>{t('Photo · ','摄影 · ')+credit.author}</Button>
      <Button mode="plain" onPress={()=>openUrl(credit.terms)}>{credit.license==='Public domain'?t('Public domain','公有领域'):credit.license}</Button>
    </View>:<T kind="small">Travel illustration · not a site photo</T>}
    </>}
    {tab==='Tickets'&&<>
      <VisitHours place={place} date={date} onChange={chooseDate}/>
      <Panel style={{gap:11}}>
        <View style={common.row}><Icon name="ticket"/><T kind="heading">{place.reservation?'How to book':place.free?'Visitor tips':'Admission'}</T></View>
        <T>{place.ticketCny??place.price}</T>
        <T>{place.bookingTip??place.reservation??'Check ticket and reservation details with the venue before visiting.'}</T>
        {official}
        {(!place.free||place.reservation)&&<T raw kind="small">{t('If the venue accepts passports, use the same one to book and enter. Save the confirmation offline.','若场馆支持护照购票，请使用同一证件预约和入场，并离线保存确认信息。')}</T>}
        <Button mode="outline" icon="translate" onPress={()=>onShow(t('Entry on ','入场咨询 · ')+date,
          '请问，'+date+' 开放吗？'+((!place.free||place.reservation)?'外国游客可以用护照预约吗？还有余票吗？':'需要提前预约吗？请问入口在哪里？'))}>Show at the ticket desk</Button>
        <T raw kind="small">{t('Guide dated '+place.verified+'. Confirm current opening, reservations and costs with the venue.','指南日期 '+place.verified+'。开放时间、预约及费用以场馆最新公告为准。')}</T>
        {onRefresh&&<Button icon="reload" mode="plain" onPress={onRefresh} disabled={updating}>{updating?'Checking…':'Check for guide updates'}</Button>}
      </Panel>
    </>}
    {tab==='Nearby'&&<>
      <T raw kind="heading">{t('Pair this visit','顺路游览')}</T>
      <T raw>{pair.length?t('Same area. The combined visit time includes a 25-minute transfer estimate. Check the actual route.','下列景点在同一区域。合计时长按转场 25 分钟估算，请核对实际路线。'):
        t('No short pairing in this area. Leave room for the return journey.','附近暂无适合短途搭配的站点，建议给返程留出时间。')}</T>
      {!!pair.length&&<GroupedList>{pair.map(p=><ListRow key={p.id} leading={<SightArt place={p}/>} title={p.name}
        subtitle={!openOn(p,date)?t('Check for a closure on ','可能闭馆 · ')+formatDate(date,false,lang):t('Together · ','合计 · ')+length(place.minutes+p.minutes+25)}
        tags={[p.price]} onPress={()=>onPlace(p)}/>)}</GroupedList>}
      {!!elsewhere.length&&<>
        <T raw kind="card">{t('Other ideas in ','也可以改天去 · ')+tr(city.name)}</T>
        <GroupedList>{elsewhere.map(p=><ListRow key={p.id} leading={<SightArt place={p}/>} title={p.name}
          subtitle={p.zone} tags={[p.minutes+' min',p.price]} onPress={()=>onPlace(p)}/>)}</GroupedList>
      </>}
    </>}
    <Button mode="plain" icon="flag" onPress={()=>openUrl(infoLink(supportURL,zh?'zh':'en')+'?topic=correction&place='+encodeURIComponent(place.id)+'#request')}>Report outdated information</Button>
    {picking&&<GatePicker address={address} onClose={()=>pick(false)} onPick={pin=>{changeGate(pin);pick(false)}}/>}
    {navigation&&<Navigate {...{address,openUrl}} onGate={changeGate} onClose={()=>setNavigation(false)}/>}
  </View>;
}
