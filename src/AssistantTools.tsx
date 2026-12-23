import {useMemo,useState} from 'react';
import {Pressable,useWindowDimensions,View} from 'react-native';
import {useLanguage,useTranslate} from './language';
import {Button,common,GroupedList,ListRow,palette,Sheet,T} from './ui';
import {ToolGlyph} from './TravelArt';
import type {QuickKind,QuickRequest} from './quickRequest';
import {hubTitle,type HubTrip} from './tripHub';
import {useChinaClock} from './DayCompass';
import {chinaClock,relativeTime} from './today';
import {roadDay} from './roadToday';
import {formatDate,nextDate} from './planner';
import type {Place} from './catalog';
import {bookingLabel,type BookingContext} from './bookings';
import type {SpendingContext} from './spending';
import {TransportFinder} from './TransportFinder';
import {BookingWallet} from './BookingWallet';
import {SpendingSheet} from './SpendingSheet';
import {Navigate} from './Navigate';
import {WeatherFinder} from './WeatherFinder';
import {DayOutlook} from './DayOutlook';

export type OnDevice={
  row?:HubTrip;
  bookings?:BookingContext;
  spending?:SpendingContext;
  launch:(kind:'help'|'translate'|'currency'|'prepare'|'now'|'hotel'|'choose'|'route')=>void;
  switchable?:boolean;
};
type Props={
  device:OnDevice;catalog:Place[];request:QuickRequest;
  onClose:()=>void;onPick:(kind:QuickKind)=>void;
};
export function AssistantTools({device,catalog,request,onClose,onPick}:Props){
  const t=useTranslate(),lang=useLanguage(),zh=lang==='zh';
  const say=(en:string,cn:string)=>zh?cn:en;
  const {kind}=request;
  const {row,bookings,spending,launch}=device;
  const {width,fontScale}=useWindowDimensions();
  const [finder,search]=useState(false);
  const [nav,setNav]=useState<{address:string;from?:string;privateAddress:boolean}>();
  const now=useChinaClock(),clock=chinaClock(now);
  const name=row?hubTitle(row,zh,t):undefined;
  const day=useMemo(()=>{
    if(!row||!bookings)return;
    const forecast=kind==='weather'||kind==='tomorrow';
    const date=forecast?(kind==='tomorrow'?nextDate(chinaClock(now).date,1):chinaClock(now).date):undefined;
    return roadDay(row,bookings,catalog,now,lang,t,date);
  },[kind,row,bookings,catalog,now,lang,t]);
  const weather=kind==='weather'||kind==='tomorrow';
  if(weather&&(request.search||finder||!row||!bookings))return <WeatherFinder onClose={()=>finder?search(false):onClose()}
    seed={request.search} tomorrow={kind==='tomorrow'}/>;
  if(nav)return <Navigate {...nav} onClose={()=>setNav(undefined)}/>;
  if(kind==='stations')return <TransportFinder seed={request.search} onClose={onClose}/>;
  if(kind==='bookings'&&bookings)return <BookingWallet context={bookings} ticket={request.ticket} onClose={onClose}/>;
  if(kind==='spending'&&spending)return <SpendingSheet context={spending} onClose={onClose}/>;
  const closeAnd=(action:Parameters<OnDevice['launch']>[0])=>()=>{onClose();launch(action)};
  const missing=!row||!bookings;
  const tools=kind==='tools';
  if(tools||missing){
    return <Sheet title={tools?say('Travel tools','旅行工具'):say('No saved trip yet','暂无已保存行程')}
      detail={tools?say('Private to this device','本机查询')+(name?' · '+name:''):undefined} compact onClose={onClose}>
      {!tools&&<>
        <T raw>{say('Save a route to see your next stop, hotel, reservations and spending here. You can still look up a station or translate a phrase.','先保存一条路线，就能在这里查看下一站、酒店、预订和开销。查找车站、翻译短语无需保存行程。')}</T>
        <Button icon="route" onPress={closeAnd('route')}>{say('Help me choose a route','帮我选路线')}</Button>
      </>}
      {tools&&row&&<View style={{flexDirection:'row',flexWrap:'wrap',gap:8}}>
        {([
          ['now',say('What’s next?','下一站'),'navigate','blue'],['bookings',say('Reservations','预订时间表'),'ticket','indigo'],
          ['spending',say('Spending','支出'),'wallet','green'],['hotel',say('My hotel','我的酒店'),'bed','rose'],
          ['weather',say('Weather','天气'),'weather','sky'],['prepare',say('Prepare','行前准备'),'checklist','amber'],
        ] as const).map(([k,label,icon,tone])=><Pressable key={k} accessibilityRole="button" accessibilityLabel={label}
          onPress={()=>onPick(k)} style={({pressed})=>({backgroundColor:pressed?palette.tint:palette.paper,
            borderRadius:16,flexGrow:1,flexBasis:fontScale>1.28?'46%':'30%',gap:8,minHeight:83,
            justifyContent:'center',alignItems:'center',paddingHorizontal:2,paddingVertical:12})}>
          <ToolGlyph icon={icon} tone={tone} size={34}/>
          <T raw kind="label" style={{color:palette.ink,fontSize:width<350?12:13,lineHeight:17,textAlign:'center'}}>{label}</T>
        </Pressable>)}
      </View>}
      <GroupedList>
        <ListRow title={say('Stations & airports','车站与机场')} leading={<ToolGlyph icon="train"/>} onPress={()=>onPick('stations')}/>
        {!row&&<ListRow title={say('Weather','天气')} leading={<ToolGlyph icon="weather" tone="sky"/>} onPress={()=>onPick('weather')}/>}
        <ListRow title="Translation" leading={<ToolGlyph icon="translate" tone="teal"/>} onPress={()=>onPick('translate')}/>
        <ListRow title="Currency converter" leading={<ToolGlyph icon="wallet" tone="green"/>} onPress={()=>onPick('currency')}/>
        <ListRow title="Travel help" leading={<ToolGlyph icon="help" tone="amber"/>} onPress={()=>onPick('help')}/>
      </GroupedList>
      {tools&&missing&&<Button mode="soft" icon="route" onPress={closeAnd('route')}>{say('Help me choose a route','帮我选路线')}</Button>}
      {tools&&device.switchable&&<Button mode="soft" icon="trip" onPress={closeAnd('choose')}>{say('Switch trip','切换行程')}</Button>}
      <T raw kind="small">{say('Your saved addresses, tickets and expense records stay out of the chat. Maps and online tools open only when you choose them.','保存的地址、预订和支出不进入聊天记录。地图和在线工具仅在你选择时打开。')}</T>
    </Sheet>;
  }
  const today=day?.date===clock.date;
  const stamp=day?formatDate(day.date,true,lang)+' · '+day.name:undefined;
  const switchTrip=device.switchable&&<Button icon="trip" mode="plain" onPress={closeAnd('choose')}>{say('Switch trip','切换行程')}</Button>;
  if(weather){
    const out=!day&&row.phase==='next'?roadDay(row,bookings,catalog,now,lang,t):undefined;
    const pick=day??out;
    return <Sheet title={say('Trip weather','行程天气')} detail={name} onClose={onClose}>
      {!!out&&<T raw>{say('Your trip hasn’t started. This is your first travel day.','行程还未开始，下方为出发当天。')}</T>}
      {pick?.forecast&&pick.weatherPlace?<View style={{gap:12}}>
        <T raw kind="card">{formatDate(pick.date,true,lang)} · {pick.weatherPlace}</T>
        {pick.date>nextDate(clock.date,9)?<T raw kind="small">{zh?'可从 '+formatDate(nextDate(pick.date,-9),true,lang)+' 起查询。中远期预报可能不完整。':
          'Check from '+formatDate(nextDate(pick.date,-9),true,lang)+'. Forecasts may be partial at first.'}</T>:
          <DayOutlook id={pick.forecast} date={pick.date} place={pick.weatherPlace} point={row.kind==='region'}/>}
      </View>:<T raw>{say('No stop is scheduled for that date in this trip. Check the itinerary for other days.','这趟行程在当天没有地点安排，可从行程表查看其他日期。')}</T>}
      <Button mode="plain" icon="search" onPress={()=>search(true)}>{say('Check another place','查其他地点')}</Button>
      <Button icon="calendar" mode="soft" onPress={closeAnd('now')}>{say('Open itinerary','打开行程')}</Button>
      {switchTrip}
    </Sheet>;
  }
  if(!day)return <Sheet title={say('Trip complete','这趟行程已结束')} detail={name} onClose={onClose} compact>
    <T raw>{say('There are no more planned stops. Your saved tickets and spending are still available.','行程中没有接下来的站点，仍可查看预订和支出。')}</T>
    <Button icon="calendar" onPress={closeAnd('now')}>{say('Review itinerary','回顾行程')}</Button>
    {switchTrip}
  </Sheet>;
  const {focus,next,hotel}=day;
  const ticket=kind==='now'&&focus.priority?focus.booking?.item:undefined;
  const lodging=kind==='hotel'||(!ticket&&!next&&!!hotel);
  const target=lodging?hotel:ticket?ticket.address:next?.address;
  const place=lodging?say('Hotel address','酒店地址'):ticket?ticket.title:next?.title;
  const label=ticket?bookingLabel(ticket,zh):lodging?say('Saved stay','保存的住宿'):
    next?say('Planned stop','计划景点'):day.elapsed?say('After planned visits','已过计划游览时段'):say('Your day','当天安排');
  const title=lodging?say('My hotel','我的酒店'):today?say('What’s next?','下一站'):say('First day','第一天');
  const until=ticket&&focus.minutes!==undefined?(focus.booking?.current?say('In progress','进行中'):relativeTime(focus.minutes,zh)):undefined;
  return <Sheet title={title} detail={name} onClose={onClose} compact>
    <View style={{gap:12}}>
      <T raw kind="small">{stamp}{today?' · '+clock.time+say(' China time',' 中国时间'):''}</T>
      <View style={{padding:16,borderRadius:22,backgroundColor:palette.paper,gap:8}}>
        <View style={common.row}>
          <ToolGlyph size={37} icon={lodging?'bed':ticket?'ticket':'pin'} tone={lodging?'rose':ticket?'indigo':'blue'}/>
          <T raw kind="label" style={{flex:1}}>{label}{until?' · '+until:''}</T>
        </View>
        {place&&<T raw selectable kind="heading">{place}</T>}
        {target&&<T raw selectable style={{fontSize:20,lineHeight:28}}>{target}</T>}
        {lodging&&!target&&<T raw>{say('No hotel address saved for this night. Add the exact Chinese address from your booking in your itinerary.','这晚没有保存酒店地址。请在行程中填写订单上的中文地址。')}</T>}
        {ticket&&focus.clash&&<T raw style={{color:palette.warning}}>{say('Your saved times overlap. Check both reservations.','预订时段有重叠，请核对。')}</T>}
        {ticket&&focus.tight&&!focus.clash&&next&&<T raw kind="small">{say('Check your departure time before another stop.','继续游览前先核对出发时间。')}</T>}
        {!lodging&&!ticket&&next?.hold&&<T raw style={{color:palette.warning}}>{say('Possible closure or seasonal restriction. Check the day details first.','可能闭馆或有季节限制，请先核对当日详情。')}</T>}
        {!lodging&&!ticket&&next?.warn&&<T raw style={{color:palette.warning}}>{say('Check your reservation before leaving.','出发前请核对预约。')}</T>}
        {!ticket&&!next&&!lodging&&<T raw>{day.elapsed?
          say('Your planned visit times have passed. Review the day before setting out again.','当前已经过了预定游览时段，出发前请查看当天安排。'):
          say('No other sightseeing stops are planned. Check the itinerary for transfers and free time.','暂无其他景点安排。请查看行程中的交通和自由活动。')}</T>}
        {target&&<Button icon="navigate" onPress={()=>setNav({address:target,privateAddress:!!ticket||lodging,from:!ticket&&!lodging?next?.from:undefined})}>Navigate</Button>}
      </View>
      {focus.review&&<T raw kind="small" style={{color:palette.warning}}>{say('Some reservations need review after a change of plans.','行程有变动，请核对受影响的预订。')}</T>}
      <Button icon="calendar" mode="soft" onPress={closeAnd(lodging?'hotel':'now')}>
        {lodging?say('Open stays','查看住宿'):today?say('Open today','查看今天'):say('Open itinerary','打开行程')}
      </Button>
      <View style={common.wrap}>
        <Button icon="ticket" mode="plain" onPress={()=>onPick('bookings')}>{say('Reservations','预订时间表')}</Button>
        {switchTrip}
      </View>
    </View>
  </Sheet>;
}
