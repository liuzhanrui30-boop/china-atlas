import {createHash} from 'node:crypto';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import credits from '../src/guidePhotos.json' with {type:'json'};
import {templates} from '../src/homeRoutes.ts';

// Web-only derivatives of the reviewed covers. The full files and credits
// stay in the original registries. Never put the optional gallery in core.
export async function writeHomeAssets(output, root) {
  const expo = createRequire(import.meta.resolve('expo/package.json'));
  const Jimp = createRequire(expo.resolve('@expo/image-utils'))('jimp-compact');
  const dir = resolve(output, 'assets/home');
  await mkdir(dir, {recursive:true});
  async function asset(name, data, ext='jpg') {
    const hash = createHash('sha256').update(data).digest('hex').slice(0,20);
    const file = name + '.' + hash + '.' + ext;
    await writeFile(resolve(dir, file), data);
    return root + 'assets/home/' + file;
  }
  async function preview(file, width, quality) {
    const source = await Jimp.read(file);
    return source.resize(width, Jimp.AUTO).quality(quality).getBufferAsync(Jimp.MIME_JPEG);
  }
  const [second, credit] = Object.entries(credits).find(([, p]) => p.sightId === templates[1].cover) ?? [];
  if (templates[0].cover !== 'palace' || second !== 'suzhou-09') throw Error('Check Discover cover order.');
  // great-wall.webp is the 400 × 208 centre crop of assets/sights/great-wall.jpg.
  const wall = await asset('great-wall', await readFile('deploy/great-wall.webp'), 'webp');
  const canal = await asset(second, await preview('assets/guides/' + second + '.jpg', 480, 55));
  const relief = await asset('terrain', await preview('assets/terrain.jpg', 1040, 50));
  return {wall, canal, relief, credit};
}
