import {useState} from 'react';
import {View} from 'react-native';
import type {City} from './catalog';
import {chinaDate,displayDate,nextDate} from './dateText';
import {useLanguage} from './language';
import {PartnerButton,partners} from './PartnerButton';
import {directory} from './transport';
import {TravelDates} from './TravelDates';
import {Chip,common,T} from './ui';

export function AirportTransfer({city,date,openUrl}:{
  city:City;date?:string;openUrl:(url:string)=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const [selected,select]=useState<string>();
  const [arrival,choose]=useState<string>();
  if(!partners.hasTransfers)return null;
  // Use only published airport codes. Free-form arrival points, terminals,
  // addresses and flight details never become part of a transfer search.
  const codes=city.airport.match(/\b[A-Z]{3}\b/g);
  const airports=directory.filter(h=>h.kind==='air'&&h.code&&
    (codes?codes.includes(h.code):h.zh.startsWith(city.chinese)||h.en.startsWith(city.name+' '))&&
    !(city.id==='lijiang'&&h.code==='DLU'));
  const airport=airports.find(h=>h.code===selected)??airports[0];
  if(!airport)return null;
  const day=date??arrival??nextDate(chinaDate(),14);
  const link=partners.transfer(city.name,airport.code,day);
  if(!link)return null;
  return <View style={{gap:8}}>
    <T raw kind="card">{zh?'机场接机':'Airport pick-up'}</T>
    {airports.length>1&&<View style={common.wrap}>
      {airports.map(h=><Chip key={h.code} label={h.code} selected={h===airport}
        style={{minHeight:44,minWidth:44}} onPress={()=>select(h.code)}/>)}
    </View>}
    <T raw>{(zh?airport.zh:airport.en)+' ('+airport.code+')'+(zh?' 至 ':' to ')+(zh?city.chinese:city.name)}</T>
    {date?<T raw kind="small">{displayDate(day,lang)}</T>:<TravelDates start={day} onChange={choose}/>}
    <PartnerButton {...{link,openUrl}}/>
  </View>;
}
