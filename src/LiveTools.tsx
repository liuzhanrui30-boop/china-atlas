import {Film} from './Journals';
import {LocalMedia} from './LocalMedia';
const publicMedia=process.env.EXPO_PUBLIC_MEDIA_URL?.replace(/\/$/,'');
type Upload={id:string;kind:string;title:string;author:string;tag:string};
import {useState} from 'react';
import {Image,Linking,TextInput,View} from 'react-native';
import {Button,Chip,common,Panel,T,Sheet} from './ui';
import {cities,type City,type Place} from './catalog';
import {budgets,chinaDate,nextDate,type Trip} from './planner';
import {useLanguage} from './language';
import {forecastUrl,rainyPlan,directions,stayDates,stayUrl,pairing,visitCheck} from './services';
const open=(url:string)=>void Linking.openURL(url).catch(()=>{});
function useCopy(){
 const zh=useLanguage()==='zh';
 return (en:string,cn:string)=>zh?cn:en;
}
async function get(url:string){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
 try{const res=await fetch(url,{signal:ctl.signal});if(!res.ok)throw Error();return await res.json()}finally{clearTimeout(timer)}
}
type Media={title:string; imageinfo?:{thumburl?:string;descriptionurl:string}[]};
export function Gallery({query,tag,photo}:{query:string;tag?:string;photo?:string}){
 const c=useCopy();
 const [uploads,show]=useState<Upload[]>([]),[playing,play]=useState('');
 const [items,set]=useState<Media[]>(),[busy,wait]=useState(false),[kind,choose]=useState('');
 async function load(type:string){
   choose(type);wait(true);set(undefined);play('');
   if(publicMedia&&tag)void get(publicMedia+'/public/media?tag='+encodeURIComponent(tag)).then(data=>{
     if(Array.isArray(data))show(data.filter(v=>v?.tag===tag&&/^[a-f0-9-]{36}$/.test(v.id)).slice(0,12))
   }).catch(()=>show([]));
   try{
    const data=await get('https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch='+encodeURIComponent(query+' filetype:'+type)+'&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url&iiurlwidth=500&format=json&origin=*');
    set((Object.values(data.query?.pages??{}) as Media[]).filter(item=>item.imageinfo?.[0]?.descriptionurl.startsWith('https://commons.wikimedia.org/')));
   }catch{set([])}finally{wait(false)}
 }
 return <><Button mode="plain" icon="photo" onPress={()=>void load('bitmap')}>{c('Photos & videos','实景照片和视频')}</Button>
 {!!kind&&<Sheet title={query} onClose={()=>choose('')}>
 {photo&&<LocalMedia id={photo}/>}
 {uploads.length>0&&<T raw kind="card">{c('From China Atlas','旅行实拍')}</T>}
 {uploads.map(v=><View key={v.id}>
 {v.kind==='photo'?<Image source={{uri:publicMedia+'/public/media/'+v.id}} resizeMode="contain" style={{width:'100%',height:180}}/>:
 playing===v.id?<Film media={publicMedia+'/public/media/'+v.id}/>:<Button onPress={()=>play(v.id)}>{c('Play video','播放视频')}</Button>}
 <T raw kind="small">{v.title} · {v.author}</T></View>)}
 <View style={common.wrap}>{['bitmap','video'].map((key,i)=><Chip key={key} disabled={busy} label={i?c('Videos','视频'):c('Photos','照片')} selected={key===kind} onPress={()=>void load(key)}/>)}</View>
 <T raw kind="small">{c('Wikimedia Commons search. Check each caption for location, author and license. Tap to view the original.','来自维基共享资源搜索，请核对地点、作者和许可。点击查看原作。')}</T>
 {busy&&<T>…</T>}
 {items?.map(item=><View key={item.title}>{item.imageinfo![0]!.thumburl?.match(/^https:\/\/(upload|thumb)\.wikimedia\.org\//)&&<Image source={{uri:item.imageinfo![0]!.thumburl}} style={{width:'100%',height:175,borderRadius:12}}/>}
 <Button mode="plain" icon="external" onPress={()=>open(item.imageinfo![0]!.descriptionurl)}>{item.title.slice(5)}</Button></View>)}
 {!busy&&!items?.length&&<T raw>{c('No results available. Try the external search.','暂时没有结果，可使用外部搜索。')}</T>}
 <Button mode="outline" icon="external" onPress={()=>open((kind==='video'?'https://www.youtube.com/results?search_query=':'https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=')+encodeURIComponent(query+' travel'))}>{kind==='video'?'YouTube':'Wikimedia Commons'}</Button>
 </Sheet>}</>
}
export function Visit({place,catalog,trip,onPlace}:{place:Place;catalog:Place[];trip?:Trip;onPlace:(p:Place)=>void}){
 const c=useCopy(),[expanded,toggle]=useState(false);
 const [date,set]=useState(trip?.days.find(d=>d.stops.includes(place.id))?.date??chinaDate());
 const check=visitCheck(place,date);
 const nearby=pairing(place,catalog);
 return <Panel>
 <Button mode="plain" icon="calendar" onPress={()=>toggle(!expanded)}>{expanded?c('Hide visit plan','收起游览计划'):c('Check a date & plan nearby stops','核对日期与顺路景点')}</Button>
 {expanded&&<>
 <TextInput accessibilityLabel="Visit date" style={common.input} value={date} onChangeText={set} maxLength={10}/>
 <T raw>{check==='invalid'?c('Use a future date or today, YYYY-MM-DD.','请填写今天或之后的日期 YYYY-MM-DD。'):check==='closed'?c('Possible closure or off-season. Pick another date.','可能闭馆或不在开放季，建议换一天。'):c('No conflict in the saved guide. Opening and ticket availability still need confirmation.','本地攻略未发现冲突，实际开放及余票仍需核实。')}</T>
 <T raw kind="small">{c('Check the date and entry gate on the venue’s own booking page. If it asks for ID, choose passport where supported. Save the confirmation offline and bring the same document.','在场馆预约页确认日期和入口。需要证件时查看护照选项，保存预约凭证并携带同一证件。')}</T>
 <Button mode="soft" icon="external" onPress={()=>open(place.url)}>{c('Check visitor site','查看游客信息网站')}</Button>
 <T raw kind="small">{c('Show at the ticket desk','出示给售票处')}</T>
 {check!=='invalid'&&<T raw selectable>请问{date}开放吗？外国游客可以用护照预约吗？还有余票吗？</T>}
 {nearby.length?<T raw>{c('Same area · allow 25 min between stops as a rough estimate','同区域搭配 · 两站间暂按 25 分钟估算')}</T>:<T raw>{c('Keep the rest of the day flexible. No short pairing found in this area.','暂无同区短线搭配，建议预留机动时间。')}</T>}
 {nearby.map(p=><Button key={p.id} mode="outline" onPress={()=>onPlace(p)}>{p.name+' · '+(p.minutes+place.minutes+25)+' min'}</Button>)}
 </>}
 </Panel>
}
export function HotelFinder({city,trip}:{city:City;trip?:Trip}){
 const c=useCopy(),dates=stayDates(city.id,trip);
 const [start,a]=useState(dates[0]),[end,b]=useState(dates[1]),[guests,g]=useState(2),[tier,t]=useState<typeof budgets[number]>(trip?.preferences.budget??'Comfort');
 const hotel=city.hotels.find(h=>h.tier===tier);
 const url=stayUrl((hotel?hotel.example+', ':'')+city.name,start,end,guests);
 return <Panel>
 <T raw kind="card">{c('Find a stay','查找住宿')}</T>
 <View style={common.wrap}>{budgets.map(v=><Chip key={v} label={v} selected={tier===v} onPress={()=>t(v)}/>)}</View>
 <T raw>{hotel?hotel.example+' · '+hotel.area:c('No local match in this tier. Search the whole city.','暂无此档位样例，改为搜索全城。')}</T>
 <View style={common.wrap}>{[start,end].map((value,i)=><View key={i} style={{flex:1,minWidth:115}}>
 <T raw kind="small">{i?c('Check-out','离店'):c('Check-in','入住')}</T>
 <TextInput accessibilityLabel={i?'Check-out':'Check-in'} value={value} style={common.input} maxLength={10} onChangeText={i?b:a}/></View>)}</View>
 <View style={common.row}><Button mode="soft" disabled={guests===1} onPress={()=>g(guests-1)}>−</Button><T raw>{guests}{c(' adults · 1 room',' 成人 · 1 间')}</T><Button mode="soft" disabled={guests===8} onPress={()=>g(guests+1)}>+</Button></View>
 <T raw kind="small">{url?c('Verify room capacity, live prices and availability on Booking.com.','实时房价、入住人数限制和余房以 Booking.com 为准。'):c('Check your dates (YYYY-MM-DD).','请核对日期（YYYY-MM-DD）。')}</T>
 <Button disabled={!url} icon="external" onPress={()=>url&&open(url)}>{c('Check availability','查询余房')}</Button>
 </Panel>
}
export function Forecast({trip,index,catalog,apply}:{trip:Trip;index:number;catalog:Place[];apply:(next:Trip)=>void}){
 const day=trip.days[index]!,c=useCopy();
 const [rain,set]=useState<number>(),[status,msg]=useState(''),[busy,wait]=useState(false);
 const proposal=rain===undefined?undefined:rainyPlan(trip,index,catalog,rain);
 async function check(){
   wait(true);set(undefined);msg('');
   try{
    const {daily}=await get(forecastUrl(day.city));
    const pos=daily.time.indexOf(day.date),prob=daily.precipitation_probability_max[pos];
    if(pos<0||!Number.isFinite(prob))throw Error();
    set(prob);msg(c('City forecast · rain chance ','市区预报 · 降水概率 ')+prob+'% · '+daily.temperature_2m_max[pos]+'°C');
   }catch{msg(c('Forecast unavailable. Your plan is unchanged.','预报不可用，原行程保留。'))}finally{wait(false)}
 }
 if(day.date<chinaDate()||day.date>nextDate(chinaDate(),13))return null;
 return <View style={common.stack}>
 <Button mode="plain" disabled={busy} onPress={()=>void check()}>{busy?'…':c('Check rain · Open-Meteo','查看降雨 · Open-Meteo')}</Button>
 {!!status&&<T raw>{status}</T>}
 {proposal?<Panel><T raw>{c('Replace today’s stops with an indoor option? Verify tickets and access first. Notes stay in place.','以室内选项替换当天景点？请先确认门票和交通，保留备注。')}</T>
 <T kind="card">{proposal.alternative.name}</T>
 <Button onPress={()=>apply(proposal.trip)}>{c('Save as a new trip','另存为新行程')}</Button></Panel>:rain!==undefined&&rain>=60?<T raw>{c('No eligible indoor swap. Required stops and checked reservations are protected.','暂无合适替换，必去和已确认预约保留。')}</T>:null}
 </View>
}
