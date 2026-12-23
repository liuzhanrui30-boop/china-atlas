import assert from 'node:assert/strict';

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

export async function checkQuietPages(p, go) {
  const button = name => p.getByRole('button', {name, exact: typeof name === 'string'}).first();
  const click = async name => {
    const target = button(name);
    await target.waitFor();
    const box = await target.boundingBox();
    assert.ok(box && box.width >= 44 && box.height >= 44, String(name) + ' target ' + JSON.stringify(box));
    await target.click();
  };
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
  const section = async (name, text) => {
    await click(name);
    await has(text);
    await click('Back');
    await button(name).waitFor();
  };
  await p.emulateMedia({reducedMotion: 'reduce'});
  // Only the disposable browser context contains the fixtures from earlier checks.
  await p.evaluate(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith('china-atlas:')) localStorage.removeItem(key);
    localStorage.setItem('china-atlas:appearance', 'dark');
  });
  await go(''); await has('Classic China'); await checkBars(p, false);
  assert.equal(await p.locator('[data-shortcuts] [role=button]').count(), 4);
  assert.equal(await p.locator('[data-upcoming]').count(), 0);
  const samples = p.locator('[data-snap] [data-photo-card]');
  assert.equal(await samples.count(), 6);
  assert.equal(await p.locator('[data-rail]:not([data-snap]) [data-photo-card]').count(), 12);
  await click('See all cities'); await sheet.getByText('Lhasa', {exact: true}).waitFor(); await close();
  await go('trips/'); await has('Plan a trip');
  assert.equal(await button('Trip options').count(), 0);
  assert.equal(await p.getByText('Classic China', {exact: true}).count(), 0);
  await click('Featured routes'); await has('Curated routes');

  await go('city/beijing/'); await has('Plan a trip here');
  for (const [name, text] of [
    ['Top sights', 'If you have one full day'], ['Food', 'Dianping'], ['Where to stay', 'Comfort'],
    ['Getting around', 'From the airport'], ['Neighbourhoods', 'Imperial centre'], ['Local tips', 'Routes through this city'],
    ['Photos', 'Travel journals'],
  ]) await section(name, text);
  await go('city/beijing/?section=Food'); await has('Dianping');
  await go('city/beijing/?section=transit'); await has('From the airport');
  await go('city/beijing/'); await click('Top sights'); await click(/^Palace Museum/);
  await has('Forbidden City'); await click('Back'); await has('If you have one full day');

  await go(''); await click('See all cities'); await click('Yangshuo'); await has('Plan a trip here');
  assert.equal(await button('Neighbourhoods').count(), 0);
  await section('Where to stay', 'West Street side lanes');
  await section('Getting around', /Yangshuo railway station/);
  await click('Plan a trip here'); await has('Your itinerary');
  await go('region/xz/'); await has('Check permit requirements');
  await go('place/palace/'); await has('Add to trip');
  await section('What to see', 'Insider tip');
  await section(/^Tickets and booking/, 'Show at the ticket desk');
  await section('How to get there', 'Copy destination');
  await openSheet('Show address to driver', 'Copy Chinese');
  await section('Good to know', 'Report outdated information');

  await go('region/yn/');
  await click(/^Lijiang’s old-town lanes/); await has('How to visit'); await has('Copy Chinese name');
  await click('Add as Stop 1'); await section('How to split your time', 'Schedule my picks');
  await section('Cities', 'Kunming'); await section('Local tips', 'Signature food');
  await click('See the day-by-day plan'); await has('Edit stops');
  await openSheet('Before you book', 'Suggested route');
  await go('route/classic-china/');
  for (const name of ['Day by day', 'Getting around', 'Where to stay', 'Prepare']) await openSheet(name, 'Customize in planner');
  await openSheet('Before you book', 'For a first visit with a late flight out of Shanghai.');

  await go('toolkit/'); await has('All tools');
  const stage = p.locator('[data-stage-tools] [role=button]');
  assert.equal(await stage.count(), 6);
  assert.equal(await p.getByRole('button', {name: 'Practical guides', exact: true}).count(), 1);
  await tab('Now in China'); await button('Emergency and safety').waitFor();
  assert.equal(await stage.count(), 6);
  await click('All tools');
  for (const [tool, title] of [
    ['Entry requirements', 'Which passport will you use?'], ['Essential apps', 'China App Stack'],
    ['Arrival', 'Arrival card and border control'], ['Going home', 'All practical guides'],
    ['Stations & airports', 'Stations & airports'], ['Trains and local transport', 'All practical guides'],
    ['Translation', 'Menus & signs'], ['Quick phrases', 'Restroom'], ['Currency converter', 'Currency & Price Sense'],
    ['Payments & SIM', 'Set up Alipay and WeChat Pay'], ['Food and allergy cards', 'Dietary & Allergy Cards'],
    ['Emergency and safety', 'Emergency Hub & Scam Prevention'], ['Travel help', 'Travel help'], ['Offline access', 'Offline access'],
  ]) await openSheet(tool, title);
  await click('Practical guides'); await click('Find and use a toilet');
  await sheet.getByText('1', {exact: true}).waitFor(); await has('Show this in Chinese');
  await click('All practical guides'); await p.getByLabel('Search practical guides').waitFor(); await close();
  await click('Travel journals'); await has('Photos and films from travellers');

  for (const [query, row, fact] of [
    ['北京美食', /^Food Beijing/, 'Dianping'],
    ['Forbidden City tickets', /^Tickets and booking Palace Museum/, 'Show at the ticket desk'],
    ['Yunnan local tips', /^Local tips Yunnan/, 'Signature food'],
    ['Quick phrases', /^Quick phrases Toolkit/, 'Restroom'],
  ]) {
    await go(''); await click('Search cities, sights or food');
    await p.getByLabel('Destination search').fill(query);
    await click(row); await has(fact);
  }

  await go('plan/'); await openSheet('Make it yours', 'Pace');
  await click('Build my itinerary'); await has('Day by day');
  const days = p.getByRole('button', {name: /^Day \d+ /});
  assert.ok(await days.count() > 1);
  assert.equal(await p.locator('[aria-expanded=true]').count(), 0);
  await days.first().click(); assert.equal(await days.first().getAttribute('aria-expanded'), 'true');
  await days.first().click(); assert.equal(await days.first().getAttribute('aria-expanded'), 'false');
  await click('Trip options'); await click('Trip map'); await tab('Itinerary'); await has('Day by day');
  await go(''); await p.locator('[data-upcoming]').waitFor();
  assert.equal(await samples.count(), 6);
  assert.equal(await p.locator('[data-snap] [data-upcoming]').count(), 0);
  await p.locator('[data-upcoming]').getByRole('button').click();
  await button('Trip options').waitFor();
  await go(''); await click('Search cities, sights or food');
  await p.getByLabel('Destination search').fill('Trip budget');
  await click(/^Trip options Trips/); await button('Trip budget').waitFor();
}
