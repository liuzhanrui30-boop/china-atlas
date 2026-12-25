import {sightTitle} from './sightTitle';
import {tripRange} from './dateText';
import {openLink} from './externalLink';
import {MediaSafety} from './MediaSafety';
import {useMediaBlocks} from './mediaBlocks';
import {hotelStays,hotelFor} from './overnights';
import {rangeCny,roomRate} from './estimate';
import {Stepper} from './CostSummary';
import {StaySearch} from './StaySearch';
import {TravelDates} from './TravelDates';
import {daysBetween} from './dates';
import {Film,GalleryPhoto} from './Journals';
import {LocalMedia} from './LocalMedia';
import {suitableMedia} from './regionMedia';
import type {Booking} from './bookings';
import {protectedCityDay} from './rainPlans';
import {DayOutlook} from './DayOutlook';
import {Converted} from './MoneyDisplay';
import {estimateTrip} from './estimate';
import { mediaURL as publicMedia } from './endpoints';
type Upload={id:string;kind:string;title:string;author:string;tag:string};
import {useState} from 'react';
import {TextInput,View} from 'react-native';
import {Button,Chip,common,IconButton,SegmentedControl,Panel,T,Sheet} from './ui';
import {cities,type City,type Place} from './catalog';
import {budgets,chinaDate,formatDate,nextDate,type Trip} from './planner';
import {useLanguage} from './language';
import {rainyPlan,directions,stayDates} from './services';
const open=(url:string)=>void openLink(url).catch(()=>{});
function useCopy(){
 const zh=useLanguage()==='zh';
 return (en:string,cn:string)=>zh?cn:en;
}
async function get(url:string){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),12000);
 try{const res=await fetch(url,{referrerPolicy:'no-referrer',signal:ctl.signal});if(!res.ok)throw Error();return await res.json()}finally{clearTimeout(timer)}
}
type Media={title:string; imageinfo?:{thumburl?:string;descriptionurl:string}[]};
export function Gallery({query,tag,photo}:{query:string;tag?:string;photo?:string}){
 const c=useCopy();
 const {hidden}=useMediaBlocks();
 const [received,show]=useState<Upload[]>([]),[playing,play]=useState('');
 const uploads=received.filter(item=>!hidden(item.author));
 const [items,set]=useState<Media[]>(),[busy,wait]=useState(false),[kind,choose]=useState('');
 async function load(type:string){
   choose(type);wait(true);set(undefined);play('');
   if(publicMedia&&tag)void get(publicMedia+'/public/media?tag='+encodeURIComponent(tag)).then(data=>{
     if(Array.isArray(data))show(data.filter(v=>v?.tag===tag&&typeof v.author==='string'&&v.author.trim()&&typeof v.title==='string'&&['photo','video'].includes(v.kind)&&/^[a-f0-9-]{36}$/.test(v.id)).slice(0,12))
   }).catch(()=>show([]));
   try{
    const data=await get('https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch='+encodeURIComponent(query+' filetype:'+type)+'&gsrnamespace=6&gsrlimit=6&prop=imageinfo&iiprop=url&iiurlwidth=500&format=json&origin=*');
    set((Object.values(data.query?.pages??{}) as Media[]).filter(item=>
      item.imageinfo?.[0]?.descriptionurl.startsWith('https://commons.wikimedia.org/')&&suitableMedia(tag,item.title)));
   }catch{set([])}finally{wait(false)}
 }
 return <><Button mode="plain" icon="photo" onPress={()=>void load('bitmap')}>{c('Photos & videos','实景照片和视频')}</Button>
 {!!kind&&<Sheet title={query} onClose={()=>choose('')}>
 {photo&&<LocalMedia id={photo}/>}
 {uploads.length>0&&<T raw kind="card">{c('From China Atlas','旅行实拍')}</T>}
 {uploads.map(v=><View key={v.id}>
 {v.kind==='photo'?<GalleryPhoto source={publicMedia+'/public/media/'+v.id} fit="contain" height={180}/>:
 playing===v.id?<Film media={publicMedia+'/public/media/'+v.id}/>:<Button onPress={()=>play(v.id)}>{c('Play video','播放视频')}</Button>}
 <T raw kind="small">{v.title} · {v.author}</T><MediaSafety item={v}/></View>)}
 <View style={common.wrap}>{['bitmap','video'].map((key,i)=><Chip key={key} disabled={busy} label={i?c('Videos','视频'):c('Photos','照片')} selected={key===kind} onPress={()=>void load(key)}/>)}</View>
 <T raw kind="small">{c('Wikimedia Commons search. Check each caption for location, author and licence. Tap to view the original.','来自维基共享资源搜索，请核对地点、作者和许可。点击查看原作。')}</T>
 {busy&&<T>…</T>}
 {items?.map(item=><View key={item.title}>{item.imageinfo![0]!.thumburl?.match(/^https:\/\/(upload|thumb)\.wikimedia\.org\//)&&<GalleryPhoto source={item.imageinfo![0]!.thumburl} height={175} rounded/>}
 <Button mode="plain" icon="external" onPress={()=>open(item.imageinfo![0]!.descriptionurl)}>{item.title.slice(5)}</Button></View>)}
 {!busy&&!items?.length&&<T raw>{c('No results available. Try the external search.','暂时没有结果，可使用外部搜索。')}</T>}
 <Button mode="outline" icon="external" onPress={()=>open((kind==='video'?'https://www.youtube.com/results?search_query=':'https://commons.wikimedia.org/wiki/Special:MediaSearch?type=image&search=')+encodeURIComponent(query+' travel'))}>{kind==='video'?'YouTube':'Wikimedia Commons'}</Button>
 </Sheet>}</>
}

export function HotelFinder({city,trip,openUrl}:{city:City;trip?:Trip;openUrl:(url:string)=>void}){
 const c=useCopy(),dates=stayDates(city.id,trip);
 const blocks=trip?hotelStays(trip).filter(b=>b.city===city.id&&b.nights>0&&b.checkOut>chinaDate()):[];
 const first=blocks[0]?.checkIn??dates[0];
 const initialStart=first<chinaDate()?chinaDate():first;
 const [start,setStart]=useState(initialStart);
 const [nights,setNights]=useState(Math.max(1,Math.min(30,daysBetween(start,blocks[0]?.checkOut??dates[1]))));
 const lang=useLanguage(),party=trip?.preferences.people??(trip?1:2);
 const [guests,setGuests]=useState(party);
 const [rooms,setRooms]=useState(trip?.costs?.rooms);
 const minimum=Math.ceil(guests/2),roomCount=Math.min(guests,Math.max(minimum,rooms??minimum));
 const [tier,setTier]=useState<typeof budgets[number]>(()=>trip&&blocks[0]?hotelFor(trip,blocks[0]).tier??trip.preferences.budget:trip?.preferences.budget??'Comfort');
 const block=blocks.find(b=>b.checkIn<=start&&b.checkOut>start);
 const hotel=city.hotels.find(h=>h.tier===tier&&h.area===block?.area)??city.hotels.find(h=>h.tier===tier);
 const end=nextDate(start,nights);
 return <Panel>
  <T raw kind="card">{c('Where to stay','住在哪里')}</T>
  <SegmentedControl options={budgets} value={tier} onChange={setTier}/>
  {hotel?<View style={{gap:8}}>
    <T kind="card">{hotel.area}</T>
    <T>{hotel.detail}</T>
  </View>:<T raw>{c('Search all areas of the city.','搜索全城。')}</T>}
  <View style={common.rule}/>
  {blocks.length>1&&<View style={common.wrap}>
    {blocks.map(b=><Chip key={b.first} label={tripRange(b.checkIn,b.checkOut,lang)}
      selected={start===b.checkIn&&end===b.checkOut} onPress={()=>{
        const begin=b.checkIn<chinaDate()?chinaDate():b.checkIn;
        setStart(begin);setNights(daysBetween(begin,b.checkOut));if(trip)setTier(hotelFor(trip,b).tier??trip.preferences.budget);}}/>)}
  </View>}
  {first<chinaDate()&&<T raw kind="small">{c('The original check-in has passed. Check the new dates before searching.','原入住日期已过，请核实新的入住和退房日期。')}</T>}
  {!blocks.length&&dates[0]===dates[1]&&<T raw kind="small">{c('Your trip has no overnight stay here. Choose dates only if you plan to stay longer.','行程不在这里过夜。若计划延长停留，请另选日期。')}</T>}
  <TravelDates type="stay" start={start} onChange={setStart} days={nights+1} onDays={v=>setNights(v-1)}/>
  <Stepper value={guests} onChange={value=>{setGuests(value);setRooms(prev=>prev?Math.min(value,prev):undefined)}}/>
  {guests>1&&<Stepper rooms value={roomCount} onChange={setRooms} min={minimum} max={guests}/>}
  <T raw>{rangeCny(roomRate(city.id,tier),lang==='zh')}{c(' per room per night',' / 间夜')} · {nights}{c(nights===1?' night':' nights',' 晚')}</T>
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
    {day.stops.map(id=><T key={id}>{sightTitle(catalog.find(p=>p.id===id)?.name??id)}</T>)}
    <T raw kind="label">{c('Visit instead','改去')}</T>
    <T kind="heading">{sightTitle(proposal.alternative.name)}</T>
    <T raw kind="small">{proposal.alternative.address}</T>
    <T raw kind="card">{rangeCny(estimate.total,lang==='zh')}{estimate.preliminary?c(' · subtotal',' · 小计'):c(' · revised estimate',' · 调整后预算')}</T>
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
