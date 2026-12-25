import assert from 'node:assert/strict';
import {waitForPhotos} from './photo-readiness.mjs';
import credits from '../src/guidePhotos.json' with {type:'json'};

const rows = Object.entries(credits);
const caption = (id, zh) => credits[id][zh ? 'captionZh' : 'captionEn'];
export const cityCover = city => rows.find(([, p]) => p.city === city)?.[0];

// Wait for the actual JPEG, not a skeleton or the worker's offline artwork.
export async function guidePhoto(page, id, zh) {
  const cover = page.getByTestId('guide-photo-' + id);
  const img = cover.locator('img');
  await waitForPhotos(page, 'guide ' + id, 'guide-photo-' + id);
  const size = await img.evaluate(el => [el.naturalWidth, el.naturalHeight]);
  assert.deepEqual(size, [credits[id].width, credits[id].height], id);
  assert.ok((await img.getAttribute('src')).includes('/guides/' + id + '.'));
  assert.equal(await cover.getAttribute('aria-label'), caption(id, zh));
  assert.equal(await page.locator('[data-hero] img[src*="/guides/"]').count(), 1);
  await page.getByTestId('guide-caption').getByText(caption(id, zh), {exact: true}).waitFor();
  // The image's parent positions the measured crop inside the clipped header.
  const frame = await cover.boundingBox(), photo = await img.locator('..').boundingBox();
  assert.ok(frame.width > 0 && frame.height > 0, id);
  assert.ok(Math.abs(photo.width / photo.height - size[0] / size[1]) < .02, id + ' aspect ratio');
  for (const [axis, length, focus] of [['x', 'width', credits[id].focus[0]], ['y', 'height', credits[id].focus[1]]]) {
    const start = photo[axis] - frame[axis], point = start + photo[length] * focus / 100;
    assert.ok(start <= 1 && start + photo[length] >= frame[length] - 1, id + ' gap on ' + axis);
    assert.ok(point >= -1 && point <= frame[length] + 1, id + ' focus outside ' + axis);
  }
  return cover;
}

export async function openCredit(page, id, zh) {
  const name = (zh ? '照片来源' : 'Photo credits') + ' · ' + caption(id, zh);
  await page.getByRole('button', {name, exact: true}).click();
  const detail = page.getByTestId('guide-credit');
  const credit = credits[id][zh ? 'creditZh' : 'creditEn'] ?? credits[id].author;
  assert.ok(credit.includes(credits[id].author));
  await detail.getByText(credit, {exact: true}).waitFor();
  await detail.getByText(caption(id, zh), {exact: true}).waitFor();
  await waitForPhotos(page, 'credit ' + id, 'guide-credit');
  const full = detail.locator('img');
  assert.ok((await full.getAttribute('src')).includes('/guides/' + id + '.'));
  assert.equal(await full.evaluate(el => getComputedStyle(el.parentElement.firstElementChild).backgroundSize),
    'contain', id + ' uncropped in credits');
  assert.deepEqual(await detail.locator('a[href]').evaluateAll(links => links.map(el => el.getAttribute('href'))),
    [credits[id].original, credits[id].terms]);
  await detail.getByText(credits[id].license, {exact: true}).waitFor();
  await detail.getByText(zh ? /调整尺寸.*裁剪/ : /resized.*cropped/).waitFor();
  return detail;
}

async function checkLargeText(group) {
  const issues = await group.evaluate(root => {
    const nodes = [...root.querySelectorAll('*')].filter(el => [...el.childNodes].some(c => c.nodeType === 3));
    const previous = nodes.map(el => el.style.cssText);
    const sizes = nodes.map(el => [parseFloat(getComputedStyle(el).fontSize), parseFloat(getComputedStyle(el).lineHeight)]);
    nodes.forEach((el, i) => {
      el.style.fontSize = sizes[i][0] * 2 + 'px';
      el.style.lineHeight = sizes[i][1] * 2 + 'px';
    });
    const errors = nodes.filter(el => el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 1)
      .map(el => el.textContent);
    if (root.scrollWidth > root.clientWidth + 1) errors.push('Horizontal overflow');
    for (const el of root.querySelectorAll('[role=button],a[href]')) {
      const {width, height} = el.getBoundingClientRect();
      if (width < 44 || height < 44 || !el.getAttribute('aria-label')) errors.push(el.outerHTML.slice(0, 150));
    }
    nodes.forEach((el, i) => { el.style.cssText = previous[i]; });
    return errors;
  });
  assert.deepEqual(issues, [], 'Photo labels, links and targets at 200%');
}

export async function checkGallery(page, go, zh, width) {
  const click = name => page.getByRole('button', {name, exact: true}).first().click();
  const next = zh ? '下一张照片' : 'Next photo';
  const previous = zh ? '上一张照片' : 'Previous photo';
  const requested = new Set();
  const watch = request => {
    const id = new URL(request.url()).pathname.match(/\/guides\/([a-z]+-\d+)\./)?.[1];
    if (id) requested.add(id);
  };
  page.on('request', watch);
  try {
    await go('');
    const beijing = page.locator('[data-photo-card]').filter({
      has: page.getByRole('button', {name: zh ? '北京' : 'Beijing', exact: true}),
    });
    await beijing.scrollIntoViewIfNeeded();
    const before = await beijing.boundingBox();
    const thumb = beijing.locator('img[src*="/guide-cards/beijing-52."]');
    await waitForPhotos(page, 'Discover Beijing', 'card-photo-city-beijing');
    assert.equal(await thumb.getAttribute('alt'), caption('beijing-52', zh));
    assert.ok(await thumb.evaluate(el => Math.max(el.naturalWidth, el.naturalHeight) <= 640));
    const after = await beijing.boundingBox();
    assert.deepEqual([after.width, after.height], [before.width, before.height]);
    assert.deepEqual([...requested], [], 'Discover uses only card previews');
    await go('city/beijing/');
    await guidePhoto(page, 'beijing-52', zh);
    assert.deepEqual([...requested], ['beijing-52']);
    await click(next);
    await guidePhoto(page, 'beijing-07', zh);
    assert.deepEqual([...requested], ['beijing-52', 'beijing-07']);
    await click(previous);
    await guidePhoto(page, 'beijing-52', zh);
    await go('place/beihai/');
    await guidePhoto(page, 'beijing-05', zh);
    await click(next);
    await guidePhoto(page, 'beijing-11', zh);
    await openCredit(page, 'beijing-11', zh);
    await go('place/victoria-peak/');
    await guidePhoto(page, 'hongkong-53', zh);
    await openCredit(page, 'hongkong-53', zh);
    await go('city/nanjing/');
    await guidePhoto(page, 'nanjing-03', zh);
    await openCredit(page, 'nanjing-03', zh);
    await go('city/qingdao/');
    await guidePhoto(page, 'qingdao-91', zh);
    await click(previous);
    await guidePhoto(page, 'qingdao-90', zh);
    await go('city/taipei/');
    await guidePhoto(page, 'taipei-16', zh);
    await go('place/tp-beitou/');
    await guidePhoto(page, 'taipei-60', zh);
    await openCredit(page, 'taipei-60', zh);
    await go('city/guangzhou/');
    await guidePhoto(page, 'guangzhou-12', zh);
    await go('place/canton-tower/');
    await guidePhoto(page, 'guangzhou-01', zh);
    await click(next);
    await guidePhoto(page, 'guangzhou-79', zh);
    if (width !== 320) return;
    await checkLargeText(page.getByTestId('guide-caption'));
    await checkLargeText(await openCredit(page, 'guangzhou-79', zh));
    await go('toolkit/');
    await click(zh ? '全部工具' : 'All tools');
    await click(zh ? '隐私与素材来源' : 'Privacy and credits');
    const beforeCredits = [...requested];
    await click(zh ? '照片来源' : 'Photo credits');
    const list = page.getByTestId('guide-credits');
    await list.waitFor();
    const actual = await list.locator('[data-testid^="credit-"]').evaluateAll(items => items.map(el => ({
      id: el.dataset.testid.slice(7), text: el.textContent, links: [...el.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
    })));
    assert.equal(actual.length, 217);
    for (const [i, [id, p]] of rows.entries()) {
      const row = actual[i];
      assert.equal(row.id, id);
      assert.ok([caption(id, zh), p.author, p.license].every(text => row.text.includes(text)), id);
      if (p.creditEn) assert.ok(row.text.includes(zh ? p.creditZh : p.creditEn), id);
      assert.deepEqual(row.links, [p.original, p.terms]);
    }
    await checkLargeText(list);
    assert.deepEqual([...requested], beforeCredits, 'About should not fetch gallery images');
  } finally {
    page.off('request', watch);
  }
}
