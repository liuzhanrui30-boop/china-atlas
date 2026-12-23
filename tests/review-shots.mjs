// Run this same file against both Pages exports. Only the updated build needs --check.
// node tests/review-shots.mjs --build dist/github-pages --output dist/review/R2/after --check
import {existsSync, mkdirSync, readFileSync, statSync, writeFileSync} from 'node:fs';
import {resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import config from '../src/publicConfig.json' with {type: 'json'};
import chinese from '../src/zh.json' with {type: 'json'};
import ids from '../src/routeIds.json' with {type: 'json'};

const {values} = parseArgs({options: {
  build: {type: 'string', default: 'dist/github-pages'}, output: {type: 'string'}, out: {type: 'string'}, check: {type: 'boolean'},
}});
const build = resolve(values.build), output = resolve(values.output ?? values.out ?? 'dist/review/R2/after');
const root = new URL(config.web + '/');
function localFile(url) {
  if (!url.href.startsWith(root.href)) return;
  let path = resolve(build, decodeURIComponent(url.pathname.slice(root.pathname.length)));
  if (path !== build && !path.startsWith(build + sep)) return;
  if (existsSync(path) && statSync(path).isDirectory()) path = resolve(path, 'index.html');
  return existsSync(path) ? path : undefined;
}
const html = readFileSync(resolve(build, 'index.html'), 'utf8');
const entry = html.match(/id="atlas-shell" src="([^"]+)"/)?.[1] ?? html.match(/<script[^>]+src="([^"]*\/index-[^"]+\.js)"/)?.[1];
const script = entry && localFile(new URL(entry, root));
if (!script) throw Error('Missing first script in ' + build);
const gzipBytes = gzipSync(readFileSync(script)).length;
const shots = [], failures = [];
if (gzipBytes > 505000) failures.push('First script exceeds 505 KB gzip');
mkdirSync(output, {recursive: true});
const browser = await chromium.launch({channel: process.env.ATLAS_BROWSER || 'chrome'});
try {
  for (const width of [320, 390, 430]) for (const language of ['en', 'zh']) for (const theme of ['light', 'dark']) {
    const prefix = [width, language, theme].join('-');
    const page = await browser.newPage({viewport: {width, height: 844}, deviceScaleFactor: 1, isMobile: true,
      hasTouch: true, timezoneId: 'Asia/Shanghai', serviceWorkers: 'block', reducedMotion: 'reduce', colorScheme: theme});
    page.setDefaultTimeout(12000);
    page.on('pageerror', error => failures.push(prefix + ' ' + error.message));
    try {
      await page.clock.setFixedTime(new Date('2030-05-06T02:14:00Z'));
      await page.addInitScript(({theme, language}) => {
        localStorage.setItem('china-atlas:appearance', theme);
        localStorage.setItem('china-atlas:language', language);
      }, {theme, language});
      await page.route(/^https?:\/\//, route => {
        const request = route.request(), url = new URL(request.url());
        if (request.method() !== 'GET') return route.abort();
        const headers = {'Access-Control-Allow-Origin': '*'};
        if (url.href === config.cloud + '/api/plan/status') return route.fulfill({headers, json: {enabled: false}});
        if (url.href === config.cloud + '/public/media') return route.fulfill({headers, json: []});
        const path = localFile(url);
        return path ? route.fulfill({path}) : route.abort();
      });
      const zh = language === 'zh';
      const t = (key, cn) => zh ? cn ?? chinese[key] ?? key : key;
      const label = (name, cn) => page.getByText(t(name, cn), {exact: true}).first();
      const click = (name, cn) => label(name, cn).click();
      const button = name => page.getByRole('button', {name: t(name), exact: true}).first();
      const go = async path => {
        await page.goto(new URL(path, root).href);
        await page.getByTestId('atlas-ready').waitFor();
      };
      const shot = async (name, ready, list = false) => {
        await ready.waitFor();
        const file = name + '-' + prefix + '.png';
        const layout = await page.evaluate(inspect);
        if (!list && width === 390 && layout.height > 844 * 2.5) layout.issues.push('Long page at rest');
        for (const issue of layout.issues) failures.push(file + ' ' + issue);
        await page.screenshot({path: resolve(output, file), animations: 'disabled', caret: 'hide'});
        shots.push({file, width, language, theme, list, ...layout});
      };
      await go('');
      await shot('01-discover', label('Classic China'));
      await button('Search cities, sights or food').click();
      await shot('02-search', page.getByLabel(t('Destination search')));
      await go(''); await label('Classic China').waitFor(); await button('Account and settings').click();
      await shot('03-account', label('Language · 语言'));
      await go('city/beijing/'); await shot('04-city', button('Save favorite'));
      await go('region/yn/'); await shot('05-region', label('See the day-by-day plan', '查看每日行程'));
      await go('place/palace/'); await shot('06-place', button('Save favorite'));
      await go('routes/'); await shot('07-routes', label('Curated routes'), true);
      await go('route/' + ids.palace + '/'); await shot('08-route', label('Plan this route'));
      await go('journey/yn/'); await shot('09-regional-plan', label('Edit stops'));
      await go('toolkit/'); await shot('10-toolkit', label('Entry requirements'));
      const directory = await label('All tools').count() > 0;
      await click('Practical guides');
      await shot('11-guides', page.getByLabel(t('Search practical guides', '搜索实用指南')), true);
      await go('assistant/'); await shot('12-assistant', label('Try asking', '可以这样问'));
      await go('trips/'); await shot('13-empty-trips', label('Plan a trip'));
      await go('plan/'); await shot('14-planner', label('Build my itinerary'));
      await click('Build my itinerary');
      await shot('15-itinerary', label('Day by day'));
      await go(''); await shot('16-discover-saved', label('Classic China'));
      await go('trips/'); await shot('17-saved-trips', label(directory ? 'New trip' : 'Day by day'), true);
      await go('journey/yn/'); await click('Save to Trips');
      await shot('18-regional-trip', label('View trips'));
      await go('toolkit/');
      if (directory) await click('All tools');
      await shot('19-tools-list', label('Get around'), true);
      console.log('Captured', prefix);
    } catch (error) {
      failures.push(prefix + ' ' + page.url() + ' ' + error.message);
    } finally {
      await page.close();
    }
  }
} finally {
  await browser.close();
  writeFileSync(resolve(output, 'manifest.json'), JSON.stringify({build, gzipBytes, shots, failures}, null, 2) + '\n');
}
console.log(shots.length, 'screenshots,', gzipBytes, 'bytes gzip,', failures.length, 'findings');
if (shots.length !== 19 * 12 || values.check && failures.length) throw Error(failures.join('\n') || 'Incomplete captures');

// Use text fragments, not container boxes. Ignore clipped portions of scrollable
// rails, map labels and the page behind a sheet. Flag findings for visual review.
async function inspect() {
  await document.fonts.ready;
  await Promise.all([...document.images].filter(i => i.src && i.loading !== 'lazy').map(i => i.decode().catch(() => {})));
  await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
  const root = [...document.querySelectorAll('[data-dialog],[data-sheet]')].at(-1) ?? document.querySelector('[data-page]');
  if (!root) throw Error('No active page');
  const issues = new Set(), fragments = [];
  const chrome = [...document.querySelectorAll('[data-tabbar],[data-search],[data-topbar],[data-discover-panel],[data-bottom-bar]')];
  for (const bar of chrome) {
    const style = getComputedStyle(bar);
    const canvas = document.createElement('canvas').getContext('2d');
    canvas.fillStyle = style.backgroundColor;
    canvas.fillRect(0, 0, 1, 1);
    if (canvas.getImageData(0, 0, 1, 1).data[3] !== 255 || Number(style.opacity) !== 1)
      issues.add('Translucent bar · ' + Object.keys(bar.dataset).join(', '));
  }
  const shown = el => !el.closest('[aria-hidden=true],[inert],svg,[data-toast]') && el.getClientRects().length;
  if (document.documentElement.scrollWidth > innerWidth + 1) issues.add('Horizontal overflow');
  let height = root.clientHeight;
  for (const el of [root, ...root.querySelectorAll('*')]) {
    if (!shown(el)) continue;
    const style = getComputedStyle(el);
    if (style.overflowY.match(/auto|scroll/) && el.clientWidth >= innerWidth * .7) {
      height = Math.max(height, el.scrollHeight + Math.max(0, root.clientHeight - el.clientHeight));
    }
  }
  const surfaces = root.hasAttribute('data-page')
    ? [root, ...document.querySelectorAll('[data-tabbar],[data-pagebar],[data-bottom-bar]')]
    : [root];
  for (const surface of surfaces) inspectText(surface);
  return {height, issues: [...issues]};

  function inspectText(surface) {
    const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
    for (let text; (text = walker.nextNode());) {
      const el = text.parentElement, name = text.textContent.trim().slice(0, 48);
      if (!name || !shown(el) || getComputedStyle(el).visibility !== 'visible') continue;
      const range = new Range();
      range.selectNodeContents(text);
      const rail = el.closest('[data-rail]');
      for (const r of range.getClientRects()) {
        if (!r.width || !r.height) continue;
        if (!rail && (r.left < -2 || r.right > innerWidth + 2)) issues.add('Outside screen · ' + name);
        for (let box = el; box && box !== surface && box !== rail; box = box.parentElement) {
          const style = getComputedStyle(box), b = box.getBoundingClientRect();
          if (style.overflowX === 'hidden' && (r.left < b.left - 2 || r.right > b.right + 2) ||
              style.overflowY === 'hidden' && (r.top < b.top - 3 || r.bottom > b.bottom + 3)) {
            issues.add('Clipped · ' + name);
            break;
          }
          if (style.overflowY.match(/auto|scroll/)) break;
        }
        for (const prev of fragments) {
          if (prev.surface !== surface || prev.el === el || prev.rail !== rail) continue;
          const x = Math.min(prev.r.right, r.right) - Math.max(prev.r.left, r.left);
          const y = Math.min(prev.r.bottom, r.bottom) - Math.max(prev.r.top, r.top);
          if (x > 3 && y > Math.min(prev.r.height, r.height) * .35) issues.add('Overlap · ' + name + ' / ' + prev.name);
        }
        fragments.push({surface, el, r, name, rail});
      }
    }
  }
}
