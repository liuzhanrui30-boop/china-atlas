// Only the unsigned simulator build sets ENTRY_FILE to this probe. Run the real
// entry after checking the optional bridges and seeding the app's saved language.
require('@expo/metro-runtime');
const {requireNativeModule} = require('expo');
const {Appearance, AppRegistry, Settings} = require('react-native');
const {useEffect} = require('react');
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

function Mounted({children}) {
  useEffect(() => {
    const ready = new File(Paths.document, 'atlas-mounted');
    ready.create();
    ready.write(read('language') + '-' + Appearance.getColorScheme());
  }, []);
  return children;
}
AppRegistry.setWrapperComponentProvider(() => Mounted);
require('../index');
