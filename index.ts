import '@expo/metro-runtime';
import { registerRootComponent } from 'expo';
import App from './App';
import { chineseReady, loadChinese } from './src/dictionary';
import { read } from './src/storage';

const start = () => registerRootComponent(App);
let chinese = false;
try { chinese = read('language') === 'zh'; } catch { /* Private browsing without storage starts in English. */ }
if (chinese && !chineseReady()) void loadChinese().then(start, start);
else start();
