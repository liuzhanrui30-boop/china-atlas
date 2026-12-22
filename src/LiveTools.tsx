import {staysFor} from './overnights';
import {rangeCny,roomRate} from './estimate';
import {Stepper} from './CostSummary';
import {StaySearch} from './StaySearch';
import {TravelDates} from './TravelDates';
import {daysBetween} from './dates';
import {Film} from './Journals';
import {LocalMedia} from './LocalMedia';
import type {Booking} from './bookings';
import {protectedCityDay} from './rainPlans';
import {DayOutlook} from './DayOutlook';
import {Converted} from './MoneyDisplay';
import {estimateTrip} from './estimate';
import { mediaURL as publicMedia } from './endpoints';
type Upload={id:string;kind:string;title:string;author:string;tag:string};
import {useState} from 'react';
import {Image,Linking,TextInput,View} from 'react-native';
import {Button,Chip,common,IconButton,SegmentedControl,Panel,T,Sheet} from './ui';
import {cities,type City,type Place} from './catalog';
import {budgets,chinaDate,formatDate,nextDate,type Trip} from './planner';
import {useLanguage} from './language';
import {rainyPlan,directions,stayDates,pairing,visitCheck} from './services';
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
 const blocks=trip?staysFor(trip.days).filter(b=>b.city===city.id&&b.nights>0&&b.checkOut>chinaDate()):[];
 const first=blocks[0]?.checkIn??dates[0];
 const initialStart=first<chinaDate()?chinaDate():first;
 const [start,setStart]=useState(initialStart);
 const [nights,setNights]=useState(Math.max(1,Math.min(30,daysBetween(start,blocks[0]?.checkOut??dates[1]))));
 const lang=useLanguage(),party=trip?.preferences.people??(trip?1:2);
 const [guests,setGuests]=useState(party);
 const [rooms,setRooms]=useState(trip?.costs?.rooms);
 const minimum=Math.ceil(guests/2),roomCount=Math.min(guests,Math.max(minimum,rooms??minimum));
 const [tier,setTier]=useState<typeof budgets[number]>(trip?.preferences.budget??'Comfort');
 const hotel=city.hotels.find(h=>h.tier===tier);
 const end=nextDate(start,nights);
 return <Panel>
  <T raw kind="card">{c('Where to stay','住在哪里')}</T>
  <SegmentedControl options={budgets} value={tier} onChange={setTier}/>
  {hotel?<View style={{gap:6}}>
    <T kind="card">{hotel.area}</T>
    <T>{hotel.detail}</T>
  </View>:<T raw>{c('Search all areas of the city.','搜索全城。')}</T>}
  <View style={common.rule}/>
  {blocks.length>1&&<View style={common.wrap}>
    {blocks.map(b=><Chip key={b.first} label={formatDate(b.checkIn,false,lang)+' → '+formatDate(b.checkOut,false,lang)}
      selected={start===b.checkIn&&end===b.checkOut} onPress={()=>{
        const begin=b.checkIn<chinaDate()?chinaDate():b.checkIn;
        setStart(begin);setNights(daysBetween(begin,b.checkOut));}}/>)}
  </View>}
  {first<chinaDate()&&<T raw kind="small">{c('The original check-in has passed. Check the new dates before searching.','原入住日期已过，请核实新的入住和退房日期。')}</T>}
  {!blocks.length&&dates[0]===dates[1]&&<T raw kind="small">{c('Your trip has no overnight stay here. Choose dates only if you plan to stay longer.','行程不在这里过夜。若计划延长停留，请另选日期。')}</T>}
  <TravelDates type="stay" start={start} onChange={setStart} days={nights+1} onDays={v=>setNights(v-1)}/>
  <Stepper value={guests} onChange={value=>{setGuests(value);setRooms(prev=>prev?Math.min(value,prev):undefined)}}/>
  {guests>1&&<Stepper rooms value={roomCount} onChange={setRooms} min={minimum} max={guests}/>}
  <T raw>{rangeCny(roomRate(city.id,tier))}{c(' per room per night',' / 间夜')} · {nights}{c(nights===1?' night':' nights',' 晚')}</T>
  <Converted total={roomRate(city.id,tier)}/>
  <StaySearch key={tier} city={city.id} hotel={hotel} rooms={roomCount} {...{start,end,guests,openUrl}}/>
  <T raw kind="small">{c('Planning allowance only. Check price, room capacity, cancellation and passport check-in with the property.','费用仅为参考，请向酒店核实价格、房型容量、取消政策及护照登记。')}</T>
 </Panel>
}
export function Forecast({trip,index,catalog,apply,bookings}:{
  trip:Trip;index:number;catalog:Place[];apply:(next:Trip)=>void;bookings?:Booking[];
}){
  const day=trip.days[index]!,c=useCopy(),lang=useLanguage();
  const [previous,remember]=useState<{old:Trip;next:Trip}>();
  if(day.rail&&!day.stops.length)return null;
  const proposal=rainyPlan(trip,index,catalog,true,bookings);
  const locked=protectedCityDay(trip,index,bookings);
  const estimate=proposal?estimateTrip(proposal.trip,catalog):undefined;
  const backup=!day.rail&&day.stops.length?(wet:boolean)=>proposal&&estimate?<Panel>
    <T raw kind="label">{wet?c('Precipitation forecast · indoor option','有降水预报 · 室内备选'):c('Indoor alternative','室内备选')}</T>
    <T raw kind="small">{c('Replace these stops','替换这些景点')} · {formatDate(day.date,false,lang)}</T>
    {day.stops.map(id=><T key={id}>{catalog.find(p=>p.id===id)?.name??id}</T>)}
    <T raw kind="label">{c('Visit instead','改去')}</T>
    <T kind="heading">{proposal.alternative.name}</T>
    <T raw kind="small">{proposal.alternative.address}</T>
    <T raw kind="card">{rangeCny(estimate.total)}{estimate.preliminary?c(' · subtotal',' · 小计'):c(' · revised estimate',' · 调整后预算')}</T>
    <Converted total={estimate.total}/>
    <T raw kind="small">{c('Only this day changes. Confirm admission and opening hours first.','只更新当天安排，请先确认门票和开放时间。')}</T>
    <View style={common.wrap}>
      {!!proposal.alternative.url&&<Button mode="soft" icon="external" onPress={()=>open(proposal.alternative.url!)}>Visitor information</Button>}
      <Button icon="switch" onPress={()=>{remember({old:trip,next:proposal.trip});apply(proposal.trip)}}>{c('Use indoor plan','采用室内方案')}</Button>
    </View>
  </Panel>:<T raw kind="small">{locked?c('A reservation, personal plan or protected stop is on this day. Your plan stays as saved.','这一天有预订、个人安排或受保护景点，保留原行程。'):
    c('No new indoor swap fits this day. Keep your existing plan.','当天没有适合替换的室内景点，保持原计划。')}</T>:undefined;
  return <>
    <DayOutlook id={day.city} date={day.date} place={lang==='zh'?cities[day.city].chinese: cities[day.city].name}
      backup={previous?.next===trip?undefined:backup}/>
    {!!previous&&previous.next===trip&&<Button mode="soft" icon="reset" onPress={()=>{apply(previous.old);remember(undefined)}}>
      {c('Undo indoor plan','撤销室内调整')}
    </Button>}
  </>;
}
