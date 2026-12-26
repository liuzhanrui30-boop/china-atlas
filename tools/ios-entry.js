// Only the unsigned simulator build sets ENTRY_FILE to this probe. Run the real
// entry after checking the optional bridges and seeding the app's saved language.
require('@expo/metro-runtime');
const {requireNativeModule} = require('expo');
const {Appearance, AppRegistry, Settings} = require('react-native');
const {createElement, useEffect} = require('react');
const {File, Paths} = require('expo-file-system');

const bridges = {
  AtlasAppleSignIn: ['signIn', 'cancel', 'credentialState', 'hasGoogleClient'],
  AtlasBackup: ['prepare'],
  AtlasStoreKit: ['country', 'products', 'buy', 'owned', 'unfinishedPass', 'finish', 'manage', 'refunds', 'refund'],
  AtlasStoreReview: ['isOnline', 'requestReview'],
};
for (const [name, methods] of Object.entries(bridges)) {
  const bridge = requireNativeModule(name);
  for (const method of methods) {
    if (typeof bridge[method] !== 'function') throw Error('Missing ' + name + '.' + method);
  }
}

const language = Settings.get('AppleLanguages')?.[0]?.split('-')[0];
if (language !== 'en' && language !== 'zh') throw Error('Unexpected simulator language');
const {read, write} = require('../src/storage');
write('language', language);

const {ScreenObserver} = require('../src/screenObserver');
const start = '2030-05-13';
const zh = language === 'zh';
const screens = {
  beijing: ['city', zh ? '北京' : 'Beijing'],
  ...(zh ? {disneyland: ['place', '上海迪士尼乐园']} : {
    'beijing-scrolled': ['city', 'Beijing'],
    badaling: ['place', 'Badaling Great Wall'],
  }),
  plan: ['plan', zh ? '想去哪里？' : 'Where do you want to go?'],
  trip: ['trips', zh ? '北京 → 西安 → 上海' : 'Beijing → Xi’an → Shanghai'],
  account: ['account', zh ? '账号与设置' : 'Account and settings'],
};

// Only the fresh simulator container can issue these fixed requests.
// The host waits for each receipt and takes the picture before requesting the next.
const request = new File(Paths.document, 'atlas-request');
let current, actions, requested, pending;
function poll() {
  if (!actions || !request.exists) return;
  const name = request.textSync();
  if (name === requested || !Object.hasOwn(screens, name)) return;
  requested = pending = name;
  switch (name) {
    case 'beijing': return actions.onCity('Beijing');
    case 'beijing-scrolled': return actions.scrollTo(340);
    case 'badaling':
    case 'disneyland': {
      const id = name === 'badaling' ? 'badaling' : 'shanghai-disneyland';
      return actions.onPlace(require('../src/catalog').places.find(place => place.id === id));
    }
    case 'plan': return actions.onPlan();
    case 'account': return actions.onAccount();
    case 'trip': {
      const {defaultPreferences} = require('../src/planner');
      const preferences = defaultPreferences(8, ['beijing', 'xian', 'shanghai'], start);
      if (!actions.onBuild(preferences, [])) pending = undefined;
    }
  }
}
const observer = {
  connect(screen, next) {
    current = screen;
    actions = next;
    return () => { current = actions = undefined; };
  },
  heading: text => confirmLayout(text, false),
  pinned: text => confirmLayout(text, true),
};
function confirmLayout(text, pinned) {
  if (!pending || pinned !== (pending === 'beijing-scrolled')) return;
  const [screen, expected] = screens[pending];
  if (screen !== current || text !== expected) return;
  if (pending === 'trip') {
    const {items, activeId} = require('../src/tripsStore').loadTrips();
    const saved = items.find(item => item.id === activeId)?.trip;
    if (saved?.preferences.start !== start || saved.days.length !== 8) return;
  }
  const receipt = new File(Paths.document, 'atlas-shown-' + pending);
  pending = undefined;
  receipt.create();
  receipt.write(text);
}

function Mounted({children}) {
  useEffect(() => {
    const ready = new File(Paths.document, 'atlas-mounted');
    ready.create();
    const run = read('language') + '-' + Appearance.getColorScheme();
    ready.write(run);
    if (run === 'en-light' || run === 'zh-dark') {
      const timer = setInterval(poll, 250);
      return () => clearInterval(timer);
    }
  }, []);
  return createElement(ScreenObserver.Provider, {value: observer}, children);
}
AppRegistry.setWrapperComponentProvider(() => Mounted);
require('../index');
