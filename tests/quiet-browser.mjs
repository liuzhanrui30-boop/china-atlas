import assert from 'node:assert/strict';
import {require as load} from 'tsx/cjs/api';
import {createCityTrip, planUntilPace} from './plan-fixture.mjs';
import config from '../src/publicConfig.json' with {type:'json'};

// Uses the same isolated page, local export and network interception as browser.mjs.
export async function checkBars(page, desktop) {
  for (const selector of desktop ? ['[data-topbar]', '[data-search]', '[data-discover-panel]'] : ['[data-tabbar]', '[data-search]']) {
    const bar = page.locator(selector);
    await bar.waitFor();
    assert.equal(await bar.evaluate(el => {
      const style = getComputedStyle(el);
      const canvas = document.createElement('canvas').getContext('2d');
      canvas.fillStyle = style.backgroundColor;
      canvas.fillRect(0, 0, 1, 1);
      return canvas.getImageData(0, 0, 1, 1).data[3] * Number(style.opacity);
    }), 255, selector + ' is translucent');
  }
}

// Run serially so dependent fixtures are saved before their readers. A broken
// page must not hide the results for the rest of the export.
export async function runChecks(checks) {
  const errors = [];
  for (const [name, run] of checks) {
    try { await run(); }
    catch (cause) { errors.push(new Error(name + ' — ' + cause.message, {cause})); }
  }
  if (errors.length) throw new AggregateError(errors, errors.map(e => e.message).join('\n'));
}

export async function checkQuietPages(p, go) {
  const button = name => p.getByRole('button', {name, exact: typeof name === 'string'}).first();
  const checkedButton = async name => {
    const target = button(name);
    await target.waitFor();
    const box = await target.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44, String(name) + ' target ' + JSON.stringify(box));
    return target;
  };
  const click = async name => (await checkedButton(name)).click();
  const tab = name => p.getByRole('tab', {name, exact: true}).first().click();
  const has = text => p.getByText(text, {exact: typeof text === 'string'}).first().waitFor();
  const sheet = p.locator('[data-dialog],[data-sheet]').last();
  const close = async () => {
    await sheet.getByRole('button', {name: 'Close', exact: true}).click();
    await sheet.waitFor({state: 'hidden'});
  };
  const openSheet = async (name, text) => {
    await click(name);
    await sheet.getByText(text, {exact: true}).first().waitFor();
    await close();
  };
  const section = async (name, expected) => {
    await click(name);
    if (typeof expected === 'function') await expected();
    else await has(expected);
    await click('Back');
    await button(name).waitFor();
  };
  await p.emulateMedia({reducedMotion: 'reduce'});
  // Only the disposable browser context contains the fixtures from earlier checks.
  await p.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('china-atlas:')) localStorage.removeItem(key);
    localStorage.setItem('china-atlas:appearance', 'dark');
  });
  const checks = [];
  // The calling browser fixture has enabled email sign-in. Neither form
  // needs to submit credentials to measure its label, hint and button.
  for(const lang of ['','zh/'])checks.push(['Deletion form spacing '+(lang||'en'),async()=>{
    await p.goto(config.web+'/delete-account/'+lang);
    await p.locator('#email-check button').waitFor();
    for(const [above,button] of [['#email','#email-check button'],['#format','#key-check button']]){
      const field=await p.locator(above).boundingBox(),target=await p.locator(button).boundingBox();
      assert.ok(field&&target&&target.width>=44&&target.height>=44,button);
      const gap=target.y-field.y-field.height;
      assert.ok(Math.abs(gap-12)<1,button+' gap '+gap+'px');
    }
  }]);
  const check = (name, path, run) => checks.push([name, async () => {
    // A fresh document also clears any sheet left open by a failed assertion.
    await go(path);
    await run();
  }]);
  const samples = p.locator('[data-snap] [data-photo-card]');
  check('Discover', '', async () => {
    await has('Classic China'); await checkBars(p, false);
    assert.equal(await p.locator('[data-shortcuts] [role=button]').count(), 4);
    assert.equal(await p.locator('[data-upcoming]').count(), 0);
    assert.equal(await samples.count(), 6);
    assert.equal(await p.locator('[data-rail]:not([data-snap]) [data-photo-card]').count(), 12);
    await click('See all cities'); await sheet.getByText('Lhasa', {exact: true}).waitFor(); await close();
  });
  check('Empty Trips', 'trips/', async () => {
    await has('Plan a trip');
    assert.equal(await button('Trip options').count(), 0);
    assert.equal(await p.getByText('Classic China', {exact: true}).count(), 0);
    await click('Featured routes'); await has('Featured routes');
    await p.getByRole('heading',{name:'Featured routes',exact:true,level:1}).waitFor();
  });

  check('A city and All are exclusive', 'routes/', async () => {
    await has('Featured routes');
    assert.equal(await button('All').getAttribute('aria-pressed'),'true');
    const captions=await p.locator('[data-photo-card] [aria-label^="View guide · "]').evaluateAll(cards=>
      cards.map(el=>[el.innerText.replace(/\s+/g,' ').trim(),el.getAttribute('aria-label')]));
    assert.ok(captions.some(([text])=>text.includes('Classic China')));
    for(const [text,name] of captions)assert.equal(name,'View guide · '+text);
    await click('Filter routes');
    await sheet.getByRole('button',{name:'Beijing',exact:true}).click();
    await close();
    assert.equal(await button('Beijing ×').getAttribute('aria-pressed'),'true');
    assert.equal(await button('All').getAttribute('aria-pressed'),'false');
    await click('All');
    assert.equal(await button('All').getAttribute('aria-pressed'),'true');
    assert.equal(await button('Beijing ×').count(),0);
    await click('Filter routes');
    assert.equal(await sheet.getByRole('button',{name:'Beijing',exact:true}).getAttribute('aria-pressed'),'false');
    await close();
  });

  for (const [name, text] of [
    ['Top sights', 'If you have one full day'], ['Where to stay', 'Comfort'],
    ['Photos', 'Travel journals'],
  ]) check('Beijing / ' + name, 'city/beijing/', async () => {
    await has('Plan a trip here');
    await section(name, text);
  });
  for (const [name, link, fact] of [
    ['What to eat', 'Dishes and ordering cards', 'Dianping'],
    ['Getting around', 'Airport and rail', 'From the airport'],
    ['Neighbourhoods', 'Sights by neighbourhood', 'Imperial centre'],
    ['Good to know', 'Local tips', 'Routes through this city'],
  ]) check('Beijing / ' + name, 'city/beijing/', async () => {
    await has('Plan a trip here');
    await click(name);
    await section(link, fact);
    await close();
    await checkedButton(name);
  });
  check('Food link', 'city/beijing/?section=Food', () => has('Dianping'));
  check('Transit link', 'city/beijing/?section=transit', () => has('From the airport'));
  check('Return to sights', 'city/beijing/', async () => {
    // The first sight must be reachable both while the preview is pending and
    // after its caption ("Painted eaves …") has entered the DOM.
    const {promise, resolve} = Promise.withResolvers();
    const hold = async route => { await promise; await route.fallback(); };
    await p.route('**/guide-cards.json', hold);
    const firstSight = p.getByRole('button', {name: /^Forbidden City/}).filter({hasText: 'Start here'});
    const slot = firstSight.getByTestId('card-photo-place-palace');
    try {
      await click('Top sights');
      await slot.scrollIntoViewIfNeeded();
      assert.equal(await slot.locator('img').count(), 0);
    } finally {
      resolve();
      await p.unroute('**/guide-cards.json', hold);
    }
    const image = slot.locator('img');
    await image.evaluate(img => img.decode());
    assert.match(await image.getAttribute('alt'), /Forbidden City/);
    await click(/^Forbidden City/);
    await has('Forbidden City'); await click('Back'); await has('If you have one full day');
  });
  check('Yangshuo', '', async () => {
    await click('See all cities'); await click('Yangshuo'); await has('Plan a trip here');
    assert.equal(await button('Neighbourhoods').count(), 0);
    await section('Where to stay', 'West Street side lanes');
    await section('Getting around', /Yangshuo railway station/);
    await click('Plan a trip here'); await has('Your itinerary');
  });
  check('Permit warning', 'region/xz/', () => has('Check permit requirements'));
  for (const [name, expected] of [
    ['What to see', 'Insider tip'],
    [/^Tickets and booking/, 'Show at the ticket desk'],
    ['How to get there', () => checkedButton('Copy destination')],
    ['Good to know', 'Report outdated information'],
  ]) check('Palace Museum / ' + name, 'place/palace/', async () => {
    await has('Add to trip');
    await section(name, expected);
  });
  check('Driver card', 'place/palace/', () => openSheet('Show address to driver', 'Copy Chinese'));

  check('Yunnan picks', 'region/yn/', async () => {
    await click(/^Lijiang’s old-town lanes/); await has('How to visit'); await has('Copy Chinese name');
    await click('Add as Stop 1'); await section('How to split your time', 'Schedule my picks');
  });
  check('Yunnan cities', 'region/yn/', () => section('Cities', 'Kunming'));
  check('Yunnan tips', 'region/yn/', () => section('Local tips', 'Signature food'));
  check('Yunnan plan', 'region/yn/', async () => {
    await click('See the day-by-day plan'); await has('Edit stops');
    await openSheet('Before you book', 'Suggested route');
  });
  for (const name of ['Day by day', 'Getting around', 'Where to stay', 'Prepare']) {
    check('Classic China / ' + name, 'route/classic-china/', () => openSheet(name, 'Customise in planner'));
  }
  check('Classic China / booking', 'route/classic-china/', () => {
    // Load the guide only for this check. Both browser and plan run under plain Node.
    const {findRoute, guideCopy} = load('../src/routeGuide.ts', import.meta.url);
    const route = findRoute('classic-china');
    assert.equal(route?.name, 'Classic China');
    const {forWhom} = guideCopy(route, false);
    assert.ok(forWhom.trim());
    return openSheet('Before you book', forWhom);
  });

  check('Toolkit stages', 'toolkit/', async () => {
    await has('All tools');
    const stage = p.locator('[data-stage-tools] [role=button]');
    assert.equal(await stage.count(), 6);
    assert.equal(await p.getByRole('button', {name: 'Practical guides', exact: true}).count(), 1);
    await tab('Now in China'); await button('Emergency and safety').waitFor();
    assert.equal(await stage.count(), 6);
  });
  const directory = (name, run) => check('All tools / ' + name, 'toolkit/', async () => {
    await click('All tools'); await has('Get around');
    await run();
  });
  for (const [tool, title] of [
    ['Entry requirements', 'Which passport will you use?'], ['Essential apps', 'China App Stack'],
    ['Arrival', 'Arrival card and border control'], ['Going home', 'All practical guides'],
    ['Stations & airports', 'Stations & airports'], ['Trains and local transport', 'All practical guides'],
    ['Translate', 'Menus & signs'], ['Quick phrases', 'Restroom'], ['Currency converter', 'Currency & Price Sense'],
    ['Payments & SIM', 'Set up Alipay and WeChat Pay'], ['Food and allergy cards', 'Dietary & Allergy Cards'],
    ['Emergency and safety', 'Emergency Hub & Scam Prevention'], ['Travel help', 'Travel help'], ['Offline access', 'Offline access'],
  ]) directory(tool, () => openSheet(tool, title));
  directory('Practical guides', async () => {
    await click('Practical guides'); await p.getByLabel('Search practical guides').waitFor();
    const rows = sheet.getByRole('button', {name: /^(?!Close$).+/});
    const targets = await rows.evaluateAll(els => els.map(el => {
      const {width, height} = el.getBoundingClientRect();
      return {width, height, title: el.textContent};
    }));
    assert.equal(targets.length, 29);
    for (const box of targets) assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify(box));
    await click('Find and use a toilet');
    await sheet.getByText('1', {exact: true}).waitFor(); await has('Show this in Chinese');
    await click('All practical guides'); await p.getByLabel('Search practical guides').waitFor(); await close();
  });
  directory('Travel journals', async () => {
    await click('Travel journals'); await has('Photos and films from travellers');
  });

  for (const [query, row, fact] of [
    ['北京美食', /^Food Beijing/, 'Dianping'],
    ['Forbidden City tickets', /^Tickets and booking Forbidden City/, 'Show at the ticket desk'],
    ['Yunnan local tips', /^Local tips Yunnan/, 'Signature food'],
    ['Quick phrases', /^Quick phrases Toolkit/, 'Restroom'],
  ]) check('Search / ' + query, '', async () => {
    await click('Search cities, sights or food');
    await p.getByLabel('Destination search').fill(query);
    await click(row); await has(fact);
  });

  check('Planner options', 'plan/', async () => {
    await planUntilPace(p);
    await has('Pace'); await checkedButton('Balanced'); await checkedButton('Next');
  });
  check('Itinerary', 'plan/', async () => {
    await createCityTrip(p); await has('Day by day');
    const days = p.getByRole('button', {name: /^Day \d+ /});
    assert.ok(await days.count() > 1);
    assert.equal(await p.locator('[aria-expanded=true]').count(), 0);
    assert.equal(await days.evaluateAll(rows => rows.every(row => row.getAttribute('aria-expanded') === 'false')), true);
    await days.first().click();
    await p.getByTestId('day-page-0').waitFor();
    assert.equal(await p.getByTestId('open-day-0').getAttribute('aria-expanded'), 'true');
    await close();
    assert.equal(await days.first().getAttribute('aria-expanded'), 'false');
    await click('Trip options'); await click('Trip map'); await tab('Itinerary'); await has('Day by day');
  });
  check('Discover with a trip', '', async () => {
    await p.locator('[data-upcoming]').waitFor();
    assert.equal(await samples.count(), 6);
    assert.equal(await p.locator('[data-snap] [data-upcoming]').count(), 0);
    await p.locator('[data-upcoming]').getByRole('button').click();
    await button('Trip options').waitFor();
  });
  check('Search / Trip budget', '', async () => {
    await click('Search cities, sights or food');
    await p.getByLabel('Destination search').fill('Trip budget');
    await click(/^Trip options Trips/); await button('Trip budget').waitFor();
  });
  check('Saved regional checklist', 'journey/ah/', async () => {
    await click('Save to Trips'); await button('View trips').waitFor();
    await p.reload(); await click('Trip options'); await click('Prepare');
    const prepare = p.getByRole('tab', {name: 'Prepare', exact: true, selected: true});
    await prepare.waitFor();
    await p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(done)))));
    // Check before clicking the tab. Playwright may otherwise scroll it into view.
    const top = await p.locator('[data-pagebar]').boundingBox(), box = await prepare.boundingBox();
    assert.ok(top && box && box.y >= Math.max(50, top.y + top.height), JSON.stringify({top, box}));
  });
  await runChecks(checks);
}
