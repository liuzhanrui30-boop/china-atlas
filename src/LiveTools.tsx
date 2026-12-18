import {TravelDates} from './TravelDates';
import {daysBetween} from './dates';
import {Film} from './Journals';
import {LocalMedia} from './LocalMedia';
import { weatherURL, mediaURL as publicMedia } from './endpoints';
type Upload={id:string;kind:string;title:string;author:string;tag:string};
import {useState} from 'react';
import {Image,Linking,TextInput,View} from 'react-native';
import {Button,Chip,common,IconButton,SegmentedControl,Panel,T,Sheet} from './ui';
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
 const [date,set]=useState(trip?.days.find(d=>d.stops.includes(place.id)&&d.date>=chinaDate())?.date??chinaDate());
 const check=visitCheck(place,date);
 const nearby=pairing(place,catalog);
 return <Panel>
 <Button mode="plain" icon="calendar" onPress={()=>toggle(!expanded)}>{expanded?c('Hide visit plan','收起游览计划'):c('Check a date & plan nearby stops','核对日期与顺路景点')}</Button>
 {expanded&&<>
 <TravelDates type="visit" start={date<chinaDate()?chinaDate():date} onChange={set}/>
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
export function HotelFinder({city,trip,openUrl}:{city:City;trip?:Trip;openUrl:(url:string)=>void}){
 const c=useCopy(),dates=stayDates(city.id,trip);
 const [start,setStart]=useState(dates[0]<chinaDate()?chinaDate():dates[0]);
 const [nights,setNights]=useState(Math.max(1,Math.min(30,daysBetween(start,dates[1]))));
 const party=trip?.preferences.people;
 const [guests,setGuests]=useState(party&&party<=8?party:2);
 const [tier,setTier]=useState<typeof budgets[number]>(trip?.preferences.budget??'Comfort');
 const hotel=city.hotels.find(h=>h.tier===tier);
 const end=nextDate(start,nights);
 const url=stayUrl((hotel?hotel.example+', ':'')+city.name,start,end,guests);
 return <Panel>
  <T raw kind="card">{c('Where to stay','住在哪里')}</T>
  <SegmentedControl options={budgets} value={tier} onChange={setTier}/>
  {hotel?<View style={{gap:6}}>
    <T kind="card">{hotel.area}</T>
    <T>{hotel.detail}</T>
    <T raw kind="small">{c('Example property · ','参考酒店 · ')}{hotel.example}</T>
  </View>:<T raw>{c('Search all areas of the city.','搜索全城。')}</T>}
  <View style={common.rule}/>
  <TravelDates type="stay" start={start} onChange={setStart} days={nights+1} onDays={v=>setNights(v-1)}/>
  <View style={[common.row,{justifyContent:'space-between'}]}>
    <T raw style={{flex:1}}>{guests}{c(guests===1?' adult':' adults',' 人')} · {nights}{c(nights===1?' night':' nights',' 晚')}</T>
    <IconButton round label="One fewer traveler" name="minus" disabled={guests<=1} onPress={()=>setGuests(guests-1)}/>
    <IconButton round label="One more traveler" name="plus" disabled={guests>=8} onPress={()=>setGuests(guests+1)}/>
  </View>
  {party&&party>8?<T raw kind="small">{c('Your group is larger than this search allows. Adjust rooms and guests on the booking site.','同行人数较多，请在预订平台调整房间和人数。')}</T>:null}
  <Button style={{alignSelf:'stretch'}} disabled={!url} icon="external" onPress={()=>url&&openUrl(url)}>{c('Check on Booking.com','前往 Booking.com 查询')}</Button>
  <T raw kind="small">{c('Opens a one-room search. Confirm availability, room capacity, price and passport check-in with the property.','跳转查询 1 间房。请向酒店核实空房、入住人数、价格及护照登记。')}</T>
 </Panel>
}
type DayWeather={date:string;from:number;to:number;mm:number;low:number;high:number};
export function Forecast({trip,index,catalog,apply}:{trip:Trip;index:number;catalog:Place[];apply:(next:Trip)=>void}){
 const day=trip.days[index]!,c=useCopy();
 const [report,set]=useState<{day:DayWeather;time:string;stale:boolean}>(),[failed,fail]=useState(false),[busy,wait]=useState(false);
 const [manual,toggle]=useState(false);
 const sample=report?.day.date===day.date?report.day:undefined;
 const wet=!!sample&&!report?.stale&&sample.mm>=1;
 const proposal=rainyPlan(trip,index,catalog,manual||wet);
 async function check(){
   wait(true);set(undefined);fail(false);toggle(false);
   try{
     const {days,checked,stale}=await get(forecastUrl(day.city,weatherURL));
     const match=days.find((d:DayWeather)=>d.date===day.date);
     if(!match||![match.mm,match.high,match.low,match.from,match.to,checked].every(Number.isFinite))throw Error();
     const time=new Date(checked+8*3600000).toISOString().slice(5,16).replace('T',' ');
     set({day:match,time,stale:!!stale||Date.now()-checked>6*3600000});
   }catch{fail(true)}finally{wait(false)}
 }
 if(day.date<chinaDate())return null;
 const supported=day.date<=nextDate(chinaDate(),9);
 return <View style={common.stack}>
  <View style={common.wrap}>
   {supported&&<Button mode="soft" icon="weather" disabled={busy} onPress={()=>void check()}>{busy?c('Checking…','查询中…'):c('Check weather','查看天气')}</Button>}
   {!wet&&<Button mode="plain" icon="landmark" onPress={()=>toggle(!manual)}>{manual?c('Hide alternative','收起备选'):c('Indoor alternative','室内备选')}</Button>}
  </View>
  {failed&&<T raw kind="small">{c('No daytime forecast for this date. Your trip is unchanged.','暂无当日白天预报，原行程不变。')}</T>}
  {sample&&report&&<View style={{gap:5}}>
    <T raw kind="card">{sample.from}:00–{sample.to}:00 · {sample.low===sample.high?sample.high:sample.low+'–'+sample.high}°C · {sample.mm} mm</T>
    <T raw kind="small">{(report.stale?c('Earlier forecast · ','较早预报 · '):'')+c('City center · sampled temperatures and precipitation · checked ','市中心 · 采样气温和时段降水量 · 查询于 ')+report.time+' UTC+8'}</T>
    <View style={common.wrap}>
      <Button icon="external" mode="plain" onPress={()=>open('https://api.met.no/weatherapi/locationforecast/2.0/documentation')}>{c('Adapted from MET Norway','挪威气象研究所数据汇总')}</Button>
      <Button mode="plain" onPress={()=>open('https://creativecommons.org/licenses/by/4.0/')}>CC BY 4.0</Button>
    </View>
  </View>}
  {proposal?<Panel>
    <T raw kind="label">{wet?c('Precipitation forecast · indoor option','有降水预报 · 室内备选'):c('Indoor alternative','室内备选')}</T>
    <T kind="heading">{proposal.alternative.name}</T>
    <T raw>{c('Replace the sightseeing stops on ','将 ')+day.date+c(' in a new trip. Verify tickets and opening times first.',' 的游览点替换后另存行程。请先核实门票和开放时间。')}</T>
    <Button onPress={()=>apply(proposal.trip)}>{c('Save as a new trip','另存为新行程')}</Button>
   </Panel>:(manual||wet)?<T raw>{c('No suitable swap. Transfers, must-sees, visits and checked reservations are protected.','没有适合的替换，转场、必去、已参观和已确认的预订均保留。')}</T>:null}
 </View>
}
