import {outingArt} from '../src/outingArt.ts';
import {mkdir, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import credits from '../src/guidePhotos.json' with {type: 'json'};
import {originalFirst, themePhotos} from '../src/guideCovers.ts';

// Pages precaches the ordinary screen chunks and offline-photos.json.
// The gallery carries its own index, loaded only on a guide or by request.
export function guideAssets(root, scripts, photos) {
  const core = [], optional = [];
  for (const name of scripts) {
    if (!name.endsWith('.js')) continue;
    const list = /^GuideGallery-[\da-f]+\.js$/i.test(name) ? optional : core;
    list.push(root + '_expo/static/js/web/' + name);
  }
  if (optional.length !== 1) throw Error('Expected a separate on-demand guide gallery');
  const shellPhotos = photos.filter(item => !item.path.startsWith(root + 'assets/assets/guides/'));
  if (photos.length - shellPhotos.length !== Object.keys(credits).length) throw Error('Missing guide gallery photographs');
  return {core, optional, shellPhotos};
}

// City and sight leads and the selected theme photos share preview JPEGs.
export function guideCardIndex(root, photos) {
  const prefix = root + 'assets/assets/guides/';
  const paths = new Map(photos.filter(p => p.path.startsWith(prefix)).map(p => [p.path.slice(prefix.length).split('.')[0], p.path]));
  const cards = {};
  for (const [id, p] of Object.entries(credits)) {
    const path = paths.get(id);
    if (!path) throw Error('Missing guide photograph ' + id);
    const source = path.replace(prefix, root + 'assets/guide-cards/');
    const card = {source, captionEn: p.captionEn, captionZh: p.captionZh, focus: p.focus};
    for (const [theme, photoId] of Object.entries(themePhotos)) {
      if (id === photoId) cards['theme/' + theme] = card;
    }
    cards['city/' + p.city] ??= card;
    if (p.sightId && !originalFirst.has(p.sightId)) cards['place/' + p.sightId] ??= card;
  }
  return cards;
}

// Use the JPEG codec already shipped with Expo's image tools. Never rewrite
// the reviewed assets or include web derivatives in the Android bundle.
export async function guidePreview(input) {
  const expo = createRequire(import.meta.resolve('expo/package.json'));
  const Jimp = createRequire(expo.resolve('@expo/image-utils'))('jimp-compact');
  const image = await Jimp.read(input);
  return image.scaleToFit(640, 640).quality(60).getBufferAsync(Jimp.MIME_JPEG);
}

// Original drawings for pages with no licensed photograph. Generate the
// social image and preview at export, outside the app and its photo index.
export async function illustratedCover(kind) {
  const expo = createRequire(import.meta.resolve('expo/package.json'));
  const Jimp = createRequire(expo.resolve('@expo/image-utils'))('jimp-compact');
  const image = new Jimp(1280,720);
  // Sample at pixel centres with a half-open edge rule, exactly four
  // pixels per SVG unit. Each row is a series of solid RGBA spans.
  for(const {fill,points} of outingArt(kind)){
    const rgba=Buffer.from(fill.slice(1)+'ff','hex');
    const ys=points.filter((_,i)=>i%2);
    const end=Math.min(720,Math.ceil(Math.max(...ys)*4));
    for(let row=Math.max(0,Math.floor(Math.min(...ys)*4));row<end;row++){
      const y=(row+.5)/4,edges=[];
      for(let i=0,j=points.length-2;i<points.length;j=i,i+=2){
        const a=points[j+1],b=points[i+1];
        if((a>y)===(b>y))continue;
        const x=points[j]+(y-a)*(points[i]-points[j])/(b-a);
        edges.push(Math.max(0,Math.min(1280,Math.ceil(4*x-.5))));
      }
      edges.sort((a,b)=>a-b);
      for(let i=0;i<edges.length;i+=2)
        image.bitmap.data.fill(rgba,4*(row*1280+edges[i]),4*(row*1280+edges[i+1]));
    }
  }
  return image.quality(86).getBufferAsync(Jimp.MIME_JPEG);
}

export async function writeGuideCards(output, root, photos) {
  const cards = guideCardIndex(root, photos);
  const paths = new Set(Object.values(cards).map(card => card.source));
  await mkdir(resolve(output, 'assets/guide-cards'), {recursive: true});
  for (const path of paths) {
    const file = resolve(output, path.slice(root.length));
    const input = resolve(output, path.replace('assets/guide-cards/', 'assets/assets/guides/').slice(root.length));
    await writeFile(file, await guidePreview(input));
  }
  await writeFile(resolve(output, 'guide-cards.json'), JSON.stringify(cards));
}
