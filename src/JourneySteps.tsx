import {sightTitle} from './sightTitle';
import {durationText,railDuration} from './durationText';
import {shortAdmission} from './notices';
import {tripRange} from './dateText';
import {useState} from 'react';
import {Pressable,View} from 'react-native';
import {cities,sources,type CityId,type Place} from './catalog';
import {DiscoverPhoto} from './DiscoverPhoto';
import {nightLabel} from './CostSummary';
import {rangeCny,rideBand,roomRate} from './estimate';
import {useLanguage,useTranslate} from './language';
import {TransportFinder} from './TransportFinder';
import {Navigate} from './Navigate';
import {hotelFor,type BaseStay} from './overnights';
import {formatDate,formatDayTitle,type Rail,type Trip} from './planner';
import {corridorHours,flightOnly} from './rail';
import {ownBorder} from './catalogTypes';
import {areaTip} from './routeGuide';
import {AirportTransfer} from './AirportTransfer';
import {TrainPartner} from './PartnerButton';
import {StaySearch} from './StaySearch';
import {Button,common,Icon,palette,Panel,T} from './ui';

type ActionProps={openUrl:(url:string)=>void;onCopy:(value:string)=>void};
export function legLabel(leg:Rail,zh:boolean){
  if(leg.ferry)return zh?'渡轮或大桥巴士':'Ferry or bridge bus';
  if(flightOnly(leg))return zh?'航班':'Flight';
  return leg.compareFlights?(zh?'比较火车与航班':'Rail or flight'):
    corridorHours(leg.from,leg.to)===undefined?(zh?'核对换乘':'Check connections'):
    (zh?'火车':'Train');
}
export function TransferCard({leg,date,openUrl,onCopy,compact=false}:{
  leg:Rail;date:string;compact?:boolean;
}&ActionProps){
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const [find,lookup]=useState(false);
  const [address,navigate]=useState('');
  const [more,expand]=useState(!compact);
  const price=rideBand(leg);
  const crossing=ownBorder(leg.to)||ownBorder(leg.from),air=flightOnly(leg),rail=!air&&!leg.ferry;
  const route=t(cities[leg.from].name)+(leg.sameDayReturn?' ↔ ':' → ')+t(cities[leg.to].name);
  return <Panel style={{gap:12}}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded:more}} aria-expanded={more} onPress={()=>expand(!more)} style={{gap:4}}>
      <View style={common.row}>
        <Icon name={leg.compareFlights?'plane':'train'} size={16}/>
        <T raw kind="label" style={{flex:1}}>{formatDate(date,false,lang)} · {legLabel(leg,zh)}</T>
        <Icon name={more?'up':'down'} size={17}/>
      </View>
      <T raw kind="card">{route}</T>
      {leg.sameDayReturn&&<T raw kind="small">{zh?'当天往返，请确认返程班次。以下为单程估算。':'Return the same day. Check both tickets. Estimates below are each way.'}</T>}
      <T raw style={{fontSize:15,lineHeight:22}}>{rail?(zh?'铁路约耗时 · ':'By rail · '):''}{t(railDuration(leg.estimate,zh))}</T>
      {price&&<T raw kind="small">{rangeCny(price,zh)}{zh?' / 人 · 规划预留':' per person · planning allowance'}</T>}
    </Pressable>
    {more&&<>
      <View style={common.rule}/>
      <T raw kind="small">{zh?'以下车站仅作查票参考。导航前请核对票面车站和日期。':'Example stations for your search. Check the station and date printed on your ticket before navigating.'}</T>
      <View style={{gap:2}}>
        {[leg.leaving,leg.arriving].map((station,i)=>{
          const chinese=station.split(' · ').at(-1)!;
          const english=station.split(' · ')[0]!;
          return <Pressable key={i} accessibilityRole="button" accessibilityLabel={(zh?'导航到':'Navigate to ')+station}
            onPress={()=>navigate(chinese)} style={({pressed})=>[common.row,{gap:12,minHeight:60,backgroundColor:pressed?palette.tint:palette.canvas,paddingHorizontal:12,paddingVertical:8,borderRadius:16}]}>
            <View style={{height:12,width:12,borderRadius:999,borderColor:i?palette.success:palette.accent,borderWidth:3}}/>
            <View style={{flex:1}}>
              <T raw style={{color:palette.ink,fontWeight:'600'}}>{zh?chinese:english}</T>
              <T raw kind="small">{i?(zh?'到达':'Arrive'):(zh?'出发':'Depart')} · {zh?english:chinese}</T>
            </View>
            <Icon name="navigate" size={19}/>
          </Pressable>;
        })}
      </View>
      {crossing&&<T raw style={{color:palette.warning,fontSize:15}}>{zh?'预留过关时间，两边的入境资格请分别核对。离开内地会用掉一次入境签证。':'Allow time for border checks and verify entry on each side. Leaving the mainland uses up a single-entry visa.'}</T>}
      {leg.compareFlights&&!air&&<T raw kind="small">{zh?'比较航空和铁路的门到门时间，包括去机场、行李及转机。':'Compare flights door to door, allowing for airport travel, baggage and connections.'}</T>}
      <View style={common.wrap}>
        {rail&&<Button icon="external" mode="soft" onPress={()=>openUrl(sources.train)}>{zh?'查 12306 车次':'Check 12306'}</Button>}
        <Button mode="plain" icon="search" onPress={()=>lookup(true)}>{zh?'核对站名':'Check station name'}</Button>
        <Button icon="copy" mode="plain" onPress={()=>onCopy(leg.leaving+' → '+leg.arriving)}>{zh?'复制站名':'Copy stations'}</Button>
      </View>
      {rail&&<TrainPartner {...{leg,date,openUrl}}/>}
    </>}
    {find&&<TransportFinder onClose={()=>lookup(false)} openUrl={openUrl}
      preferred={[leg.leaving,leg.arriving].map(s=>s.split(' · ').at(-1)!)}/>}
    {!!address&&<Navigate {...{address,openUrl}} onClose={()=>navigate('')}/>}
  </Panel>;
}

export function CityTransit({city,date,openUrl}: {city:CityId;date:string;openUrl:ActionProps['openUrl']}){
  const zh=useLanguage()==='zh';
  const info=cities[city];
  return <Panel style={{gap:8}}>
    <View style={common.row}><Icon name="plane"/><T kind="card" style={{flex:1}}>{zh?'抵达':'Arrive in '}{info.name}</T></View>
    <T>{info.airport}</T>
    <View style={common.rule}/>
    <View style={common.row}><Icon name="navigate"/><T raw kind="card">{zh?'市内出行':'Getting around'}</T></View>
    <T>{info.transport}</T>
    <Button mode="plain" icon="external" onPress={()=>openUrl(info.source)}>City visitor information</Button>
    <AirportTransfer city={info} {...{date,openUrl}}/>
  </Panel>;
}

export function StayBlock({base,trip,openUrl,rooms,short=false}:{
  base:BaseStay;trip:Trip;openUrl:ActionProps['openUrl'];rooms:number;short?:boolean;
}){
  const {city,checkIn,checkOut,nights}=base;
  const lang=useLanguage(),zh=lang==='zh',t=useTranslate();
  const info=cities[city];
  const tier=trip.preferences.hotel ?? trip.preferences.budget;
  const people=trip.preferences.people??1;
  const main=hotelFor(trip,base);
  const [selected,setArea]=useState<string>(),[expanded,expand]=useState(!short);
  const pick=info.hotels.find(h=>h.area===selected&&h.tier===tier)
    ??info.hotels.find(h=>h.area===selected)??main;
  const choices=[...new Set(info.hotels.map(h=>h.area))];
  if(!nights)return null;
  if(base.away)return <Panel>
    <T raw kind="card">{t(main.area)+' · '+nightLabel(nights,zh)}</T>
    <T raw>{tripRange(checkIn,checkOut,lang)}</T>
    <T>{main.detail}</T>
  </Panel>;
  const heading=t(info.name)+' · '+nightLabel(nights,zh);
  return <Panel style={{gap:12}}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded}} aria-expanded={expanded} onPress={()=>expand(!expanded)} style={[common.row,{minHeight:52}]}>
      <DiscoverPhoto cover={{city}} style={{width:56,height:56,borderRadius:16}}/>
      <View style={{flex:1,gap:2}}>
        <T raw kind="card">{heading}</T>
        <T raw kind="small">{tripRange(checkIn,checkOut,lang)}</T>
        {!expanded&&<T kind="label">{pick.area}</T>}
      </View>
      <Icon name={expanded?'up':'down'} size={17}/>
    </Pressable>
    {expanded&&<>
      <View style={common.wrap}>
        {choices.map(area=><Pressable accessibilityRole="button" aria-pressed={area===pick.area}
          key={area} onPress={()=>setArea(area)}
          style={{minHeight:44,borderRadius:22,justifyContent:'center',backgroundColor:area===pick.area?palette.tint:palette.canvas,paddingHorizontal:12}}>
          <T kind="label" style={{fontSize:15,color:area===pick.area?palette.accent:palette.soft}}>{area}</T>
        </Pressable>)}
      </View>
      <T raw>{areaTip(city,zh)}</T>
      <View style={common.rule}/>
      <T raw kind="card">{rangeCny(roomRate(city,tier),zh)}{zh?' / 间夜':' / room per night'}</T>
      <T raw kind="small">{t(tier)} · {people}{zh?' 人 · ':people===1?' guest · ':' guests · '}{rooms}{zh?' 间房':rooms===1?' room':' rooms'} · {zh?'规划预留，实际价格以平台为准。':'Planning allowance. Confirm price and terms on the booking site.'}</T>
      <StaySearch key={pick.area} city={city} hotel={{...pick,tier}} start={checkIn} end={checkOut} guests={people} {...{rooms,openUrl}}/>
    </>}
  </Panel>;
}

export function DayBlock({base,trip,catalog,onCity,onPlace}:{
  base:BaseStay;trip:Trip;catalog:Place[];onCity:(id:CityId)=>void;onPlace:(place:Place)=>void;
}){
  const lang=useLanguage(),zh=lang==='zh';
  const {first,last,city,nights}=base;
  const [active,show]=useState(-1);
  const entries=trip.days.slice(first,last+1);
  return <Panel style={{gap:8}}>
    <Pressable accessibilityRole="button" onPress={()=>onCity(city)} style={({pressed})=>[common.row,{gap:12,marginBottom:4,opacity:pressed?.7:1}]}>
      <DiscoverPhoto cover={{city}} style={{width:60,height:60,borderRadius:16}}/>
      <View style={{flex:1,gap:3}}>
        <T kind="heading" style={{fontSize:20}}>{cities[city].name}</T>
        <T raw kind="label">{nightLabel(nights,zh)} · {zh?'城市指南':'City guide'}</T>
      </View>
      <Icon name="chevron" size={18}/>
    </Pressable>
    {entries.map((day,i)=>{
      const index=first+i,expanded=active===index;
      const visits=day.stops.flatMap(id=>catalog.filter(p=>p.id===id));
      const free=day.kind==='arrival'?(zh?'安顿行李，在住处附近散步。':'Check in and take a walk near the hotel.'):
        day.kind==='departure'?(zh?'留出退房和前往车站或机场的时间。':'Keep time for checkout and onward travel.'):
        day.rail?(zh?'只安排换城与入住。':'Travel and check in. Keep the rest free.'):
        (zh?'自由安排，给天气或临时变化留白。':'A flexible day for rest or a change of weather.');
      const hint=day.kind==='departure'?(zh?'离境前的可选行程':'Optional before departure'):
        day.kind==='arrival'?(zh?'抵达后的可选行程':'Optional after arrival'):'';
      return <View key={day.date} style={{gap:4}}>
        <View style={common.rule}/>
        <Pressable accessibilityRole={visits.length?'button':'text'} disabled={!visits.length}
          accessibilityState={visits.length?{expanded}:undefined} aria-expanded={visits.length?expanded:undefined} onPress={()=>show(expanded?-1:index)}
          style={({pressed})=>[{paddingVertical:8,gap:3},pressed&&{opacity:.65}]}>
          <View style={common.row}>
            <T raw kind="label" style={{flex:1}}>{formatDayTitle(index,day.date,lang)}</T>
            {!!visits.length&&<Icon name={expanded?'up':'down'} size={16}/>}
          </View>
          {day.rail&&<T kind="small">{cities[day.rail.from].name} → {cities[city].name} · {railDuration(day.rail.estimate,zh)}</T>}
          {!!hint&&!!visits.length&&<T raw kind="small">{hint}</T>}
          {!visits.length?<T raw>{free}</T>:!expanded&&<T style={{color:palette.ink}}>{visits.map((p,i)=><T key={p.id} style={{color:palette.ink}}>{i?' · ':''}{sightTitle(p.name)}</T>)}</T>}
        </Pressable>
        {expanded&&visits.map(p=><Pressable key={p.id} accessibilityRole="button" onPress={()=>onPlace(p)}
          style={[common.row,{backgroundColor:palette.canvas,borderRadius:16,padding:12}]}>
          <View style={{flex:1,gap:3}}>
            <T kind="card" style={{fontSize:16}}>{sightTitle(p.name)}</T>
            <T raw kind="small">{durationText(p.minutes,zh)}</T>
            <T raw kind="small">{shortAdmission(p,day.date,zh)}</T>
            {!!p.reservation&&<T kind="label">{p.reservation}</T>}
          </View>
          <Icon name="chevron" size={16}/>
        </Pressable>)}
      </View>;
    })}
  </Panel>;
}
