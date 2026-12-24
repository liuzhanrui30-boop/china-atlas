import assert from 'node:assert/strict';
import credits from '../src/guidePhotos.json' with {type:'json'};

const rows = Object.entries(credits);
const caption = (id, zh) => credits[id][zh ? 'captionZh' : 'captionEn'];
export const cityCover = city => rows.find(([, p]) => p.city === city)?.[0];

// Wait for the actual JPEG, not a skeleton or the worker's offline artwork.
export async function guidePhoto(page, id, zh) {
  const cover = page.getByTestId('guide-photo-' + id);
  const img = cover.locator('img');
  const size = await img.evaluate(async el => {
    await el.decode();
    return [el.naturalWidth, el.naturalHeight];
  });
  assert.deepEqual(size, [credits[id].width, credits[id].height], id);
  assert.ok((await img.getAttribute('src')).includes('/guides/' + id + '.'));
  assert.equal(await cover.getAttribute('aria-label'), caption(id, zh));
  assert.equal(await page.locator('[data-hero] img[src*="/guides/"]').count(), 1);
  await page.getByTestId('guide-caption').getByText(caption(id, zh), {exact: true}).waitFor();
  // React Native Web paints the JPEG in the parent of its accessible img.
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
  await detail.getByText(credits[id].author, {exact: true}).waitFor();
  await detail.getByText(caption(id, zh), {exact: true}).waitFor();
  const full = detail.locator('img');
  assert.ok((await full.getAttribute('src')).includes('/guides/' + id + '.'));
  assert.equal(await full.evaluate(async el => {
    await el.decode();
    return getComputedStyle(el.parentElement.firstElementChild).backgroundSize;
  }), 'contain', id + ' uncropped in credits');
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
    await go('city/beijing/');
    await guidePhoto(page, 'beijing-07', zh);
    assert.deepEqual([...requested], ['beijing-07']);
    await click(next);
    await guidePhoto(page, 'beijing-52', zh);
    assert.deepEqual([...requested], ['beijing-07', 'beijing-52']);
    await click(previous);
    await guidePhoto(page, 'beijing-07', zh);
    await go('place/beihai/');
    await guidePhoto(page, 'beijing-05', zh);
    await click(next);
    await guidePhoto(page, 'beijing-11', zh);
    await openCredit(page, 'beijing-11', zh);
    await go('place/victoria-peak/');
    await guidePhoto(page, 'hongkong-53', zh);
    await openCredit(page, 'hongkong-53', zh);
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
    const before = [...requested];
    await click(zh ? '照片来源' : 'Photo credits');
    const list = page.getByTestId('guide-credits');
    await list.waitFor();
    const actual = await list.locator('[data-testid^="credit-"]').evaluateAll(items => items.map(el => ({
      id: el.dataset.testid.slice(7), text: el.textContent, links: [...el.querySelectorAll('a[href]')].map(a => a.getAttribute('href')),
    })));
    assert.equal(actual.length, 81);
    for (const [i, [id, p]] of rows.entries()) {
      const row = actual[i];
      assert.equal(row.id, id);
      assert.ok([caption(id, zh), p.author, p.license].every(text => row.text.includes(text)), id);
      assert.deepEqual(row.links, [p.original, p.terms]);
    }
    await checkLargeText(list);
    assert.deepEqual([...requested], before, 'About should not fetch gallery images');
  } finally {
    page.off('request', watch);
  }
}
