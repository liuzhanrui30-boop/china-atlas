import {PartnerButton,partners} from './PartnerButton';
import {sightTitle} from './sightTitle';
import {durationText} from './durationText';
import {displayDate} from './dateText';
import {VisitNotices} from './VisitNotices';
import {connectionLinks} from './outingTransport';
import {admissionText,shortAdmission,sightPriceLines,fullyClosed} from './notices';
import { sourceLabel } from './venueUpdates';
import {loadSightGuides, type Guides} from './sightGuides';
import {infoLink,supportURL} from './endpoints';
import { useEffect, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { cities, type Place } from './catalog';
import { SightArt } from './SightArt';
import { sightAttribution } from './sightPhotos';
import { Button, common, Icon, IconButton, Panel, palette, spacing, T, ListRow, GroupedList } from './ui';
import {GuideHeader, SightCredit} from './GuideHeader';

import {chineseReady, loadChinese} from './dictionary';
import {toChinese} from './language';
import {placeSections, sectionRows, type PlaceSection} from './guideSections';
import {GuideHeading} from './GuideHeading';
import {useChinaClock} from './DayCompass';
import {visitStatus,visitWarning} from './visitFit';
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

import {destination,regionalKey} from './visit';

import {VisitHours} from './VisitHours';
import {pairing} from './services';
import {needsOwnDay} from './outingPlan';
import {openOn,formatDate} from './planner';
import {GatePicker} from './GatePicker';
import {wayfinding} from './wayfinding';
import {Gallery} from './LiveTools';
import { Navigate } from './Navigate';
import { useLanguage,useTranslate } from './language';
export function PlacePage({ date,chooseDate,onRefresh,updating,catalog,planned,onPlace,section,onSection,navigation,onNavigate,onAdd,place, favorite, onFavorite, onShare, onBack, onShow, onCopy, openUrl }: {
  date:string;chooseDate:(date:string)=>void;
  onRefresh?:()=>void;updating:boolean;
  catalog:Place[];planned?:string;section?:PlaceSection;onSection:(value:PlaceSection)=>void;
  navigation:boolean;onNavigate:(open:boolean)=>void;onAdd:()=>void;onPlace:(p:Place)=>void;
  place: Place; favorite: boolean; onFavorite: () => void; onShare?: () => void; onBack: () => void;
  onShow: (label: string, chinese: string) => void; onCopy: (text: string) => void; openUrl: (url: string) => void;
}) {
  const [ready, setReady] = useState(chineseReady);
  useEffect(() => {
    if (!ready) void loadChinese().then(() => setReady(true), () => {});
  }, [ready]);
  const [guides,setGuides] = useState<Guides>({});
  useEffect(() => {
    let active = true;
    void loadSightGuides(place.city).then(rows => { if (active) setGuides(rows); }, () => {});
    return () => { active = false; };
  }, [place.city]);
  const guide = guides[place.id];
  const [gate,changeGate]=useState<string>(),[picking,pick]=useState(false);
  const city=cities[place.city];
  const lang=useLanguage(),zh=lang==='zh',tr=useTranslate(),t=(en:string,cn:string)=>zh?cn:en;
  const i=zh?1:0;
  const notice = <VisitNotices visits={[{id:place.id,date}]} openUrl={openUrl}/>;
  const admission = admissionText(place,date,zh);
  const [duration,price]=sightPriceLines(place,date,zh);
  // Share the available space between the page and card insets. Keep 288 pt
  // for the longest prices at double text size on the narrowest phones.
  const {width}=useWindowDimensions();
  const inset=Math.max(spacing.xs,Math.min(spacing.md,(width-288)/4));
  const now=useChinaClock();
  const status = visitStatus(place, date, now);
  const states = {
    closed: t('Usually closed', '通常闭馆'), ended: t('Entry has ended', '已过入场时间'),
    late: t('Check last entry', '核对最晚入场时间'), open: t('Usually open', '通常开放'), unknown: t('Check hours', '请核实开放时间'),
  };
  const credit=sightAttribution(place);
  const base=destination(place.id,place.address),address=gate??base;
  const gateInfo=wayfinding(address,zh);
  const key=regionalKey(place.id);
  const title=sightTitle(place.name);
  const area=place.id==='palace'?t('Palace Museum · Beijing','故宫博物院 · 北京'):place.outing?.stay?tr(place.zone):tr(city.name)+' · '+tr(place.zone);
  const closed=fullyClosed(place.id,date);
  const local=catalog.filter(p=>p.city===place.city&&p.id!==place.id&&!fullyClosed(p.id,date));
  const pair=pairing(place,local);
  const elsewhere=local.filter(p=>!p.outing?.stay&&!pair.includes(p));
  const alternative=closed&&(local.find(p=>p.id==='ly-yingtian'&&openOn(p,date))??
    [...pair,...elsewhere].find(p=>openOn(p,date)));
  const nearby=alternative&&<GroupedList><ListRow icon="pin" title={sightTitle(alternative.name)}
    subtitle={t('Nearby alternative','附近可去')} onPress={()=>onPlace(alternative)}/></GroupedList>;
  const official=<Button mode="soft" icon="external" style={{alignSelf:'stretch'}} onPress={()=>openUrl(place.url)}>{sourceLabel(place)}</Button>;
  const selected = section && Object.hasOwn(placeSections, section) ? section : undefined;
  const driver = () => onShow(place.name, '请带我去 ' + address + '，谢谢！');
  const otherName = zh ? place.name : ready ? toChinese(place.name) : place.address;
  return <View style={common.stack}>
    {selected ? <><GuideHeading name={title} title={placeSections[selected][0]} onBack={onBack}/>{notice}{nearby}</> :
    <GuideHeader city={place.city} place={place} openUrl={openUrl} title={title} eyebrow={area} rawSubtitle subtitle={otherName} artwork={<SightArt place={place} hero/>}
      onBack={onBack} actions={<>
        <IconButton name="heart" round selected={favorite} label={favorite?'Remove favourite':'Save favourite'} onPress={onFavorite}/>
        {onShare && <IconButton name="share" round label="Share link" onPress={onShare}/>}
      </>}>
      {notice}
      {closed?nearby:<Panel style={{gap:8,marginHorizontal:inset-spacing.md,paddingHorizontal:inset}}>
        <T raw kind={status==='unknown'?'small':'card'} style={visitWarning(status)?{color:palette.warning}:undefined}>
          {formatDate(date, false, lang)} · {states[status]}
        </T>
        <View testID="sight-price">
          <T raw>{duration}</T>
          <T raw>{price}</T>
        </View>
        {place.outing?.stay&&<T raw>{t('Plan from '+city.name+' with a separate stay. Check both connections.', '以'+city.chinese+'为行程基地，另订当地住宿。请核对往返班次。')}</T>}
        {place.city === 'lhasa' && <T kind="label" style={{color: palette.warning}}>Check permit requirements</T>}
        {gateInfo?.choice && <T raw kind="small">{gateInfo.choice.pier?t('Match the pier to your ticket','按票面核对码头'):t('Match the entrance to your ticket','按票面核对入口')}</T>}
      </Panel>}
      <GroupedList>{sectionRows(placeSections).map(({key, title, icon}) =>
        <ListRow key={key} title={title} icon={icon} subtitle={key === 'Tickets' && !closed && place.reservation ? 'Reserve ahead' : undefined}
          onPress={() => key === 'Driver' ? driver() : onSection(key)}/>)}</GroupedList>
    </GuideHeader>}
    {selected === 'Directions' && <>
      <Panel style={{gap:12}}>
        <View style={common.row}>
          <Icon name="pin" size={20}/>
          <View style={{flex:1,gap:3}}>
            {!!gateInfo?.choice&&<T raw kind="small">{gateInfo.choice.list[gateInfo.index??0]?.[lang]}</T>}
            <T raw selectable kind="card">{address}</T>
          </View>
          <IconButton name="copy" label="Copy destination" onPress={()=>onCopy(address)}/>
        </View>
        {connectionLinks[place.id]?.map(link=><Button key={link.url} mode="outline" onPress={()=>openUrl(link.url)}>{link.name[zh?1:0]!}</Button>)}
        {place.outing&&<><T>{place.note}</T><T raw kind="small">{t('Search by the Chinese name. Check the entrance and journey time before leaving.','请按中文名搜索，出发前核对入口和路程时间。')}</T></>}
        {address!==place.address&&!gateInfo?.choice&&<T raw kind="small" selectable>{place.address}</T>}
        {!!gateInfo?.choice&&<Button mode="outline" icon="ticket" onPress={()=>pick(true)}>{t('Match your ticket','对照票面选入口')}</Button>}
        {gateInfo && <T raw kind="small">{gateInfo.tip}</T>}
        {!planned && <Button mode="soft" icon="navigate" onPress={() => onNavigate(true)}>Navigate</Button>}
        <Button mode="plain" icon="translate" onPress={driver}>Show to driver</Button>
      </Panel>
    </>}
    {selected === 'Driver' && <>
      <T raw kind="title" selectable>{'请带我去 ' + address + '，谢谢！'}</T>
      <Button mode="soft" icon="copy" onPress={() => onCopy(address)}>Copy destination</Button>
    </>}
    {selected === 'Visit' && <>
      {guide && <Panel>
        <T raw>{guide.why[i]}</T>
        <T raw kind="heading">{t('Start at','从这里出发')}</T>
        <T raw selectable>{guide.entry[i]}</T>
        <T raw kind="heading">{place.outing?t('Suggested visit order and times','建议游览顺序和时长'):t('Walking order','游览顺序')}</T>
        {guide.steps.map(({name,minutes},index) =>
          <T raw key={index}>{(index+1)+' · '+name[i]+' · '+durationText(minutes,zh)}</T>)}
        <T raw kind="heading">{t('Photo spot','拍照位置')}</T>
        <T raw>{guide.photo[i]}</T>
        <T raw kind="heading">{t('Common mistake','容易出错的地方')}</T>
        <T raw>{guide.avoid[i]}</T>
        <T raw kind="heading">{t('With children','带孩子游览')}</T>
        <T raw>{guide.children[i]}</T>
        <T raw kind="heading">{t('Steps and access','台阶与通行')}</T>
        <T raw>{guide.access[i]}</T>
      </Panel>}
      <Panel style={{gap:12}}>
        {!!place.bestTime&&<>
          <View style={common.row}><Icon name="time" size={17}/><T kind="label">Best time to visit</T></View>
          <T>{place.bestTime}</T>
          <View style={common.rule}/>
        </>}
        <View style={common.row}><Icon name="explore" size={17}/><T kind="label">Insider tip</T></View>
        <T>{place.insiderTip??place.note}</T>
        {!!place.insiderTip&&place.note!==place.insiderTip&&<T kind="small">{place.note}</T>}
      </Panel>
      {!place.outing&&<Gallery key={place.id} photo={key} tag={place.id} query={place.name+' '+city.name}/>}
    {place.id==='longmenhao'&&<T raw kind="small">{zh?'封面实景 · 从南滨路上方眺望东水门大桥，2025 年 5 月':'Cover · Night view over Nanbin Road towards Dongshuimen Bridge, May 2025'}</T>}
    <SightCredit place={place} openUrl={openUrl}>
    {credit ? <View style={common.wrap}>
      <Button mode="plain" icon="photo" onPress={()=>openUrl(credit.original)}>{t('Photo · ','摄影 · ')+credit.author}</Button>
      <Button mode="plain" onPress={()=>openUrl(credit.terms)}>{credit.license==='Public domain'?t('Public domain','公有领域'):credit.license}</Button>
    </View>:<T kind="small">Travel illustration · not a site photo</T>}
    </SightCredit>
    </>}
    {selected === 'Tickets' && <>
      <VisitHours place={place} date={date} onChange={chooseDate}/>
      {!closed&&<Panel style={{gap:12}}>
        {place.closure !== undefined && <T kind="small">Usually closed · {weekdays[place.closure]}</T>}
        {!!planned && <T raw kind="label">{t('In your trip · ', '已安排 · ') + formatDate(planned, true, lang)}</T>}
        <View style={common.row}><Icon name="ticket"/><T kind="heading">{place.reservation?'How to book':place.free?'Visitor tips':'Admission'}</T></View>
        <T>{admission}</T>
        <T>{place.bookingTip??place.reservation??'Check ticket and reservation details with the venue before visiting.'}</T>
        {place.id==='tiananmen-square'&&<T kind="small">{place.insiderTip}</T>}
        {official}
        {place.outing?.links?.map(link=><Button key={link.url} mode="outline" onPress={()=>openUrl(link.url)}>{link.name[zh?1:0]}</Button>)}
        {!place.outing&&status!=='closed'&&status!=='ended'&&<PartnerButton link={partners.ticket(place,date)} openUrl={openUrl}/>}
        {(!place.free||place.reservation)&&<T raw kind="small">{t('If the venue accepts passports, use the same one to book and enter. Save the confirmation offline.','若场馆支持护照购票，请使用同一证件预约和入场，并离线保存确认信息。')}</T>}
        <Button mode="outline" icon="translate" onPress={()=>onShow(t('Entry on ','入场咨询 · ')+displayDate(date,lang),
          '请问，'+displayDate(date,'zh')+'开放吗？'+((!place.free||place.reservation)?'外国游客可以用护照预约吗？还有余票吗？':'需要提前预约吗？请问入口在哪里？'))}>Show at the ticket desk</Button>
        <T raw kind="small">{t('Guide dated '+displayDate(place.verified,'en')+'. Confirm current opening, reservations and costs with the venue.','攻略日期 '+displayDate(place.verified,'zh')+'。开放时间、预约及费用以场馆最新公告为准。')}</T>
        {onRefresh&&<Button icon="reload" mode="plain" onPress={onRefresh} disabled={updating}>{updating?'Checking…':'Check for guide updates'}</Button>}
      </Panel>}
    </>}
    {selected === 'Notes' && <>
      {gateInfo && <T raw kind="small">{gateInfo.tip}</T>}
      {planned && <Button mode="outline" icon="calendar" onPress={onAdd}>{t('View or change trip', '查看或更换行程')}</Button>}
      {['dujiangyan','mount-qingcheng'].includes(place.id)?<T raw>{t('From March to December, try Qingcheng Front Mountain first, then Dujiangyan. Check the connection and both closing times.','3 至 12 月可尝试先游青城前山，再去都江堰。请核对接驳和两处闭园时间。')}</T>:needsOwnDay(place)?<T raw>{t('Keep this visit on its own day. Confirm the journey separately.','此景点请单独安排一天，另行核对交通。')}</T>:<>
      <T raw kind="heading">{t('Pair this visit','顺路游览')}</T>
      <T raw>{pair.length?t('Same area. The combined visit time includes a 25-minute transfer estimate. Check the actual route.','下列景点在同一区域。合计时长按转场 25 分钟估算，请核对实际路线。'):
        t('No nearby stop fits. Allow time for the return trip.','附近没有适合顺路游览的景点。请留出返程时间。')}</T>
      {!!pair.length&&<GroupedList>{pair.map(p=>{
        const other=visitStatus(p,date,now);
        const warn=visitWarning(other);
        return <ListRow key={p.id} leading={<SightArt place={p}/>} title={sightTitle(p.name)} warning={warn}
          subtitle={other==='closed'?t('Check for a closure on ','可能闭馆 · ')+formatDate(date,false,lang):
            warn?states[other]:t('Together · ','合计 · ')+durationText(place.minutes+p.minutes+25,zh)}
          price={shortAdmission(p,date,zh)} onPress={()=>onPlace(p)}/>;
      })}</GroupedList>}
      </>}
      {!!elsewhere.length&&<>
        <T raw kind="card">{place.outing?.stay?t('Other days in your planning base · ','行程基地的其他安排 · ')+tr(city.name):t('Other ideas in ','也可以改天去 · ')+tr(city.name)}</T>
        <GroupedList>{elsewhere.map(p=><ListRow key={p.id} leading={<SightArt place={p}/>} title={sightTitle(p.name)}
          subtitle={p.zone} tags={[durationText(p.minutes,zh)]} price={shortAdmission(p,date,zh)} onPress={()=>onPlace(p)}/>)}</GroupedList>
      </>}
    <Button mode="plain" icon="flag" onPress={()=>openUrl(infoLink(supportURL,zh?'zh':'en')+'?topic=correction&place='+encodeURIComponent(place.id)+'#request')}>Report outdated information</Button>
    </>}
    {picking&&<GatePicker address={address} onClose={()=>pick(false)} onPick={pin=>{changeGate(pin);pick(false)}}/>}
    {navigation&&<Navigate {...{address,openUrl}} onGate={changeGate} onClose={()=>onNavigate(false)}/>}
  </View>;
}
