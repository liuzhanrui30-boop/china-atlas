import {createHash} from 'node:crypto';
import {existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';

export const output = 'dist/app-store/web-preview';
export const scenes = ['01-discover','02-trip','03-day','04-panda-base','05-shanghai','06-yunnan'];
export const phones = [[1320,2868],[1206,2622]];
export const duo = [[1398,2034],[2007,2853]];

export function screenSets(sizes = phones) {
  return sizes.flatMap(([width,height]) => ['en','zh'].map(lang => ({
    width,height,lang,viewport:{width:width/3,height:height/3},
    files:scenes.map(scene => width+'x'+height+'/'+lang+'-'+scene+'.png'),
  })));
}

// Our capture pipeline produces opaque, 8-bit RGB PNGs. A truecolour PNG
// can still have transparency through a tRNS chunk.
export function checkPng(bytes, width, height) {
  if (bytes.length < 33 || bytes.toString('hex',0,8) !== '89504e470d0a1a0a' ||
      bytes.toString('ascii',12,16) !== 'IHDR' || bytes.readUInt32BE(8) !== 13 ||
      bytes.readUInt32BE(16) !== width || bytes.readUInt32BE(20) !== height ||
      bytes[24] !== 8 || bytes[25] !== 2) return false;
  let image = false;
  for (let at=33; at+12<=bytes.length;) {
    const length = bytes.readUInt32BE(at);
    const type = bytes.toString('ascii',at+4,at+8);
    at += length+12;
    if (type === 'tRNS' || type === 'IHDR') return false;
    if (type === 'IDAT' && length>0) image = true;
    if (type === 'IEND') return image && length===0 && at===bytes.length;
  }
  return false;
}

function readImage(file) {
  const path = join(output,file);
  return existsSync(path) ? readFileSync(path) : undefined;
}

// Inspect visible text as well as the live warning containers. This also
// catches a warning that moves out of its usual row in a later layout.
export function checkFrame(file,lines){
  for(const {text,warning} of lines)if(text.trim()&&(warning||
      /doesn[’']t fit|review dates and preferences|排不下|核对日期和偏好|无法安排以下景点/i.test(text)))
    throw Error(file+' contains a visible warning: '+text.trim());
}

export function screenProblems(read = readImage, sizes = phones) {
  const errors = [], seen = new Set();
  for (const {files,width,height,lang} of screenSets(sizes)) {
    let missing = 0;
    for (const file of files) {
      const bytes = read(file);
      if (!bytes) { missing++; continue; }
      if (!checkPng(bytes,width,height)) errors.push('Check PNG size and opacity of '+file+'.');
      const hash = createHash('sha256').update(bytes).digest('hex');
      if (seen.has(hash)) errors.push('Duplicate screenshot '+file+'.');
      seen.add(hash);
    }
    if (missing) errors.push('Missing '+missing+' '+lang+' screenshots in '+output+'/'+width+'x'+height+'.');
  }
  return errors;
}
