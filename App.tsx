import {sightTitle} from './src/sightTitle';
import { Component, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Text, BackHandler, Platform, Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import {webInsets} from './src/webInsets';
import { SafeAreaProvider, SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as Clipboard from 'expo-clipboard';
import type { Entry as PlanEntry } from './src/planFlow';
import type { PlanNavigation } from './src/planHistory';
import type { TripTab } from './src/TripViews';
import type { Place } from './src/catalog';
import { fullyClosed } from './src/notices';
import { addCustomItemToDay, addStopToDay, buildTrip, moveStop, planDraftKey, removeCustomItemFromDay, swapStop, tripTasks, type Preferences, type Trip } from './src/planner';
import {AppFrame} from './src/AppFrame';
import {useAppLink} from './src/appLinks';
import {activityBack} from './src/backOrder';
import {openLink} from './src/externalLink';
import { infoLink, supportURL, termsURL } from './src/endpoints';
import { Bleed, Button, common, depth, EmptyState, GroupedList, IconButton, ListRow, palette, radius, SegmentedControl, Sheet, StickyBottomBar, T } from './src/ui';
import { isDark, savedAppearance, setAppearance, type Appearances } from './src/theme';
import { chineseReady, loadChinese } from './src/dictionary';
import { Explore, type HomeMemory } from './src/Explore';
import {size as themeSize} from './src/themeTokens';
import {diagnosticHint,diagnosticsAllowed,diagnosticsChoice,diagnosticScreen,recordCrash,recordTrip,startDiagnostics} from './src/diagnostics';
import { afterHomePaint, chunk } from './src/chunks';
import { lazyPage } from './src/lazyPage';
import { calm, mark, moveTo, usePast } from './src/motion';
import { barHeight, desktopHeight, PageBar, TabBar, tabHeight, TopBar } from './src/Shell';
import { applyContent, bundledVersion, contentUrl, type ContentPackage } from './src/content';
import { LanguageContext, toChinese,type Language } from './src/language';
import type {SpendingContext,SpendBook} from './src/spending';
import {regionEstimate} from './src/regionBudget';
import {estimateTrip} from './src/estimate';
import type { KnowGroup, KnowId } from './src/knowHowIndex';
import { topicGuide } from './src/topicGuide';
import { cityCurrency } from './src/catalogTypes';
import { mainlandStays } from './src/mainland';
import type { EntryStay } from './src/EntryChecker';
import { passportKey } from './src/passportKey';
import { UnsentDrafts } from './src/UnsentDrafts';
import { read, write, removeKeys } from './src/storage';
import {forgetSync} from './src/account';
import {useDiscovery} from './src/useDiscovery';
import {helperTabKey,initialHelperTab,nextHelperTab,type HelperTab} from './src/providerChoice';
import type {TranslationDraft} from './src/Translator';
import type {HomeActions, HomeLaunch} from './src/homeLaunch';
import {ScreenObserver} from './src/screenObserver';
import { ClearNotice, PhotoStatusShade, SheetNotice } from './src/ui';
import { missingStops, tripMoment } from './src/journey';
import { webPreview, publicLink } from './src/sharing';
import type { ChatSession } from './src/agent';
import { emptyChat } from './src/emptyChat';
import type { SurvivalTool } from './src/SurvivalTools';
import { canSpeakMandarin, speakMandarin } from './src/speech';
import {forgetMoney,reloadMoney,moneyKey} from './src/moneyStore';
import {cityBookingDays,regionBookingDays} from './src/bookingDays';
import type {BookingContext} from './src/bookings';
import {replaceRegionRecord,saveRegionPlan,RegionalConflict} from './src/regionStore';
import { deleteTrip, loadTrips, persistTrips, saveTrip, TripsChanged, updateCityBookings, updateSpending, type TripsStore } from './src/tripsStore';
import type { ToolId } from './src/toolDirectory';
import type { CitySection, PlaceSection, RegionSection } from './src/guideSections';
import { resolveCity } from './src/cityLookup';
import {phraseKey} from './src/phraseKey';
import type {JourneyDraft,RegionTab} from './src/RegionalJourney';
import {isRegionId,validRegionPreferences,type RegionalPreferences,type RegionId} from './src/regionPlan';
import {renameTrip} from './src/tripNames';
import {regionalFeature,hubTitle,personalTitle,focusKey,loadFocus,plannedVisit,tripHub,type HubTrip,type TripSource} from './src/tripHub';
import {useChinaDate} from './src/useChinaDate';
import {readRegionPlans,regionPlanKey,hotelTonight} from './src/regionStore';
import {regionalSlug} from './src/travelLibrary';
import {listKey,savedDays} from './src/regional';
import type { RouteBrowserState } from './src/RoutesPage';
import type {FinderInput} from './src/routeFinder';
import { guideDefaults,type GuideState } from './src/guideState';
import { findRoute,routeId } from './src/routeLookup';
import { preservedAddresses,staysAt } from './src/overnights';
import { libraryKey,loadLibrary,rememberPage,saveLibrary,saveRoute,type TravelLibrary } from './src/travelLibrary';
import { regions } from './src/regions';
import { decodeRoute, encodeRoute, routeUrl, type AppRoute, type PrimaryRoute } from './src/router';
import { loadFavorites, toggleFavoriteCity, toggleFavoritePlace } from './src/favorites';

// The map opens first. Other screens load when opened.
const TripViews = lazyPage(() => import('./src/TripViews').then(file => file.TripViews));
const Planner = lazyPage(() => import('./src/TripPlanner').then(file => file.Planner), false, 'plan');
const TravelKit = lazyPage(() => import('./src/TravelKit').then(file => file.TravelKit));
const AIPlanner = lazyPage(() => import('./src/AIPlanner').then(file => file.AIPlanner));
const Journals = lazyPage(() => import('./src/Journals').then(file => file.Journals));
const CityPage = lazyPage(() => import('./src/CityPage').then(file => file.CityPage), false, 'city');
const PlacePage = lazyPage(() => import('./src/PlacePage').then(file => file.PlacePage));
const RegionPage = lazyPage(() => import('./src/RegionPage').then(file => file.RegionPage));
const RegionalJourney = lazyPage(() => import('./src/RegionalJourney').then(file => file.RegionalJourney));
const RoutesPage = lazyPage(() => import('./src/RoutesPage').then(file => file.RoutesPage));
const RouteGuidePage = lazyPage(() => import('./src/RouteGuidePage').then(file => file.RouteGuidePage));
const Destinations = lazyPage(() => import('./src/Search').then(file => file.Destinations), true);
const CityDirectory = lazyPage(() => import('./src/Search').then(file => file.CityDirectory), true);
const SavedList = lazyPage(() => import('./src/Search').then(file => file.SavedList), true);
const OfflineGuide = lazyPage(() => import('./src/OfflineGuide').then(file => file.OfflineGuide), true);
const Credits = lazyPage(() => Platform.OS === 'web'
  ? import('./src/WebCredits').then(file => file.WebCredits)
  : import('./src/TravelKit').then(file => file.Credits), true);
const TranslatePage = lazyPage(() => import('./src/TravelKit').then(file => file.Phrasebook));
const Phrasebook = lazyPage(() => import('./src/TravelKit').then(file => file.Phrasebook), true);
const AddNoteSheet = lazyPage(() => import('./src/TripViews').then(file => file.AddNoteSheet), true);
const AddStopSheet = lazyPage(() => import('./src/TripViews').then(file => file.AddStopSheet), true);
const SwapSheet = lazyPage(() => import('./src/TripViews').then(file => file.SwapSheet), true);
const Rescue = lazyPage(() => import('./src/Rescue').then(file => file.Rescue), true);
const Cloud = lazyPage(() => import('./src/Cloud').then(file => file.Cloud), true);
const TransferSheet = lazyPage(() => import('./src/TransferSheet').then(file => file.TransferSheet), true);
const PreviewForm = lazyPage(() => import('./src/PreviewForms').then(file => file.PreviewForm), true);
const SharedTrip = lazyPage(() => import('./src/LinkSheet').then(file => file.SharedTrip), true);
const VisitPicker = lazyPage(() => import('./src/VisitPicker').then(file => file.VisitPicker), true);
const RegionalShelf = lazyPage(() => import('./src/RegionalShelf').then(file => file.RegionalShelf), true);
const TripsHome = lazyPage(() => import('./src/TripPicker').then(file => file.TripsHome));
const TripPicker = lazyPage(() => import('./src/TripPicker').then(file => file.TripPicker), true);
const RouteFinderSheet = lazyPage(() => import('./src/RouteFinderSheet').then(file => file.RouteFinderSheet), true);
const RecentPages = lazyPage(() => import('./src/LibraryViews').then(file => file.RecentPages), true);
const SavedRoutes = lazyPage(() => import('./src/LibraryViews').then(file => file.SavedRoutes), true);
const LinkSheet = lazyPage(() => import('./src/LinkSheet').then(file => file.LinkSheet), true);
const KnowHowSheet = lazyPage(() => import('./src/KnowHowSheet').then(file => file.KnowHowSheet), true);
const SurvivalSheet = lazyPage(() => import('./src/SurvivalTools').then(file => file.SurvivalSheet), true);
const early = [TripViews, AIPlanner, TravelKit, CityPage, RegionPage, RegionalJourney, RouteGuidePage, RoutesPage, PlacePage, Destinations, Phrasebook];

type Detail = {
  citySection?: CitySection; placeSection?: PlaceSection; regionSection?: RegionSection;
  directory?: boolean; tool?: ToolId;
  options?: boolean; tripView?: TripTab; tripId?: string;
};
type Screen = Detail & { route: AppRoute; journey?:{options?:boolean;tab?:RegionTab;today?:boolean;date?:string;stop?:number;preview?:RegionalPreferences;shared?:boolean;hash?:string}; offset?:number; restoreSearch?:boolean; regionPick?:number; compareTo?:number; depth: number; plan?: PlanEntry };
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
    citySection: route.name === 'city' ? saved?.citySection ?? (new URLSearchParams(location.search).get('section') as CitySection | null) ?? undefined : undefined,
    placeSection: route.name === 'place' ? saved?.placeSection : undefined,
    regionSection: route.name === 'region' ? saved?.regionSection : undefined,
    directory: route.name === 'toolkit' && saved?.directory,
    tripView: route.name === 'trips' ? saved?.tripView : undefined,
    tripId: route.name === 'trips' ? saved?.tripId : undefined,
  };
}
type Dialog =
  | {type:'picker'}
  | {type:'finder'}
  | { type: 'clear' | 'transfer' | 'account' | 'offline' }
  | { type: 'rescue'; hotel?: string }
  | { type: 'rebuild'; next: Trip; id: string }
  | { type: 'navigate' | 'cities' | 'search' | 'phrases' | 'credits' | 'favorites' | 'recent' | 'routeShare' }
  | { type: 'feedback' | 'share' | 'deleteTrip' }
  | { type: 'guide'; topic?: KnowId | KnowGroup }
  | { type: 'addPlace'; place: Place }
  | { type: 'phrase'; english: string; chinese: string; pinyin?: string }
  | { type: 'addStop' | 'addNote'; day: number }
  | { type: 'survival'; tool: SurvivalTool }
  | { type: 'swap'; day: number; id: string };

const primary: PrimaryRoute[] = ['discover', 'trips', 'assistant', 'toolkit'];
const contentKey = 'catalog-v1';

function Atlas({launch}: {launch?: HomeLaunch}) {
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 945 || width/fontScale < 930;
  const insets = useSafeAreaInsets();
  const [language, setLanguage] = useState<Language>(savedLanguage);
  function toggleLanguage() {
    chooseLanguage(language === 'en' ? 'zh' : 'en');
  }
  function chooseLanguage(next: Language) {
    if (next === 'zh' && !chineseReady()) {
      loadChinese().then(() => chooseLanguage(next), () => setMessage(language==='zh'?'中文加载失败，请检查网络后重试。':'Couldn’t load Chinese. Check your connection and try again.'));
      return;
    }
    setLanguage(next);
    try { write('language', next); } catch { setMessage('Language changed for this session.'); }
  }
  const {epoch,snapshot,expired,offline:accountOffline}=useDiscovery(!!launch, afterHomePaint());
  const [appearance, showAppearance] = useState(savedAppearance);
  const [nativeDark]=useState(()=>isDark(appearance));
  useEffect(() => {
    if (browser) return;
    const wait = globalThis.requestIdleCallback ?? ((run: () => void) => setTimeout(run, 600));
    wait(() => void early.reduce((before, next) => before.then(() => next.preload()).then(() => {}, () => {}), Promise.resolve()));
  }, []);
  // Change the word and page together, including native back and browser history.
  // Neither the saved history entry nor a status render should select a new tab.
  const [{screen,helperTab}, setPage] = useState<{screen:Screen;helperTab:HelperTab}>(() => ({
    screen:browser ? screenFromLocation() : {route:{name:'discover'},depth:0},
    helperTab:launch?.helperTab ?? initialHelperTab(),
  }));
  function setScreen(next:Screen,tapped?:HelperTab){
    setPage(previous=>({screen:next,helperTab:nextHelperTab(previous.helperTab,tapped)}));
  }
  const stack = useRef<Screen[]>([]);
  const plannerNav = useRef<PlanNavigation | undefined>(undefined);
  const route = screen.route;
  const page = route.name;
  const translateTab=helperTab==='translate'&&page==='assistant';
  const translation=useRef<TranslationDraft>({});
  useEffect(()=>{diagnosticScreen(page)},[page]);
  // Memory only. Returning from a guide should not lose unsaved edits, and
  // the Back button must never reapply changes over a newer saved record.
  const journeyDrafts=useRef(new Map<number,JourneyDraft>());
  const [historyRevision,setHistoryRevision]=useState(0);
  const [focusDay,landOnDay]=useState<{id:string;index:number}>();
  useEffect(()=>{if(page!=='trips')landOnDay(undefined)},[page]);
  const tripTab = screen.tripView ?? 'itinerary';
  const [trips, setTrips] = useState(loadTrips);
  const committedTrips=useRef(trips);
  const [recordRevision,refreshRecord]=useState(0);
  const question=useRef({epoch:0,value:''});
  const setQuestion=(value:string)=>{question.current={epoch,value}};
  const [chat, setChat] = useState<ChatSession>(emptyChat);
  const [regionalChat,setRegionalChat]=useState<ChatSession>(emptyChat);
  const [backup,setBackup]=useState<typeof import('./src/Backup')>();
  const backupAccount=snapshot?.backupAccount;
  useEffect(()=>{
    if(!backupAccount&&!accountOffline)return;
    let active=true;
    const load=()=>void chunk(()=>import('./src/Backup')).then(file=>{if(active)setBackup(file)},()=>{});
    load();
    if(browser)window.addEventListener('online',load);
    return ()=>{active=false;if(browser)window.removeEventListener('online',load)};
  },[backupAccount,accountOffline]);
  useEffect(()=>{if(epoch){setQuestion(expired?question.current.value:'');setChat(emptyChat);setRegionalChat(emptyChat)}},[epoch]);
  const [volatile, setVolatile] = useState(false);
  const localDate=useChinaDate();
  const [regionRevision,reloadPlans]=useState(0);
  const [selection,setSelection]=useState(loadFocus);
  const localPlans=useMemo(()=>readRegionPlans(),[regionRevision,page]);
  const regionalRecords=useMemo(()=>Object.values(localPlans),[localPlans]);
  const hub=useMemo(()=>tripHub(trips,localPlans,localDate,selection),[trips,localPlans,localDate,selection]);
  const detailTrip = screen.tripId && trips.items.find(item => item.id === screen.tripId);
  const focus=detailTrip?hub.list.find(row=>row.key==='city/'+detailTrip.id):hub.focused;
  const focused=page==='assistant'&&focus?.phase==='previous'&&(selection?.key!==focus.key||selection.date!==localDate)?
    hub.list.find(row=>row.phase!=='previous'):focus;
  const upcoming = hub.list.find(row => row.phase !== 'previous' && !(volatile && row.kind === 'city' && row.item.id === trips.activeId));
  const activeTrip=focused?.kind==='city'?focused.item:undefined;
  const activeRegion=focused?.kind==='region'?focused.item:undefined;
  const trip=activeTrip?.trip;
  const [content, setContent] = useState<ContentPackage>();
  const [favorites, setFavorites] = useState(loadFavorites);
  const [library,setLibrary]=useState(loadLibrary);
  const routeCache=useRef<RouteBrowserState|undefined>(undefined);
  const [finderInput,setFinderInput]=useState<FinderInput>();
  const [guideOptions,setGuideOptions]=useState<Record<string,GuideState>>({});
  const searchText=useRef('');
  const offset=useRef(0);
  const home=useRef<HomeMemory>(launch?.memory ?? {selection:0,card:0});
  const shownDepth=useRef(screen.depth);
  useLayoutEffect(()=>{shownDepth.current=screen.depth},[screen.depth]);
  const tabOffsets=useRef<Partial<Record<PrimaryRoute,number>>>({});
  const [past,reportScroll]=usePast(page==='trips'||page==='toolkit'||translateTab?46:Platform.OS==='ios'&&page==='journey'?230:210);
  const [dialogs, setDialogs] = useState<Dialog[]>([]);
  const [message, setMessage] = useState('');
  const [updating, setUpdating] = useState(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const catalog = useMemo(() => applyContent(content), [content]);
  const version = content && content.version > bundledVersion ? content.version : bundledVersion;
  function refreshBackup(){
    if(!volatile){
      const next=loadTrips(),previous=committedTrips.current;
      if(next.activeId!==previous.activeId||next.items.length!==previous.items.length||next.items.some((item,i)=>
        item.id!==previous.items[i]?.id||item.updatedAt!==previous.items[i]?.updatedAt)){
        committedTrips.current=next;setTrips(next);refreshRecord(n=>n+1);
      }
    }
    reloadPlans(n=>n+1);setSelection(loadFocus());
    setFavorites(loadFavorites());setLibrary(loadLibrary());reloadMoney();
    const style=savedAppearance();
    if(style!==appearance){showAppearance(style);if(browser)setAppearance(style)}
    const next=savedLanguage();
    if(next!==language&&read('language')){
      if(next==='zh'&&!chineseReady())void loadChinese().then(()=>setLanguage(savedLanguage()),()=>{});
      else setLanguage(next);
    }
  }
  const opened = dialogs.at(-1);
  const [shared, setShared] = useState('');
  const link = useAppLink();
  useEffect(() => {
    if (!link) return;
    const {route,hash} = link;
    if (hash.startsWith('#trip=')) {
      setDialogs([]);
      setShared(hash);
    } else {
      setShared('');
      goto(route,undefined,false,undefined,undefined,hash?{hash}:undefined);
    }
  }, [link]);
  async function savedContent() {
    try {
      const saved = read(contentKey);
      return saved ? (await chunk(() => import('./src/updates'))).decodePackage(JSON.parse(saved)) : undefined;
    } catch { return undefined; }
  }
  function openShared() {
    setShared(location.hash.startsWith('#trip=') ? location.hash : '');
  }
  useEffect(() => {
    void savedContent().then(latest => { if (latest) setContent(latest); });
    if (browser) openShared();
  }, []);
  const modalOpen = !!opened || !!shared;
  const reviewBlocked = modalOpen || !!message || volatile || !!accountOffline || updating;
  function closeShared() {
    if (browser) history.replaceState(history.state, '', location.pathname + location.search);
    setShared('');
  }
  useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(''), 2700);
    return () => clearTimeout(timer);
  }, [message]);
  useEffect(() => {
    if (!browser) return;
    const home = document.querySelector<HTMLMetaElement>('meta[property="og:url"]');
    const atHome = home?.content === location.origin + location.pathname;
    const title = atHome ? document.querySelector<HTMLMetaElement>('meta[property="og:title"]')?.content : undefined;
    document.title = language === 'zh' ? 'China Atlas · 中国自由行' : title ?? 'China Atlas — Plan your China trip';
    document.documentElement.lang = language === 'zh' ? 'zh-CN' : 'en';
    // A client-side trip or account route must not inherit the public home directive.
    const robots = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    if (home && robots) robots.content = atHome ? 'index,follow' : 'noindex,nofollow';
  }, [language, page]);
  useEffect(() => {
    if (!browser) return;
    function onPopState(event: PopStateEvent) {
      if (plannerNav.current?.pop?.(event.state)) return;
      const previous=screenFromLocation();
      const apply=()=>{setHistoryRevision(n=>n+1);setScreen(previous)};
      // Safari already animates its own edge swipe.
      if((event as PopStateEvent&{hasUAVisualTransition?:boolean}).hasUAVisualTransition)apply();
      else moveTo(previous.depth<shownDepth.current?'pop':'push',apply);
      setDialogs(previous.restoreSearch && searchText.current ? [{type:'search'}]:[]);
      openShared();
    }
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);
  useLayoutEffect(() => {
    const y=route.name==='plan'?0:screen.offset??0;
    offset.current=y;
    reportScroll(y);
    scroll.current?.scrollTo({y,animated:false});
    if(y){
      const frame=requestAnimationFrame(()=>scroll.current?.scrollTo({y,animated:false}));
      return ()=>cancelAnimationFrame(frame);
    }
  }, [route, screen.depth]);

  function goto(target: AppRoute | HelperTab, plan?: Screen['plan'], replace = false, compareTo?:number, regionPick?:number,journey?:Screen['journey'],offsetY?:number,detail?:Detail) {
    const next:AppRoute=typeof target==='string'?{name:'assistant'}:target;
    setDialogs([]);
    setMessage('');
    if (!replace && !plan && !journey && !detail && regionPick === undefined && encodeRoute(route) === encodeRoute(next)) return;
    if(next.name==='routes')routeCache.current=undefined;
    const finish=browser && replace && page==='plan' && next.name==='trips' && plannerNav.current?.finish;
    const entry = { ...detail, route: next, offset:offsetY, compareTo, regionPick,journey, depth: finish ? Math.max(1,screen.depth) : screen.depth + (replace ? 0 : 1), plan };
    for(const depth of journeyDrafts.current.keys())if(depth>=entry.depth||depth<entry.depth-32)journeyDrafts.current.delete(depth);
    const previous={...screen,offset:offset.current,restoreSearch:opened?.type==='search'};
    if (finish) {
      finish(screen.depth>0,()=>{
        if (!screen.depth) history.replaceState({chinaAtlas:{route:{name:'discover'},depth:0}},'',routeUrl({name:'discover'}));
        history.pushState({chinaAtlas:entry},'',routeUrl(next));
        moveTo('tab',()=>setScreen(entry));
      });
      return;
    }
    if (browser) {
      if(!replace)history.replaceState({...history.state,chinaAtlas:previous},'');
      if (replace) {
        const {planCursor,...rest}=history.state ?? {};
        history.replaceState({...rest,chinaAtlas:entry},'',routeUrl(next));
      }
      else history.pushState({ chinaAtlas: entry }, '', routeUrl(next));
    } else if (!replace) stack.current.push(previous);
    const isTab=(name:string)=>primary.includes(name as PrimaryRoute);
    // Explicit Ask links open Helper. A tab press carries the word the traveller tapped.
    const picked=typeof target==='string'?target:next.name==='assistant'?'helper':undefined;
    moveTo(replace||isTab(next.name)&&isTab(route.name)?'tab':'push',()=>setScreen(entry,picked));
  }
  function openDetail(next: AppRoute, detail: Detail, replace = false) {
    goto(next, undefined, replace, undefined, undefined, undefined, 0, detail);
  }
  function showTrip(id: string, tripView: TripTab = 'itinerary', replace = false) {
    openDetail({name: 'trips'}, {tripView, tripId: id}, replace);
  }
  function openTab(name: PrimaryRoute) {
    if (name === 'toolkit' && screen.directory || name === 'trips' && screen.tripView) { goto({name}, undefined, true); return; }
    if(page===name){
      if(name==='discover')home.current.offset=undefined;
      scroll.current?.scrollTo({y:0,animated:!calm()});
      return;
    }
    if(name==='assistant'&&detailTrip){
      chooseTrip('city/'+detailTrip.id);
      if(chat.source?.key!=='city/'+detailTrip.id)setChat(emptyChat);
    }
    if(!screen.tripView&&primary.includes(page as PrimaryRoute))tabOffsets.current[page as PrimaryRoute]=offset.current;
    goto(name==='assistant'?helperTab:{name},undefined,false,undefined,undefined,undefined,tabOffsets.current[name]);
  }
  function back() {
    if (browser && screen.depth > 0) { history.back(); return; }
    const previous = stack.current.pop();
    if (previous) { setDialogs(previous.restoreSearch&&searchText.current?[{type:'search'}]:[]); moveTo('pop',()=>setScreen(previous)); return; }
    if (screen.directory || screen.citySection || screen.placeSection || screen.regionSection || screen.tripView) { goto(route, undefined, true); return; }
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
      return activityBack(screen,{sheet:opened?close:undefined, planner:plannerNav.current?.back, page:back});
    });
    return () => subscription.remove();
  });
  function start(entry: PlanEntry = {}) {
    goto({name:'plan'},entry);
  }
  function edit() {
    if (activeTrip) start({tripId:activeTrip.id});
  }
  function updateTrips(next: TripsStore, notice = '', requireSave=false) {
    const pending = { ...next, damaged: trips.damaged || next.damaged };
    try {
      const saved=persistTrips(pending,committedTrips.current);
      if(next.items.some(item=>!committedTrips.current.items.some(old=>old.id===item.id)))recordTrip();
      committedTrips.current=saved;
      setTrips(saved);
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
    home.current.previewing=false;
    try{write(focusKey,JSON.stringify(value))}catch{/* Current session still works. */}
  }
  function selectTrip(item:HubTrip){
    chooseTrip(item.key);
    setDialogs([]);
    scroll.current?.scrollTo({y:0,animated:false});
    if(item.kind==='city'&&trips.activeId!==item.item.id)updateTrips({...trips,activeId:item.item.id});
  }
  function replaceSaved(next:TripSource,expected:number){
    if(next.kind==='city'){
      const old=trips.items.find(item=>item.id===next.item.id);
      if(!old||Date.parse(old.updatedAt)!==expected)return false;
      return updateTrips({...trips,items:trips.items.map(item=>item===old?next.item:item)},'',true);
    }
    try{
      replaceRegionRecord(next.item,expected);
      reloadPlans(n=>n+1);
      return true;
    }catch{reloadPlans(n=>n+1);return false}
  }
  function rename(source:TripSource,name:string){
    const {next,expected,renameChat}=renameTrip(source,name);
    if(!replaceSaved(next,expected))return;
    setChat(renameChat);setRegionalChat(renameChat);
    return next;
  }
  function save(next: Trip, notice = '') {
    return updateTrips(saveTrip(trips, next, activeTrip?.id), notice);
  }
  function openItinerary(next: Trip, replaceId?: string) {
    const saved=saveTrip(trips,next,replaceId);
    if (route.name==='plan' && !updateTrips(saved,'',true)) {
      setMessage(language==='zh'?'未能保存，请检查存储空间并重试。':'Couldn’t save. Check device storage and try again.');
      return false;
    }
    chooseTrip('city/'+saved.activeId);
    showTrip(saved.activeId, 'itinerary', route.name === 'plan');
    if (route.name!=='plan') updateTrips(saved,'Itinerary saved on this device.');
    else setMessage('Itinerary saved on this device.');
    return true;
  }
  function generate(preferences: Preferences, pins: string[]) {
    const next = buildTrip(preferences, catalog, pins);
    const missing = missingStops(next);
    if (missing.length) {
      const names = missing.map(id => sightTitle(catalog.find(place => place.id === id)?.name??id)).join(', ');
      setMessage('Could not fit: ' + names + '. Check dates, city and pace or deselect a stop.');
      return;
    }
    const edited = trips.items.find(item => item.id === screen.plan?.tripId);
    const previous = edited?.trip;
    if (previous) {
      if(previous.costs){
        const children=preferences.childAges?.length ?? 0, seniors=preferences.seniors ?? 0;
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
    else return openItinerary(next);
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
    setScreen(next,helperTab); // Saving the preview keeps the traveller on this page.
  }
  const onJourney=(id:RegionId,preview?:RegionalPreferences,tab?:RegionTab,date?:string)=>goto({name:'journey',id},undefined,false,undefined,undefined,{tab,preview,date});
  const importRegion=(preview:RegionalPreferences)=>goto({name:'journey',id:preview.id},undefined,false,undefined,undefined,{preview,shared:true});
  const resumeJourney=(id:RegionId,prep?:boolean,today?:boolean)=>goto({name:'journey',id},undefined,false,undefined,undefined,{tab:prep?'Prepare':'Days',today});
  const onRegion = (id: string) => goto({ name: 'region', id });
  const onCity = (name: string) => goto({ name: 'city', key: resolveCity(name)?.city?.id ?? name });
  const onPlace = (place: Place) => goto({ name: 'place', id: place.id });
  const onPhrases = () => open({ type: 'phrases' });
  const onShow = (english: string, chinese: string, pinyin?: string) => open({ type: 'phrase', english, chinese, pinyin });
  const onGallery = (name = '') => goto({ name: 'journals', city: name || undefined });
  const onSwap = (day: number, id: string) => open({ type: 'swap', day, id });
  const openUrl = (url: string) => {
    openLink(url).catch(() => setMessage('This link could not open. Check your connection and try again.'));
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
      setMessage('Favourites could not be saved on this device.');
    }
  }
  const destination = route.name === 'city' ? resolveCity(route.key) : undefined;
  const [visitRequest,setVisitRequest]=useState<{id:string;date:string}>();
  const place = route.name === 'place' ? catalog.find(item => item.id === route.id) : undefined;
  // Start the optional gallery alongside the open guide, never during idle page preloads.
  const openingGuide = !!(destination?.city && (!screen.citySection || screen.citySection === 'Overview') ||
    place && !screen.placeSection);
  useLayoutEffect(() => {
    if (openingGuide) void chunk(() => import('./src/GuideHeader'), 'city').then(file => file.loadGallery()).catch(() => {});
  }, [openingGuide]);
  const planned = place && plannedVisit(focused, place.id);
  const journey=route.name==='journey'&&isRegionId(route.id)?route.id:undefined;
  const region = route.name === 'region' ? regions.find(item => item.id === route.id) : undefined;
  const guide=route.name==='route'?findRoute(route.id):undefined;
  const slug=guide?routeId(guide):'';
  const details=guide?guideOptions[slug]??guideDefaults(guide):undefined;
  const startGuide=()=>{
    if(!guide||!details)return;
    const {budget,people}=details;
    start({routeId:slug,start:details.dated ? details.start : undefined,budget:budget==='Comfort'?undefined:budget,people:people===1?undefined:people});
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
  function changeLocalRegion(fields:{bookings?:BookingContext['items'];visits?:string[];spending?:SpendBook}){
    if(!activeRegion)return false;
    try{
      saveRegionPlan(activeRegion.plan,activeRegion.done,{...fields,expected:activeRegion.updated});
      reloadPlans(v=>v+1);return true;
    }catch(error){
      if(error instanceof RegionalConflict){
        refreshRecord(v=>v+1);reloadPlans(v=>v+1);
        setMessage(language==='zh'?'行程已在其他窗口更改，请核对后重试。':'Trip changed in another window. Review the refreshed trip and try again.');
      }else setMessage(language==='zh'?'无法保存，请检查本机存储空间。':'Couldn’t save. Check device storage.');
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
        days:reservations.days.map((d,i)=>({date:d.date,name:d.name,local:cityCurrency(trip.days[i]?.city??'')})),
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
  // The entry checker starts from the trip in hand: how long, which places and how many separate mainland stays.
  function entryStay():EntryStay|undefined{
    if(activeTrip){
      const days=activeTrip.trip.days,stays=mainlandStays(days);
      if(stays.length)return {start:stays[0]!.start,days:Math.max(...stays.map(stay=>stay.days)),cities:[...new Set(days.map(day=>day.city))],entries:stays.length};
    }else if(activeRegion&&!['hk','mo','tw'].includes(activeRegion.plan.id)){
      const {id,start}=activeRegion.plan;
      return {start,days:regionBookingDays(activeRegion.plan,language).length,cities:id==='xz'?['lhasa']:id==='hi'?['sanya']:[],entries:1};
    }
  }
  const draftRegions=regions.filter(r=>regional[r.id]&&(!isRegionId(r.id)||!localPlans[r.id]));
  const city = destination?.city;
  const invalidDestination = (page==='journey'&&!journey) || (page === 'city' && !destination) || (page === 'place' && !place) || (page === 'region' && !region) || (page==='route'&&!guide);
  const requested=visitRequest&&visitRequest.id===place?.id&&visitRequest.date>=localDate?visitRequest.date:undefined;
  const visitDate=requested??(planned&&planned>=localDate?planned:localDate);
  useEffect(()=>{if(visitRequest&&visitRequest.id!==place?.id)setVisitRequest(undefined)},[place?.id,visitRequest]);
  const addPlace = opened?.type === 'addPlace' ? opened.place : undefined;

  function onToggle(id: string) {
    if (!trip) return;
    save({ ...trip, checked: trip.checked.includes(id) ? trip.checked.filter(item => item !== id) : [...trip.checked, id] });
  }
  function swap(replacement?: string) {
    if (opened?.type !== 'swap' || !trip) return;
    const { day, id } = opened;
    save(swapStop(trip,day,id,replacement),
      replacement ? 'Stop updated.' : 'Time freed up in your itinerary.');
    close();
  }
  async function refresh() {
    if (updating) return;
    setUpdating(true);
    try {
      const next = await (await chunk(() => import('./src/updates'))).fetchContent(version);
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

  const current: PrimaryRoute | undefined = page === 'plan' || page === 'journey' ? 'trips' : page === 'trips' || page === 'assistant' || page === 'toolkit' ? page : 'discover';
  const rootTab = primary.includes(page as PrimaryRoute);
  // A page with one main action shows that button in place of the tab bar.
  const actionPage = !!city || !!place || !!guide || !!journey;
  const headTop = compact ? insets.top + (rootTab ? barHeight : 12) : desktopHeight + 24;
  const footBottom = actionPage && (compact || !guide) ? 78 + insets.bottom + (Platform.OS==='ios'&&fontScale>1.3?Math.ceil(60*fontScale):Platform.OS==='android'&&fontScale>1.3?96:0) : compact ? tabHeight(fontScale) + insets.bottom : 0;
  const zh = language === 'zh';
  const barTitle = page === 'trips' ? 'Trips' : page === 'assistant' ? (translateTab?'Translate':'Helper') : page === 'toolkit' ? 'Toolkit' : page === 'plan' ? 'Plan your trip' : page === 'routes' ? 'Routes' : page === 'journals' ? 'Travel journals'
    : destination?.name ?? (place&&sightTitle(place.name)) ?? region?.name ?? guide?.name ?? '';
  const say = (value: string) => zh ? toChinese(value) : value;
  const toTop = () => scroll.current?.scrollTo({ y: 0, animated: !calm() });
  // The trip cover runs behind these buttons until it has scrolled away.
  const toolTone = compact && detailTrip && tripTab === 'itinerary' && !past ? 'photo' : 'bare';
  const tools = <>
    {!compact && <IconButton tone="bare" name="globe" label={zh ? 'Switch to English' : '切换为中文'} onPress={toggleLanguage} />}
    {translateTab?<View style={{width:44}}/>:<IconButton tone={toolTone} name="translate" label="Translate" onPress={onPhrases} />}
    <IconButton tone={toolTone} name="account" label="Account and settings" onPress={() => open({ type: 'account' })} />
  </>;
  const actions: HomeActions = {
    onCity, onRegion, onTab: openTab, toggleLanguage, onTranslate: onPhrases,
    onAccount: () => open({type:'account'}),
    onSearch: (initial = '') => {searchText.current=initial;open({type:'search'})},
    onTemplate: template => start({routeId:routeId(template)}),
    onGuide: item => goto({name:'route',id:routeId(item)}),
    onRoutes: index => goto({name:'routes'},undefined,false,index),
    onCities: () => open({type:'cities'}), onSaved: () => open({type:'favorites'}),
    onFavorite: id => favorite('city',id), onPlan: () => start(),
    onVisa: () => open({type:'survival',tool:'visa'}),
    onPayments: () => open({type:'guide',topic:'pay-setup'}),
  };
  const observer = useContext(ScreenObserver);
  useLayoutEffect(() => observer?.connect(opened?.type ?? page, {
    onCity, onPlace, onPlan: actions.onPlan, onAccount: actions.onAccount, onBuild: generate,
    scrollTo: y => scroll.current?.scrollTo({y, animated: false}),
  }));
  useEffect(() => {
    if (!launch?.action) return;
    const action = launch.action;
    launch.action = undefined;
    queueMicrotask(() => {
      // Sheet focus should return to the same trigger after the handoff.
      if (browser && launch.trigger) {
        const buttons = document.querySelectorAll<HTMLElement>('[aria-label]');
        Array.from(buttons).find(el => el.getAttribute('aria-label') === launch.trigger)?.focus({preventScroll:true});
      }
      action(actions);
    });
  }, [launch]);
  const accountPanel=opened?.type==='account'&&<Cloud expanded backup={backup&&backupAccount?<backup.BackupSettings/>:undefined} onDone={journey?undefined:close} {...{trip,catalog,onCopy}} regional={deviceRegion} onRegional={importRegion} onImport={openItinerary} />;
  const photoBar=Platform.OS!=='web'
    ? compact&&!past&&(toolTone==='photo'||Platform.OS==='ios'&&!!journey||!!guide||!!city&&!screen.citySection||!!place&&!screen.placeSection||!!region&&!screen.regionSection)
    : page==='city'||page==='place'||page==='region';
  return <LanguageContext.Provider value={language}><ClearNotice.Provider value={setMessage}><AppFrame style={styles.root} testID="atlas-ready"
    onAccessibilityEscape={Platform.OS==='ios'&&!modalOpen&&page!=='discover'?()=>{(plannerNav.current?.back??back)()}:undefined}>
    <StatusBar style={(Platform.OS!=='web'?nativeDark:isDark(appearance))||photoBar?'light':'dark'} />
    <Bleed.Provider value={{ x: compact ? 16 : 0, top: headTop }}>
    <View {...mark('page')} style={styles.page}>
    {journey?<SheetNotice.Provider value={message}>
      <RegionalJourney onCoverScroll={Platform.OS==='ios'?reportScroll:undefined} onRename={rename} key={journey+'-'+screen.depth+'-'+historyRevision} resume={regionDraft} id={journey} shared={screen.journey?.shared}
        onTeam={()=>open({type:'account'})} onAsk={(value,regional,saved)=>{
          if(saved)chooseTrip('region/'+regional.id);
          setRegionalChat(saved?emptyChat:{lines:[],regional});setQuestion(value);goto({name:'assistant'});
        }}
        onDraft={value=>{journeyDrafts.current.set(screen.depth,value)}} hash={browser?location.hash:screen.journey?.hash??''} initialOptions={screen.journey?.options} initialTab={screen.journey?.tab} openToday={screen.journey?.today} openDate={screen.journey?.date} openStop={screen.journey?.stop} preview={screen.journey?.preview}
        favorite={library.saved.includes(regionalSlug(journey))} onFavorite={()=>bookmark(regionalSlug(journey))}
        onBack={back} onTrips={()=>{chooseTrip('region/'+journey);goto({name:'trips'})}} onRegion={()=>onRegion(journey)} onToolkit={()=>goto({name:'toolkit'})}
        onHelp={topic=>topic==='visa'?open({type:'survival',tool:topic}):open({type:'guide',topic:topicGuide[topic]})}
        onSaved={clearJourneyPreview}
        {...{onCopy,onShow,openUrl,modalOpen,reviewBlocked}} notify={setMessage}/>
    </SheetNotice.Provider>:page === 'assistant' && !translateTab ? <View style={{flex:1,paddingTop:headTop,paddingBottom:compact?tabHeight(fontScale)+insets.bottom:0}} aria-hidden={modalOpen}>
      {canResume&&<Button mode="plain" icon="back" style={{alignSelf:'flex-start',marginHorizontal:16}} onPress={back}>Back to itinerary</Button>}
      <AIPlanner onReplace={replaceSaved} device={{row:focused,bookings:reservations,spending,switchable:hub.list.length>1,launch:kind=>{
        if(kind==='choose')return open({type:'picker'});
        if(kind==='route')return open({type:'finder'});
        if(kind==='translate')return onPhrases();
        if(kind==='currency'||kind==='visa')return open({type:'survival',tool:kind});
        if(kind==='help')return open({type:'rescue'});
        if(activeRegion){
          if(kind==='hotel')onJourney(activeRegion.plan.id,undefined,'Stays');
          else resumeJourney(activeRegion.plan.id,kind==='prepare',kind==='now'&&focused?.phase==='now');
        }else if(trip){
          showTrip(activeTrip!.id, kind==='prepare'?'checklist':kind==='hotel'||focused?.phase==='now'?'today':'itinerary');
        }else open({type:'finder'});
      }}} onFind={()=>open({type:'finder'})} initialText={question.current.epoch===epoch||expired?question.current.value:''} onText={setQuestion} key={epoch} onAccount={()=>open({type:'account'})} {...{catalog,onCity,openUrl,onCopy}} session={canResume?regionalChat:chat} update={canResume?setRegionalChat:setChat} onRegional={(plan,date)=>onJourney(plan.id,plan,undefined,date)} onSave={openItinerary}
        onGuide={topic => open({type:'guide',topic})} />
    </View> : page === 'discover' ? <View style={{ flex: 1 }} aria-hidden={modalOpen}>
      <Explore memory={home.current} compact={compact} top={compact ? insets.top : desktopHeight} {...actions} favorites={favorites}
        trip={upcoming?.kind === 'city' ? upcoming.item.trip : undefined}
        tripName={upcoming&&personalTitle(upcoming,zh)}
        today={upcoming?.kind === 'city' ? tripMoment(upcoming.item.trip, localDate) : undefined}
        regional={upcoming?.kind === 'region' ? regionalFeature(upcoming.item.plan, language, localDate) : undefined}
        onStop={stop=>{if(upcoming?.kind==='region')goto({name:'journey',id:upcoming.item.plan.id},undefined,false,undefined,undefined,{stop})}}
        onResume={() => {
          if (!upcoming) return;
          chooseTrip(upcoming.key);
          if (upcoming.kind === 'region') resumeJourney(upcoming.item.plan.id, false, upcoming.phase === 'now');
          else showTrip(upcoming.item.id, upcoming.phase === 'now' ? 'today' : 'itinerary');
        }} />
    </View> : <ScrollView ref={scroll} automaticallyAdjustKeyboardInsets={Platform.OS==='ios'} keyboardDismissMode={Platform.OS==='ios'?'interactive':undefined} scrollEventThrottle={32} onScroll={e=>{const {y}=e.nativeEvent.contentOffset;offset.current=y;reportScroll(y)}} aria-hidden={modalOpen} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
      contentContainerStyle={[styles.content, { paddingTop: headTop, paddingBottom: footBottom + 32 }, compact && { paddingHorizontal: 16 }, page !== 'journals' && { maxWidth: page === 'routes' || page==='route' || page === 'trips' ? 1136 : 896 }]}>
      {canResume&&<Button mode="plain" icon="back" style={{alignSelf:'flex-start'}} onPress={back}>Back to itinerary</Button>}
      {(volatile || trips.damaged) && <View accessibilityLiveRegion="polite" style={{ padding: 12, borderRadius: 10, backgroundColor: palette.warningPale }}>
        <T kind="small" style={{ color: palette.warning }}>{volatile ? 'Not saved. Copy your itinerary before closing this page.' : 'Some trips couldn’t open. Keep your data on this device and try again after updating the app.'}</T>
        {volatile && <Button mode="plain" onPress={() => updateTrips(trips, 'Itinerary saved on this device.')}>Retry saving</Button>}
      </View>}
      {translateTab&&<TranslatePage onShow={onShow} draft={translation.current}/>}
      {page === 'plan' && <View style={common.section}>
        <Planner onBack={back} navigation={plannerNav} toTop={()=>{
          offset.current=0;
          reportScroll(0);
          scroll.current?.scrollTo({y:0,animated:false});
        }}
          key={JSON.stringify(screen.plan)} entry={screen.plan ?? {}} onBuild={generate} catalog={catalog}
          favorites={favorites.places} saved={trips.items.find(item=>item.id===screen.plan?.tripId)?.trip} />
      </View>}
      {page === 'trips' && !detailTrip && <TripsHome items={hub.list} onNew={() => start()} onRoutes={() => goto({name: 'routes'})}
        onSelect={item => {
          selectTrip(item);
          if (item.kind === 'region') onJourney(item.item.plan.id);
          else showTrip(item.item.id);
        }}
        drafts={draftRegions.length ? <GroupedList>{draftRegions.map(r =>
          <ListRow key={r.id} icon="map" title={r.name} subtitle={zh ? '已选景点' : 'Saved stops'} onPress={() => onRegion(r.id)}/>
        )}</GroupedList> : undefined}/>}
      {page === 'trips' && detailTrip && trip && <TripViews tripKey={detailTrip.id}
          title={hubTitle({kind:'city',item:detailTrip},zh,say)}
          onRename={name=>!!rename({kind:'city',item:detailTrip},name)} onAsk={value=>{
          chooseTrip('city/'+detailTrip.id);setChat(emptyChat);setQuestion(value);goto({name:'assistant'});
        }} saveDay={next=>updateTrips(saveTrip(trips,next,detailTrip.id),'',true)} initialDay={focusDay&&activeTrip?.id===focusDay.id?focusDay.index:undefined}
        initialOptions={screen.options} spending={spending} reservations={reservations}
        updateBudget={next=>save(next,'Budget saved on this device.')} applyWeather={next=>save(next,language==='zh'?'已修改当天安排。':'Day plan updated.')} key={detailTrip.id+'-'+recordRevision+'-'+(screen.options ? screen.depth : '')} trip={trip} catalog={catalog} tab={tripTab}
        {...{ onCity, onRegion, onShow, onCopy }} onFavorites={() => open({ type: 'favorites' })}
        onTransfer={() => open({ type: 'transfer' })}
        onRescue={hotel => open({ type: 'rescue', hotel })}
        saveVisit={save} reviewBlocked={reviewBlocked}
        onPickTrip={()=>openTab('trips')}
        onDeleteTrip={() => open({ type: 'deleteTrip' })}
        onAddStop={day => open({ type: 'addStop', day })} onAddNote={day => open({ type: 'addNote', day })}
        onRemoveNote={(day, id) => { if (trip) save(removeCustomItemFromDay(trip, day, id)); }}
        onTab={tab => showTrip(detailTrip.id, tab)} onStay={(key,address)=>{
          if(!trip)return;
          const stays={...trip.stays};
          if(address)stays[key]=address;else delete stays[key];
          save({...trip,stays},address?'Address saved on this device.':'Address removed.');
        }} onShowAddress={address => onShow('Hotel address', address)} onEdit={edit} onFix={openItinerary} onPlan={() => start()}
        onShare={() => open({type:'share'})}
        onSearch={()=>{searchText.current='';open({type:'search'})}}
        onSetup={tool=>open({type:'survival',tool})} onKnow={topic=>open({type:'guide',topic})}
        onRoutes={()=>goto({name:'routes'})} onRecent={()=>open({type:'recent'})}
        onOffline={()=>open({type:'offline'})}
        {...{ onPlace, onSwap, onToggle, onPhrases, openUrl, compact }} />}
      {route.name === 'journals' && <View style={common.section}>
        <Journals onBack={back} key={route.city ?? ''} initialCity={route.city && (resolveCity(route.city)?.name ?? route.city)} />
      </View>}
      {page === 'toolkit' && <View style={common.section}>
        <TravelKit currentTrip={focused} live={hub.list.some(item => item.phase === 'now')} directory={screen.directory} initial={screen.tool}
          onDirectory={() => openDetail(route, {directory: true})} onBack={back} onSearch={()=>{searchText.current='';open({type:'search'})}} onShow={onShow} hotel={tonight} regionalShelf={activeRegion?<RegionalShelf record={activeRegion} onOpen={resumeJourney} kit/>:undefined}
          onGallery={()=>onGallery()} onOffline={()=>open({type:'offline'})} onGuide={topic => open({ type: 'guide', topic })} {...{ onPhrases, openUrl, updating, version }}
          onRescue={() => open({ type: 'rescue', hotel: tonight??(!regionalRecords.length&&trip&&tripMoment(trip).phase==='before'?staysAt(trip,0):undefined) })}
          onTool={tool => open({ type: 'survival', tool })} onAbout={() => open({ type: 'credits' })}
          onRefresh={refresh} available={!!contentUrl} />
        {webPreview && screen.directory && <Button mode="plain" onPress={() => open({ type: 'feedback' })}>Send feedback</Button>}
      </View>}
      {destination && <CityPage onPlanRegion={id => {if (isRegionId(id)) onJourney(id); else onRegion(id);}} onRegion={(id,focus)=>goto({name:'region',id},undefined,false,undefined,focus)} trip={trip} key={destination.name} {...{ destination, catalog, openUrl, onShow, onCopy, onPlace }}
        onRoutes={city => goto({ name: 'routes', city })}
        section={screen.citySection ?? 'Overview'} onSection={citySection => openDetail(route, {citySection})}
        favorite={favorites.cities.includes(city?.id ?? destination.name)} favoritePlaces={favorites.places}
        onFavorite={() => favorite('city', city?.id ?? destination.name)} onFavoritePlace={id => favorite('place', id)}
        onBack={back} onShare={sharePage} onJournal={onGallery} />}
      {place && <PlacePage date={visitDate} planned={planned} section={screen.placeSection}
        onSection={placeSection => openDetail(route, {placeSection})}
        navigation={opened?.type === 'navigate'} onNavigate={show => show ? open({type:'navigate'}) : close()}
        onAdd={() => open({type:'addPlace', place})} chooseDate={date=>setVisitRequest({id:place.id,date})} onRefresh={contentUrl?refresh:undefined} {...{catalog,onPlace,updating}} key={place.id} {...{ place, onShow, onCopy, openUrl }} favorite={favorites.places.includes(place.id)}
        onFavorite={() => favorite('place', place.id)} onBack={back} onShare={sharePage} />}
      {region && <RegionPage section={screen.regionSection} onSection={regionSection => openDetail(route, {regionSection})} onJourney={plan=>{if(isRegionId(region.id))onJourney(region.id,plan)}} key={region.id+'-'+(screen.regionPick ?? '')} region={region} initialPick={screen.regionPick} onBack={back} {...{onCity,onShow,onCopy,onPlace}} />}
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
        goto({name:'plan'}, {routeId:routeId(template),start,budget:budget==='Comfort'?undefined:budget,people:people===1?undefined:people});
      }} />}
      {invalidDestination && <EmptyState title="Destination unavailable" detail="Choose a destination from the map."
        action={{ label: 'Back to Discover', onPress: back }} />}
    </ScrollView>}
    </View>
    </Bleed.Provider>
    <View aria-hidden={modalOpen} style={styles.foot}>
      {guide&&compact&&<StickyBottomBar icon="calendar" label="Plan this route" onPress={startGuide}/>}
      {city && <StickyBottomBar icon="calendar" label="Plan a trip here"
        onPress={() => start({city:city.id})} />}
      {place && !fullyClosed(place.id,visitDate) && <StickyBottomBar icon={planned ? 'navigate' : 'plus'} label={planned ? 'Navigate' : 'Add to trip'}
        onPress={() => planned ? open({type:'navigate'}) : open({type:'addPlace', place})} />}
    </View>
    {compact && page !== 'discover' && !journey && <View aria-hidden={modalOpen} style={styles.head}>
      <PageBar onPinned={observer?.pinned} overPhoto={toolTone === 'photo'} title={say(barTitle)} shown={past && (page !== 'assistant'||translateTab)} onBack={rootTab ? undefined : ()=>(plannerNav.current?.back ?? back)()} onTop={toTop}>{rootTab && tools}</PageBar>
    </View>}
    {!compact && <View aria-hidden={modalOpen} style={styles.head}><TopBar current={current} helperTab={helperTab} onTab={openTab}>{tools}</TopBar></View>}
    {compact && !actionPage && <View aria-hidden={modalOpen} style={styles.foot}><TabBar current={current} helperTab={helperTab} onTab={openTab} /></View>}
    {!modalOpen && message !== '' && <View key={message} {...mark('toast')} pointerEvents="none" accessibilityLiveRegion="polite"
      style={[styles.toast, { bottom: (compact || actionPage ? 78 + insets.bottom : 12) + 12 }]}>
      <T kind="small" style={{ color: palette.onPhoto, fontWeight: '600', textAlign: 'center' }}>{message}</T>
    </View>}
    {Platform.OS==='ios'&&photoBar&&<PhotoStatusShade top={insets.top}/>}
    <SheetNotice.Provider value={message}>
    {opened?.type === 'guide' && <KnowHowSheet key={opened.topic??'all'} initial={opened.topic} onTool={tool=>open({type:'survival',tool})} onClose={close} {...{ openUrl, onShow }} />}
    {opened?.type === 'cities' && <CityDirectory onCity={onCity} onClose={close}/>}
    {opened?.type === 'search' && <Destinations initial={searchText.current} onQuery={value=>{searchText.current=value}} onClose={close} {...{ onCity, onRegion, onShow, onPlace, catalog, favorites }}
      onLink={({route, regionPick, ...detail}) => goto(route, undefined, false, undefined, regionPick, undefined, 0, detail)}
      onLibrary={type => open({type})}
      onTripOptions={() => {
        if (activeRegion) goto({name: 'journey', id: activeRegion.plan.id}, undefined, false, undefined, undefined, {options: true});
        else if (activeTrip) openDetail({name: 'trips'}, {tripId: activeTrip.id, tripView: 'itinerary', options: true});
        else goto({name: 'trips'});
      }}
      onFocus={(id,index)=>goto({name:'region',id},undefined,false,undefined,index)}
      onAsk={value=>{setChat({lines:[],detached:true});setQuestion(value);goto({name:'assistant'})}}
      onGuide={topic=>open({type:'guide',topic})}
      onShortcut={topic=>{
        if(topic==='translate')onPhrases();
        else if(topic==='offline')open({type:'offline'});
        else if(topic==='Payments'||topic==='Transport'||topic==='Connectivity')open({type:'guide',topic:topicGuide[topic]});
        else open({type:'survival',tool:topic});
      }}/>}
    {opened?.type === 'offline' && <OfflineGuide focused={focused} onClose={close}/>}
    {opened?.type==='finder'&&<RouteFinderSheet initial={finderInput} catalog={catalog} onClose={close} onPick={({choice},input)=>{
      setFinderInput(input);
      if(choice.kind==='region'){onJourney(choice.plan.id,choice.plan);return;}
      const id=routeId(choice.template);
      const {start,budget,people}=input;
      setGuideOptions(prev=>({...prev,[id]:{start,budget,people,dated:input.dated}}));
      goto({name:'route',id});
    }}/>}
    {opened?.type === 'account' && <Sheet title="Account and settings" onClose={close}>
      {Platform.OS==='ios'&&accountPanel}
      <View style={{ gap: 8 }}>
        <T raw kind="card">Language · 语言</T>
        <SegmentedControl options={['English', '中文']} value={zh ? '中文' : 'English'} onChange={value => chooseLanguage(value === '中文' ? 'zh' : 'en')} />
        <T kind="card" style={{ marginTop: 8 }}>Appearance</T>
        <SegmentedControl options={['System', 'Light', 'Dark']} value={appearance === 'system' ? 'System' : appearance === 'light' ? 'Light' : 'Dark'} onChange={value => {
          const next = value.toLowerCase() as Appearances;
          showAppearance(next);
          try { setAppearance(next); } catch { /* The choice still applies until the app closes. */ }
          if (!browser) setMessage(zh ? '下次打开应用时生效。' : 'Applies the next time you open the app.');
        }} />
      </View>
      {!snapshot&&<GroupedList>
        <ListRow title="Transfer itinerary" icon="switch" subtitle={zh?'用迁移码与旅伴分享，无需登录。':'Share a trip code without signing in.'} onPress={()=>open({type:'transfer'})}/>
      </GroupedList>}
      {Platform.OS!=='ios'&&accountPanel}
      <UnsentDrafts />
      <GroupedList>
        <ListRow title="Recently viewed" icon="time" onPress={()=>open({type:'recent'})}/>
        <ListRow title="Favourites" icon="heart" onPress={()=>open({type:'favorites'})}/>
        {snapshot&&<ListRow title="Transfer itinerary" icon="switch" onPress={()=>open({type:'transfer'})}/>}
        <ListRow title="Offline access" icon="offline" onPress={()=>open({type:'offline'})}/>
        <ListRow title="Help and feedback" icon="message" onPress={()=>openUrl(infoLink(supportURL,language))}/>
        <ListRow title={language==='zh'?'使用条款':'Terms of use'} icon="external" onPress={()=>openUrl(infoLink(termsURL,language))}/>
        <ListRow title="Privacy and credits" icon="privacy" onPress={()=>open({type:'credits'})}/>
        <ListRow title="Clear travel data" icon="trash" onPress={()=>open({type:'clear'})}/>
      </GroupedList>
    </Sheet>}
    {opened?.type==='recent'&&<RecentPages {...{library,goto}} change={changeLibrary} onClose={close}/>}
    {opened?.type === 'favorites' && <Sheet title="Favourites" onClose={close}>
      {!library.saved.length&&!favorites.cities.length&&!favorites.places.length&&
        <T raw>{language==='zh'?'点按城市、景点或路线上的爱心即可收藏。':'Tap the heart to save a city, sight or route.'}</T>}
      <SavedRoutes ids={library.saved} goto={goto} remove={bookmark}/>
      <SavedList {...{ favorites, catalog, onCity, onPlace }} />
    </Sheet>}
    {addPlace&&<VisitPicker preferred={requested} place={addPlace} catalog={catalog} items={trips.items} selected={activeTrip?.id} regions={localPlans} onClose={close}
      onPlan={()=>start({place:addPlace.id})}
      onView={(id,index)=>{
        chooseTrip('city/'+id);landOnDay({id,index});showTrip(id, 'today');
      }}
      onRegional={(id,stop)=>{chooseTrip('region/'+id);goto({name:'journey',id},undefined,false,undefined,undefined,{tab:'Days',stop})}}
      commit={(id,previous,next)=>{
        if(trips.items.find(entry=>entry.id===id)?.trip!==previous||!updateTrips(saveTrip(trips,next,id),'',true))return false;
        chooseTrip('city/'+id);return true;
      }}
    />}
    {opened?.type === 'swap' && trip && <SwapSheet trip={trip} dayIndex={opened.day} stopId={opened.id} catalog={catalog} onClose={close} onChange={swap}
      onMove={offset => { save(moveStop(trip, opened.day, opened.id, offset), 'Stop moved.'); close(); }} />}
    {opened?.type === 'addStop' && trip && <AddStopSheet trip={trip} dayIndex={opened.day} catalog={catalog} onClose={close}
      onAdd={id => { save(addStopToDay(trip, opened.day, id, catalog)); close(); }} />}
    {opened?.type === 'addNote' && trip && <AddNoteSheet onClose={close}
      onAdd={(title, note) => { save(addCustomItemToDay(trip, opened.day, title, note)); close(); }} />}
    {opened?.type === 'deleteTrip' && activeTrip && <Sheet title="Delete this trip?" onClose={close}>
      <T raw kind="card">{hubTitle({kind:'city',item:activeTrip},zh,say)}</T>
      <T raw>{zh?'删除行程和清单。开启备份时，其他设备也会同步删除。':'This deletes the trip and checklist, including synced copies when backup is on.'}</T>
      {!!activeTrip.spending?.entries.length&&<T raw style={{color:palette.warning}}>{language==='zh'?'本机的支出记录也会删除。':'Your local expense records will be deleted too.'}</T>}
      {!!activeTrip.bookings?.length&&<T raw style={{color:palette.warning}}>{language==='zh'?'本机预订时间也会移除，外部订单不受影响。':'Saved reservation times will also be removed. External bookings stay in place.'}</T>}
      <View style={common.wrap}>
        <Button mode="outline" onPress={close}>Cancel</Button>
        <Button onPress={() => { updateTrips(deleteTrip(trips, activeTrip.id)); openTab('trips'); close(); }}>Delete trip</Button>
      </View>
    </Sheet>}
    {opened?.type === 'survival' && <SurvivalSheet tool={opened.tool} stay={entryStay()} onClose={close} {...{ onCopy, openUrl }} />}
    {opened?.type==='picker'&&<TripPicker items={hub.list} selected={focused?.key} onClose={close} onSelect={selectTrip} onNew={()=>start()}/>}
    {opened?.type === 'phrases' && <Phrasebook onClose={close} onShow={onShow} draft={page==='assistant'?translation.current:undefined} />}
    {opened?.type === 'phrase' && <Sheet title="Show this in Chinese" detail={opened.english} onClose={close} fullScreen>
      <View style={styles.showCard}>
        <T raw kind="heading" selectable style={{ fontFamily: undefined, textAlign: 'center', fontSize: opened.chinese.length > 26 ? 34 : 44, lineHeight: opened.chinese.length > 26 ? 50 : 62, letterSpacing: 0 }}>{opened.chinese}</T>
        {!!opened.pinyin && <T raw selectable style={{ textAlign: 'center' }}>{opened.pinyin}</T>}
      </View>
      <View style={[common.wrap, { justifyContent: 'center' }]}>
        <Button mode="soft" icon="copy" onPress={() => onCopy(opened.chinese)}>Copy Chinese</Button>
        {canSpeakMandarin() && <Button mode="outline" icon="translate" onPress={() => speakMandarin(opened.chinese)}>Speak Mandarin</Button>}
      </View>
    </Sheet>}
    {opened?.type === 'credits' && <Credits onClose={close} openUrl={openUrl} onClear={() => open({ type: 'clear' })} />}
    {opened?.type === 'transfer' && <TransferSheet regional={deviceRegion} onRegional={importRegion} showAccount={!!snapshot&&page==='assistant'} {...{ trip, catalog, onCopy }} onClose={close} onImport={next => {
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
      <T>Remove all trips, addresses, favourites and local request drafts on this device? This cannot be undone.</T>
      <Button mode="outline" onPress={() => {
        try {
          if(diagnosticsAllowed())diagnosticsChoice(false);
          removeKeys(['pending-agency-v1','backup-state-v1','backup-copies-v1','helper-consent-v1',helperTabKey,'departure-reminder-v1',planDraftKey,passportKey,phraseKey,moneyKey,focusKey,libraryKey,listKey,regionPlanKey,'translate-language','trip-v1', 'trips-v2', 'trips-recovery', 'favorites-v1', 'specialist-requests-v1']);
          setVolatile(false);forgetMoney();
          void chunk(()=>import('./src/entryProfile')).then(file=>file.savePassportCountry(),()=>{});
          translation.current={};searchText.current='';setQuestion('');setRegionalChat(emptyChat);home.current={selection:0,card:0};
          void forgetSync();setChat(emptyChat);
          setLibrary(loadLibrary());setGuideOptions({});setFinderInput(undefined);routeCache.current=undefined;searchText.current='';
          setSelection(undefined);reloadPlans(v=>v+1);committedTrips.current=loadTrips();setTrips(committedTrips.current); setFavorites(loadFavorites());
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
    {webPreview && opened?.type === 'feedback' && <PreviewForm onClose={close} />}
    {opened?.type==='share'&&trip&&<LinkSheet trip={trip}
      onClose={close} onCopy={onCopy} invite={webPreview}/>}
    {opened?.type==='routeShare'&&guide&&<LinkSheet route url={publicLink(route)} title={language==='zh'?toChinese(guide.name):guide.name}
      onClose={close} onCopy={onCopy}/>}
    {!!shared && <SharedTrip key={historyRevision} hash={shared} device={deviceRegion??trip} catalog={catalog}
      onClose={closeShared} onSave={openItinerary}/>}
    </SheetNotice.Provider>
    {backup&&(backupAccount||accountOffline)&&<backup.BackupHost key={backupAccount??'offline'} account={backupAccount} refresh={refreshBackup}/>}
  </AppFrame></ClearNotice.Provider></LanguageContext.Provider>;
}

function savedLanguage(): Language {
  try { return read('language') === 'zh' ? 'zh' : 'en'; } catch { return 'en'; }
}

// Remount from the saved itinerary without clearing device storage or exposing
// the failing URL, a screenshot, or any trip details in a support request.
class AtlasBoundary extends Component<{launch?: HomeLaunch}> {
  state={failed:false,helpUnavailable:false};
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(error:Error){recordCrash(error)}
  render(){
    if(!this.state.failed)return <Atlas launch={this.props.launch}/>;
    const language=savedLanguage(),zh=language==='zh',hint=diagnosticHint(zh);
    return <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={{flexGrow:1,justifyContent:'center',padding:24,alignItems:'center',gap:12}}>
        <Text accessibilityRole="header" style={{color:palette.ink,fontSize:28,fontWeight:'700',textAlign:'center'}}>
          {zh?'暂时无法打开这一页':'This page couldn’t open'}
        </Text>
        <Text style={{fontSize:16,color:palette.ink,textAlign:'center',maxWidth:355}}>
          {zh?'返回首页重试。不会清除已保存的行程。':'Return to the map to try again. Your saved trips won’t be cleared.'}
        </Text>
        {!!hint&&<Text style={{fontSize:themeSize.small,color:palette.muted,textAlign:'center'}}>{hint}</Text>}
        <Pressable accessibilityRole="button" style={{minHeight:48,borderRadius:radius.round,paddingHorizontal:24,justifyContent:'center',backgroundColor:palette.accentFill}}
          onPress={()=>{
            if(browser)history.replaceState(null,'',routeUrl({name:'discover'}));
            this.setState({failed:false,helpUnavailable:false});
          }}><Text style={{fontSize:17,fontWeight:'600',color:palette.onPhoto}}>{zh?'回到地图':'Back to map'}</Text></Pressable>
        <Pressable accessibilityRole="link" style={{minHeight:46,justifyContent:'center'}} onPress={()=>
          openLink(infoLink(supportURL,language)).catch(()=>this.setState({helpUnavailable:true}))}>
          <Text selectable style={{color:palette.accent,fontSize:16}}>{this.state.helpUnavailable?infoLink(supportURL,language):zh?'打开帮助':'Open help'}</Text>
        </Pressable>
      </ScrollView>
    </SafeAreaView>;
  }
}

startDiagnostics();
export default function App({launch}: {launch?: HomeLaunch} = {}) {
  return <SafeAreaProvider initialMetrics={browser && !launch ? webInsets() : undefined}><AtlasBoundary launch={launch} /></SafeAreaProvider>;
}

const styles = StyleSheet.create({
  showCard: { minHeight: 340, justifyContent: 'center', gap: 16, paddingVertical: 24 },
  root: { flex: 1, backgroundColor: palette.canvas },
  page: { flex: 1, overflow: 'hidden', backgroundColor: palette.canvas },
  head: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 4, pointerEvents: 'box-none' },
  foot: { position: 'absolute', bottom: 0, left: 0, right: 0, zIndex: 4, pointerEvents: 'box-none' },
  content: { width: '100%', maxWidth: 1260, alignSelf: 'center', paddingHorizontal: 24, paddingTop: 24, paddingBottom: 32, gap: 24 },
  toast: { ...depth.float, position: 'absolute', alignSelf: 'center', backgroundColor: palette.toast, borderRadius: radius.round, paddingHorizontal: 20, paddingVertical: 12, maxWidth: '91%', zIndex: 5 },
});
