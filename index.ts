import '@expo/metro-runtime';
import {registerRootComponent} from 'expo';
import {chineseReady, loadChinese} from './src/dictionary';
import {initialApp} from './src/initialApp';
import {read} from './src/storage';

let chinese = false;
try { chinese = read('language') === 'zh'; } catch { /* Storage may be disabled. */ }

async function start() {
  // Never replace a Chinese first screen with untranslated controls on failure.
  if (chinese && !chineseReady()) await loadChinese();
  const App = initialApp();
  registerRootComponent(typeof App === 'function' ? App : await App);
}
void start().catch(error => {
  const shell = typeof document !== 'undefined' && document.getElementById('atlas-shell');
  if (shell) shell.dispatchEvent(new Event('error'));
  else throw error;
});
