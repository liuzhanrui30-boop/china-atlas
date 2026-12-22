import { sourceLabel } from './venueUpdates';
import {infoLink,supportURL} from './endpoints';
import { useState } from 'react';
import { View } from 'react-native';
import { cities, type Place } from './catalog';
import { SightArt } from './SightArt';
import { sightAttribution } from './sightPhotos';
import { Button, Callout, common, HeroHeader, Icon, IconButton, Panel, palette, spacing, T } from './ui';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

import {destination,regionalKey} from './visit';

import {Visit,Gallery} from './LiveTools';
import { Navigate } from './Navigate';
import { useLanguage } from './language';
export function PlacePage({ onRefresh,updating,catalog,trip,onPlace,place, favorite, onFavorite, onShare, onBack, onShow, onCopy, openUrl }: {
  onRefresh?:()=>void;updating:boolean;
  catalog:Place[];trip?:import('./planner').Trip;onPlace:(p:Place)=>void;
  place: Place; favorite: boolean; onFavorite: () => void; onShare?: () => void; onBack: () => void;
  onShow: (label: string, chinese: string) => void; onCopy: (text: string) => void; openUrl: (url: string) => void;
}) {
  const [navigation, setNavigation] = useState(false);
  const city = cities[place.city];
  const zh=useLanguage()==='zh';
  const credit=sightAttribution(place);
  const address=destination(place.id,place.address);
  const key=regionalKey(place.id);
  const title=place.id==='palace'&&!zh?'Forbidden City':place.name;
  const sub=place.id==='palace'&&!zh?'Palace Museum · Beijing':city.name+' · '+place.zone;
  return <View style={{gap:spacing.sm}}>
    <HeroHeader title={title} subtitle={sub} artwork={<SightArt place={place} hero/>}
      onBack={onBack} actions={<>
        <IconButton name="heart" round selected={favorite} label={favorite?'Remove favorite':'Save favorite'} onPress={onFavorite}/>
        {onShare && <IconButton name="share" round label="Share link" onPress={onShare}/>}
      </>}/>
    <Panel style={{gap:11}}>
      <View style={[common.wrap,{justifyContent:'space-between'}]}>
        <View style={common.row}><Icon name="time" size={17}/><T kind="label">{place.minutes} min</T></View>
        {place.reservation && <View style={common.row}><Icon name="ticket" color={palette.warning}/><T kind="label" style={{color:palette.warning}}>Reserve ahead</T></View>}
        {place.closure!==undefined && <T kind="small" style={{color:palette.warning}}>Usually closed · {weekdays[place.closure]}</T>}
      </View>
      <T raw selectable kind="card">{address}</T>
      {address!==place.address && <T raw kind="small" selectable>{place.address}</T>}
      <View style={[common.row,{gap:7}]}>
        <Button icon="navigate" style={{flex:1,paddingHorizontal:6}} onPress={()=>setNavigation(true)}>Navigate</Button>
        <Button mode="soft" style={{flex:1,paddingHorizontal:6}} onPress={()=>onShow(place.name,'请带我去 '+address+'，谢谢！')}>Show to driver</Button>
      </View>
    </Panel>
    <Panel style={{gap:10}}>
      <T kind="heading">Tickets & hours</T>
      <T>{place.ticketCny??place.price}</T>
      <View style={common.rule}/>
      <T>{place.hours??'Check with the venue'}</T>
      {!!place.bestTime && <T kind="small">Best time to visit · {place.bestTime}</T>}
      <T kind="card">How to book</T>
      <T>{place.bookingTip??place.reservation??'Check ticket and reservation details with the venue before visiting.'}</T>
      <Button mode="soft" icon="external" style={{alignSelf:'stretch'}} onPress={()=>openUrl(place.url)}>{sourceLabel(place)}</Button>
      <T kind="small">Guide dated {place.verified}. Confirm current opening, reservations and costs with the venue.</T>
      {onRefresh&&<Button icon="reload" mode="plain" onPress={onRefresh} disabled={updating}>{updating?'Checking…':'Check for guide updates'}</Button>}
    </Panel>
    <Visit {...{place,catalog,trip,onPlace}}/>
    <Callout title="Insider tip">{place.insiderTip??place.note}</Callout>
    {!!place.insiderTip&&place.note!==place.insiderTip&&<T>{place.note}</T>}
    <Gallery key={place.id} photo={key} tag={place.id} query={place.name+' '+city.name}/>
    {place.id==='longmenhao'&&<T raw kind="small">{zh?'封面实景 · 从南滨路上方眺望东水门大桥，2025 年 5 月':'Cover · Night view over Nanbin Road towards Dongshuimen Bridge, May 2025'}</T>}
    {credit ? <View style={common.wrap}>
      <Button mode="plain" icon="photo" onPress={()=>openUrl(credit.original)}>{'Photo · '+credit.author}</Button>
      <Button mode="plain" onPress={()=>openUrl(credit.terms)}>{credit.license}</Button>
    </View>:<T kind="small">Travel illustration · not a site photo</T>}
    <Button mode="plain" icon="flag" onPress={()=>openUrl(infoLink(supportURL,zh?'zh':'en')+'?topic=correction&place='+encodeURIComponent(place.id)+'#request')}>Report outdated information</Button>
    {navigation&&<Navigate {...{address,openUrl}} onClose={()=>setNavigation(false)}/>}
  </View>;
}
