import {useEffect, useRef, useState} from 'react';
import {useWindowDimensions, View} from 'react-native';
import {SafeAreaProvider, useSafeAreaInsets} from 'react-native-safe-area-context';
import {afterHomePaint, chunk} from './chunks';
import {chineseReady, loadChinese} from './dictionary';
import {diagnosticScreen, startDiagnostics} from './diagnostics';
import {Explore, type HomeMemory} from './Explore';
import {loadFavorites} from './favorites';
import type {HomeActions, HomeLaunch} from './homeLaunch';
import {hasSession} from './keyStore';
import {LanguageContext} from './language';
import {mark} from './motion';
import {desktopHeight, TabBar, TopBar} from './Shell';
import {helperTabKey, initialHelperTab} from './providerChoice';
import {read} from './storage';
import {Button, depth, IconButton, palette, radius, T} from './ui';
import {useDiscovery} from './useDiscovery';
import {webInsets} from './webInsets';

async function fullApp() {
  // Another tab can switch language while the map is open.
  let chinese = false;
  try { chinese = read('language') === 'zh'; } catch { /* Continue in the current language. */ }
  if (chinese && !chineseReady()) await loadChinese();
  return (await chunk(() => import('../App'), 'start')).default;
}

// The initial map needs no planner, visit schedules or regional itineraries.
// Restore saved trips, accounts and deep links through the regular app from the outset.
export function initialApp() {
  const base = process.env.EXPO_PUBLIC_PAGES_BASE ?? '';
  try {
    if ((location.pathname === base + '/' || location.pathname === base) && !location.hash &&
        !history.state?.chinaAtlas && !hasSession() && !read('trips-v2') && !read('trip-v1') && !read('region-plans-v1')) {
      startDiagnostics();
      diagnosticScreen('discover');
      return FirstVisit;
    }
  } catch { /* Let normal recovery handle unavailable storage. */ }
  return fullApp();
}

type Loaded = {App: Awaited<ReturnType<typeof fullApp>>; launch: HomeLaunch};
function FirstVisit() {
  const [loaded, set] = useState<Loaded>();
  // Preserve the measured insets during handoff, including in standalone mode.
  const [initialMetrics] = useState(webInsets);
  return <SafeAreaProvider initialMetrics={initialMetrics}>{loaded ? <loaded.App launch={loaded.launch}/> : <FirstMap onOpen={set}/>}</SafeAreaProvider>;
}

function FirstMap({onOpen}: {onOpen: (next: Loaded) => void}) {
  const {width, fontScale} = useWindowDimensions(), insets = useSafeAreaInsets();
  const compact = width < 945 || width / fontScale < 930;
  const [zh] = useState(() => read('language') === 'zh');
  const [helperTab] = useState(initialHelperTab);
  const [favorites] = useState(loadFavorites);
  const [memory] = useState<HomeMemory>({selection: 0, card: 0});
  const request = useRef<HomeLaunch | undefined>(undefined);
  const [status, setStatus] = useState<'loading' | 'failed'>();
  useDiscovery(false, afterHomePaint());

  // Keep the map live while the next screen downloads. Deliver the original
  // intent once, through the same callbacks as any later visit to Discover.
  function open(action?: HomeLaunch['action']) {
    const trigger = document.activeElement?.getAttribute('aria-label');
    const launch = {memory, helperTab, action, trigger};
    request.current = launch;
    setStatus('loading');
    void fullApp().then(App => {
      if (request.current === launch) onOpen({App, launch});
    }, () => { if (request.current === launch) setStatus('failed'); });
  }
  useEffect(() => {
    const resume = () => open();
    const changed = ({key}: StorageEvent) => {
      if (key === 'china-atlas:' + helperTabKey) return;
      if (!key || key.startsWith('china-atlas:') || key.startsWith('china-atlas.signin.')) resume();
    };
    window.addEventListener('popstate', resume);
    window.addEventListener('hashchange', resume);
    window.addEventListener('storage', changed);
    return () => {
      window.removeEventListener('popstate', resume);
      window.removeEventListener('hashchange', resume);
      window.removeEventListener('storage', changed);
    };
  }, []);
  const actions: HomeActions = {
    onCity: id => open(a => a.onCity(id)), onRegion: id => open(a => a.onRegion(id)),
    onSearch: query => open(a => a.onSearch(query)), onTemplate: item => open(a => a.onTemplate(item)),
    onGuide: item => open(a => a.onGuide(item)), onRoutes: index => open(a => a.onRoutes(index)),
    onVisa: () => open(a => a.onVisa()), onPayments: () => open(a => a.onPayments()),
    onTranslate: () => open(a => a.onTranslate()), onFavorite: id => open(a => a.onFavorite(id)),
    onSaved: () => open(a => a.onSaved()), onCities: () => open(a => a.onCities()),
    onPlan: () => open(a => a.onPlan()), onAccount: () => open(a => a.onAccount()),
    onTab: page => open(a => a.onTab(page)), toggleLanguage: () => open(a => a.toggleLanguage()),
  };
  return <LanguageContext.Provider value={zh ? 'zh' : 'en'}>
    <View testID="atlas-ready" style={{flex:1, backgroundColor:palette.canvas}}>
      <View {...mark('page')} style={{flex:1, overflow:'hidden'}}>
        <Explore {...actions} firstPaint={afterHomePaint()} memory={memory} compact={compact} top={compact ? insets.top : desktopHeight}
          favorites={favorites} onResume={actions.onPlan} onStop={actions.onPlan}/>
      </View>
      {compact ? <TabBar current="discover" helperTab={helperTab} onTab={actions.onTab}/> :
        <TopBar current="discover" helperTab={helperTab} onTab={actions.onTab}>
          <IconButton tone="bare" name="globe" label={zh ? 'Switch to English' : '切换为中文'} onPress={actions.toggleLanguage}/>
          <IconButton tone="bare" name="translate" label="Translate" onPress={actions.onTranslate}/>
          <IconButton tone="bare" name="account" label="Account and settings" onPress={actions.onAccount}/>
        </TopBar>}
      {status && <View accessibilityLiveRegion="polite" style={{...depth.float, position:'absolute', alignSelf:'center',
        top:insets.top + 84, maxWidth:'90%', padding:16, borderRadius:radius.card, backgroundColor:palette.paper}}>
        <T raw>{status === 'loading' ? zh ? '正在加载…' : 'Loading…' :
          zh ? '页面未能加载，请检查网络后重试。' : 'Couldn’t load this page. Check your connection.'}</T>
        {status === 'failed' && <Button onPress={() => open(request.current?.action)}>{zh ? '重试' : 'Try again'}</Button>}
      </View>}
    </View>
  </LanguageContext.Provider>;
}
