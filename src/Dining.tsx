import {amountText,amountRange} from './numberText';
import {useState} from 'react';
import {View} from 'react-native';
import {cities,type CityId,type Dish} from './catalog';
import {abroadMaps,diningGuide,diningSearch,nearbySearch} from './diningGuide';
import {useLanguage} from './language';
import {Button,Chip,common,Panel,Sheet,T} from './ui';
import {amap} from './visit';
import {directions} from './services';

export function Dining({city,daily,openUrl,onCopy}:{city:CityId;daily?:Dish;openUrl:(s:string)=>void;onCopy:(s:string)=>void}){
 const zh=useLanguage()==='zh',abroad=abroadMaps(city),place=diningGuide[city];
 const [expanded,expand]=useState(!daily),[card,show]=useState<'driver'|'server'>();
 const [selected,select]=useState<string>();
 const dishes=[{name:place.dish,chinese:place.chinese},...(cities[city].dishes??[]).filter(d=>d.chinese!==place.chinese)];
 const query=selected??daily?.chinese??place.chinese;
 const name=zh?place.zh:place.name,search=diningSearch(city,query),nearby=nearbySearch(city,query);
 const content=<>
   <T raw kind="card">{name} · {zh?place.district:place.area}</T>
   <T raw>{zh?place.chinese:place.dish} · {amountText(place.currency,amountRange([place.low,place.high],zh))}{zh?' / 人':' per person'}</T>
   <T raw selectable kind="small">{place.address}</T>
   <View style={common.wrap}>
     <Button icon="navigate" mode="soft" onPress={()=>openUrl(abroad?directions(place.address,'walking'):amap(place.address))}>Navigate</Button>
     <Button mode="plain" onPress={()=>show('driver')}>Show to driver</Button>
   </View>
   <T kind="small">Meal allowance only. Check opening hours and prices locally.</T>
   <View style={common.rule}/>
   <T kind="label">Find a dish in this city</T>
   <View style={common.wrap}>{dishes.map(d=><Chip key={d.chinese} selected={query===d.chinese}
     label={zh?d.chinese:d.name} onPress={()=>select(d.chinese)}/>)}</View>
   <View style={common.wrap}>
     <Button mode="soft" icon="external" onPress={()=>openUrl(search.url)}>{zh?search.zh:search.label}</Button>
     <Button mode="soft" icon="pin" onPress={()=>openUrl(nearby)}>{abroad?'Maps nearby':'Amap nearby'}</Button>
     <Button mode="plain" icon="copy" onPress={()=>onCopy(query)}>Copy dish in Chinese</Button>
     <Button mode="plain" onPress={()=>show('server')}>Show to server</Button>
   </View>
   {search.label==='Dianping'&&<T kind="small">Dianping may require sign-in. Try the Chinese name in your map app.</T>}
   {card&&<Sheet title={card==='driver'?'Show to driver':'Show to server'} onClose={()=>show(undefined)}>
     <T raw selectable style={{fontSize:28,lineHeight:44,fontWeight:'600'}}>{card==='driver'?'请带我去'+place.address+'附近，谢谢！':'请问有'+query+'吗？'}</T>
     <Button mode="soft" icon="copy" onPress={()=>onCopy(card==='driver'?place.address:query)}>Copy Chinese</Button>
   </Sheet>}
 </>;
 return daily?<View style={{gap:8}}>
   <Button mode="plain" icon="food" onPress={()=>expand(!expanded)}>{expanded?'Hide dining guide':'Where to eat'}</Button>
   {expanded&&content}
 </View>:<Panel>{content}</Panel>;
}
