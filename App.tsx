import { Component, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Image, Text, BackHandler, Linking, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ToolGlyph } from './src/TravelArt';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import { Destinations, Explore, SavedList } from './src/Explore';
import type { TripTab } from './src/TripViews';
import { cities, type CityId, type Place } from './src/catalog';
import { addCustomItemToDay, addStopToDay, availableStopsForDay, buildTrip, defaultPreferences, formatDayTitle, moveStop, removeCustomItemFromDay, templatePreferences, tripRoute, tripTasks, type Preferences, type Trip } from './src/planner';
import { OfflineGuide } from './src/OfflineGuide';
import { infoLink, supportURL } from './src/endpoints';
import { Credits, Phrasebook, TravelKit } from './src/TravelKit';
import { AddNoteSheet, AddStopSheet, Planner, SwapSheet, TripViews } from './src/TripViews';
import { Button, common, depth, EmptyState, GroupedList, Icon, ListRow, palette, Sheet, StickyBottomBar, T, type IconName } from './src/ui';
import { applyContent, bundledVersion, contentUrl, decodePackage, fetchContent, type ContentPackage } from './src/updates';
import { LanguageContext, toChinese,type Language } from './src/language';
import { Journals } from './src/Journals';
import type {SpendingContext,SpendBook} from './src/spending';
import {regionEstimate} from './src/regionBudget';
import {estimateTrip,partyBreakdown} from './src/estimate';
import { FieldGuide, type GuideTopic } from './src/FieldGuide';
import { read, write, removeKeys } from './src/storage';
import { Rescue } from './src/Rescue';
import {Cloud} from './src/Cloud';
import {forgetSync,restoreAccount,useAccount} from './src/account';
import { TransferSheet } from './src/TransferSheet';
import { SheetNotice } from './src/ui';
import { missingStops, tripMoment } from './src/journey';
import { PreviewForm } from './src/PreviewForms';
import { readSharedTrip, tripLink, webPreview, publicLink } from './src/preview';
import { AIPlanner } from './src/AIPlanner';
import { emptyChat, type ChatSession } from './src/agent';
import { SurvivalSheet, type SurvivalTool } from './src/SurvivalTools';
import { canSpeakMandarin, speakMandarin } from './src/speech';
import {forgetMoney,moneyKey} from './src/moneyStore';
import {cityBookingDays,regionBookingDays} from './src/bookingDays';
import type {BookingContext} from './src/bookings';
import {saveRegionPlan,RegionalConflict} from './src/regionStore';
import { deleteTrip, loadTrips, persistTrips, saveTrip, TripsChanged, updateCityBookings, updateSpending, type TripsStore } from './src/tripsStore';
import { CityPage, resolveCity, type CitySection } from './src/CityPage';
import { PlacePage } from './src/PlacePage';
import { RegionPage } from './src/RegionPage';
import {phraseKey} from './src/conversation';
import {RegionalJourney,type JourneyDraft,type RegionTab} from './src/RegionalJourney';
import {RegionalShelf} from './src/RegionalShelf';
import {isRegionId,validRegionPreferences,type RegionalPreferences,type RegionId} from './src/regionPlan';
import {focusKey,loadFocus,tripHub,type HubTrip} from './src/tripHub';
import {TripPicker} from './src/TripPicker';
import {useChinaDate} from './src/useChinaDate';
import {readRegionPlans,regionPlanKey,hotelTonight} from './src/regionStore';
import {regionalSlug} from './src/travelLibrary';
import {listKey,savedDays} from './src/regional';
import { RoutesPage,type RouteBrowserState } from './src/RoutesPage';
import {RouteFinderSheet} from './src/RouteFinderSheet';
import type {FinderInput} from './src/routeFinder';
import { guideDefaults,RouteGuidePage,type GuideState } from './src/RouteGuidePage';
import { findRoute,routeId } from './src/routeGuide';
import { preservedAddresses,staysAt } from './src/overnights';
import { libraryKey,loadLibrary,rememberPage,saveLibrary,saveRoute,type TravelLibrary } from './src/travelLibrary';
import { RecentPages,SavedRoutes } from './src/LibraryViews';
import { LinkSheet } from './src/LinkSheet';
import { regions } from './src/regions';
import { decodeRoute, encodeRoute, routeUrl, type AppRoute, type PrimaryRoute } from './src/router';
import { loadFavorites, toggleFavoriteCity, toggleFavoritePlace } from './src/favorites';

type Screen = { route: AppRoute; journey?:{tab?:RegionTab;today?:boolean;date?:string;stop?:number;preview?:RegionalPreferences;shared?:boolean}; offset?:number; restoreSearch?:boolean; regionPick?:number; compareTo?:number; depth: number; plan?: { preferences: Preferences; tripId?: string; pins?: string[] }; citySection?: CitySection };
const browser = Platform.OS === 'web' && typeof window !== 'undefined';
const base = process.env.EXPO_PUBLIC_PAGES_BASE ?? '';
function screenFromLocation(): Screen {
  const path = location.pathname;
  const saved = history.state?.chinaAtlas as Screen | undefined;
  const route = decodeRoute(base && (path === base || path.startsWith(base + '/')) ? path.slice(base.length) : path);
  return {
    route, offset:saved?.offset,restoreSearch:saved?.restoreSearch,regionPick:route.name==='region'?saved?.regionPick:undefined, compareTo: route.name==='routes'?saved?.compareTo:undefined, depth: saved?.depth ?? 0, plan: route.name === 'plan' ? saved?.plan : undefined,
    journey:route.name==='journey'&&saved?.journey&&saved.route?.name==='journey'&&saved.route.id===route.id
      &&(!saved.journey.preview||validRegionPreferences(saved.journey.preview)&&saved.journey.preview.id===route.id)
      &&(!saved.journey.tab||['Days','Map','Prepare','Stays'].includes(saved.journey.tab))?saved.journey:undefined,
    citySection: route.name === 'city' ? saved?.citySection : undefined,
  };
}
type Dialog =
  | {type:'picker'}
  | {type:'finder'}
  | { type: 'clear' | 'transfer' | 'account' | 'offline' }
  | { type: 'rescue'; hotel?: string }
  | { type: 'rebuild'; next: Trip; id: string }
  | { type: 'search' | 'phrases' | 'credits' | 'favorites' | 'recent' | 'routeShare' }
  | { type: 'feedback' | 'share' | 'deleteTrip' }
  | { type: 'planning'; draft?: Trip }
  | { type: 'guide'; topic: GuideTopic }
  | { type: 'addPlace'; place: Place }
  | { type: 'phrase'; english: string; chinese: string; pinyin?: string }
  | { type: 'addStop' | 'addNote'; day: number }
  | { type: 'survival'; tool: SurvivalTool }
  | { type: 'swap'; day: number; id: string };

const nav: { page: PrimaryRoute; title: string; icon: IconName }[] = [
  { page: 'discover', title: 'Discover', icon: 'explore' },
  { page: 'trips', title: 'Trips', icon: 'trip' },
  { page: 'assistant', title: 'Assistant', icon: 'spark' },
  { page: 'toolkit', title: 'Toolkit', icon: 'kit' },
];
const contentKey = 'catalog-v1';

function readContent(): ContentPackage | undefined {
  try {
    const saved = read(contentKey);
    if (saved) return decodePackage(JSON.parse(saved));
  } catch {
    return undefined;
  }
}

function Atlas() {
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 945 || width/fontScale < 930;
  const smallBrand=width/fontScale<315;
  const iconOnly=width/fontScale<247;
  const [language, setLanguage] = useState<Language>(savedLanguage);
  function toggleLanguage() {
    const next = language === 'en' ? 'zh' : 'en';
    setLanguage(next);
    try { write('language', next); } catch { setMessage('Language changed for this session.'); }
  }
  const [screen, setScreen] = useState<Screen>(() => browser ? screenFromLocation() : { route: { name: 'discover' }, depth: 0 });
  const stack = useRef<Screen[]>([]);
  const route = screen.route;
  const page = route.name;
  // Memory only. Returning from a guide should not lose unsaved edits, and
  // the Back button must never reapply changes over a newer saved record.
  const journeyDrafts=useRef(new Map<number,JourneyDraft>());
  const [historyRevision,setHistoryRevision]=useState(0);
  const [tripTab, setTripTab] = useState<TripTab>('itinerary');
  const [trips, setTrips] = useState(loadTrips);
  const committedTrips=useRef(trips);
  const [recordRevision,refreshRecord]=useState(0);
  const [question,setQuestion]=useState('');
  const [chat, setChat] = useState<ChatSession>(emptyChat);
  const [regionalChat,setRegionalChat]=useState<ChatSession>(emptyChat);
  const {epoch}=useAccount();
  useEffect(()=>{void restoreAccount()},[]);
  useEffect(()=>{if(epoch){setChat(emptyChat);setRegionalChat(emptyChat)}},[epoch]);
  const [volatile, setVolatile] = useState(false);
  const localDate=useChinaDate();
  const [regionRevision,reloadPlans]=useState(0);
  const [selection,setSelection]=useState(loadFocus);
  const localPlans=useMemo(()=>readRegionPlans(),[regionRevision,page]);
  const regionalRecords=useMemo(()=>Object.values(localPlans),[localPlans]);
  const hub=useMemo(()=>tripHub(trips,localPlans,localDate,selection),[trips,localPlans,localDate,selection]);
  const focused=hub.focused;
  const activeTrip=focused?.kind==='city'?focused.item:undefined;
  const activeRegion=focused?.kind==='region'?focused.item:undefined;
  const trip=activeTrip?.trip;
  const [content, setContent] = useState(readContent);
  const [favorites, setFavorites] = useState(loadFavorites);
  const [library,setLibrary]=useState(loadLibrary);
  const routeCache=useRef<RouteBrowserState|undefined>(undefined);
  const [finderInput,setFinderInput]=useState<FinderInput>();
  const [guideOptions,setGuideOptions]=useState<Record<string,GuideState>>({});
  const searchText=useRef('');
  const offset=useRef(0);
  const home=useRef({selection:0,card:0});
  const [dialogs, setDialogs] = useState<Dialog[]>([]);
  const [message, setMessage] = useState('');
  const [updating, setUpdating] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const catalog = useMemo(() => applyContent(content), [content]);
  const version = content && content.version > bundledVersion ? content.version : bundledVersion;
  const opened = dialogs.at(-1);
  const [shared, setShared] = useState(() => browser && location.hash.startsWith('#trip=')
    ? { trip: readSharedTrip(location.hash, applyContent(readContent())) } : undefined);
  const modalOpen = !!opened || !!shared;
  function closeShared() {
    history.replaceState(history.state, '', location.pathname + location.search);
    setShared(undefined);
  }
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 2700);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (Platform.OS === 'web') { document.title = language === 'zh' ? 'China Atlas · 中国自由行' : 'China Atlas — Plan your China trip'; document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en'; }
  }, [language]);
  useEffect(() => {
    if (!browser) return;
    function onPopState() {
      const previous=screenFromLocation();
      setHistoryRevision(n=>n+1);
      setDialogs(previous.restoreSearch && searchText.current ? [{type:'search'}]:[]);
      setScreen(previous);
      setShared(location.hash.startsWith('#trip=') ? { trip: readSharedTrip(location.hash, applyContent(readContent())) } : undefined);
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useEffect(() => {
    const y=screen.offset??0;
    offset.current=y;
    scroll.current?.scrollTo({y,animated:false});
    if(y){
      const frame=requestAnimationFrame(()=>scroll.current?.scrollTo({y,animated:false}));
      return ()=>cancelAnimationFrame(frame);
    }
  }, [route, screen.depth]);

  function goto(next: AppRoute, plan?: Screen['plan'], replace = false, compareTo?:number, regionPick?:number,journey?:Screen['journey']) {
    setDialogs([]);
    setMessage('');
    if (!replace && !plan && !journey && encodeRoute(route) === encodeRoute(next)) return;
    if(next.name==='routes')routeCache.current=undefined;
    const entry = { route: next, compareTo, regionPick,journey, depth: screen.depth + (replace ? 0 : 1), plan };
    for(const depth of journeyDrafts.current.keys())if(depth>=entry.depth||depth<entry.depth-32)journeyDrafts.current.delete(depth);
    const previous={...screen,offset:offset.current,restoreSearch:opened?.type==='search'};
    if (browser) {
      if(!replace)history.replaceState({...history.state,chinaAtlas:previous},'');
      if (replace) history.replaceState({ ...history.state, chinaAtlas: entry }, '', routeUrl(next));
      else history.pushState({ chinaAtlas: entry }, '', routeUrl(next));
    } else if (!replace) stack.current.push(previous);
    setScreen(entry);
  }
  function back() {
    if (browser && screen.depth > 0) { history.back(); return; }
    const previous = stack.current.pop();
    if (previous) { setDialogs(previous.restoreSearch&&searchText.current?[{type:'search'}]:[]); setScreen(previous); return; }
    if (route.name === 'journey') {goto({name:'region',id:route.id},undefined,true);return;}
    if (route.name === 'route') {goto({name:'routes'},undefined,true);return;}
    if (route.name === 'place') {
      const city = catalog.find(place => place.id === route.id)?.city;
      if (city) { goto({ name: 'city', key: city }, undefined, true); return; }
    }
    goto({ name: 'discover' }, undefined, true);
  }
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!screen.depth) return false;
      back();
      return true;
    });
    return () => subscription.remove();
  });
  function start(days = 7, selected?: CityId[]) {
    startPlan(defaultPreferences(days, selected));
  }
  function startPlan(preferences: Preferences) {
    goto({ name: 'plan' }, { preferences });
  }
  function selectCitySection(citySection: CitySection) {
    const entry = { ...screen, citySection };
    if (browser) history.replaceState({ ...history.state, chinaAtlas: entry }, '');
    setScreen(entry);
  }
  function edit() {
    if (activeTrip) goto({ name: 'plan' }, { preferences: activeTrip.trip.preferences, tripId: activeTrip.id });
  }
  function updateTrips(next: TripsStore, notice = '', requireSave=false) {
    const pending = { ...next, damaged: trips.damaged || next.damaged };
    try {
      persistTrips(pending,committedTrips.current);
      committedTrips.current={...next,damaged:false};
      setTrips({ ...next, damaged: false });
      setVolatile(false);
      if (notice) setMessage(notice);
      return true;
    } catch (error) {
      if(error instanceof TripsChanged){
        committedTrips.current=loadTrips();
        setTrips(committedTrips.current);
        setVolatile(false);
        refreshRecord(v=>v+1);
        setMessage(language==='zh'?'行程已在其他窗口更改，已重新加载。请核对后重试。':'Trips changed in another window. Review the refreshed trip and try again.');
        return false;
      }
      if(requireSave)return false;
      setTrips(pending);
      setVolatile(true);
      setMessage('Changes are visible here. Device storage is unavailable.');
      return false;
    }
  }
  function chooseTrip(key:string) {
    const value={key,date:localDate};
    setSelection(value);
    home.current.selection=0;
    try{write(focusKey,JSON.stringify(value))}catch{/* Current session still works. */}
  }
  function selectTrip(item:HubTrip){
    chooseTrip(item.key);
    setTripTab('itinerary');
    setDialogs([]);
    scroll.current?.scrollTo({y:0,animated:false});
    if(item.kind==='city'&&trips.activeId!==item.item.id)updateTrips({...trips,activeId:item.item.id});
  }
  function save(next: Trip, notice = '') {
    updateTrips(saveTrip(trips, next, activeTrip?.id), notice);
  }
  function openItinerary(next: Trip, replaceId?: string) {
    home.current.selection=0;
    setTripTab('itinerary');
    if(route.name==='trips')scroll.current?.scrollTo({y:0,animated:false});
    goto({ name: 'trips' },undefined,route.name==='plan');
    const saved=saveTrip(trips,next,replaceId);
    chooseTrip('city/'+saved.activeId);
    updateTrips(saved,'Itinerary saved on this device.');
  }
  function generate(preferences: Preferences, pins: string[]) {
    const next = buildTrip(preferences, catalog, pins);
    const missing = missingStops(next);
    if (missing.length) {
      const names = missing.map(id => catalog.find(place => place.id === id)?.name).join(', ');
      setMessage('Could not fit: ' + names + '. Check dates, city and pace or deselect a stop.');
      return;
    }
    const edited = trips.items.find(item => item.id === screen.plan?.tripId);
    const previous = edited?.trip;
    if (previous) {
      if(previous.costs){
        const {children,seniors}=partyBreakdown(preferences.people??1,previous.costs);
        next.costs={...previous.costs,children,seniors};
      }
      if(previous.visited)next.visited=previous.visited.filter(id=>next.days.some(day=>day.stops.includes(id)));
      next.stays=preservedAddresses(previous,next.days);
      const priorTasks = tripTasks(previous, catalog);
      next.checked = tripTasks(next, catalog).filter(task => previous.checked.includes(task.id) &&
        priorTasks.some(previous => previous.id === task.id && previous.detail === task.detail)).map(task => task.id);
      next.days = next.days.map(day => {
        const notes = previous.days.find(item => item.date === day.date && item.city === day.city)?.custom;
        return notes?.length ? { ...day, custom: notes } : day;
      });
    }
    if (edited) open({ type: 'rebuild', next, id: edited.id });
    else openItinerary(next);
  }
  function open(dialog: Dialog) { setMessage(''); setDialogs(previous => [...previous, dialog]); }
  function close() { setDialogs(previous => previous.slice(0, -1)); }
  function clearJourneyPreview(){
    if(!journey)return;
    const stored=readRegionPlans()[journey];
    reloadPlans(v=>v+1);
    if(stored)chooseTrip('region/'+journey);
    const next={...screen,journey:undefined};
    if(browser)history.replaceState({...history.state,chinaAtlas:next},'',location.pathname+location.search);
    setScreen(next);
  }
  const onJourney=(id:RegionId,preview?:RegionalPreferences,tab?:RegionTab,date?:string)=>goto({name:'journey',id},undefined,false,undefined,undefined,{tab,preview,date});
  const importRegion=(preview:RegionalPreferences)=>goto({name:'journey',id:preview.id},undefined,false,undefined,undefined,{preview,shared:true});
  const resumeJourney=(id:RegionId,prep?:boolean,today?:boolean)=>goto({name:'journey',id},undefined,false,undefined,undefined,{tab:prep?'Prepare':'Days',today});
  const onRegion = (id: string) => goto({ name: 'region', id });
  const onCity = (name: string) => goto({ name: 'city', key: resolveCity(name)?.city?.id ?? name });
  const onPlace = (place: Place) => goto({ name: 'place', id: place.id });
  const onPhrases = () => open({ type: 'phrases' });
  const concierge = process.env.EXPO_PUBLIC_CONCIERGE_EMAIL?.trim();
  const requestHelp = webPreview ? (draft?: Trip) => open({ type: 'planning', draft })
    : concierge && /^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(concierge) ? (draft?: Trip) => {
      const summary = draft ? tripRoute(draft.preferences).map(city => cities[city].name).join(' → ') + ' · ' + draft.days.length + ' days' : '';
      openUrl('mailto:' + concierge + '?subject=China%20Atlas%20trip%20request&body=' + encodeURIComponent(summary));
    } : undefined;
  const onShow = (english: string, chinese: string, pinyin?: string) => open({ type: 'phrase', english, chinese, pinyin });
  const onGallery = (name = '') => goto({ name: 'journals', city: name || undefined });
  const onSwap = (day: number, id: string) => open({ type: 'swap', day, id });
  const openUrl = (url: string) => {
    Linking.openURL(url).catch(() => setMessage('This link could not open. Check your connection and try again.'));
  };
  const onCopy = (value: string) => {
    Clipboard.setStringAsync(value).then(result => setMessage(result ? 'Copied to clipboard.' : 'Select the text to copy it.'))
      .catch(() => setMessage('Select the text to copy it.'));
  };
  const sharePage = browser ? () => {
    const url = new URL(publicLink(route));
    Clipboard.setStringAsync(url.href).then(result => setMessage(result ? 'Link copied.' : 'This link could not be copied.'))
      .catch(() => setMessage('This link could not be copied.'));
  } : undefined;
  function favorite(kind: 'city' | 'place', id: string) {
    try {
      setFavorites((kind === 'city' ? toggleFavoriteCity : toggleFavoritePlace)(id, favorites));
    } catch {
      setMessage('Favorites could not be saved on this device.');
    }
  }
  const destination = route.name === 'city' ? resolveCity(route.key) : undefined;
  const place = route.name === 'place' ? catalog.find(item => item.id === route.id) : undefined;
  const journey=route.name==='journey'&&isRegionId(route.id)?route.id:undefined;
  const region = route.name === 'region' ? regions.find(item => item.id === route.id) : undefined;
  const guide=route.name==='route'?findRoute(route.id):undefined;
  const slug=guide?routeId(guide):'';
  const details=guide?guideOptions[slug]??guideDefaults(guide):undefined;
  const startGuide=()=>{
    if(!guide||!details)return;
    const {start,budget,people}=details;
    startPlan({...templatePreferences(guide),start,budget,people});
  };
  function changeLibrary(next:TravelLibrary,quiet=false){
    setLibrary(next);
    try{saveLibrary(next);}catch{
      if(!quiet)setMessage('Changes are visible here. Device storage is unavailable.');
    }
  }
  const bookmark=(id:string)=>changeLibrary(saveRoute(library,id));
  const visitedPath=destination?encodeRoute({name:'city',key:destination.city?.id??destination.name}):
    place||region||guide||journey?encodeRoute(route):'';
  useEffect(()=>{
    if(!visitedPath)return;
    const next=rememberPage(library,visitedPath);
    if(next!==library)changeLibrary(next,true);
  },[visitedPath]);
  const regional = page==='trips'?savedDays():{};
  const cityNights=page==='toolkit'?trips.items.flatMap(({trip:t})=>{
    const i=t.days.findIndex((d,n)=>d.date===localDate&&n<t.days.length-1);
    return i<0?[]:[{address:staysAt(t,i)}];
  }):[];
  const tonight=page==='toolkit'&&cityNights.length<2?hotelTonight(regionalRecords,localDate,cityNights[0]):undefined;
  const regionDraft=journeyDrafts.current.get(screen.depth);
  const canResume=(page==='assistant'||page==='toolkit')&&journeyDrafts.current.has(screen.depth-1);
  const deviceRegion=journey&&regionDraft?.plan.id===journey?regionDraft.plan:activeRegion?.plan;
  const shelf=activeRegion?<RegionalShelf record={activeRegion} onOpen={resumeJourney}/>:undefined;
  function changeLocalRegion(fields:{bookings?:BookingContext['items'];visits?:string[];spending?:SpendBook}){
    if(!activeRegion)return false;
    try{
      saveRegionPlan(activeRegion.plan,activeRegion.done,{...fields,expected:activeRegion.updated});
      reloadPlans(v=>v+1);return true;
    }catch(error){
      if(error instanceof RegionalConflict){
        refreshRecord(v=>v+1);reloadPlans(v=>v+1);
        setMessage(language==='zh'?'行程已在其他窗口更改，请核对后重试。':'Trip changed in another window. Review the refreshed trip and try again.');
      }else setMessage(language==='zh'?'无法存储，请检查设备空间。':'Could not save. Check device storage.');
      return false;
    }
  }
  const reservations:BookingContext|undefined=page!=='trips'&&page!=='assistant'?undefined:activeTrip?{
    items:activeTrip.bookings??[],days:cityBookingDays(activeTrip.trip,catalog,language),
    commit:items=>updateTrips(updateCityBookings(trips,activeTrip.id,items),'',true)
  }:activeRegion?{
    items:activeRegion.bookings??[],days:regionBookingDays(activeRegion.plan,language),
    commit:bookings=>changeLocalRegion({bookings})
  }:undefined;
  const spending=useMemo<SpendingContext|undefined>(()=>{
    if(!reservations)return;
    if(activeTrip){
      const {trip}=activeTrip;
      const estimate=estimateTrip(trip,catalog);
      return {people:estimate.people,book:activeTrip.spending??{entries:[]},currency:'CNY',
        estimate:estimate.preliminary?undefined:estimate.total,
        days:reservations.days.map((d,i)=>({date:d.date,name:d.name,local:trip.days[i]?.city==='hongkong'?'HKD':'CNY'})),
        commit:next=>updateTrips(updateSpending(trips,activeTrip.id,next),'',true)};
    }
    if(activeRegion){
      const {plan}=activeRegion;
      const estimate=regionEstimate(plan);
      return {people:plan.people,book:activeRegion.spending??{entries:[]},currency:estimate.currency,
        estimate:estimate.requiresQuote?undefined:estimate.total,
        days:reservations.days,commit:next=>changeLocalRegion({spending:next})};
    }
  },[page,activeRegion,activeTrip,trips,language,catalog]);
  const todayIndex=reservations?.days.findIndex(d=>d.date===localDate)??-1;
  const liveRegion=activeRegion&&todayIndex>=0?{
    record:activeRegion,index:todayIndex,mark:(visits:string[])=>changeLocalRegion({visits}),
    openDay:(date?:string)=>goto({name:'journey',id:activeRegion.plan.id},undefined,false,undefined,undefined,{tab:'Days',date}),
  }:undefined;
  const draftRegions=regions.filter(r=>regional[r.id]&&(!isRegionId(r.id)||!localPlans[r.id]));
  const city = destination?.city;
  const invalidDestination = (page==='journey'&&!journey) || (page === 'city' && !destination) || (page === 'place' && !place) || (page === 'region' && !region) || (page==='route'&&!guide);
  const addPlace = opened?.type === 'addPlace' ? opened.place : undefined;
  const matchingTrips = addPlace ? trips.items.filter(item => item.trip.days.some(day => day.city === addPlace.city)) : [];
  const eligibleTrips = matchingTrips.map(item => ({
    item, days: item.trip.days.flatMap((day, index) => addPlace && day.city === addPlace.city &&
      availableStopsForDay(item.trip, index, catalog).some(stop => stop.id === addPlace.id && !stop.closed && stop.fits) ? [{ day, index }] : []),
  })).filter(item => item.days.length > 0);
  function onToggle(id: string) {
    if (!trip) return;
    save({ ...trip, checked: trip.checked.includes(id) ? trip.checked.filter(item => item !== id) : [...trip.checked, id] });
  }
  function swap(replacement?: string) {
    if (opened?.type !== 'swap' || !trip) return;
    const { day, id } = opened;
    save({ ...trip, days: trip.days.map((item, position) => position === day ?
      { ...item, stops: item.stops.flatMap(stop => stop === id ? replacement ? [replacement] : [] : [stop]) } : item),
    mustSee: trip.mustSee?.filter(stop => stop !== id), visited: trip.visited?.filter(stop => stop !== id),
    checked: trip.checked.filter(item => item !== 'book-' + id && item !== 'book-' + replacement) },
    replacement ? 'Stop updated.' : 'Time freed up in your itinerary.');
    close();
  }
  async function refresh() {
    if (updating) return;
    setUpdating(true);
    try {
      const next = await fetchContent(version);
      if (next) {
        write(contentKey, JSON.stringify(next));
        setContent(next);
      }
      setMessage(next ? 'Offline guides updated.' : 'Your guides are up to date.');
    } catch {
      setMessage('Update unavailable. Your saved guides are ready to use.');
    } finally {
      setUpdating(false);
    }
  }

  function navigation(isBottom = false) {
    return nav.map(item => {
      const selected = page === item.page || (item.page === 'trips' && page === 'plan') ||
        (item.page === 'discover' && ['city', 'region', 'place', 'journals', 'routes','route'].includes(page));
      return <Pressable key={item.page} accessibilityRole="tab" aria-selected={selected} accessibilityState={{ selected }} onPress={() => page === item.page ? scroll.current?.scrollTo({ y: 0, animated: true }) : goto({ name: item.page })}
        style={({ pressed }) => [styles.navItem, isBottom && styles.mobileNav, selected && styles.navSelected, pressed && { opacity: .72,transform:[{scale:.97}] }]}>
        <Icon name={item.icon} size={isBottom ? 23 : 19} color={selected ? palette.green : palette.soft} />
        <T kind="label" style={{ color: selected ? palette.green : palette.soft, fontSize: isBottom ? (width<365?11:11.5) : 14,flexShrink:1,textAlign:'center', fontWeight: selected ? '700' : '500', letterSpacing: -.1 }}>
          {item.title}
        </T>
      </Pressable>;
    });
  }

  return <LanguageContext.Provider value={language}><SafeAreaView style={styles.root}>
    <StatusBar style="dark" />
    <View style={styles.header} aria-hidden={modalOpen}>
      <View style={[styles.headerInner, compact && { minHeight: 58, paddingHorizontal: width < 360 ? 10 : 16 }]}>
        <Pressable onPress={() => page === 'discover' ? scroll.current?.scrollTo({ y: 0, animated: true }) : goto({ name: 'discover' })} accessibilityRole="button" accessibilityLabel="China Atlas home" style={styles.brand}>
          <Image source={require('./assets/mark.png')} style={[styles.brandIcon,width<350&&{width:30,height:30}]} />
          {!iconOnly&&<T raw kind="heading" style={{ fontSize: width<350?16.5:compact?20:23, lineHeight: 27, letterSpacing: -.65,
            flexShrink:1 }}>{smallBrand?'Atlas':'China Atlas'}</T>}
        </Pressable>
        {!compact && <View style={styles.nav} accessibilityRole="tablist">{navigation()}</View>}
        <View style={[common.row, { gap: compact ? 1 : 8 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={language === 'zh' ? '翻译' : 'Translate'} onPress={onPhrases}
            style={({ pressed }) => [styles.utility, pressed && styles.pressed]}>
            <Icon name="translate" size={21} color={palette.ink} />{width >= 1060 && <T kind="label" style={{color:palette.ink}}>Translate</T>}
          </Pressable>
          <Pressable accessibilityRole="button" onPress={toggleLanguage}
            style={({ pressed }) => [styles.utility, pressed && styles.pressed]}>
            {!compact && <Icon name="globe" size={18} color={palette.ink}/>}
            <T kind="label" raw style={{ color: palette.ink, fontSize: 14 }}>{language === 'zh' ? 'EN' : '中文'}</T>
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={language === 'zh' ? '账户和设置' : 'Account and settings'}
            onPress={() => open({type:'account'})} style={({ pressed }) => [styles.utility, pressed && styles.pressed]}>
            <Icon name="account" size={25} color={palette.ink}/>
          </Pressable>
        </View>
      </View>
    </View>
    {journey?<SheetNotice.Provider value={message}>
      <RegionalJourney key={journey+'-'+screen.depth+'-'+historyRevision} resume={regionDraft} id={journey} shared={screen.journey?.shared}
        onTeam={()=>open({type:'account'})} onAsk={(value,regional)=>{
          setRegionalChat({lines:[],regional});setQuestion(value);goto({name:'assistant'});
        }}
        onDraft={value=>{journeyDrafts.current.set(screen.depth,value)}} hash={browser?location.hash:''} initialTab={screen.journey?.tab} openToday={screen.journey?.today} openDate={screen.journey?.date} openStop={screen.journey?.stop} preview={screen.journey?.preview}
        favorite={library.saved.includes(regionalSlug(journey))} onFavorite={()=>bookmark(regionalSlug(journey))}
        onBack={back} onTrips={()=>{chooseTrip('region/'+journey);goto({name:'trips'})}} onRegion={()=>onRegion(journey)} onToolkit={()=>goto({name:'toolkit'})}
        onHelp={topic=>topic==='visa'?open({type:'survival',tool:topic}):open({type:'guide',topic})}
        onSaved={clearJourneyPreview}
        {...{onCopy,onShow,openUrl,modalOpen}} notify={setMessage}/>
    </SheetNotice.Provider>:page === 'assistant' ? <View style={{flex:1}} aria-hidden={modalOpen}>
      {canResume&&<Button mode="plain" icon="back" style={{alignSelf:'flex-start',marginHorizontal:16}} onPress={back}>Back to itinerary</Button>}
      <AIPlanner device={{row:focused,bookings:reservations,spending,switchable:hub.list.length>1,launch:kind=>{
        if(kind==='choose')return open({type:'picker'});
        if(kind==='route')return open({type:'finder'});
        if(kind==='translate')return onPhrases();
        if(kind==='currency')return open({type:'survival',tool:'currency'});
        if(kind==='help')return open({type:'rescue'});
        if(activeRegion){
          if(kind==='hotel')onJourney(activeRegion.plan.id,undefined,'Stays');
          else resumeJourney(activeRegion.plan.id,kind==='prepare',kind==='now'&&focused?.phase==='now');
        }else if(trip){
          setTripTab(kind==='prepare'?'checklist':kind==='hotel'||focused?.phase==='now'?'today':'itinerary');
          goto({name:'trips'});
        }else open({type:'finder'});
      }}} savedRegion={activeRegion?.plan} onFind={()=>open({type:'finder'})} initialText={question} consume={()=>setQuestion('')} key={epoch} onAccount={()=>open({type:'account'})} {...{catalog,trip,onCity,openUrl,onCopy}} session={canResume?regionalChat:chat} update={canResume?setRegionalChat:setChat} onRegional={(plan,date)=>onJourney(plan.id,plan,undefined,date)} onSave={openItinerary} onRequest={requestHelp}
        onGuide={topic => open({type:'guide',topic})} />
    </View> : <ScrollView ref={scroll} scrollEventThrottle={64} onScroll={e=>{offset.current=e.nativeEvent.contentOffset.y}} aria-hidden={modalOpen} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
      contentContainerStyle={[styles.content, compact && { paddingHorizontal: 16, paddingTop: 16 }, page !== 'discover' && page !== 'journals' && { maxWidth: page === 'routes' || page==='route' ? 1136 : 896 },
        page === 'discover' && { maxWidth: 1800, paddingHorizontal: 0, paddingTop: 0, gap: 0 }]}>
      {canResume&&<Button mode="plain" icon="back" style={{alignSelf:'flex-start'}} onPress={back}>Back to itinerary</Button>}
      {(volatile || trips.damaged) && <View accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: 12, backgroundColor: palette.warningPale }}>
        <T kind="small" style={{ color: palette.warning }}>{volatile ? 'Not saved. Copy your itinerary before closing this page.' : 'Some saved trips could not be read. Only valid trips are shown.'}</T>
        {volatile && <Button mode="plain" onPress={() => updateTrips(trips, 'Itinerary saved on this device.')}>Retry saving</Button>}
      </View>}
      {page === 'discover' && <Explore memory={home.current} {...{ compact, onCity, onRegion, trip }} savedRegion={activeRegion?.plan}
        onStop={stop=>{if(activeRegion)goto({name:'journey',id:activeRegion.plan.id},undefined,false,undefined,undefined,{stop})}}
        onResume={() => {
          if(activeRegion)resumeJourney(activeRegion.plan.id,false,focused?.phase==='now');
          else{setTripTab(focused?.phase==='now'?'today':'itinerary');goto({name:'trips'})}
        }}
        onSearch={() => {searchText.current='';open({ type: 'search' })}} onTemplate={template => startPlan(templatePreferences(template))}
        onGuide={item=>goto({name:'route',id:routeId(item)})}
        onRoutes={index => goto({ name: 'routes' },undefined,false,index)} onSaved={() => open({type:'favorites'})}
        onFavorite={id => favorite('city',id)} favorites={favorites} onPlan={()=>start()} onVisa={() => open({ type: 'survival', tool: 'visa' })}
        onPayments={() => open({ type: 'guide', topic: 'Payments' })} />}
      {page === 'plan' && <View style={common.section}>
        <Planner onBack={back} key={JSON.stringify(screen.plan)} initial={screen.plan?.preferences ?? defaultPreferences()} edit={!!screen.plan?.tripId} onBuild={generate}
          catalog={catalog} favorites={favorites.places} initialPins={screen.plan?.pins ??
            trips.items.find(item => item.id === screen.plan?.tripId)?.trip.mustSee ?? []} />
      </View>}
      {page==='trips'&&draftRegions.length>0 && <View style={common.stack}>
        <T raw kind="card">{language==='zh'?'地区路线':'Regional plans'}</T>
        <ScrollView horizontal contentContainerStyle={{gap:8}}>{draftRegions.map(r=>
          <Button key={r.id} mode="soft" icon="map" onPress={()=>onRegion(r.id)}>{(language==='zh'?r.chinese:r.name)+' · '+regional[r.id]!.length+(language==='zh'?' 站':regional[r.id]!.length===1?' stop':' stops')}</Button>)}</ScrollView>
      </View>}
      {page === 'trips' && <TripViews spending={spending} regionalShelf={shelf} liveRegion={liveRegion} reservations={reservations} canSwitch={hub.list.length>1} onAssistant={()=>goto({name:'assistant'})}
        savedCity={favorites.cities.find((id):id is CityId=>Object.hasOwn(cities,id))}
        favoriteCount={favorites.places.length+favorites.cities.length+library.saved.length}
        updateBudget={next=>save(next,'Budget saved on this device.')} applyWeather={next=>save(next,language==='zh'?'已修改当天安排。':'Day plan updated.')} key={(focused?.key??'empty')+'-'+recordRevision} trip={trip} catalog={catalog} tab={tripTab}
        {...{ onCity, onRegion, onShow, onCopy }} onFavorites={() => open({ type: 'favorites' })}
        onTransfer={() => open({ type: 'transfer' })}
        onRescue={hotel => open({ type: 'rescue', hotel })}
        onVisit={id => {
          if (!trip) return;
          const visited = trip.visited ?? [];
          save({ ...trip, visited: visited.includes(id) ? visited.filter(item => item !== id) : [...visited, id] });
        }}
        onPickTrip={()=>open({type:'picker'})}
        onDeleteTrip={() => open({ type: 'deleteTrip' })}
        onAddStop={day => open({ type: 'addStop', day })} onAddNote={day => open({ type: 'addNote', day })}
        onRemoveNote={(day, id) => { if (trip) save(removeCustomItemFromDay(trip, day, id)); }}
        onTab={tab => {
        setTripTab(tab);
        scroll.current?.scrollTo({ y: 0, animated: false });
      }} onStay={(key,address)=>{
          if(!trip)return;
          const stays={...trip.stays};
          if(address)stays[key]=address;else delete stays[key];
          save({...trip,stays},address?'Address saved on this device.':'Address removed.');
        }} onShowAddress={address => onShow('Hotel address', address)} onEdit={edit} onPlan={() => start()}
        onShare={() => open({type:'share'})}
        onSearch={()=>{searchText.current='';open({type:'search'})}}
        onSetup={tool=>open({type:'survival',tool})}
        onRoutes={()=>goto({name:'routes'})} onRecent={()=>open({type:'recent'})}
        onOffline={()=>open({type:'offline'})}
        onHelp={requestHelp ? () => requestHelp(trip) : undefined}
        {...{ onPlace, onSwap, onToggle, onPhrases, openUrl, compact }} />}
      {route.name === 'journals' && <View style={common.section}>
        <Button mode="plain" icon="back" onPress={back}>Back</Button>
        <Journals key={route.city ?? ''} initialCity={route.city && (resolveCity(route.city)?.name ?? route.city)} />
      </View>}
      {page === 'toolkit' && <View style={common.section}>
        <TravelKit onShow={onShow} hotel={tonight} regionalShelf={activeRegion?<RegionalShelf record={activeRegion} onOpen={resumeJourney} kit/>:undefined}
          onGallery={()=>onGallery()} onOffline={()=>open({type:'offline'})} onGuide={topic => open({ type: 'guide', topic })} {...{ onPhrases, openUrl, updating, version }}
          onRescue={() => open({ type: 'rescue', hotel: tonight??(!regionalRecords.length&&trip&&tripMoment(trip).phase==='before'?staysAt(trip,0):undefined) })}
          onTool={tool => open({ type: 'survival', tool })} onAbout={() => open({ type: 'credits' })}
          onRefresh={refresh} available={!!contentUrl} />
        {webPreview && <Button mode="plain" onPress={() => open({ type: 'feedback' })}>Send beta feedback</Button>}
      </View>}
      {destination && <CityPage onRegion={(id,focus)=>goto({name:'region',id},undefined,false,undefined,focus)} trip={trip} key={destination.name} {...{ destination, catalog, openUrl, onShow, onCopy, onPlace }}
        onRoutes={city => goto({ name: 'routes', city })}
        section={screen.citySection ?? 'Overview'} onSection={selectCitySection}
        favorite={favorites.cities.includes(city?.id ?? destination.name)} favoritePlaces={favorites.places}
        onFavorite={() => favorite('city', city?.id ?? destination.name)} onFavoritePlace={id => favorite('place', id)}
        onBack={back} onShare={sharePage} onJournal={onGallery} />}
      {place && <PlacePage onRefresh={contentUrl?refresh:undefined} {...{catalog,trip,onPlace,updating}} key={place.id} {...{ place, onShow, onCopy, openUrl }} favorite={favorites.places.includes(place.id)}
        onFavorite={() => favorite('place', place.id)} onBack={back} onShare={sharePage} />}
      {region && <RegionPage onJourney={plan=>{if(isRegionId(region.id))onJourney(region.id,plan)}} key={region.id} region={region} initialPick={screen.regionPick} onBack={back} {...{onCity,onShow,onCopy,onPlace}} />}
      {guide&&details&&<RouteGuidePage key={slug} template={guide} state={details} {...{onCity,onPlace,catalog,openUrl,onCopy}}
        onBack={back} onShare={()=>open({type:'routeShare'})} onPlan={startGuide}
        favorite={library.saved.includes(slug)} onFavorite={()=>bookmark(slug)}
        onChange={next=>setGuideOptions(prev=>({...prev,[slug]:next}))}/>}
      {route.name === 'routes' && <RoutesPage onFind={()=>open({type:'finder'})} onOpenRegion={onJourney} cache={routeCache.current} remember={next=>{routeCache.current=next}}
        saved={library.saved} onFavorite={bookmark} onGuide={(item,start)=>{
          const id=routeId(item);
          setGuideOptions(prev=>({...prev,[id]:prev[id]??guideDefaults(item,start)}));
          goto({name:'route',id});
        }} compareTo={screen.compareTo} compact={compact} initialCity={route.city} catalog={catalog} onBack={back} onSelect={(template, start, budget, people) => {
        const preferences = templatePreferences(template);
        if (budget) preferences.budget = budget;
        if (people) preferences.people = people;
        startPlan(start ? { ...preferences, start } : preferences);
      }} />}
      {invalidDestination && <EmptyState title="Destination unavailable" detail="Choose a destination from the map."
        action={{ label: 'Back to Discover', onPress: back }} />}
    </ScrollView>}
    <View aria-hidden={modalOpen}>
      {guide&&compact&&<StickyBottomBar icon="calendar" label="Plan this route" onPress={startGuide}/>}
      {city && <StickyBottomBar icon="calendar" label={language === 'zh' ? '规划' + city.chinese + '行程' : 'Plan ' + city.name + ' trip'}
        onPress={() => start(3, [city.id])} />}
      {place && <StickyBottomBar icon="plus" label="Add to trip" onPress={() => open({ type: 'addPlace', place })} />}
    </View>
    {compact && !city && !place && !guide && !journey && <View style={styles.bottom} aria-hidden={modalOpen} accessibilityRole="tablist">{navigation(true)}</View>}
    {!modalOpen && message !== '' && <View pointerEvents="none" accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom: (city || place || compact) ? 76 : 20 }]}>
      <T kind="small" style={{ color: '#FFFFFF', fontWeight: '600' }}>{message}</T>
    </View>}
    <SheetNotice.Provider value={message}>
    {opened?.type === 'guide' && <FieldGuide initial={opened.topic} onClose={close} openUrl={openUrl} />}
    {opened?.type === 'search' && <Destinations initial={searchText.current} onQuery={value=>{searchText.current=value}} onClose={close} {...{ onCity, onRegion, onShow, onPlace, catalog, favorites }}
      onFocus={(id,index)=>goto({name:'region',id},undefined,false,undefined,index)}
      onAsk={value=>{setQuestion(value);goto({name:'assistant'})}}
      onShortcut={topic=>{
        if(topic==='translate')onPhrases();
        else if(topic==='offline')open({type:'offline'});
        else if(topic==='Payments'||topic==='Transport'||topic==='Connectivity')open({type:'guide',topic});
        else open({type:'survival',tool:topic});
      }}/>}
    {opened?.type === 'offline' && <OfflineGuide focused={focused} onClose={close}/>}
    {opened?.type==='finder'&&<RouteFinderSheet initial={finderInput} catalog={catalog} onClose={close} onPick={({choice},input)=>{
      setFinderInput(input);
      if(choice.kind==='region'){onJourney(choice.plan.id,choice.plan);return;}
      const id=routeId(choice.template);
      const {start,budget,people}=input;
      setGuideOptions(prev=>({...prev,[id]:{start,budget,people}}));
      goto({name:'route',id});
    }}/>}
    {opened?.type === 'account' && <Sheet title="Account and settings" onClose={close}>
      <Cloud expanded onDone={journey?undefined:close} {...{trip,catalog,onCopy}} regional={deviceRegion} onRegional={importRegion} onImport={openItinerary} />
      <GroupedList>
        <ListRow title="Recently viewed" leading={<ToolGlyph icon="time" tone="blue"/>} onPress={()=>open({type:'recent'})}/>
        <ListRow title="Favorites" leading={<ToolGlyph icon="heart" tone="rose"/>} onPress={()=>open({type:'favorites'})}/>
        <ListRow title="Transfer itinerary" leading={<ToolGlyph icon="switch" tone="teal"/>} onPress={()=>open({type:'transfer'})}/>
        <ListRow title="Offline access" leading={<ToolGlyph icon="offline" tone="sky"/>} onPress={()=>open({type:'offline'})}/>
        <ListRow title="Help and feedback" leading={<ToolGlyph icon="message" tone="green"/>} onPress={()=>openUrl(infoLink(supportURL,language))}/>
        <ListRow title="Privacy and credits" leading={<ToolGlyph icon="privacy" tone="indigo"/>} onPress={()=>open({type:'credits'})}/>
        <ListRow title="Clear travel data" leading={<ToolGlyph icon="trash" tone="red"/>} onPress={()=>open({type:'clear'})}/>
      </GroupedList>
    </Sheet>}
    {opened?.type==='recent'&&<RecentPages {...{library,goto}} change={changeLibrary} onClose={close}/>}
    {opened?.type === 'favorites' && <Sheet title="Favorites" onClose={close}>
      {!library.saved.length&&!favorites.cities.length&&!favorites.places.length&&
        <T raw>{language==='zh'?'轻点城市、景点或路线上的爱心即可收藏。':'Tap the heart on a city, sight or route to keep it here.'}</T>}
      <SavedRoutes ids={library.saved} goto={goto} remove={bookmark}/>
      <SavedList {...{ favorites, catalog, onCity, onPlace }} />
    </Sheet>}
    {addPlace && <Sheet title="Add to trip" detail={addPlace.name} onClose={close}>
      {eligibleTrips.map(({ item, days }) => <View key={item.id} style={common.stack}>
        <T kind="card">{item.name}</T>
        <GroupedList>{days.map(({ day, index }) => <ListRow key={day.date} icon="calendar"
          title={formatDayTitle(index, day.date, language)} onPress={() => {
            chooseTrip('city/'+item.id);
            updateTrips(saveTrip(trips, addStopToDay(item.trip, index, addPlace.id, catalog), item.id), 'Added to your itinerary.');
            close();
          }} />)}</GroupedList>
      </View>)}
      {!eligibleTrips.length && <T>{matchingTrips.length ? 'Already added, closed or no suitable time. Swap an existing stop or plan another trip.' :
        'You have no saved trip for this city.'}</T>}
      <Button mode={eligibleTrips.length ? 'outline' : 'primary'} icon="calendar" onPress={() => goto({ name: 'plan' }, {
        preferences: defaultPreferences(3, [addPlace.city]), pins: [addPlace.id],
      })}>
        {language === 'zh' ? '规划' + cities[addPlace.city].chinese + '行程' : 'Plan ' + cities[addPlace.city].name + ' trip'}
      </Button>
    </Sheet>}
    {opened?.type === 'swap' && trip && <SwapSheet trip={trip} dayIndex={opened.day} stopId={opened.id} catalog={catalog} onClose={close} onChange={swap}
      onMove={offset => { save(moveStop(trip, opened.day, opened.id, offset), 'Stop moved.'); close(); }} />}
    {opened?.type === 'addStop' && trip && <AddStopSheet trip={trip} dayIndex={opened.day} catalog={catalog} onClose={close}
      onAdd={id => { save(addStopToDay(trip, opened.day, id, catalog)); close(); }} />}
    {opened?.type === 'addNote' && trip && <AddNoteSheet onClose={close}
      onAdd={(title, note) => { save(addCustomItemToDay(trip, opened.day, title, note)); close(); }} />}
    {opened?.type === 'deleteTrip' && activeTrip && <Sheet title="Delete this trip?" onClose={close}>
      <T kind="card">{activeTrip.name}</T>
      <T>This removes the itinerary and its checklist from this device.</T>
      {!!activeTrip.spending?.entries.length&&<T raw style={{color:palette.warning}}>{language==='zh'?'本机的支出记录也会删除。':'Your local expense records will be deleted too.'}</T>}
      {!!activeTrip.bookings?.length&&<T raw style={{color:palette.warning}}>{language==='zh'?'本机预订时间也会移除，外部订单不受影响。':'Saved reservation times will also be removed. External bookings stay in place.'}</T>}
      <View style={common.wrap}>
        <Button mode="outline" onPress={close}>Cancel</Button>
        <Button onPress={() => { updateTrips(deleteTrip(trips, activeTrip.id)); setTripTab('itinerary'); close(); }}>Delete trip</Button>
      </View>
    </Sheet>}
    {opened?.type === 'survival' && <SurvivalSheet tool={opened.tool} onClose={close} {...{ onCopy, openUrl }} />}
    {opened?.type==='picker'&&<TripPicker items={hub.list} selected={focused?.key} onClose={close} onSelect={selectTrip} onNew={()=>start()}/>}
    {opened?.type === 'phrases' && <Phrasebook onClose={close} onShow={onShow} />}
    {opened?.type === 'phrase' && <Sheet title="Show this in Chinese" detail={opened.english} onClose={close} fullScreen>
      <T raw kind="heading" selectable style={{ fontFamily: undefined, fontSize: 36, lineHeight: 53, paddingVertical: 18 }}>{opened.chinese}</T>
      {!!opened.pinyin && <T raw selectable>{opened.pinyin}</T>}
      <View style={common.wrap}>
        <Button mode="soft" icon="copy" onPress={() => onCopy(opened.chinese)}>Copy Chinese</Button>
        {canSpeakMandarin() && <Button mode="outline" icon="translate" onPress={() => speakMandarin(opened.chinese)}>Speak Mandarin</Button>}
      </View>
    </Sheet>}
    {opened?.type === 'credits' && <Credits onClose={close} openUrl={openUrl} onClear={() => open({ type: 'clear' })} />}
    {opened?.type === 'transfer' && <TransferSheet regional={deviceRegion} onRegional={importRegion} showAccount={page==='assistant'} {...{ trip, catalog, onCopy }} onClose={close} onImport={next => {
      setDialogs([]); openItinerary(next);
    }} />}
    {opened?.type === 'rescue' && <Rescue onClose={close} onCopy={onCopy} hotel={opened.hotel}
      emergency={() => open({ type: 'survival', tool: 'emergency' })} />}
    {opened?.type === 'rebuild' && <Sheet title="Review changes" onClose={close}>
      <T>Rebuilding can change stops and remove notes or completed tasks. Keep a copy to protect existing plans. No bookings are changed.</T>
      <Button onPress={() => openItinerary(opened.next)}>Save as new trip</Button>
      <Button mode="outline" onPress={() => openItinerary(opened.next, opened.id)}>Replace existing trip</Button>
      <Button mode="plain" onPress={close}>Cancel</Button>
    </Sheet>}
    {opened?.type === 'clear' && <Sheet title="Clear travel data" onClose={close}>
      <T>Remove all trips, addresses, favorites and local request drafts on this device? This cannot be undone.</T>
      <Button mode="outline" onPress={() => {
        try {
          removeKeys([phraseKey,moneyKey,focusKey,libraryKey,listKey,regionPlanKey,'translate-language','trip-v1', 'trips-v2', 'trips-recovery', 'favorites-v1', 'specialist-requests-v1']);
          setVolatile(false);forgetMoney();
          searchText.current='';setQuestion('');setRegionalChat(emptyChat);home.current={selection:0,card:0};
          void forgetSync();setChat(emptyChat);
          setLibrary(loadLibrary());setGuideOptions({});setFinderInput(undefined);routeCache.current=undefined;searchText.current='';
          setSelection(undefined);reloadPlans(v=>v+1);committedTrips.current=loadTrips();setTrips(committedTrips.current); setFavorites(loadFavorites()); setTripTab('itinerary');
          stack.current = [];journeyDrafts.current.clear();
          if(journey||page==='plan'||page==='region'){
            const clean:Screen={route:{name:'discover'},depth:0};
            if(browser)history.replaceState({chinaAtlas:clean},'',routeUrl(clean.route));
            setScreen(clean);
          }
          setDialogs([]); setMessage('Travel data cleared.');
        } catch { setDialogs([]); setMessage('Could not clear local travel data.'); }
      }}>Clear travel data</Button>
      <Button mode="plain" onPress={close}>Cancel</Button>
    </Sheet>}
    {(opened?.type === 'feedback' || opened?.type === 'planning') && <PreviewForm key={opened.type} kind={opened.type}
      trip={opened.type === 'planning' ? opened.draft ?? trip : trip} onClose={close} />}
    {opened?.type==='share'&&trip&&<LinkSheet url={tripLink(trip)} title={tripRoute(trip.preferences).map(city=>language==='zh'?cities[city].chinese:cities[city].name).join(' → ')}
      onClose={close} onCopy={onCopy} invite={webPreview}/>}
    {opened?.type==='routeShare'&&guide&&<LinkSheet route url={publicLink(route)} title={language==='zh'?toChinese(guide.name):guide.name}
      onClose={close} onCopy={onCopy}/>}
    {shared && <Sheet title="Shared itinerary" onClose={closeShared}>
      {shared.trip ? <>
        <T kind="card">{tripRoute(shared.trip.preferences).map(city => cities[city].name).join(' → ')}</T>
        <T>{shared.trip.preferences.start} · {shared.trip.days.length} days</T>
        <Button onPress={() => {
          if (!shared.trip) return;
          closeShared();
          openItinerary(shared.trip);
        }}>Save this itinerary</Button>
      </> : <T>This itinerary link is incomplete or no longer supported.</T>}
    </Sheet>}
    </SheetNotice.Provider>
  </SafeAreaView></LanguageContext.Provider>;
}

function savedLanguage(): Language {
  try { return read('language') === 'zh' ? 'zh' : 'en'; } catch { return 'en'; }
}

// Remount from the saved itinerary without clearing device storage or exposing
// the failing URL, a screenshot, or any trip details in a support request.
class AtlasBoundary extends Component {
  state={failed:false,helpUnavailable:false};
  static getDerivedStateFromError(){return {failed:true}}
  render(){
    if(!this.state.failed)return <Atlas/>;
    const language=savedLanguage(),zh=language==='zh';
    return <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',padding:28,alignItems:'center',gap:14}}>
        <Text accessibilityRole="header" style={{color:palette.ink,fontSize:26,fontWeight:'700',textAlign:'center'}}>
          {zh?'暂时无法打开这一页':'This page couldn’t open'}
        </Text>
        <Text style={{fontSize:16,color:palette.ink,textAlign:'center',maxWidth:355}}>
          {zh?'返回首页重试。不会清除已保存的行程。':'Return to the map to try again. Your saved trips won’t be cleared.'}
        </Text>
        <Pressable accessibilityRole="button" style={{minHeight:48,borderRadius:24,paddingHorizontal:26,justifyContent:'center',backgroundColor:'#075FCE'}}
          onPress={()=>{
            if(browser)history.replaceState(null,'',routeUrl({name:'discover'}));
            this.setState({failed:false,helpUnavailable:false});
          }}><Text style={{fontSize:17,fontWeight:'600',color:'white'}}>{zh?'回到地图':'Back to map'}</Text></Pressable>
        <Pressable accessibilityRole="link" style={{minHeight:46,justifyContent:'center'}} onPress={()=>
          Linking.openURL(infoLink(supportURL,language)).catch(()=>this.setState({helpUnavailable:true}))}>
          <Text selectable style={{color:'#0751AA',fontSize:16}}>{this.state.helpUnavailable?infoLink(supportURL,language):zh?'打开帮助':'Open help'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>;
  }
}

export default function App() {
  return <SafeAreaProvider><AtlasBoundary /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: palette.canvas },
  header: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.line, backgroundColor: palette.paper, zIndex: 2 },
  headerInner: { alignSelf: 'center', width: '100%', maxWidth: 1512, minHeight: 70, paddingHorizontal: 32,
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 6 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink:1, minHeight:44, minWidth:44 },
  brandIcon: { borderRadius: 9, width: 34, height: 34, backgroundColor: palette.tint },
  utility: { minWidth: 44, paddingHorizontal: 6, gap: 6, minHeight: 44, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: palette.pale },
  nav: { flexDirection: 'row', gap: 2, padding: 4, alignItems: 'center',borderRadius:30,backgroundColor:'#F4F6FA' },
  navSelected:{backgroundColor:'#E5F0FF',borderRadius:28},
  navItem: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 44, gap: 7, borderRadius: 22, paddingHorizontal: 15 },
  content: { width: '100%', maxWidth: 1260, alignSelf: 'center', paddingHorizontal: 26, paddingTop: 26, paddingBottom: 32, gap: 24 },
  bottom: { ...depth.glass, width:'95%', maxWidth:550,alignSelf:'center',marginBottom:8,marginTop:4,
    boxShadow:'0 2px 6px rgba(31,57,96,.045), 0 5px 28px rgba(27,56,94,.12)',flexDirection:'row',gap:1,padding:5,borderRadius:36 },
  mobileNav: { flex: 1,flexDirection: 'column', gap: 1,minHeight:52,paddingHorizontal:1,borderRadius:27 },
  toast: { ...depth.float, position: 'absolute', alignSelf: 'center', backgroundColor: palette.forest, borderRadius: 10, paddingHorizontal: 16, paddingVertical: 11, maxWidth: '91%', zIndex: 5 },
});
