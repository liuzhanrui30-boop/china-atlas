import { ReadinessRing, ToolGlyph } from './TravelArt';
import { sightPhoto } from './sightPhotos';
import { TripExport } from './TripExport';
import { Navigate } from './Navigate';
import { cityPhotos } from './cityPhotos';
import { SightArt } from './SightArt';
import { StayCard } from './StayCard';
import { schedule } from './agent';
import { seasonFits } from './planner';
import { AtlasMap } from './AtlasMap';
import { useEffect, useState } from 'react';
import { daySlots, nextStop, tripMoment, tripSummary } from './journey';
import { ActionSheet, depth, GroupedList, ListRow, PhotoShade, SegmentedControl } from './ui';
import { Image, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { cities, sources, type CityId, type Place } from './catalog';
import { availableStopsForDay, chinaDate, formatDate, formatDayTitle, replacements, tripRoute, tripTasks, type Day, type TaskStage, type Trip } from './planner';
import { useLanguage, useTranslate } from './language';
import type { TripsStore } from './tripsStore';
import { Button, Chip, common, Icon, IconButton, palette, Panel, Sheet, T, type IconName } from './ui';

export { Planner } from './TripPlanner';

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

export function DayCard({ trip, index, catalog, onPlace, onSwap, openUrl, compact, onAddStop, onAddNote, onRemoveNote, onCopy }: {
  onCopy:(v:string)=>void;
  trip: Trip; index: number; catalog: Place[]; compact: boolean;
  onPlace: (place: Place) => void; onSwap: (day: number, id: string) => void; openUrl: (url: string) => void;
} & DayEditProps) {
  const [direction, setDirection] = useState<{address:string; from?:string}>();
  const lang = useLanguage();
  const day = trip.days[index];
  if (!day) return null;
  const note = dayNote(day);
  const suggested = schedule(day, catalog, day.agent?.hour ?? (trip.preferences.pace==='Relaxed'?10:9));
  const meals = cities[day.city].dishes??[];
  const dish = meals[trip.days.slice(0,index).filter(d=>d.city===day.city).length % meals.length];
  const warning = (place: Place) => place.closure === new Date(day.date + 'T00:00:00Z').getUTCDay();
  return <Panel>
    {!!direction && <Navigate {...direction} {...{openUrl,onCopy}} onClose={()=>setDirection(undefined)}/>}
    {day.rail && <View style={{ borderRadius: 9, backgroundColor: palette.pale, padding: 11, gap: 4 }}>
      <T kind="label">{cities[day.rail.from].name} → {cities[day.rail.to].name}</T>
      {day.rail.compareFlights ? <T kind="small">Compare flights and rail connections for this leg.</T> :
        <T kind="small">Possible stations · {day.rail.leaving} → {day.rail.arriving}</T>}
      {day.kind === 'departure' && <T style={{color: palette.warning}}>Your return transfer and departure fall on the same day. Check the connection before booking.</T>}
      <T kind="small">Rail estimate {day.rail.estimate}. Confirm the actual route and times on your ticket.</T>
      <Button mode="plain" icon="external" onPress={() => openUrl(sources.train)}>Open 12306 in English</Button>
    </View>}
    {!!note && <T kind="small">{note}</T>}
    {!!day.agent?.note && day.agent.original.join() === day.stops.join() && <T raw selectable>{day.agent.note}</T>}
    {daySlots(day, catalog).map(({ place, slot, buffer }, i) =>
      <View key={place.id} style={[common.row, { alignItems: 'center', borderTopColor: palette.line, borderTopWidth: 1, paddingTop: 9 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel={lang==='zh'?'导航至'+place.address:'Navigate to '+place.name}
          onPress={()=>{
            const prev = suggested[i-1]?.place;
            setDirection({address:destination(place.id,place.address),from:prev?destination(prev.id,prev.address):undefined});
          }} style={{alignItems:'center',gap:4}}>
          <SightArt place={place}/>
          <View style={[common.row,{gap:3}]}><Icon name="navigate" size={13}/><T kind="label">Go</T></View>
        </Pressable><Pressable accessibilityRole="button" onPress={() => onPlace(place)} style={{ flex: 1, minHeight: 42, justifyContent: 'center' }}>
          {!!buffer && <T kind="small">Allow 25 min between stops · estimate</T>}
          <T kind="label">{suggested[i]?.when ?? slot} · {place.minutes} min</T>
          <T kind="card" style={{ fontSize: 14 }}>{place.name}</T><T kind="small">{place.zone} · {place.price}</T>
          {trip.mustSee?.includes(place.id) && <T kind="label">Must-see</T>}
          {!seasonFits(place, day.date) ? <T kind="small" style={{color: palette.warning}}>Outside the winter season. Choose another sight.</T> :
            warning(place) && <T kind="small" style={{ color: palette.orange }}>Usually closed on this weekday. Check opening hours before visiting.</T>}
          {place.zone === 'Dali' && <T kind="small" style={{color: palette.warning}}>In Dali. Arrange transport separately from Lijiang.</T>}
        </Pressable>
        <IconButton name="switch" round label={compact?'Swap':'Swap stop'} onPress={()=>onSwap(index,place.id)}/>
      </View>,
    )}
    {day.stops.length === 0 && <T kind="small">{day.rail ? 'Keep arrival flexible after the train.' : 'Leave this day flexible for rest, meals and neighbourhood walks.'}</T>}
    {!!dish && day.kind!=='departure' && <View style={{gap:3,backgroundColor:palette.pale,borderRadius:13,padding:13}}>
      <View style={common.row}><Icon name="food" size={17}/><T kind="label">Local dish to try</T></View>
      <T raw kind="card" selectable>{dish.name} · {dish.chinese}</T><T kind="small">{dish.description}</T>
    </View>}
    {day.custom?.map(item => <View key={item.id} style={[common.row, { borderTopColor: palette.line, borderTopWidth: 1, paddingTop: 9 }]}>
      <View style={{ flex: 1 }}>
        <T raw kind="card">{item.title}</T>
        {!!item.note && <T raw kind="small" selectable>{item.note}</T>}
      </View>
      <IconButton name="close" label="Remove note" onPress={() => onRemoveNote(index, item.id)} />
    </View>)}
    <View style={common.wrap}>
      <Button mode="soft" icon="plus" onPress={() => onAddStop(index)}>Add stop</Button>
      <Button mode="outline" icon="plus" onPress={() => onAddNote(index)}>Add note</Button>
    </View>
    {day.stops.length > 0 && <T kind="small">Suggested timing only. Check opening hours and your tickets.</T>}
  </Panel>;
}

function useChinaDate() {
  const [date, setDate] = useState(() => chinaDate());
  useEffect(() => {
    const timer = setInterval(() => setDate(chinaDate()), 30000);
    return () => clearInterval(timer);
  }, []);
  return date;
}
const stages: [TaskStage, string][] = [
  ['30d', '30+ days before'], ['7d', '7 days before'], ['before_flight', 'Before boarding'], ['arrival', 'On arrival'],
];

export type TripTab = 'itinerary' | 'map' | 'checklist' | 'today';
import {Forecast} from './LiveTools';
import {TripBudget} from './TripBudget';
import {daysBetween,tripRange} from './dates';
import { destination } from './visit';
export function TripViews({ onAssistant, savedCity, favoriteCount, updateBudget,applyWeather,trip, store, onSelectTrip, onDeleteTrip, catalog, tab, onTab, onStay, onShowAddress, onEdit, onPlan, onPlace, onSwap, onToggle, onPhrases, openUrl, compact, onShare, onHelp, onCity, onRegion, onFavorites, onVisit, onRescue, onShow, onCopy, onTransfer, ...dayEdit }: {
  onAssistant:()=>void; savedCity?:CityId; favoriteCount:number;
  updateBudget:(trip:Trip)=>void;
  applyWeather:(trip:Trip)=>void;
  onTransfer: () => void;
  trip: Trip | undefined; catalog: Place[]; tab: TripTab; compact: boolean;
  onVisit: (id: string) => void; onRescue: (hotel?: string) => void;
  onShow: (english: string, chinese: string) => void; onCopy: (value: string) => void;
  onCity: (name: string) => void; onRegion: (id: string) => void; onFavorites: () => void;
  store: TripsStore; onSelectTrip: (id: string) => void; onDeleteTrip: () => void;
  onStay: (city: CityId, address: string) => void; onShowAddress: (address: string) => void;
  onTab: (tab: TripTab) => void; onEdit: () => void; onPlan: () => void;
  onPlace: (place: Place) => void; onSwap: (day: number, id: string) => void; onToggle: (id: string) => void;
  onPhrases: () => void; openUrl: (url: string) => void;
  onShare?: () => void; onHelp?: () => void;
} & DayEditProps) {
  const [selected, setSelected] = useState<number>();
  const language = useLanguage();
  const [menu, setMenu] = useState(false);
  const [budget,openBudget]=useState(false);
  const [exporting, setExport] = useState(false);
  const [navigating, setNavigation] = useState(false);
  const [library, setLibrary] = useState(false);
  const translate = useTranslate();
  const [expanded, setExpanded] = useState(-1);
  const [selectedStage, setStage] = useState<TaskStage | null>();
  const [selectedTask, setTask] = useState<string>();
  const [showArrival, setShowArrival] = useState(false);
  useEffect(()=>{setNavigation(false);setShowArrival(false);},[selected,tab]);
  const date = useChinaDate();
  if (!trip) {
    const cover=savedCity??'guilin';
    return <View style={{gap:17}}>
      <T kind="title">My trip</T>
      <Panel style={{padding:0,overflow:'hidden',gap:0,borderRadius:24}}>
        <Pressable accessibilityRole="button" onPress={()=>onCity(cover)}
          style={({pressed})=>[{height:compact?196:245,justifyContent:'flex-end',padding:18,backgroundColor:palette.forest},pressed&&{opacity:.85}]}>
          <Image source={cityPhotos[cover]} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
          <PhotoShade strong id="firstTrip"/>
          <View style={[common.row,{gap:5,alignSelf:'flex-start'}]}><Icon name="pin" color="#fff" size={16}/>
            <T kind="label" style={{color:'#fff',fontSize:15}}>{cities[cover].name}</T><Icon name="chevron" color="#FFF" size={15}/>
          </View>
        </Pressable>
        <View style={{gap:7,padding:compact?18:24,paddingBottom:15}}>
          <T kind="heading">Build your itinerary</T>
          <T>Pick your cities and dates. Get a day-by-day plan you can take offline.</T>
        </View>
        <View aria-hidden style={common.row}>
          <View style={{width:18,height:18,marginLeft:-9,borderRadius:9,backgroundColor:palette.canvas}}/>
          <View style={{flex:1,borderTopWidth:1,borderStyle:'dashed',borderColor:'#CFD8E3'}}/>
          <View style={{width:18,height:18,marginRight:-9,borderRadius:9,backgroundColor:palette.canvas}}/>
        </View>
        <View style={{gap:compact?3:18,paddingHorizontal:compact?18:24,paddingBottom:compact?8:21,paddingTop:10,
            alignItems:'center',flexDirection:compact?'column':'row'}}>
          <Button style={[{minHeight:48},compact?{alignSelf:'stretch'}:{flex:1}]} icon="calendar" onPress={onPlan}>Plan a trip</Button>
          <Button mode="plain" style={compact?{alignSelf:'center'}:{flex:1}} icon="spark" onPress={onAssistant}>Ask the trip assistant</Button>
        </View>
      </Panel>
      <GroupedList>
        <ListRow title="Favorites" leading={<ToolGlyph icon="heart" tone="rose"/>} value={favoriteCount?String(favoriteCount):undefined} onPress={onFavorites}/>
        <ListRow title="Transfer itinerary" leading={<ToolGlyph icon="share" tone="blue"/>} onPress={onTransfer}/>
      </GroupedList>
    </View>;
  }
  const tasks = tripTasks(trip, catalog, language);
  const done = tasks.filter(task => trip.checked.includes(task.id)).length;
  const { index: current, phase } = tripMoment(trip, date);
  const index = Math.min(selected ?? current, trip.days.length - 1);
  const day = trip.days[index]!;
  const stop = nextStop(trip, day, catalog);
  const stay = trip.stays?.[day.city] ?? '';
  const route = tripRoute(trip.preferences).map(city => translate(cities[city].name)).join(' → ');
  const tabs: Record<TripTab, string> = { itinerary: 'Itinerary', map: 'Trip map', checklist: 'Prepare', today: 'Today' };
  const pending = stages.flatMap(([key]) => tasks.filter(task => task.stage === key)).find(task => !trip.checked.includes(task.id));
  const stage = selectedStage === undefined ? pending?.stage ?? '30d' : selectedStage;
  const activeDay = expanded;
  const active = phase === 'travel' && index === current;
  const prevStop = stop && catalog.find(p=>p.id===day.stops[day.stops.indexOf(stop.id)-1]);
  const detail = tripRange(trip.preferences.start,trip.days.at(-1)!.date,language);
  const leg = day.rail;
  const until=daysBetween(date,trip.days[0]!.date);
  const countdown=language==='zh'?'距出发 '+until+' 天':until===1?'Tomorrow':until+' days to go';
  const nowCity=cities[trip.days[current]!.city];
  const dailyLabel=language==='zh'?'第 '+(current+1)+' 天 · 共 '+trip.days.length+' 天':'Day '+(current+1)+' of '+trip.days.length;
  return <View style={{gap:14}}>
    <View style={[common.row,{gap:5}]}>
      <Pressable accessibilityRole="button" accessibilityLabel={translate('My trips')} onPress={()=>setLibrary(true)}
        style={{flex:1,minHeight:48,gap:3,justifyContent:'center'}}>
        <View style={[common.row,{gap:4}]}>
          <T raw numberOfLines={1} kind="card" style={{flexShrink:1,fontSize:18}}>{route}</T><Icon name="down" size={16}/>
        </View>
        <T kind="small">{detail} · {trip.days.length} {trip.days.length===1?'day':'days'}</T>
      </Pressable>
      <IconButton round name="download" label="Take your trip offline" onPress={()=>setExport(true)}/>
      <IconButton round name="more" label="Trip options" onPress={()=>setMenu(true)}/>
    </View>
    {library && <Sheet title="My trips" onClose={()=>setLibrary(false)}>
      <Button icon="plus" onPress={()=>{setLibrary(false);onPlan();}}>New trip</Button>
      <GroupedList>{[...store.items].reverse().map(item=>
        <ListRow key={item.id} title={item.name} icon={item.id===store.activeId?'done':'trip'}
          subtitle={item.trip.preferences.start+' → '+item.trip.days.at(-1)!.date}
          onPress={()=>{setLibrary(false);onSelectTrip(item.id);}}/>)}</GroupedList>
    </Sheet>}
    {budget&&<TripBudget trip={trip} onSave={updateBudget} onClose={()=>openBudget(false)}/>}
    {exporting && <TripExport {...{trip,catalog}} onClose={()=>setExport(false)} onCopy={()=>onCopy(tripSummary(trip,catalog,language))}/>}
    {menu && <ActionSheet title="Trip options" onClose={() => setMenu(false)} actions={[
      { label: 'New trip', icon: 'plus', onPress: onPlan },
      { label: 'My trips', icon:'trip',onPress:()=>setLibrary(true) },
      ...(tab!=='itinerary'?[{ label:'Trip budget',icon:'wallet' as const,onPress:()=>openBudget(true) }]:[]),
      { label: 'Favorites', icon:'heart',onPress:onFavorites },
      { label: 'Edit trip preferences', icon: 'calendar', onPress: onEdit },
      { label: 'Copy itinerary summary', icon: 'copy', onPress: () => onCopy(tripSummary(trip, catalog, language)) },
      { label: 'Transfer itinerary', icon: 'share', onPress: onTransfer },
      ...(onShare ? [{ label: 'Share this itinerary', onPress: onShare }] : []),
      ...(onHelp ? [{ label: 'Request tailored help', onPress: onHelp }] : []),
      { label: 'Delete trip', onPress: onDeleteTrip },
    ]} />}
    <SegmentedControl options={Object.values(tabs)} value={tabs[tab]} onChange={label => {
      setSelected(undefined);
      onTab((Object.keys(tabs) as TripTab[]).find(key => tabs[key] === label)!);
    }} />
    {tab === 'itinerary' && <>
      {phase !== 'past' && <Pressable accessibilityRole="button" onPress={()=>{setSelected(undefined);onTab(phase==='travel'?'today':'checklist');}}
        style={({pressed})=>[{backgroundColor:palette.forest,overflow:'hidden',minHeight:compact?153:182,borderRadius:22,padding:16,gap:25,justifyContent:'space-between'},pressed&&{opacity:.83}]}>
        <Image source={cityPhotos[trip.days[current]!.city]} style={[StyleSheet.absoluteFill,{width:'100%',height:'100%'}]}/>
        <PhotoShade id="tripCover" strong/>
        <View style={[common.row,{alignSelf:'flex-start',paddingVertical:6,paddingHorizontal:11,borderRadius:20,backgroundColor:'rgba(255,255,255,.95)',gap:6}]}>
          <Icon name={phase==='travel'?'pin':'calendar'} size={15} color={palette.ink}/>
          <T raw kind="label" style={{color:palette.ink}}>{phase==='travel'?dailyLabel:countdown}</T>
        </View>
        <View style={{gap:8}}>
          <View style={common.row}>
            <View style={{flex:1,gap:3}}>
              <T kind="heading" style={{color:'#FFF'}}>{phase==='travel'?nowCity.name:'China Ready'}</T>
              <T numberOfLines={2} style={{color:'#FFF',fontWeight:'500',fontSize:15,lineHeight:21}}>
                {phase==='travel'?'Open today':pending?.label??'Preparation complete'}
              </T>
            </View>
            {phase==='before' && <T raw kind="label" style={{color:'#FFF'}}>{done} / {tasks.length}</T>}
            <View style={{width:32,height:32,borderRadius:16,alignItems:'center',justifyContent:'center',backgroundColor:'rgba(255,255,255,.93)'}}>
              <Icon name="right" color={palette.ink} size={17}/>
            </View>
          </View>
          {phase==='before'&&<View style={{height:5,borderRadius:5,backgroundColor:'rgba(255,255,255,.45)'}}>
            <View style={{width:(done/Math.max(1,tasks.length)*100)+'%',height:5,borderRadius:5,backgroundColor:'#FFF'}}/>
          </View>}
        </View>
      </Pressable>}
      <View style={[common.row,{justifyContent:'space-between',marginTop:2}]}>
        <T kind="heading" style={{fontSize:21}}>Day by day</T>
        <Button mode="plain" icon="wallet" onPress={()=>openBudget(true)}>Trip budget</Button>
      </View>
      <View style={{marginTop:-8,gap:11}}>
        {trip.days.map((item,position)=>{
          const first=catalog.find(place=>place.id===item.stops[0]);
          const photo=first&&sightPhoto(first);
          const open=position===activeDay,today=item.date===date;
          return <View key={item.date} style={{gap:8}}>
            <Pressable accessibilityRole="button" accessibilityState={{expanded:open}}
              onPress={()=>setExpanded(open?-1:position)}
              style={({pressed})=>[common.row,depth.card,{backgroundColor:pressed?palette.infoPale:palette.paper,borderRadius:19,padding:12,
                gap:14,borderColor:today?'#A8CCF6':'transparent',borderWidth:1}]}>
              <View style={{alignSelf:'center',width:compact?58:78,height:compact?66:70,borderRadius:14,backgroundColor:palette.tint,justifyContent:'center',alignItems:'center'}}>
                {photo?<Image source={photo} style={{width:'100%',height:'100%',borderRadius:14}}/>:
                  <Icon name={dayInfo[item.kind].icon} size={26}/>}
                {!!photo&&item.kind!=='explore'&&<View style={{position:'absolute',bottom:-4,right:-4,backgroundColor:palette.paper,
                    alignItems:'center',justifyContent:'center',width:25,height:25,borderRadius:13}}>
                  <Icon name={dayInfo[item.kind].icon} size={15}/>
                </View>}
              </View>
              <View style={{flex:1,gap:3}}>
                <T raw kind="label">{formatDayTitle(position,item.date,language)}</T>
                <T kind="card">{item.rail?translate(cities[item.rail.from].name)+' → ':''}{cities[item.city].name} · {dayInfo[item.kind].label}</T>
                {item.rail&&<T kind="small" style={item.kind==='departure'?{color:palette.warning}:undefined}>{item.rail.estimate}{item.kind==='departure'?' · Check your connection':''}</T>}
                {!open&&(!item.rail||item.stops.length>0)&&<T raw kind="small" numberOfLines={2}>{item.stops.map(id=>translate(catalog.find(place=>place.id===id)?.name??'')).filter(Boolean).join(' · ')||item.custom?.[0]?.title||translate('Flexible time')}</T>}
              </View>
              <Icon name={open?'up':'down'} size={17} color={palette.muted}/>
            </Pressable>
            {open&&<DayCard index={position} {...{trip,catalog,onPlace,onSwap,openUrl,compact,onCopy}} {...dayEdit}/>}
          </View>;
        })}
      </View>
    </>}
    {tab === 'map' && <>
      <AtlasMap {...{ compact, trip, onRegion, onCity }} />
      <T kind="small">City sequence only. Not street navigation or a confirmed train route.</T>
      {trip.days.map((day, dayIndex) => <Panel key={day.date}>
        <T kind="card">{formatDayTitle(dayIndex, day.date, language)} · {cities[day.city].name}</T>
        {day.stops.map(id => {
          const stop = catalog.find(place => place.id === id);
          return stop && <Button key={id} mode="plain" icon="pin" onPress={() => onPlace(stop)}>{stop.name}</Button>;
        })}
      </Panel>)}
    </>}
    {tab === 'checklist' && <View style={common.stack}>
      <View style={[common.row,depth.card,{borderRadius:20,padding:16,backgroundColor:palette.paper,gap:17}]}>
        <ReadinessRing done={done} total={tasks.length}/>
        <View style={{flex:1,gap:4}}>
          <T kind="heading">China Ready</T>
          <T kind="small">{done} of {tasks.length} tasks complete</T>
        </View>
      </View>
      {stages.map(([key, title]) => {
        const group = tasks.filter(task => task.stage === key);
        const count = group.filter(task => trip.checked.includes(task.id)).length;
        return <View key={key} style={common.stack}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: key === stage }} onPress={() => { setStage(key === stage ? null : key); setTask(undefined); }}
            style={[common.row, { minHeight: 48 }]}>
            <Icon name={count === group.length ? 'check' : key === stage ? 'minus' : 'plus'} />
            <T kind="card" style={{ flex: 1 }}>{title}</T>
            <T kind="small">{count}/{group.length}</T>
          </Pressable>
          {key === stage && group.map(task => {
            const checked = trip.checked.includes(task.id);
            const visible = task.id === (selectedTask ?? group.find(item => !trip.checked.includes(item.id))?.id);
            return <Panel key={task.id}>
              <View style={common.row}>
                <Pressable accessibilityRole="checkbox" accessibilityLabel={language === 'zh' ? '完成：' + translate(task.label) : 'Complete: ' + task.label}
                  accessibilityState={{ checked }} aria-checked={checked} onPress={() => { setTask(undefined); setStage(count + 1 === group.length && !checked ? undefined : key); onToggle(task.id); }}
                  style={{ minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ borderWidth: 1, borderColor: palette.green, borderRadius: 7, width: 24, height: 24, backgroundColor: checked ? palette.green : palette.paper, alignItems: 'center', justifyContent: 'center' }}>
                    {checked && <Icon name="check" color="#fff" size={16} />}
                  </View>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: visible }} onPress={() => setTask(visible ? '' : task.id)}
                  style={[common.row, { flex: 1, minHeight: 44 }]}>
                  <T kind="card" style={{ flex: 1 }}>{task.label}</T><Icon name={visible ? 'minus' : 'plus'} size={15} />
                </Pressable>
              </View>
              {visible && <>
                <T>{task.detail}</T>
                {task.url && <Button mode="plain" icon="external" onPress={() => openUrl(task.url!)}>{task.link ?? 'Open guide'}</Button>}
                {task.id.startsWith('hotel-') && <Button mode="soft" icon="bed" onPress={() => {
                  setSelected(trip.days.findIndex(item => 'hotel-' + item.city === task.id)); onTab('today');
                }}>Hotel address</Button>}
              </>}
            </Panel>;
          })}
        </View>;
      })}
    </View>}
    {tab === 'today' && <View key={day.date} style={common.stack}>
      <View style={[common.row, { justifyContent: 'space-between' }]}>
        <IconButton name="left" label="Previous day" disabled={index === 0} onPress={() => setSelected(index - 1)} />
        <View style={{ flex: 1, alignItems: 'center' }}>
          <T kind="label">{active ? 'Today' : phase === 'past' ? 'Trip recap' : 'Day preview'} · {cities[day.city].name}</T>
          <T raw kind="card">{formatDate(day.date, true, language)}</T>
        </View>
        <IconButton name="right" label="Next day" disabled={index >= trip.days.length - 1} onPress={() => setSelected(index + 1)} />
      </View>
      {stop && day.date>=date && <Panel style={{gap:0,padding:0,overflow:'hidden'}}>
        <Pressable accessibilityRole="button" onPress={()=>onPlace(stop)}
          style={{minHeight:compact?118:157,justifyContent:'flex-end',padding:16,backgroundColor:palette.forest,gap:4}}>
          <SightArt place={stop} hero/>
          <PhotoShade strong id="nextStop"/>
          <T kind="label" style={{color:'#FFF'}}>{active?'Next stop':'First planned stop'} · {stop.minutes} min</T>
          <View style={common.row}><T kind="heading" style={{flex:1,color:'#FFF'}}>{stop.name}</T><Icon name="chevron" color="#fff"/></View>
        </Pressable>
        <View style={{padding:14,gap:9}}>
          {!!leg && <T kind="small">{cities[leg.from].name} → {cities[leg.to].name} · {leg.estimate}</T>}
          <T raw selectable kind="card">{destination(stop.id,stop.address)}</T>
          {stop.reservation && <T kind="small" style={{color:palette.warning}}>Check your reservation before leaving.</T>}
          <View style={[common.row,{gap:6}]}>
            <Button icon="navigate" style={{flex:1,paddingHorizontal:6}} onPress={()=>setNavigation(true)}>Navigate</Button>
            <Button mode="soft" style={{flex:1,paddingHorizontal:6}} onPress={()=>onShow(stop.name,'请带我去 '+destination(stop.id,stop.address)+'，谢谢！')}>Show to driver</Button>
          </View>
          {active && <Button style={{alignSelf:'center'}} mode="plain" icon="check" onPress={()=>onVisit(stop.id)}>Mark visited</Button>}
        </View>
        {navigating && <Navigate address={destination(stop.id,stop.address)}
          from={prevStop?destination(prevStop.id,prevStop.address):undefined} {...{openUrl,onCopy}} onClose={()=>setNavigation(false)}/>}
      </Panel>}
      {!stop && leg && <Panel>
        <T kind="label">Intercity travel</T>
        <T kind="heading">{cities[leg.from].name} → {cities[leg.to].name}</T>
        <T>{leg.estimate}</T><T kind="small">Confirm the actual route and times on your ticket.</T>
        <Button icon="train" onPress={()=>openUrl(sources.train)}>Open 12306 in English</Button>
      </Panel>}
      {active && !!day.stops.length && day.stops.every(id => trip.visited?.includes(id)) && <T kind="label">All planned stops visited</T>}
      {active && day.stops.some(id => trip.visited?.includes(id)) &&
        <Button mode="plain" onPress={() => onVisit(trip.visited!.filter(id => day.stops.includes(id)).at(-1)!)}>Undo last visit</Button>}
      {index === 0 && phase !== 'past' && <Panel>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showArrival }} onPress={() => setShowArrival(!showArrival)} style={[common.row, { minHeight: 44 }]}>
          <Icon name="plane" /><T kind="card" style={{ flex: 1 }}>First hour in China</T><Icon name={showArrival ? 'minus' : 'plus'} />
        </Pressable>
        {showArrival && <>
          <T>1 · Test mobile data and keep your booking open offline.</T>
          <T>2 · Check your payment method and a backup before leaving.</T>
          <T>3 · Confirm your pickup point and show your hotel address.</T>
          <T kind="small">{cities[day.city].airport}</T>
        </>}
      </Panel>}
      <View style={common.wrap}>
        <Button mode="soft" icon="help" onPress={() => onRescue(stay)}>Travel help</Button>
        <Button mode="plain" icon="translate" onPress={onPhrases}>Translation</Button>
      </View>
      <Forecast key={day.date} {...{trip,index,catalog}} apply={applyWeather}/>
      <StayCard key={day.city} value={stay} save={value => onStay(day.city, value)} show={onShowAddress} />
      <DayCard {...{ trip, index, catalog, onPlace, onSwap, openUrl, compact, onCopy }} {...dayEdit} />
    </View>}
  </View>;
}

export function AddStopSheet({ trip, dayIndex, catalog, onClose, onAdd }: {
  trip: Trip; dayIndex: number; catalog: Place[]; onClose: () => void; onAdd: (id: string) => void;
}) {
  const options = availableStopsForDay(trip, dayIndex, catalog);
  return <Sheet title="Add stop" onClose={onClose}>
    {!options.length && <T>All available stops in this city are already in your trip.</T>}
    {options.map(place => <Panel key={place.id}>
      <T kind="card">{place.name}</T>
      <T kind="small">{place.zone} · {place.price}</T>
      {place.closed && <T kind="small" style={{ color: palette.orange }}>{seasonFits(place, trip.days[dayIndex]!.date) ? 'Usually closed on this weekday. Check opening hours before visiting.' : 'Outside the winter season. Choose another sight.'}</T>}
      {!place.closed && !place.fits && <T kind="small">Not enough time or outside this area. Try swapping a stop.</T>}
      {!place.closed && place.fits && <Button mode="soft" icon="plus" onPress={() => onAdd(place.id)}>Add to day</Button>}
    </Panel>)}
  </Sheet>;
}

export function AddNoteSheet({ onClose, onAdd }: { onClose: () => void; onAdd: (title: string, note: string) => void }) {
  const [title, setTitle] = useState('');
  const [note, setNote] = useState('');
  const t = useTranslate();
  return <Sheet title="Add note" onClose={onClose}>
    <T kind="label">Title</T>
    <TextInput value={title} onChangeText={setTitle} accessibilityLabel={t('Title')} maxLength={100} style={common.input} />
    <T kind="label">Note (optional)</T>
    <TextInput value={note} onChangeText={setNote} accessibilityLabel={t('Note (optional)')} maxLength={500} multiline
      style={[common.input, { minHeight: 84, paddingVertical: 9 }]} />
    <Button icon="check" disabled={!title.trim()} onPress={() => onAdd(title, note)}>Save note</Button>
  </Sheet>;
}

export function SwapSheet({ trip, dayIndex, stopId, catalog, onClose, onChange, onMove }: {
  trip: Trip; dayIndex: number; stopId: string; catalog: Place[];
  onClose: () => void; onChange: (replacement?: string) => void; onMove: (offset: -1 | 1) => void;
}) {
  const options = replacements(trip, dayIndex, stopId, catalog);
  const day = trip.days[dayIndex];
  const position = day?.stops.indexOf(stopId) ?? -1;
  return <Sheet title="Edit this stop" detail="Reorder the day or pick an alternative that fits." onClose={onClose}>
    {day && day.stops.length > 1 && <View style={common.wrap}>
      <Button mode="outline" disabled={position <= 0} onPress={() => onMove(-1)}>Move earlier</Button>
      <Button mode="outline" disabled={position >= day.stops.length - 1} onPress={() => onMove(1)}>Move later</Button>
    </View>}
    {options.length === 0 && <T>No unused stops fit this day. You can leave time free or adjust your trip.</T>}
    {options.map(place => <Panel key={place.id}><T kind="card">{place.name}</T>
      <T kind="small">{place.zone} · {place.price} · {place.minutes} minutes</T>
      <Button mode="soft" icon="check" onPress={() => onChange(place.id)}>{'Choose ' + place.name}</Button></Panel>)}
    <Button mode="outline" onPress={() => onChange()}>Leave this time free</Button>
  </Sheet>;
}
