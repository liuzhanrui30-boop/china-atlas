import {useState} from 'react';
import {View} from 'react-native';
import type {CityId,Hotel} from './catalogTypes';
import {stayLinks} from './services';
import {useLanguage,useTranslate} from './language';
import {Button,common,T} from './ui';

export function StaySearch({city,hotel,start,end,guests,rooms,openUrl}:{
 city:CityId;hotel?:Hotel;start:string;end:string;guests:number;rooms:number;openUrl:(url:string)=>void
}){
 const zh=useLanguage()==='zh',t=useTranslate();
 const [wide,setWide]=useState(false);
 const links=stayLinks(city,wide?undefined:hotel,start,end,guests,rooms);
 if(!links)return <T kind="small">Check dates and room counts before searching. Check-in must be today or later.</T>;
 const stars=links.classes.join('–');
 return <View style={{gap:8}}>
   {wide?<T kind="card">Citywide · All ratings</T>:hotel&&<T raw kind="small">Booking.com · {stars}★　Trip.com · {t(hotel.area)} · {links.diamond}◆</T>}
   <View style={common.wrap}>
     <Button icon="external" mode="soft" onPress={()=>openUrl(links.booking)}>Booking.com</Button>
     <Button icon="external" mode="soft" onPress={()=>openUrl(links.trip)}>Trip.com</Button>
   </View>
   <T kind="small">Sites may widen the area or reset filters. Confirm dates, rooms and rates before booking. All guests count as adults for search. Add child ages on the site.</T>
   {hotel&&<Button mode="plain" onPress={()=>setWide(!wide)}>{wide?'Use suggested area':'Search citywide without stars'}</Button>}
   {links.example&&hotel&&<>
     <T raw kind="small" selectable>{hotel.example}</T>
     <Button mode="outline" onPress={()=>openUrl(links.example!)}>{zh?'单独查参考酒店':'Find example hotel'}</Button>
   </>}
 </View>;
}
