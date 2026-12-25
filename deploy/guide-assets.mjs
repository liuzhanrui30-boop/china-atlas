import {tokens} from '../src/themeTokens.ts';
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
  const colour = key => parseInt(tokens[key][0].slice(1)+'ff',16);
  const [sky,sun,haze,hill,ridge,lake,light,ink] =
    ['tint','chart2','accentLine','tealFill','teal','accent','tealPale','deep'].map(colour);
  const park = kind === 'park';
  for (let x=0;x<1280;x++){
    const far = 302+78*Math.cos(x/113)+33*Math.sin(x/45);
    const mid = 406+61*Math.cos(x/142+2)+17*Math.sin(x/48);
    const front = 490+46*Math.sin(x/200)+13*Math.cos(x/50);
    for (let y=0;y<720;y++){
      let pixel = (x-850)**2+(y-185)**2<87**2 ? sun : sky;
      if(y>far)pixel=haze;
      if(y>mid)pixel=hill;
      if(y>front)pixel=ridge;
      if(park){
        const dx=x-543,dy=y-307,r=Math.hypot(dx,dy);
        if(dy>0&&dy<240&&Math.abs(Math.abs(dx)-dy*.47)<7)pixel=ink;
        if(Math.abs(r-205)<5||Math.abs(r-185)<2||r<17||
            r<205&&Math.abs(r*Math.sin(Math.atan2(dy,dx)*8))<14)pixel=ink;
        if(Math.abs(r-205)<17&&Math.cos(Math.atan2(dy,dx)*16)>.32)pixel=r<213?ink:light;
      }
      if(y>554)pixel=Math.sin(y*.36+Math.sin(x/39))>.86&&Math.abs(x-850)<120+90*Math.sin(y*.21)?light:lake;
      if(y>689-91*Math.cos(x/207)+8*Math.sin(x/27))pixel=ink;
      image.setPixelColor(pixel,x,y);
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
