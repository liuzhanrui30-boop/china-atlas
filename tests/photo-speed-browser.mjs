import {browserClock,reviewStart} from './browser-clock.mjs';
// Run against a fresh Pages export. --before accepts an optional earlier export.
// Use the same browser, CPU throttle, clock and viewport for both builds.
import {firstScriptLimit} from '../deploy/home-budget.mjs';
import assert from 'node:assert/strict';
import {existsSync, readFileSync, statSync} from 'node:fs';
import {resolve, sep} from 'node:path';
import {parseArgs} from 'node:util';
import {gzipSync} from 'node:zlib';
import {chromium} from 'playwright';
import config from '../src/publicConfig.json' with {type: 'json'};

const wall=browserClock(reviewStart);
const {values} = parseArgs({options: {
  build: {type: 'string', default: 'dist/github-pages'}, before: {type: 'string'},
  runs: {type: 'string', default: '3'},
}});
const runs = Number(values.runs);
assert.ok(Number.isSafeInteger(runs) && runs > 0 && runs % 2 === 1, 'Use an odd number of runs for the median');
const root = new URL(config.web + '/');
const pages = ['routes/', 'route/classic-china/', 'plan/', 'city/nanjing/', 'place/panda-base/'];

function localFile(dir, url) {
  if (!url.href.startsWith(root.href)) return;
  let path = resolve(dir, decodeURIComponent(url.pathname.slice(root.pathname.length)));
  if ((path !== dir && !path.startsWith(dir + sep)) || !existsSync(path)) return;
  if (statSync(path).isDirectory()) path = resolve(path, 'index.html');
  if (existsSync(path)) return path;
}

// Start at the DOM commit carrying atlas-ready. Sample the first loaded,
// in-view photograph on a frame, without waiting for other cards or captions.
function observeFirst() {
  const observer = new MutationObserver(() => {
    if (!document.querySelector('[data-testid="atlas-ready"]')) return;
    observer.disconnect();
    const start = performance.now();
    function sample() {
      for (const img of document.images) {
        if (!img.complete || !img.naturalWidth || !/\.jpe?g$/i.test(img.currentSrc)) continue;
        const b = img.getBoundingClientRect();
        if (!(b.width && b.height && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth)) continue;
        if (getComputedStyle(img).visibility !== 'visible') continue;
        window.firstPhoto = {ms: Math.round(performance.now() - start), src: img.currentSrc.split('/').at(-1)};
        return;
      }
      requestAnimationFrame(sample);
    }
    requestAnimationFrame(sample);
  });
  observer.observe(document, {subtree: true, childList: true});
}

const build = resolve(values.build);
const html = readFileSync(resolve(build, 'index.html'), 'utf8');
const entry = new URL(html.match(/id="atlas-shell" src="([^"]+)"/)[1], root);
const size = gzipSync(readFileSync(localFile(build, entry))).length;
console.log('First script gzip', size, 'bytes');
assert.ok(size <= firstScriptLimit);
const browser = await chromium.launch({channel: process.env.ATLAS_BROWSER || 'chrome'});
async function measure(dir, path, rate, holdIndex = false) {
  const page = await wall.page(browser,{viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true,
    serviceWorkers: 'block', locale: 'en-US', timezoneId: 'Asia/Shanghai', reducedMotion: 'reduce'});
  const release = Promise.withResolvers();
  try {
    const session = await page.context().newCDPSession(page);
    await session.send('Emulation.setCPUThrottlingRate', {rate});
    await page.addInitScript(observeFirst);
    await page.route('**/*', async route => {
      const request = route.request(), url = new URL(request.url());
      const file = localFile(dir, url);
      if (request.method() !== 'GET' || !file) return route.abort();
      if (holdIndex && /\/(guide-cards\.json|GuideGallery-[^/]+\.js)$/.test(url.pathname)) await release.promise;
      await route.fulfill({path: file});
    });
    await page.goto(new URL(path, root).href, {waitUntil: 'domcontentloaded'});
    await page.waitForFunction(() => !!window.firstPhoto, undefined, {timeout: 10_000});
    return await page.evaluate(() => window.firstPhoto);
  } catch (error) {
    throw Error(path + ' at ' + rate + 'x · ' + error.message);
  } finally {
    release.resolve();
    await page.close();
  }
}

try {
  for (const rate of [1, 4]) for (const path of pages) {
    for (const dir of [...(values.before ? [resolve(values.before)] : []), build]) {
      const samples = [];
      for (let i = 0; i < runs; i++) samples.push(await measure(dir, path, rate));
      const times = samples.map(x => x.ms).sort((a, b) => a - b);
      console.log(dir === build ? 'current' : 'before', rate + 'x', path, times[Math.floor(runs / 2)] + ' ms',
        times, [...new Set(samples.map(x => x.src))]);
    }
  }
  // Hold both optional indexes indefinitely. The first route and its page
  // must still show the bundled Great Wall without waiting for either one.
  for (const path of pages.slice(0, 2)) {
    const {src} = await measure(build, path, 1, true);
    assert.match(src, /^great-wall\./, path);
  }
} finally {
  await browser.close();
}
