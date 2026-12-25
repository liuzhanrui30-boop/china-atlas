import {useState} from 'react';
import {View} from 'react-native';
import type {CityId,Hotel} from './catalogTypes';
import {cities,hotelWebsite} from './catalog';
import {PartnerButton,partners} from './PartnerButton';
import {tripRange} from './dateText';
import {stayLinks} from './services';
import {useLanguage,useTranslate} from './language';
import {Button,common,T} from './ui';

export function StaySearch({city,hotel,start,end,guests,rooms,openUrl}:{
 city:CityId;hotel?:Hotel;start:string;end:string;guests:number;rooms:number;openUrl:(url:string)=>void
}){
 const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
 const [wide,setWide]=useState(false);
 const links=stayLinks(city,wide?undefined:hotel,start,end,guests,rooms);
 if(!links)return <T kind="small">Check dates and room counts before searching. Check-in must be today or later.</T>;
 const stars=links.classes.join('–');
 const name=cities[city].name;
 const link=partners.hotel(links.query,start,end,guests,rooms,city);
 const direct=link&&!wide&&hotel&&hotelWebsite(city,hotel.example);
 return <View style={{gap:8}}>
   {link?<T raw kind="small">{(!wide&&hotel?t(hotel.area)+' · ':'')+t(name)+' · '+tripRange(start,end,lang)+' · '+
     guests+(zh?' 人 · ':guests===1?' guest · ':' guests · ')+rooms+(zh?' 间房':rooms===1?' room':' rooms')}</T>:
     wide?<T kind="card">Citywide · All ratings</T>:hotel&&<T raw kind="small">Booking.com · {stars}★　Trip.com · {t(hotel.area)} · {links.diamond}◆</T>}
   {link&&(direct&&hotel?
     <Button mode="soft" icon="external" onPress={()=>openUrl(direct)}>{hotel.example+(zh?' 官网':' website')}</Button>:
     <T raw kind="small">{zh?'也可以直接向酒店预订。':'You can also book directly with the hotel.'}</T>)}
   <View style={common.wrap}>
     {link?.provider!=='booking'&&<Button icon="external" mode="soft" onPress={()=>openUrl(links.booking)}>Booking.com</Button>}
     {link?.provider!=='trip'&&<Button icon="external" mode="soft" onPress={()=>openUrl(links.trip)}>Trip.com</Button>}
   </View>
   {link&&<PartnerButton {...{link,openUrl}}/>}
   <T kind="small">Sites may widen the area or reset filters. Confirm dates, rooms and rates before booking. All guests count as adults for search. Add child ages on the site.</T>
   {hotel&&<Button mode="plain" onPress={()=>setWide(!wide)}>{wide?'Use suggested area':'Search citywide without stars'}</Button>}
   {links.example&&hotel&&<>
     <T raw kind="small" selectable>{hotel.example}</T>
     <Button mode="outline" onPress={()=>openUrl(links.example!)}>{zh?'单独查参考酒店':'Find example hotel'}</Button>
   </>}
 </View>;
}
