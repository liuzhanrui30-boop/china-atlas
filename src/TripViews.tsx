import {outingPreview} from './outingSchedule';
import {needsOwnDay,travelLabel} from './outingPlan';
import {useHiddenHelper} from './providerChoice';
import {finishedVisits} from './tripCompletion';
import {useTripReview} from './tripReview';
import {AirportTransfer} from './AirportTransfer';
import {sightTitle} from './sightTitle';
import {durationText} from './durationText';
import {DepartureReminder} from './DepartureReminder';
import {TripNotices,VisitNotices} from './VisitNotices';
import {cityVisits,fullyClosed,shortAdmission} from './notices';
import {GovernmentNote} from './GovernmentNote';
import { ReadinessRing, ToolGlyph } from './TravelArt';
import { StopArt } from './StopArt';
import { TripExport } from './TripExport';
import { Navigate } from './Navigate';
import {DiscoverPhoto} from './DiscoverPhoto';
import { SightArt } from './SightArt';
import {Dining} from './Dining';
import {suitableDishes, type FoodNeed} from './travelPreferences';
import { StayCard } from './StayCard';
import { schedule } from './agent';
import {remainingCitySlots} from './roadToday';
import { buildTrip, openOn, seasonFits } from './planner';
import {SightWarnings} from './SightWarnings';
import {connectionCaution} from './routeGuide';
import { hotelKey,staysAt,hotelStays,type StayKey } from './overnights';
import { JourneyMap } from './JourneyMap';
import {dayFocus, plannedTarget} from './today';
import {DayCompass,useChinaClock,type DayTarget} from './DayCompass';
import {lazyPage} from './lazyPage';
import {useDayPage} from './useDayPage';
import {BookingWallet} from './BookingWallet';
import type {BookingContext} from './bookings';
import { Tiles } from './Tiles';
import { mark } from './motion';
import { TransferCard,StayBlock } from './JourneySteps';
import { estimateTrip } from './estimate';
import { preparation,taskDate,taskFor,taskHeading } from './preparation';
import { useContext, useEffect, useState } from 'react';
import { daySlots, nextStop, tripMoment, tripSummary } from './journey';
import {ProgressDial} from './Postcard';
import { ActionSheet, Bleed, CheckMark, depth, OnPhoto, Rolling, radius, size, PhotoShade, SegmentedControl } from './ui';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { cities, type Place } from './catalog';
import {useChinaDate} from './useChinaDate';
import type {KnowId} from './knowHowIndex';
import { availableStopsForDay, formatDayTitle, replacements, type Day, type TaskStage, type Trip } from './planner';
import {RenameTrip} from './RenameTrip';
import {documentReason,numberWarning} from './backupText';
import { useLanguage, useTranslate } from './language';
import { Button, common, Icon, IconButton, palette, Panel, Sheet, T, type IconName } from './ui';

export { Planner } from './TripPlanner';
const DayPage=lazyPage(()=>import('./DayPage').then(m=>m.DayPage),true);

const styles=StyleSheet.create({
  cover:{overflow:'hidden',justifyContent:'space-between',gap:48,backgroundColor:palette.night},
  picker:{alignSelf:'flex-start',maxWidth:'56%',minHeight:44,gap:8,paddingHorizontal:12,borderRadius:999,backgroundColor:palette.photoGlass,
    borderWidth:1,borderColor:palette.photoLine},
  next:{padding:16,gap:12,borderRadius:22,backgroundColor:palette.paper},
});

const dayInfo: Record<Day['kind'], { label: string; icon: IconName }> = {
  arrival: { label: 'Arrival', icon: 'plane' }, explore: { label: 'Explore', icon: 'walk' },
  rail: { label: 'Intercity travel', icon: 'train' }, departure: { label: 'Departure', icon: 'plane' },
};
function dayNote(day: Day): string | undefined {
  if (day.kind === 'arrival') return cities[day.city].airport;
  if (day.kind === 'departure') return 'Confirm your departure terminal or station and leave time for check-in. Visit the suggested stop only if your departure time allows.';
  if (day.kind === 'rail') return 'Use the station on your ticket and carry your original passport. Leave a buffer for getting to the station, security and boarding.';
}

type DayEditProps = {
  onAddStop: (day: number) => void; onAddNote: (day: number) => void; onRemoveNote: (day: number, id: string) => void;
};

export function DayCard({ hideRail=false,trip, index, catalog, onPlace, onSwap, openUrl, compact, onAddStop, onAddNote, onRemoveNote, onCopy }: {
  onCopy:(v:string)=>void;hideRail?:boolean;
  trip: Trip; index: number; catalog: Place[]; compact: boolean;
  onPlace: (place: Place) => void; onSwap: (day: number, id: string) => void; openUrl: (url: string) => void;
} & DayEditProps) {
  const [direction, setDirection] = useState<{address:string; from?:string}>();
  const lang = useLanguage();
  const day = trip.days[index];
  const journey=travelLabel(trip.days,index,lang==='zh');
  if (!day) return null;
  const note = dayNote(day);
  const example=outingPreview(trip,catalog,lang,index);
  const suggested = schedule(day, catalog, day.agent?.hour ?? (trip.preferences.pace==='Relaxed'?10:9),!!trip.firstVisit);
  const needs = trip.preferences.foodNeeds ?? [];
  const meals = suitableDishes(cities[day.city].dishes ?? [], needs);
  const dish = meals.length ? meals[trip.days.slice(0,index).filter(d=>d.city===day.city).length % meals.length] : undefined;
  const {arrivalPoint,arrivalTime,departurePoint,departureTime} = trip.preferences;
  const warning = (place: Place) => !fullyClosed(place.id,day.date)&&!openOn(place,day.date);
  return <Panel>
    <VisitNotices visits={cityVisits([day],catalog)} openUrl={openUrl}/>
    {!!direction && <Navigate {...direction} openUrl={openUrl} onClose={()=>setDirection(undefined)}/>}
    {day.rail&&!hideRail&&<>
      {day.kind==='departure'&&<T raw style={{color:palette.warning}}>{connectionCaution(trip,lang==='zh')}</T>}
      <TransferCard leg={day.rail} date={day.date} {...{openUrl,onCopy}} compact={!!day.stops.length}/>
    </>}
    {!journey&&!!note && <T kind="small">{note}</T>}
    {index === 0 && (arrivalPoint || arrivalTime) && <T raw kind="card">
      {[lang==='zh'?'抵达':'Arrival',arrivalPoint,arrivalTime].filter(Boolean).join(' · ')}
    </T>}
    {index === trip.days.length-1 && (departurePoint || departureTime) && <T raw kind="card">
      {[lang==='zh'?'离开':'Departure',departurePoint,departureTime].filter(Boolean).join(' · ')}
    </T>}
    {!!day.agent?.note && day.agent.original.join() === day.stops.join() && <T raw selectable>{day.agent.note}</T>}
    {daySlots(day, catalog).map(({ place, slot, buffer }, i) =>
      <View key={place.id} style={[common.row, { alignItems: 'center', borderTopColor: palette.line, borderTopWidth: 1, paddingTop: 8 }]}>
        {fullyClosed(place.id,day.date)?<SightArt place={place}/>:<Pressable accessibilityRole="button" accessibilityLabel={lang==='zh'?'导航至'+place.address:'Navigate to '+sightTitle(place.name)}
          onPress={()=>{
            const prev = suggested.slice(0,i).findLast(s=>!fullyClosed(s.place.id,day.date))?.place;
            setDirection({address:destination(place.id,place.address),from:prev?destination(prev.id,prev.address):undefined});
          }} style={{alignItems:'center',gap:4}}>
          <SightArt place={place}/>
          <View style={[common.row,{gap:3}]}><Icon name="navigate" size={13}/><T kind="label">Go</T></View>
        </Pressable>}<Pressable accessibilityRole="button" onPress={() => onPlace(place)} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
          {!!buffer && !example && <T kind="small">Allow 25 min between stops · estimate</T>}
          <T kind="label">{example?.times.get(place.id)??suggested[i]?.when??slot} · {durationText(place.minutes,lang==='zh')}</T>
          <T kind="card" style={{ fontSize: 15 }}>{sightTitle(place.name)}</T>
          <T kind="small">{place.zone}</T>
          <T raw kind="small">{shortAdmission(place,day.date,lang==='zh')}</T>
          {trip.mustSee?.includes(place.id) && <T kind="label">Must-see</T>}
          {!seasonFits(place, day.date) ? <T kind="small" style={{color: palette.warning}}>Outside the winter season. Choose another sight.</T> :
            warning(place) && <T kind="small" style={{color:palette.warning}}>Usually closed on this weekday. Check opening hours before visiting.</T>}
          {place.zone === 'Dali' && <T kind="small">In Dali. Arrange transport separately from Lijiang.</T>}
        </Pressable>
        <IconButton name="switch" round label={compact?'Swap':'Swap stop'} onPress={()=>onSwap(index,place.id)}/>
      </View>,
    )}
    {example?.journey&&<T raw>{example.journey}</T>}
    {!journey&&day.stops.length === 0 && <T kind="small">{day.rail ? 'Keep arrival flexible after the train.' : 'Leave this day flexible for rest, meals and neighbourhood walks.'}</T>}
    {!example&&!journey&&!!dish && day.kind!=='departure' && <View style={{gap:3,backgroundColor:palette.pale,borderRadius:16,padding:12}}>
      <View style={common.row}><Icon name="food" size={17}/><T kind="label">Local dish to try</T></View>
      <T raw kind="card" selectable>{lang==='zh'?dish.chinese:dish.name+' · '+dish.chinese}</T><T kind="small">{dish.description}</T>
      {!needs.length && <Dining key={day.city+dish.chinese} city={day.city} daily={dish} {...{openUrl,onCopy}}/>}
    </View>}
    {!!needs.length && day.kind!=='departure' && <MealRequest needs={needs}/>}
    {day.custom?.map(item => <View key={item.id} style={[common.row, { borderTopColor: palette.line, borderTopWidth: 1, paddingTop: 8 }]}>
      <View style={{ flex: 1 }}>
        <T raw kind="card">{item.title}</T>
        {!!item.note && <T raw kind="small" selectable>{item.note}</T>}
      </View>
      <IconButton name="close" label="Remove note" onPress={() => onRemoveNote(index, item.id)} />
    </View>)}
    <View style={common.wrap}>
      {!journey&&!day.stops.some(id=>needsOwnDay(catalog.find(p=>p.id===id)))&&<Button mode="soft" icon="plus" onPress={() => onAddStop(index)}>Add stop</Button>}
      <Button mode="outline" icon="plus" onPress={() => onAddNote(index)}>Add note</Button>
    </View>
    {day.stops.length > 0 && <T kind="small">Suggested timing only. Check opening hours and your tickets.</T>}
  </Panel>;
}


const stages: [TaskStage, string][] = [
  ['30d', 'Entry & hotels'], ['7d', 'Tickets & setup'], ['before_flight', 'Before boarding'], ['arrival', 'On arrival'],
];

export type TripTab = 'itinerary' | 'map' | 'checklist' | 'today';
import {Forecast} from './LiveTools';
import {SpendingSheet} from './SpendingSheet';
import type {SpendingContext} from './spending';
import {TripBudget} from './TripBudget';
import {daysBetween,tripRange} from './dates';
import { destination } from './visit';
const taskGuide = (id: string): KnowId | undefined => id === 'alipay' ? 'pay-setup' : id === 'data' ? 'internet' : id.startsWith('holiday-') ? 'seasons' : id === 'permit-tibet' ? 'altitude' : undefined;

function MealRequest({needs}: {needs: FoodNeed[]}) {
  const zh = useLanguage()==='zh';
  const requests = {
    halal: ['I need halal food.', '我需要清真餐。'],
    vegetarian: ['I eat vegetarian food.', '我吃素。'],
    allergies: ['I have food allergies. Can we check ingredients and cross-contact?', '我有食物过敏，能一起确认食材和交叉接触风险吗？'],
    noSpice: ['No chili, please.', '请不要放辣椒。'],
  } as const;
  return <View style={{gap:4}}>
    <T raw kind="label">{zh?'点餐前请向店员确认':'Check with the server before ordering'}</T>
    {!zh && <T raw kind="small">{needs.map(n=>requests[n][0]).join(' ')}</T>}
    <T raw selectable>{needs.map(n=>requests[n][1]).join('')}</T>
  </View>;
}

export function TripViews({ title:route,onRename,onAsk,tripKey,saveDay,initialOptions,initialDay,reservations,spending,onSearch,onRecent,onRoutes,onOffline,onSetup,onKnow, updateBudget,applyWeather,trip, onPickTrip, onDeleteTrip, catalog, tab, onTab, onStay, onShowAddress, onEdit, onFix, onPlan, onPlace, onSwap, onToggle, onPhrases, openUrl, compact, onShare, onCity, onRegion, onFavorites, saveVisit, reviewBlocked, onRescue, onShow, onCopy, onTransfer, ...dayEdit }: {
  tripKey:string;saveDay:(trip:Trip)=>boolean;
  initialOptions?:boolean;initialDay?:number;spending?:SpendingContext;reservations?:BookingContext;
  updateBudget:(trip:Trip)=>void;
  applyWeather:(trip:Trip)=>void;
  onTransfer: () => void;
  trip: Trip; catalog: Place[]; tab: TripTab; compact: boolean;
  saveVisit: (next: Trip) => boolean; reviewBlocked:boolean; onRescue: (hotel?: string) => void;
  onShow: (english: string, chinese: string) => void; onCopy: (value: string) => void;
  onCity: (name: string) => void; onRegion: (id: string) => void; onFavorites: () => void;
  title:string;onRename:(name:string)=>boolean;
  onAsk:(text:string)=>void;
  onPickTrip: () => void; onDeleteTrip: () => void;
  onStay: (city: StayKey, address: string) => void; onShowAddress: (address: string) => void;
  onTab: (tab: TripTab) => void; onEdit: () => void; onFix:(next:Trip)=>void; onPlan: () => void;
  onPlace: (place: Place) => void; onSwap: (day: number, id: string) => void; onToggle: (id: string) => void;
  onPhrases: () => void; openUrl: (url: string) => void;
  onSearch:()=>void;onRecent:()=>void;onRoutes:()=>void;onOffline:()=>void;onSetup:(id:'visa'|'apps')=>void;onKnow:(id:KnowId)=>void;
  onShare: () => void;
} & DayEditProps) {
  const [selected, setSelected] = useState<number|undefined>(initialDay);
  const language = useLanguage();
  const [renaming,rename]=useState(false);
  const hidden=useHiddenHelper();
  const [menu, setMenu] = useState(!!initialOptions);
  useEffect(() => { if (initialOptions) setMenu(true); }, [initialOptions]);
  const [budget,openBudget]=useState(false);
  const [expenses,seeCosts]=useState(false);
  const spend=expenses&&spending&&<SpendingSheet context={spending} onClose={()=>seeCosts(false)}/>;
  const [walletDate,setSchedule]=useState<string>();
  const wallet=reservations&&walletDate!==undefined&&<BookingWallet context={reservations} date={walletDate||undefined} onClose={()=>setSchedule(undefined)}/>;
  const [exporting, setExport] = useState(false);
  const dayActions={onShow,onCopy,openUrl,onReservations:(date?:string)=>setSchedule(date??'')};
  const translate = useTranslate();
  const [activeDay,showDay]=useDayPage('city/'+tripKey,trip.days.length);
  const [selectedStage, setStage] = useState<TaskStage | null>();
  const [selectedTask, setTask] = useState<string>();
  const [showArrival, setShowArrival] = useState(false);
  useEffect(()=>{setShowArrival(false);},[selected,tab]);
  const date = useChinaDate();
  const {x,top}=useContext(Bleed),full=x>0,above=full?top:0;
  const [allDays, showAllDays] = useState(false);
  const clock = useChinaClock();
  const {tasks,done,next:pending}=preparation(trip,catalog,language);
  const { index: current, phase } = tripMoment(trip, date);
  const index = Math.min(selected ?? current, trip.days.length - 1);
  const day = trip.days[index]!;
  const stop = nextStop(trip, day, catalog);
  const stay=staysAt(trip,index)??'';
  const stayId=hotelKey(trip,index);
  const currentBase=hotelStays(trip).find(b=>b.first<=index&&index<=b.last)!;
  const tabs: Record<TripTab, string> = { itinerary: 'Itinerary', map: 'Trip map', checklist: 'Prepare', today: 'Today' };
  const zh=language==='zh';
  const stage = selectedStage === undefined ? pending?.stage ?? '30d' : selectedStage;
  const active = phase === 'travel' && index === current;
  const review = useTripReview(reviewBlocked || !active || tab!=='today' || menu || renaming ||
    budget || expenses || exporting || walletDate!==undefined || activeDay!==undefined);
  function onVisit(id:string) {
    const before = trip.visited ?? [];
    const visited = before.includes(id) ? before.filter(item=>item!==id) : [...before,id];
    review(saveVisit({...trip,visited}) && active && finishedVisits(trip.days,date,before,visited));
  }
  const todayTargets:DayTarget[]=tab==='today'?remainingCitySlots(trip,day,catalog)
    .map(({place,warn,...slot})=>({...slot,title:translate(sightTitle(place.name)),icon:'pin',
      label:translate(active?'Next stop':'First planned stop')+' · '+durationText(place.minutes,zh),
      stop:place,open:()=>onPlace(place),visit:active?()=>onVisit(place.id):undefined,
      alert:warn,hint:warn?translate('Check your reservation before leaving.'):undefined})):[];
  const tonight=stay&&index<trip.days.length-1?stay:undefined;
  if(!todayTargets.length&&tonight)todayTargets.push({
    title:zh?'今晚的酒店':'Tonight’s hotel',label:travelLabel(trip.days,index,zh)??translate(cities[day.city].name),icon:'bed',address:tonight,
  });
  const detail = (trip.preferences.flexible ? zh?'暂定 · ':'Tentative · ' : '') + tripRange(trip.preferences.start,trip.days.at(-1)!.date,language);
  const leg = day.rail;
  const until=daysBetween(date,trip.days[0]!.date);
  const countdown=trip.preferences.flexible ? zh?'日期待定':'Flexible dates' :
    zh?'距出发 '+until+' 天':until===1?'Tomorrow':until+' days to go';
  const currentDay = trip.days[current]!;
  const next = plannedTarget(remainingCitySlots(trip, currentDay, catalog), currentDay.date, clock).next;
  const {booking, priority} = dayFocus(reservations, currentDay.date, clock, next?.minutes);
  const stationNote = phase==='travel' && !!currentDay.rail && !priority && !next;
  const action = priority && booking ? booking.item.title : next ? translate(sightTitle(next.place.name)) :
    travelLabel(trip.days,current,zh)??translate(cities[currentDay.city].name);
  const closeDays = !allDays && trip.days.length > 10;
  const firstDay = closeDays ? Math.min(current, trip.days.length - 7) : 0;
  const dailyLabel=language==='zh'?'第 '+(current+1)+' 天 · 共 '+trip.days.length+' 天':'Day '+(current+1)+' of '+trip.days.length;
  return <View style={{gap:12}}>
    {tab==='itinerary'?<View style={{gap:12}}>
      <OnPhoto.Provider value><View {...mark('hero','parallax')} style={[styles.cover,{minHeight:(compact?270:300)+above},
          full?{marginHorizontal:-x,marginTop:-above,paddingTop:Math.max(4,above-48),paddingHorizontal:x,paddingBottom:56}:{borderRadius:radius.card,padding:20}]}>
        <View {...mark('photo')} style={StyleSheet.absoluteFill}>
          <DiscoverPhoto cover={{city:trip.days[current]!.city}} full/>
        </View>
        <PhotoShade id="tripCover" strong/>
        <Pressable accessibilityRole="button" accessibilityLabel={translate('My trips')} onPress={onPickTrip}
          style={({pressed})=>[common.row,styles.picker,pressed&&{opacity:.82}]}>
          <Icon name="trip" size={17} color={palette.onPhoto}/>
          <T kind="label" style={{color:palette.onPhoto,fontSize:15,flexShrink:1}}>My trips</T>
          <Icon name="down" color={palette.onPhoto} size={15}/>
        </Pressable>
        <View style={[common.row,{gap:8,alignItems:'flex-end'}]}>
          <View style={{flex:1,gap:4,paddingLeft:4}}>
            <T raw kind="label" style={{color:palette.onPhoto,fontSize:15,lineHeight:20}}>
              {phase==='travel'?dailyLabel:phase==='before'?countdown:translate('Trip recap')}
            </T>
            <T raw kind="heading" style={{color:palette.onPhoto,fontSize:compact?28:34,lineHeight:compact?33:41,letterSpacing:-.8}}>{route}</T>
            <T kind="label" style={{color:palette.photoSoft,fontSize:15,lineHeight:20}}>{detail} · {trip.days.length} {trip.days.length===1?'day':'days'}</T>
          </View>
          <IconButton name="more" label="Trip options" onPress={()=>setMenu(true)}/>
        </View>
      </View></OnPhoto.Provider>
      {phase!=='past'&&<Pressable accessibilityRole="button" onPress={()=>{setSelected(undefined);onTab(phase==='travel'?'today':'checklist');}}
        style={({pressed})=>[common.row,depth.card,styles.next,full&&{marginTop:-44},pressed&&{backgroundColor:palette.pale}]}>
        {phase==='before'?<ProgressDial size={46} count={done} total={tasks.length}/>:<ToolGlyph icon="navigate" size={42}/>}
        <View style={{flex:1,gap:3}}>
          <T kind="label">{phase==='travel'?translate('Open today'):zh?'下一步':'Next to do'}{phase==='before'?' · '+done+' / '+tasks.length:''}</T>
          {stationNote ? <T kind="small">Check the station on your ticket</T> :
            <T kind="card">{phase==='travel'?action:pending?taskHeading(trip,pending,zh,translate):'Preparation complete'}</T>}
        </View>
        <Icon name="chevron" size={18} color={palette.muted}/>
      </Pressable>}
    </View>:<View style={[common.row,{gap:4}]}>
      <Pressable accessibilityRole="button" accessibilityLabel={translate('My trips')} onPress={onPickTrip}
        style={{flex:1,minHeight:48,gap:3,justifyContent:'center'}}>
        <View style={[common.row,{gap:4}]}>
          <T raw kind="card" style={{flexShrink:1,fontSize:size.card}}>{route}</T><Icon name="down" size={16}/>
        </View>
        <T kind="small">{detail} · {trip.days.length} {trip.days.length===1?'day':'days'}</T>
      </Pressable>
      <IconButton round name="more" label="Trip options" onPress={()=>setMenu(true)}/>
    </View>}

    {wallet}
    {spend}
    {budget&&<TripBudget spending={spending} catalog={catalog} trip={trip} onSave={updateBudget} onClose={()=>openBudget(false)}/>}
    {activeDay!==undefined&&<DayPage onAsk={hidden?undefined:onAsk} source={{trip,catalog}} index={activeDay} onSelect={showDay} onClose={()=>showDay()}
      onChange={source=>'trip' in source&&saveDay(source.trip)} {...{reservations,openUrl}}/>}
    {exporting && <TripExport initial={activeDay??index} source={{trip,catalog}} onOffline={()=>{setExport(false);onOffline()}} onClose={()=>setExport(false)} onCopy={()=>onCopy(tripSummary(trip,catalog,language))}/>}
    {renaming&&<RenameTrip title={route} onSave={onRename} onClose={()=>rename(false)}/>}
    {menu && <ActionSheet title="Trip options" onClose={() => setMenu(false)} actions={[
      { label: 'Today', icon: 'time', onPress: () => {setSelected(undefined); onTab('today');} },
      { label: 'Trip map', icon: 'map', onPress: () => onTab('map') },
      { label: 'Prepare', icon: 'checklist', onPress: () => onTab('checklist') },
      { label: 'Take your trip offline', icon: 'download', onPress: () => setExport(true) },
      ...hidden?[]:[{label:zh?'调整我的行程':'Change my trip',icon:'message' as const,onPress:()=>onAsk(zh?'帮我调整行程，':'Change my trip, ')}],
      { label:zh?'重命名':'Rename',icon:'file',onPress:()=>rename(true) },
      { label: 'Edit trip preferences', icon: 'calendar', onPress: onEdit },
      { label:zh?'预订时间表':'Reservations', icon:'ticket',onPress:()=>setSchedule('') },
      { label:'Trip budget',icon:'wallet',onPress:()=>openBudget(true) },
      ...(spending ? [{label: zh ? '旅行支出' : 'Spending', icon: 'wallet' as const, onPress: () => seeCosts(true)}] : []),
      { section:zh?'分享和保存':'Share and keep', label: 'Share this itinerary', icon:'share', onPress: onShare },
      { section:zh?'分享和保存':'Share and keep', label: 'Copy itinerary summary', icon: 'copy', onPress: () => onCopy(tripSummary(trip, catalog, language)) },
      { section:zh?'分享和保存':'Share and keep', label: 'Transfer itinerary', icon: 'external', onPress: onTransfer },
      { section:zh?'更多行程':'More trips', label: 'New trip', icon: 'plus', onPress: onPlan },
      { section:zh?'更多行程':'More trips', label: 'My trips', icon:'trip',onPress:onPickTrip },
      { section:zh?'更多行程':'More trips', label: 'Browse routes', icon:'route',onPress:onRoutes },
      { section:zh?'更多行程':'More trips', label: 'Search cities', icon:'search',onPress:onSearch },
      { section:zh?'更多行程':'More trips', label: 'Favourites', icon:'heart',onPress:onFavorites },
      { section:zh?'更多行程':'More trips', label:'Recently viewed',icon:'time',onPress:onRecent },
      { section:zh?'其他':'Other', label: 'Delete trip', icon:'trash', onPress: onDeleteTrip },
    ]} />}
    {tab !== 'itinerary' && <SegmentedControl options={Object.values(tabs)} value={tabs[tab]} onChange={label => {
      setSelected(undefined);
      onTab((Object.keys(tabs) as TripTab[]).find(key => tabs[key] === label)!);
    }} />}
    {tab === 'itinerary' && <>
      <SightWarnings {...{trip,catalog}} copy review={onEdit} apply={p=>onFix(buildTrip(p,catalog,trip.mustSee))}/>
      {trip.days.some(item => item.city === 'lhasa') && <T kind="label" style={{color: palette.warning}}>Check permit requirements</T>}
      <View style={[common.row, {justifyContent: 'space-between', marginTop: 8}]}>
        <T kind="heading">Day by day</T>
        {closeDays && <Button mode="plain" onPress={() => showAllDays(true)}>See all days</Button>}
      </View>
      <View style={{gap: 8}}>
        {trip.days.map((item,position)=>{
          if (closeDays && (position < firstDay || position >= firstDay + 7)) return null;
          const stops=item.stops.map(id=>catalog.find(place=>place.id===id)).filter((p):p is Place=>!!p);
          const first=stops[0];
          const explore=item.kind==='explore'&&!item.rail;
          const journey=travelLabel(trip.days,position,zh);
          const cityName=journey??translate(cities[item.city].name);
          const dayHeader=explore?(first?translate(sightTitle(first.name)):item.custom?.[0]?.title||(journey??translate('Flexible time'))):
            journey??(item.rail?translate(cities[item.rail.from].name)+(item.rail.sameDayReturn?' ↔ ':' → '):'')+cityName+(item.rail?'':' · '+translate(dayInfo[item.kind].label));
          const open=position===activeDay,today=item.date===date;
          const closed = stops.some(p => !openOn(p, item.date));
          return <View key={item.date} {...mark('reveal')} style={{gap:8}}>
            <Pressable accessibilityRole="button" accessibilityState={{expanded:open}} aria-expanded={open}
              testID={'open-day-'+position} onPress={()=>showDay(position)}
              style={({pressed})=>[common.row,depth.card,{backgroundColor:pressed?palette.infoPale:palette.paper,borderRadius:22,padding:12,
                gap:12,borderColor:today?palette.accentLine:'transparent',borderWidth:1}]}>
              <View style={{alignSelf:'center',width:compact?50:78,height:compact?50:70,borderRadius:radius.image,backgroundColor:palette.tint,justifyContent:'center',alignItems:'center'}}>
                {first?<StopArt stop={first} style={{width:'100%',height:'100%',borderRadius:radius.image}}/>:
                  <Icon name={dayInfo[item.kind].icon} size={26}/>}
                {!!first&&item.kind!=='explore'&&<View style={{position:'absolute',bottom:-4,right:-4,backgroundColor:palette.paper,
                    alignItems:'center',justifyContent:'center',width:25,height:25,borderRadius:16}}>
                  <Icon name={dayInfo[item.kind].icon} size={15}/>
                </View>}
              </View>
              <View style={{flex:1,gap:3}}>
                <T raw kind="label">{formatDayTitle(position,item.date,language)}</T>
                <T raw kind="card">{dayHeader}</T>
              </View>
              <Icon name="chevron" size={17}/>
            </Pressable>
            {closed ? <T raw kind="label" style={{color:palette.warning,paddingLeft:12}}>{zh?'请核对开放日期':'Check opening days'}</T> :
              item.rail && <T kind="small" style={{paddingLeft:12}}>Check the station on your ticket</T>}
          </View>;
        })}
      </View>
    </>}
    {tab==='map'&&<JourneyMap {...{trip,catalog,compact,onRegion,onCity,onPlace,onShow,openUrl,onCopy,current}}
      onDay={i=>{setSelected(i);onTab('today');}}/>}
    {tab === 'checklist' && <View style={common.stack}>
      <View style={[common.row,depth.card,{borderRadius:22,padding:16,backgroundColor:palette.paper,gap:16}]}>
        <ReadinessRing done={done} total={tasks.length}/>
        <View style={{flex:1,gap:4}}>
          <T kind="heading">China Ready</T>
          <Rolling value={done}><T raw kind="small">{zh?'已完成 '+done+' / '+tasks.length+' 项':done+' of '+tasks.length+' tasks complete'}</T></Rolling>
          {pending&&<T raw kind="label">{taskDate(pending,zh,date)} · {taskHeading(trip,pending,zh,translate)}</T>}
        </View>
      </View>
      <T raw kind="small">{zh?'按照建议日期依次核对。正式放票日期和可订状态请看官方渠道。':'Use these dates as reminders. Confirm release dates and availability with each provider.'}</T>
      {(Platform.OS==='web'||!hidden)&&phase==='before'&&<DepartureReminder/>}
      <TripNotices {...{trip,catalog,openUrl}}/>
      {stages.map(([key, title]) => {
        const group = tasks.filter(task => task.stage === key);
        const count = group.filter(task => trip.checked.includes(task.id)).length;
        return <View key={key} style={common.stack}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: key === stage }} aria-expanded={key === stage} onPress={() => { setStage(key === stage ? null : key); setTask(undefined); }}
            style={[common.row, { minHeight: 48 }]}>
            <Icon name={count === group.length ? 'check' : key === stage ? 'minus' : 'plus'} />
            <T kind="card" style={{ flex: 1 }}>{title}</T>
            <T kind="small">{count}/{group.length}</T>
          </Pressable>
          {key === stage && group.map(task => {
            const checked = trip.checked.includes(task.id);
            const {base,leg:rail,sight}=taskFor(trip,task);
            const label=taskHeading(trip,task,zh,translate);
            const place=sight&&catalog.find(p=>p.id===sight);
            const visible = task.id === (selectedTask ?? group.find(item => !trip.checked.includes(item.id))?.id);
            return <Panel key={task.id}>
              <View style={common.row}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel={language === 'zh' ? '完成：' + label : 'Complete: ' + task.label}
                  accessibilityState={{ checked }} aria-checked={checked} onPress={() => { setTask(undefined); setStage(count + 1 === group.length && !checked ? undefined : key); onToggle(task.id); }}
                  style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <CheckMark checked={checked}/>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: visible }} aria-expanded={visible} onPress={() => setTask(visible ? '' : task.id)}
                  style={[common.row, { flex: 1, minHeight: 44 }]}>
                  <View style={{flex:1,gap:2}}>
                    <T raw kind="small" style={{color:checked?palette.success:task.target&&task.target<=date?palette.warning:palette.accent}}>
                      {checked?(zh?'已完成':'Complete'):taskDate(task,zh,date)}
                    </T>
                    <T raw kind="card" style={checked?{color:palette.muted}:undefined}>{label}</T>
                  </View>
                  <Icon name={visible?'up':'down'} size={16}/>
                </Pressable>
              </View>
              {visible && <>
                {base?<StayBlock {...{base,trip,openUrl}} rooms={estimateTrip(trip,catalog).rooms}/>:
                  rail?<TransferCard leg={rail} date={task.forDate!} {...{onCopy,openUrl}}/>:<>
                    <T>{task.detail}</T>
                    {place&&<Button mode="soft" icon="ticket" onPress={()=>onPlace(place)}>{zh?'查看景点与预约指引':'Visit & booking guide'}</Button>}
                    {task.id==='offline'&&<View style={common.wrap}>
                      <Button mode="soft" icon="download" onPress={()=>setExport(true)}>Take your trip offline</Button>
                      <Button mode="plain" onPress={onOffline}>{zh?'离线包':'Offline pack'}</Button>
                    </View>}
                    {(task.id==='entry'||task.id.startsWith('entry-'))&&<><GovernmentNote/><Button mode="soft" icon="globe" onPress={()=>onSetup('visa')}>Entry requirements</Button></>}
                    {['alipay','data'].includes(task.id)&&<Button mode="soft" icon="phone" onPress={()=>onSetup('apps')}>Essential apps</Button>}
                    {!!taskGuide(task.id)&&<Button mode="soft" icon="book" onPress={()=>onKnow(taskGuide(task.id)!)}>{zh?'分步指南':'Step by step'}</Button>}
                    {task.url&&<Button mode="plain" icon="external" onPress={()=>openUrl(task.url!)}>{task.link??'Open guide'}</Button>}
                  </>}
                {base&&<Button mode="soft" icon="bed" onPress={()=>{setSelected(base.first);onTab('today');}}>Hotel address</Button>}
              </>}
            </Panel>;
          })}
        </View>;
      })}
    </View>}
    {tab === 'today' && <View key={day.date} style={common.stack}>
      <DayCompass {...dayActions} day={day.date} index={index} title={travelLabel(trip.days,index,zh)??translate(cities[day.city].name)} targets={todayTargets} tonight={tonight}
        context={reservations} hotel={index>0&&!day.rail?staysAt(trip,index-1):undefined} count={trip.days.length} onSelect={setSelected}/>
      <Tiles items={[
        ...(spending?[{icon:'wallet' as const,title:zh?'旅行支出':'Spending',onPress:()=>seeCosts(true)}]:[]),
        {icon:'translate',title:translate('Translate'),onPress:onPhrases},
        {icon:'help',title:translate('Travel help'),onPress:()=>onRescue(stay)},
      ]}/>
      {!!leg&&<>
        {day.kind==='departure'&&<T raw style={{color:palette.warning}}>{connectionCaution(trip,zh)}</T>}
        <TransferCard leg={leg} date={day.date} {...{openUrl,onCopy}} compact={!!stop}/>
      </>}
      {active&&!!day.stops.length&&!stop&&!day.stops.every(id=>trip.visited?.includes(id))&&
        <T raw kind="small" style={{color:palette.warning}}>{zh?'请先核对下方未游览景点的开放情况。':'Review opening days below before visiting the remaining stops.'}</T>}
      {active && !!day.stops.length && day.stops.every(id => trip.visited?.includes(id)) && <T kind="label">All planned stops visited</T>}
      {active && day.stops.some(id => trip.visited?.includes(id)) &&
        <Button mode="plain" onPress={() => onVisit(trip.visited!.filter(id => day.stops.includes(id)).at(-1)!)}>Undo last visit</Button>}
      {index === 0 && phase !== 'past' && !travelLabel(trip.days,index,zh) && <Panel>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showArrival }} aria-expanded={showArrival} onPress={() => setShowArrival(!showArrival)} style={[common.row, { minHeight: 44 }]}>
          <Icon name="plane" /><T kind="card" style={{ flex: 1 }}>First hour in China</T><Icon name={showArrival ? 'minus' : 'plus'} />
        </Pressable>
        {showArrival && <>
          <T>1 · Test mobile data and keep your booking open offline.</T>
          <T>2 · Check your payment method and a backup before leaving.</T>
          <T>3 · Confirm your pickup point and show your hotel address.</T>
          <T kind="small">{cities[day.city].airport}</T>
          <AirportTransfer city={cities[day.city]} date={day.date} openUrl={openUrl}/>
        </>}
      </Panel>}
      {!travelLabel(trip.days,index,zh)&&<Forecast key={day.date} {...{trip,index,catalog}} bookings={reservations?.items} apply={applyWeather}/>}
      {!!currentBase.nights&&<Panel><StayCard key={stayId} value={stay} save={value=>onStay(stayId,value)} show={onShowAddress}/></Panel>}
      <DayCard hideRail {...{ trip, index, catalog, onPlace, onSwap, openUrl, compact, onCopy }} {...dayEdit} />
    </View>}
  </View>;
}

export function AddStopSheet({ trip, dayIndex, catalog, onClose, onAdd }: {
  trip: Trip; dayIndex: number; catalog: Place[]; onClose: () => void; onAdd: (id: string) => void;
}) {
  const zh=useLanguage()==='zh';
  const options = availableStopsForDay(trip, dayIndex, catalog);
  return <Sheet title="Add stop" onClose={onClose}>
    {!options.length && <T>All available stops in this city are already in your trip.</T>}
    {options.map(place => <Panel key={place.id}>
      <T kind="card">{sightTitle(place.name)}</T>
      <View style={{gap:2}}>
        <T kind="small">{place.zone}</T>
        <T raw kind="small">{shortAdmission(place,trip.days[dayIndex]!.date,zh)}</T>
      </View>
      {place.closed && <T kind="small" style={{color:palette.warning}}>{seasonFits(place, trip.days[dayIndex]!.date) ? 'Usually closed on this weekday. Check opening hours before visiting.' : 'Outside the winter season. Choose another sight.'}</T>}
      {!place.closed && !place.fits && <T kind="small">Not enough time or outside this area. Try swapping a stop.</T>}
      {!place.closed && place.fits && <Button mode="soft" icon="plus" onPress={() => onAdd(place.id)}>Add to day</Button>}
    </Panel>)}
  </Sheet>;
}

export function AddNoteSheet({ onClose, onAdd }: { onClose: () => void; onAdd: (title: string, note: string) => void }) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const zh=useLanguage()==='zh',blocked=!!(documentReason(title)||documentReason(note));
  const t = useTranslate();
  return <Sheet title="Add note" onClose={onClose}>
    <T kind="label">Title</T>
    <TextInput value={title} onChangeText={setTitle} accessibilityLabel={t('Title')} maxLength={100} style={common.input} />
    <T kind="label">Note (optional)</T>
    <TextInput value={note} onChangeText={setNote} accessibilityLabel={t('Note (optional)')} maxLength={500} multiline
      style={[common.input, { minHeight: 84, paddingVertical: 8 }]} />
    {blocked&&<T raw kind="small">{numberWarning(zh)}</T>}
    <Button icon="check" disabled={!title.trim()||blocked} onPress={() => onAdd(title, note)}>Save note</Button>
  </Sheet>;
}

export function SwapSheet({ trip, dayIndex, stopId, catalog, onClose, onChange, onMove }: {
  trip: Trip; dayIndex: number; stopId: string; catalog: Place[];
  onClose: () => void; onChange: (replacement?: string) => void; onMove: (offset: -1 | 1) => void;
}) {
  const zh=useLanguage()==='zh';
  const options = replacements(trip, dayIndex, stopId, catalog);
  const day = trip.days[dayIndex];
  const position = day?.stops.indexOf(stopId) ?? -1;
  return <Sheet title="Edit this stop" detail="Reorder the day or pick an alternative that fits." onClose={onClose}>
    {day && day.stops.length > 1 && <View style={common.wrap}>
      <Button mode="outline" disabled={position <= 0} onPress={() => onMove(-1)}>Move earlier</Button>
      <Button mode="outline" disabled={position >= day.stops.length - 1} onPress={() => onMove(1)}>Move later</Button>
    </View>}
    {options.length === 0 && <T>No unused stops fit this day. You can leave time free or adjust your trip.</T>}
    {options.map(place => <Panel key={place.id}><T kind="card">{sightTitle(place.name)}</T>
      <View style={{gap:2}}>
        <T kind="small">{place.zone} · {durationText(place.minutes,zh)}</T>
        <T raw kind="small">{shortAdmission(place,day?.date,zh)}</T>
      </View>
      <Button mode="soft" icon="check" onPress={() => onChange(place.id)}>{'Choose ' + sightTitle(place.name)}</Button></Panel>)}
    <Button mode="outline" onPress={() => onChange()}>Leave this time free</Button>
  </Sheet>;
}
