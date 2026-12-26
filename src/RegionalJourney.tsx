import {useHiddenHelper} from './providerChoice';
import {finishedVisits} from './tripCompletion';
import {useTripReview} from './tripReview';
import {recordTrip} from './diagnostics';
import {DepartureReminder} from './DepartureReminder';
import {regionSchedule} from './savedSchedule';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {calm, usePast} from './motion';
import {barHeight,desktopHeight,PageBar} from './Shell';
import {Converted} from './MoneyDisplay';
import {useContext,useEffect,useMemo,useRef,useState,type ComponentRef} from 'react';
import {Platform,Pressable,ScrollView,useWindowDimensions,View} from 'react-native';
import {groupLabel} from './CostSummary';
import {tripRange} from './dates';
import {useLanguage,useTranslate} from './language';
import {hubTitle,type TripSource} from './tripHub';
import {RenameTrip} from './RenameTrip';
import {OfflineGuide} from './OfflineGuide';
import {LinkSheet} from './LinkSheet';
import {chinaDate} from './planner';
import {guidePage} from './preview';
import {changeSummary} from './regionChoices';
import {regionEstimate,money} from './regionBudget';
import {TripExport} from './TripExport';
import {StopArt} from './StopArt';
import {RegionCost,regionalDuration,RegionSettings,RegionStops,RegionWarnings} from './RegionOptions';
import {baseName,dayLabel,defaultRegionPlan,regionalGuide,recommendedPlan,regionalDays,routeBases,visitName,type RegionalPreferences,type RegionId} from './regionPlan';
import {regionBookingDays} from './bookingDays';
import {RegionalNow} from './RegionalNow';
import {BookingWallet} from './BookingWallet';
import {SpendingSheet} from './SpendingSheet';
import type {SpendBook} from './spending';
import type {Booking,BookingContext} from './bookings';
import {matchingAddresses,RegionalConflict,type LocalAddresses,readRegionFragment,readRegionPlans,regionFragment,removeRegionPlan,saveRegionPlan} from './regionStore';
import {completedFor,regionalTasks} from './regionTasks';
import {lazyPage} from './lazyPage';
import {useDayPage} from './useDayPage';
import {readDayTimes,type DayTimes} from './dayTiming';
import {RegionalHotels,RegionalMapView,RegionalPrep,RegionalTimeline,TravelNotes} from './RegionalItinerary';
import {Bleed,Button,common,GroupedList,HeroHeader,Icon,IconButton,ListRow,Panel,palette,SegmentedControl,Sheet,StickyBottomBar,T} from './ui';

const DayPage=lazyPage(()=>import('./DayPage').then(m=>m.DayPage),true);
const tabs=['Days','Map','Stays','Prepare'] as const;
export type RegionTab=typeof tabs[number];
type Modal='rename'|'today'|'advice'|'export'|'spending'|'reservations'|'offline'|'settings'|'stops'|'menu'|'share'|'guideLink'|'delete'|'replace'|'travel';
// Ephemeral screen state. Never serialized into route links or browser history.
export type JourneyDraft={plan:RegionalPreferences;tab:RegionTab;active:number;done:string[];times?:DayTimes;savedAt?:number;hash:string;sample:boolean};
type Props={onRename:(source:TripSource,name:string)=>TripSource|undefined;id:RegionId;hash:string;shared?:boolean;onTeam:()=>void;onAsk:(text:string,plan:RegionalPreferences,saved:boolean)=>void;
  resume?:JourneyDraft;onDraft:(value:JourneyDraft)=>void;initialOptions?:boolean;initialTab?:RegionTab;openToday?:boolean;openDate?:string;openStop?:number;preview?:RegionalPreferences;favorite:boolean;
  onBack:()=>void;onFavorite:()=>void;onTrips:()=>void;onRegion:()=>void;onSaved:()=>void;onToolkit:()=>void;
  onHelp:(topic:'visa'|'Payments'|'Connectivity'|'Transport')=>void;onCopy:(value:string)=>void;onShow:(en:string,zh:string)=>void;openUrl:(url:string)=>void;
  onCoverScroll?:(y:number)=>void;notify:(message:string)=>void;modalOpen:boolean;reviewBlocked:boolean;
};

export function RegionalJourney({onRename,id,hash,shared,onTeam,onAsk,resume,onDraft,initialOptions,initialTab,openToday,openDate,openStop,preview,favorite,onBack,onFavorite,onTrips,onRegion,onSaved,onToolkit,
  openUrl,onShow,onCopy,onHelp,notify,modalOpen,reviewBlocked,onCoverScroll}:Props) {
  const hidden=useHiddenHelper();
  const translate=useTranslate();
  const lang=useLanguage(),zh=lang==='zh';
  const {width}=useWindowDimensions(),wide=width>=900;
  const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
  const tabBody=useRef<ComponentRef<typeof View>>(null);
  const layout=useRef({row:0,body:0});
  const switching=useRef(false);
  const [saved,setSaved]=useState(()=>readRegionPlans()[id]);
  const current=resume?.plan.id===id&&resume.hash===hash&&resume.savedAt===saved?.updated?resume:undefined;
  const [received,setReceived]=useState(()=>readRegionFragment(hash,id)??(shared?preview:undefined));
  const [sample,setSample]=useState(()=>current?.sample??(!received&&!saved&&(!preview||preview.start===recommendedPlan(id,preview.order).start)));
  const [plan,setPlan]=useState<RegionalPreferences>(()=>current?.plan??received??preview??saved?.plan??recommendedPlan(id));
  const [done,setDone]=useState<string[]>(()=>current?.done??(received?[]:completedFor(plan,saved?.done??[])));
  const days=useMemo(()=>regionalDays(plan),[plan]);
  const savedTimes=useMemo(()=>saved?.times?readDayTimes(saved.times,regionalDays(saved.plan).map(d=>d.date)):undefined,[saved]);
  const [times,setTimes]=useState<DayTimes|undefined>(()=>current?.times??(!received&&saved&&regionFragment(saved.plan)===regionFragment(plan)?savedTimes:undefined));
  const [focusStay,focusHotel]=useState<string>();
  const [tab,select]=useState<RegionTab>(current?.tab??initialTab??'Days');
  const [active,pick]=useState(current?.active??plan.order[0]!);
  useEffect(()=>{onDraft({plan,tab,active,done,times,savedAt:saved?.updated,hash,sample})},[plan,tab,active,done,times,saved,hash,sample,onDraft]);
  const [sheet,open]=useState<Modal | undefined>(initialOptions ? 'menu' : undefined);
  const [day,detail]=useDayPage('region/'+id,days.length,()=>{
    if(current||received||(!preview&&!saved)||(preview&&!openDate))return;
    const date=openDate??chinaDate();
    const i=days.findIndex(d=>openStop!==undefined?d.picks.includes(openStop):!!(openDate||openToday)&&d.date===date);
    return i>=0?i:undefined;
  });
  const [blocked,storageError]=useState(false);
  const [conflict,changed]=useState(false);
  const [invalidLink,dismiss]=useState(()=>hash.startsWith('#journey=')&&!received);
  const [selectedDay, setSelectedDay] = useState<number>();
  const bleed=useContext(Bleed);
  const compact=bleed.x>0,insets=useSafeAreaInsets();
  const [past,onPast]=usePast(230);
  const guide=regionalGuide(id);
  const {data,region}=guide;
  const bases=routeBases(days);
  const cost=regionEstimate(plan,days);
  const daysText=regionalDuration(days.length,zh);
  const title=zh?region.chinese:region.name;
  const names=bases.map(i=>baseName(data.bases[i]!,lang)).join(' → ');
  const recommendation=defaultRegionPlan(id,plan.start);
  const custom=recommendation.order.join()!==plan.order.join();
  const same=!!saved&&regionFragment(saved.plan)===regionFragment(plan)&&!received;
  // Today is a native modal. Wait for its dismissal and discard the event
  // on undo, a changed plan, an error or another sheet taking its place.
  const finished = useRef(false);
  const unsafe = reviewBlocked || blocked || conflict || !same || day!==undefined;
  const review = useTripReview(unsafe || !!sheet);
  useEffect(()=>{
    if (finished.current && !sheet && !unsafe) review();
    if (sheet!=='today' || unsafe) finished.current=false;
  },[sheet,unsafe]);
  function markVisits(visits:string[]) {
    finished.current=false;
    if (!persist(done,undefined,undefined,undefined,visits) || unsafe) return;
    const planned=days.map(d=>({date:d.date,stops:d.picks.map(i=>d.date+'/'+i)}));
    finished.current=finishedVisits(planned,today,saved?.visits??[],visits);
  }
  const localTitle=same&&saved.name?hubTitle({kind:'region',item:saved},zh,translate):title;
  const synced=same&&done.join()===saved.done.join();
  const today=chinaDate(),end=days.at(-1)!.date;
  const todayIndex=days.findIndex(day=>day.date===today);
  const todayDay = days[todayIndex];
  const nextStop = todayDay?.picks.find(i => !saved?.visits?.includes(today + '/' + i));
  const tasks=regionalTasks(plan,lang);
  const pending=tasks.find(task => !done.includes(task.id));
  const overview=same && tab==='Days';
  const actionLabel=synced&&!conflict?'View trips':saved?'Update trip':'Save to Trips';
  const orderId=id==='bj'&&plan.order.includes(2)?2:plan.order.includes(0)?0:plan.order[0]!;
  const differentStops=custom&&(plan.order.length!==recommendation.order.length||plan.order.some(i=>!recommendation.order.includes(i)));
  const summary=differentStops?plan.order.length===1?visitName(regionalGuide(id).stops[plan.order[0]!]!,lang):
    (zh?'自选路线':'Your custom route'):(zh?data.titleZh:data.title);
  const caption=names===title?undefined:names;
  const reservations:BookingContext|undefined=same&&!conflict?{
    days:regionBookingDays(plan,lang),items:saved?.bookings??[],commit:items=>persist(done,undefined,items)
  }:undefined;
  const props={plan,onShow,onCopy,openUrl,addresses:same?saved?.addresses:undefined};
  const dismissSheet=()=>open(undefined);
  function revealTabs(){
    let y=layout.current.row+layout.current.body;
    if(Platform.OS==='web'&&scroll.current&&tabBody.current instanceof HTMLElement){
      // Switching out of the saved overview moves the tabs without necessarily
      // resizing them. ResizeObserver alone can leave the previous offset here.
      const viewport:unknown=scroll.current.getScrollableNode();
      if(viewport instanceof HTMLElement)
        y=viewport.scrollTop+tabBody.current.getBoundingClientRect().top-viewport.getBoundingClientRect().top;
    }
    scroll.current?.scrollTo({y:Math.max(0,y-(compact?insets.top+barHeight:desktopHeight)-12),animated:false});
  }
  useEffect(()=>{
    if(!switching.current&&tab==='Days')return;
    switching.current=false;
    // Let native layout and web ResizeObserver report the new tab height.
    let frame=requestAnimationFrame(()=>{
      revealTabs();
      frame=requestAnimationFrame(revealTabs);
    });
    return ()=>cancelAnimationFrame(frame);
  },[tab]);
  function switchTo(t:RegionTab,reset=false){
    if(t===tab&&reset)requestAnimationFrame(revealTabs);
    switching.current=t!==tab;
    select(t);
    dismissSheet();
    detail(undefined);
  }
  function apply(next:RegionalPreferences){
    if(next.start!==plan.start)setSample(false);
    setTimes(saved&&regionFragment(saved.plan)===regionFragment(next)?savedTimes:undefined);
    setPlan(next);pick(next.order.includes(active)?active:next.order[0]!);
    setDone(completedFor(next,done));dismissSheet();detail(undefined);
    storageError(false);
  }
  function persist(next:string[],addresses?:LocalAddresses,bookings?:Booking[],spending?:SpendBook,visits?:string[],dayTimes=times){
    try{
      const local=received?saved?.bookings?.map(b=>({...b,dayKey:'review'})):bookings;
      const value=saveRegionPlan(plan,next,{expected:saved?.updated??null,times:dayTimes??{},addresses:received?{}:addresses,spending,bookings:local,visits:received?[]:visits});
      if(!saved)recordTrip();
      changed(false);setSample(false);setSaved(value);setDone(value.done);setReceived(undefined);storageError(false);
      if(!bookings&&!spending&&!visits)dismissSheet();
      onSaved();
      return true;
    }catch(error){
      if(error instanceof RegionalConflict){
        setSaved(readRegionPlans()[id]);changed(true);
        notify(zh?'本机已有更新，请先核对保存的版本。':'This trip changed elsewhere. Review the saved version.');
      }else{storageError(true);notify(zh?'存储不可用，未能保存。':'Storage unavailable. Unable to save.');}
      if((!bookings&&!spending)||error instanceof RegionalConflict)dismissSheet();
      return false;
    }
  }
  function toggle(task:string){
    const next=done.includes(task)?done.filter(i=>i!==task):[...done,task];
    setDone(next);
    if(same&&!conflict)persist(next);
  }
  function save(){
    if(synced&&!conflict){onTrips();return;}
    if(end<today){open('settings');return;}
    if(saved&&(!same||conflict)){open('replace');return;}
    if(persist(done))notify(zh?'已保存到“行程”，可离线查看。':'Saved in Trips on this device.');
  }
  const exportTrip=()=>open('export');
  const delta=saved?changeSummary(saved.plan,plan,zh):[];
  const settings=<Panel style={{gap:wide?12:8,paddingVertical:wide?16:12}}>
    <Pressable accessibilityRole="button" accessibilityHint={zh?'日期、人数与预算':'Dates, travellers and budget'}
      onPress={()=>open('settings')} style={({pressed})=>[common.row,{minHeight:54},pressed&&{opacity:.7}]}>
      <View style={{flex:1,gap:4}}>
        <View style={[common.row,{gap:8}]}>
          <Icon name="calendar" size={16}/><T raw kind="label" style={{flex:1}}>{tripRange(plan.start,end,lang)} · {groupLabel(plan.people,zh)}</T>
        </View>
        <T raw kind="card" style={{fontSize:width<365?16:17,lineHeight:24}}>
          {cost.requiresQuote?(zh?'请先向旅行社询价':'Tour quote needed'):money(cost.currency,cost.total,zh)+(zh?' 预估合计':' est. total')}
        </T>
        {!cost.requiresQuote&&<Converted total={cost.total} currency={cost.currency}/>}
        {plan.people>1&&!cost.requiresQuote&&<T raw kind="small">{money(cost.currency,cost.perPerson,zh)}{zh?' / 人':' per person'}</T>}
        {sample&&<T kind="small">Suggested dates · tap to change</T>}
      </View>
      <View style={{width:44,height:44,backgroundColor:palette.tint,borderRadius:22,alignItems:'center',justifyContent:'center'}}><Icon name="filters"/></View>
    </Pressable>
    {wide&&<Button style={{alignSelf:'stretch'}} icon={synced?'trip':'calendar'} onPress={save}>{actionLabel}</Button>}
  </Panel>;
  const controls=<View style={[common.row,{gap:8}]}>
    <View style={{flex:1}}>
      <T kind="heading" style={{fontSize:width<365?20:22}}>{tab==='Days'?'Your itinerary':tab==='Stays'?'Where to stay':tab==='Map'?'Route map':'Checklist'}</T>
    </View>
    {tab==='Days'&&!same&&<Button mode="plain" onPress={()=>open('stops')}>Edit stops</Button>}
    <IconButton round label="Trip options" name="more" onPress={()=>open('menu')}/>
  </View>;
  const advice = <Sheet title="Before you book" onClose={dismissSheet}>
    <T raw>{zh ? data.tipZh : data.tip}</T>
    {!differentStops && <>
      <T kind="label">Suggested route</T>
      <T raw>{zh ? data.ideaZh : data.idea}</T>
    </>}
    <T kind="small">{region.bestSeason}</T>
    <Button mode="plain" icon="external" onPress={() => openUrl(data.reference.url)}>{zh ? data.reference.zh : data.reference.en}</Button>
  </Sheet>;
  const notices=<>
    {(received||invalidLink)&&<Panel style={{gap:8}}>
      <T kind="card">{received?'Shared trip':'Link unavailable'}</T>
      <T raw>{invalidLink?(zh?'未能读取分享参数，当前展示本地或推荐行程。':'This link could not be read. Showing your saved or suggested route.'):
        (zh?'你正在预览共享行程，保存后才会写入这台设备。':'You are previewing a shared trip. It stays separate until you save it here.')}</T>
      <Button mode="plain" onPress={()=>{
        setReceived(undefined);dismiss(false);onSaved();
        apply(saved?.plan??recommendedPlan(id));setDone(saved?.done??[]);setSample(!saved);
      }}>{saved?'Show my saved trip':'Show recommended trip'}</Button>
    </Panel>}
    {conflict&&<T raw style={{color:palette.warning}}>{zh?'这台设备上的行程已有更新，请核对后再保存。':'This trip changed on this device. Review the saved version before updating.'}</T>}
    {saved&&(!same||conflict)&&!received&&!invalidLink&&<Button mode="soft" icon="reset" onPress={()=>{
      apply(saved.plan);changed(false);setSample(false);setDone(saved.done);onSaved();
    }}>Show my saved trip</Button>}
    {blocked&&<Panel style={{backgroundColor:palette.warningPale}}>
      <T kind="card" style={{color:palette.warning}}>Could not save on this device</T>
      <Button mode="soft" icon="download" onPress={exportTrip}>Download route</Button>
    </Panel>}
    {end<today&&<Button mode="soft" onPress={()=>open('settings')}>Past trip · choose new dates</Button>}
    {!same&&todayIndex>=0&&<Button mode="soft" icon="pin" onPress={()=>detail(todayIndex)}>Open today’s plan</Button>}
    {id === 'xz' && <T kind="label" style={{color: palette.warning}}>Check permit requirements</T>}
    {days[todayIndex]?.kind === 'transfer' && <T kind="small">Check the station on your ticket</T>}
    <RegionWarnings plan={plan} onChange={apply}/>
  </>;
  return <>
    <ScrollView ref={scroll} style={{flex:1}} scrollEventThrottle={32} automaticallyAdjustKeyboardInsets={Platform.OS==='ios'}
      onScroll={e=>{const y=e.nativeEvent.contentOffset.y;onPast(y);onCoverScroll?.(y)}} aria-hidden={modalOpen||!!sheet||day!==undefined} keyboardShouldPersistTaps="handled"
      contentContainerStyle={{width:'100%',maxWidth:1136,paddingHorizontal:bleed.x||24,paddingTop:bleed.top,gap:16,alignSelf:'center',paddingBottom:32}}>
      <HeroHeader title={summary} onBack={onBack}
        eyebrow={localTitle+' · '+daysText}
        subtitle={caption} rawSubtitle artwork={<StopArt stop={id+orderId} label={title}/>}
        actions={<>
          <IconButton round name="heart" selected={favorite} label={favorite?'Unsave route':'Save route'} onPress={onFavorite}/>

        </>}/>
      <View onLayout={e=>{layout.current.row=e.nativeEvent.layout.y}} style={{flexDirection:wide?'row-reverse':'column',gap:wide?20:12}}>
        <View style={[wide?{width:342}:undefined,{gap:12}]}>
          {overview ? <>
            <T raw kind="card">{tripRange(plan.start,end,lang)} · {groupLabel(plan.people,zh)}</T>
            {todayIndex >= 0 ? <GroupedList>
              <ListRow icon="navigate" title={zh ? '查看今天' : 'Open today'} subtitle={nextStop === undefined ? dayLabel(guide, days[todayIndex]!, lang) : visitName(guide.stops[nextStop]!, lang)}
                onPress={() => {setSelectedDay(undefined); open('today');}}/>
            </GroupedList> : end >= today && <GroupedList>
              <ListRow icon="checklist" title={zh ? '下一步' : 'Next to do'} subtitle={pending?.name ?? (zh ? '已完成出发清单' : 'Checklist complete')}
                onPress={() => switchTo('Prepare')}/>
            </GroupedList>}
            {wide && <Button icon="trip" onPress={save}>{actionLabel}</Button>}
          </> : settings}
          {notices}
          {wide && !overview && <Panel><RegionCost plan={plan}/></Panel>}
        </View>
        <View ref={tabBody} onLayout={e=>{layout.current.body=e.nativeEvent.layout.y}} style={[wide&&{flex:1,minWidth:0},{gap:12}]}>
          {!overview && <SegmentedControl options={tabs} value={tab} onChange={value=>{if(value==='Stays')focusHotel(undefined);switchTo(value)}}/>}
          {controls}
          {tab==='Days'&&<>
            <RegionalTimeline plan={plan} onDay={detail}/>
            <GroupedList>
              <ListRow icon="flag" title="Before you book" onPress={() => open('advice')}/>
              <ListRow icon="book" title="Regional guide" onPress={onRegion}/>
            </GroupedList>
          </>}
          {tab==='Map'&&<RegionalMapView {...props} active={active} onPick={(i,fromList)=>{pick(i);if(fromList)revealTabs()}} onDay={detail}/>}
          {tab==='Stays'&&<RegionalHotels {...props} areas={same?saved?.helper?.areas:undefined} done={done} toggle={toggle} firstStay={focusStay} onAddress={same&&!conflict?(key,text)=>persist(done,{...saved?.addresses,[key]:text}):undefined}
            onSettings={()=>open('settings')}/>}
          {tab==='Prepare'&&<>
            {(Platform.OS==='web'||!hidden)&&today<plan.start&&<DepartureReminder/>}
            <RegionalPrep onHelp={onHelp} plan={plan} openUrl={openUrl} done={done} toggle={toggle} stays={date=>{focusHotel(date);switchTo('Stays',true)}}
              onDay={detail} download={exportTrip}/>
            <GroupedList>
              <ListRow icon="download" title="Download route" onPress={exportTrip}/>
              {Platform.OS==='web'&&!!process.env.EXPO_PUBLIC_PAGES_BASE&&<ListRow icon="offline" title="Offline photos" subtitle={title} onPress={()=>open('offline')}/>}
              <ListRow icon="kit" title="Toolkit" onPress={onToolkit}/>
            </GroupedList>
          </>}
          {tab!=='Days'&&<Button mode="plain" onPress={()=>open('stops')}>Edit stops</Button>}
        </View>
      </View>
    </ScrollView>
    {compact&&<View aria-hidden={modalOpen||!!sheet||day!==undefined} style={{position:'absolute',top:0,left:0,right:0,height:0,zIndex:4}}>
      <PageBar title={title} shown={past} onBack={onBack} onTop={()=>scroll.current?.scrollTo({y:0,animated:!calm()})}/>
    </View>}
    {!wide&&<View aria-hidden={modalOpen||!!sheet||day!==undefined}>
      <StickyBottomBar label={actionLabel} icon={synced?'trip':'calendar'} onPress={save}/>
    </View>}
    {sheet === 'advice' && advice}
    {sheet === 'today' && reservations && saved && todayIndex >= 0 && <Sheet title="Today" onClose={dismissSheet} expanded>
      <RegionalNow live={{record: saved, index: todayIndex, mark: markVisits,
        openDay: date => {
          dismissSheet();
          if (date) detail(days.findIndex(day => day.date === date));
        }}} selected={selectedDay} onSelect={setSelectedDay} context={reservations}
        {...{onShow, openUrl}} onReservations={() => open('reservations')}/>
    </Sheet>}
    {sheet==='spending'&&reservations&&<SpendingSheet onClose={dismissSheet} context={{
      book:saved?.spending??{entries:[]},days:reservations.days,currency:cost.currency,people:plan.people,
      estimate:cost.requiresQuote?undefined:cost.total,commit:next=>persist(done,undefined,undefined,next)
    }}/>}
    {sheet==='reservations'&&reservations&&<BookingWallet context={reservations} onClose={dismissSheet}/>}
    {sheet==='settings'&&<RegionSettings plan={plan} onApply={p=>{setSample(false);apply(p)}} onClose={dismissSheet}/>}
    {sheet==='stops'&&<RegionStops plan={plan} onApply={apply} onClose={dismissSheet}/>}
    {sheet==='export'&&<TripExport source={{plan,done,times,...regionSchedule(same?saved:undefined)}} initial={todayIndex>=0?todayIndex:Math.max(0,days.findIndex(d=>d.picks.includes(active)))}
      onClose={dismissSheet} onOffline={()=>open('offline')}/>}
    {sheet==='offline'&&<OfflineGuide region={{id,name:localTitle}} onClose={dismissSheet}/>}
    {sheet==='travel'&&<Sheet title="Transport" onClose={dismissSheet}><TravelNotes {...props}/></Sheet>}
    {day!==undefined&&<DayPage onAsk={hidden?undefined:value=>onAsk(value,plan,same)} source={{plan,times,addresses:props.addresses,...regionSchedule(same?saved:undefined)}} index={day} onSelect={detail} onClose={()=>detail()}
      {...{reservations,openUrl}} done={same&&saved.visits?[...done,...saved.visits]:done} onApply={apply}
      onChange={next=>{
        if(!('plan' in next))return false;
        const sameRoute=regionFragment(next.plan)===regionFragment(plan);
        if(sameRoute&&same&&!conflict&&!persist(done,undefined,undefined,undefined,undefined,next.times??{}))return false;
        setTimes(next.times);
        if(!sameRoute){
          setPlan(next.plan);setDone(completedFor(next.plan,done));pick(next.plan.order[0]!);
          notify(zh?'路线草稿已更新，请在“行程”页保存。':'Route draft updated. Save it on the trip page.');
        }
        return true;
      }}
      onMap={i=>{pick(i);switchTo('Map',true)}}/>}
    {sheet==='rename'&&same&&!conflict&&<RenameTrip title={localTitle} onClose={dismissSheet} onSave={name=>{
      const result=onRename({kind:'region',item:saved},name);
      if(result?.kind!=='region')return false;
      setSaved(result.item);
      return true;
    }}/>}
    {sheet==='menu'&&<Sheet title="Trip options" onClose={dismissSheet} compact>
      <GroupedList>
        <ListRow icon="map" title="Map" onPress={() => switchTo('Map')}/>
        <ListRow icon="bed" title="Stays" onPress={() => {focusHotel(undefined); switchTo('Stays');}}/>
        <ListRow icon="checklist" title="Prepare" onPress={() => switchTo('Prepare')}/>
        <ListRow icon="calendar" title="Dates & budget" onPress={()=>open('settings')}/>
        {same&&!conflict&&<ListRow icon="file" title={zh?'重命名':'Rename'} onPress={()=>open('rename')}/>}
        <ListRow icon="route" title="Edit stops" onPress={()=>open('stops')}/>
        <ListRow icon="train" title="Getting around" onPress={()=>open('travel')}/>
        {reservations&&<ListRow icon="wallet" title={zh?'旅行支出':'Spending'} onPress={()=>open('spending')}/>}
        {reservations&&<ListRow icon="ticket" title={zh?'预订时间表':'Reservations'} onPress={()=>open('reservations')}/>}
        {!hidden&&<><ListRow icon="message" title={zh?'调整我的行程':'Change my trip'} onPress={()=>{dismissSheet();onAsk(zh?'帮我调整行程，':'Change my trip, ',plan,same)}}/>
        <ListRow icon="message" title="Ask about this trip" onPress={()=>{
          const context=title+' · '+tripRange(plan.start,end,lang)+' · '+groupLabel(plan.people,zh)+'\n'+
            days.map((d,i)=>(zh?'第'+(i+1)+'天':'Day '+(i+1))+' · '+dayLabel(guide,d,lang)).join('\n');
          dismissSheet();
          onAsk(context+'\n'+(zh?'请帮我审查换乘、行李和预约安排，列出最先要确认的三件事。':'Review these transfers, luggage and reservations. What are the first three things I should check?'),plan,same);
        }}/></>}
        <ListRow icon="people" title="Team sync" onPress={()=>{dismissSheet();onTeam()}}/>
        <ListRow icon="share" title="Share itinerary" onPress={()=>open('share')}/>
        <ListRow icon="globe" title="Share guide without dates" onPress={()=>open('guideLink')}/>
        <ListRow icon="download" title="Take your trip offline" onPress={exportTrip}/>
      </GroupedList>
      {saved&&<GroupedList>
        {!same&&<ListRow icon="reset" title="Show my saved trip" onPress={()=>{
          apply(saved.plan);setSample(false);setDone(saved.done);setReceived(undefined);onSaved();
        }}/>}
        <ListRow icon="trash" title="Remove saved trip" onPress={()=>open('delete')}/>
      </GroupedList>}
    </Sheet>}
    {(sheet==='share'||sheet==='guideLink')&&<LinkSheet route={sheet==='guideLink'} title={zh?data.titleZh:data.title} onCopy={onCopy} onClose={dismissSheet}
      url={guidePage('journey/'+id)+(sheet==='share'?regionFragment(plan):'')}/>}
    {saved&&(sheet==='delete'||sheet==='replace')&&<Sheet title={sheet==='delete'?'Remove saved trip?':'Update saved trip?'} onClose={dismissSheet} compact>
      <T raw kind="card">{title} · {saved.plan.start}</T>
      {sheet==='replace'&&delta.length>0&&<Panel style={{gap:8}}>
        {delta.map(value=><View key={value} style={common.row}><Icon name="switch" size={16}/><T raw style={{flex:1}}>{value}</T></View>)}
        {!cost.requiresQuote&&<T raw kind="label">{(zh?'新预算合计约 ':'New estimate · ')+money(cost.currency,cost.total,zh)}</T>}
      </Panel>}
      <T raw>{sheet==='delete'?(zh?'移除此行程和勾选记录。开启备份时，其他设备也会同步删除。外部订单不受影响。':'This removes the route and checklist, including synced copies when backup is on. It does not cancel reservations.'):
        (zh?'每个地区在本机保留一条行程。本次更新会替换原行程，变更日期与安排的待办需重新确认。':'This device keeps one plan per region. Updating replaces the previous plan. Recheck tasks affected by your changes.')}</T>
      {!!saved.spending?.entries.length&&(sheet==='delete'?
        <T raw style={{color:palette.warning}}>{zh?'本机的支出明细也会删除。':'Local expense records will also be deleted.'}</T>:
        <T raw kind="small">{zh?'保留原始支出及分摊记录。':'The original expenses and splits stay on this device.'}</T>)}
      {!!saved.bookings?.length&&<T raw style={{color:palette.warning}}>
        {sheet==='delete'?(zh?'本机预订时间也将移除。':'Your local reservation notes will be removed.'):
          (zh?'已记下的预订不会自动改期，请在更新后核对。':'Reservation times keep their original dates. Review them after updating.')}
      </T>}
      {sheet==='replace'&&Object.keys(saved.addresses??{}).length>Object.keys(received?{}:matchingAddresses(plan,saved.addresses)).length&&
        <T raw style={{color:palette.warning}}>{zh?'更新后未匹配的酒店地址将从本机移除，请提前留存。':'This update removes saved hotel addresses for replaced stays. Keep a copy first.'}</T>}
      <Button icon={sheet==='delete'?'trash':'check'} onPress={()=>{
        if(sheet==='replace'){if(persist(done))notify(zh?'行程已更新。':'Trip updated.');return;}
        try{removeRegionPlan(id,saved.updated);setSaved(undefined);setDone([]);onSaved();dismissSheet();notify(zh?'已从“行程”移除。':'Removed from Trips.');}
        catch(err){if(err instanceof RegionalConflict){setSaved(readRegionPlans()[id]);changed(true);}dismissSheet();notify(zh?'操作失败，请检查本机存储。':'Could not remove. Check device storage.');}
      }}>{sheet==='delete'?'Remove from Trips':'Replace saved trip'}</Button>
      <Button mode="plain" onPress={dismissSheet}>Cancel</Button>
    </Sheet>}
  </>;
}
