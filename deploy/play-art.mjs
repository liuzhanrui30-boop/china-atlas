// Run with Node 24 and the operator's existing sharp runtime. Outputs are checked in.
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tokens, size, radius} from '../src/themeTokens.ts';

const require=createRequire(import.meta.url);
const sharp=require(process.env.ATLAS_SHARP_PATH || join(process.env.USERPROFILE,'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/sharp'));
const out='assets/play/';
mkdirSync(out,{recursive:true});
mkdirSync('dist/g1',{recursive:true});
const mark=readFileSync('assets/atlas-mark.svg','utf8');
const defs=mark.match(/<defs>[\s\S]*?<\/defs>/)[0];
const sky=mark.match(/<path fill="url\(#sky\)"[^>]+>/)[0];
const landscape=mark.slice(mark.indexOf('<circle'),mark.indexOf('</svg>'))
  .replace('cx="70" cy="29" r="14"', 'cx="67" cy="32" r="12"');
const svg=(w,h,body,box='0 0 '+w+' '+h)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="'+box+'">'+body+'</svg>');
const layer=body=>sharp(svg(1024,1024,defs+body,'0 0 100 100'));
await layer(sky).removeAlpha().png().toFile(out+'background.png');
// Keep the sun and main peak inside the adaptive icon's central safe circle.
await layer('<g transform="translate(10 10) scale(.8)">'+landscape+'</g>').png().toFile(out+'foreground.png');
const silhouette='<circle cx="63" cy="35" r="7"/><path d="M21 61L39 34Q41 31 43 34L56 51Q31 55 47 62Q60 65 43 73Q32 71 21 61ZM56 51L69 46L79 61Q66 72 51 74Q71 63 54 59Q42 55 56 51Z"/>';
await layer('<g fill="'+tokens.ink[0]+'">'+silhouette+'</g>').png().toFile(out+'monochrome.png');
await sharp(Buffer.from(mark)).resize(512).ensureAlpha().png().toFile(out+'icon.png');
const mask=svg(300,300,'<circle cx="150" cy="150" r="100"/>');
const preview=async mono=>sharp(out+'background.png').resize(300).composite([
  {input:await sharp(out+(mono?'monochrome':'foreground')+'.png').resize(300).toBuffer()},
  {input:mask,blend:'dest-in'}
]).png().toBuffer();
await sharp({create:{width:600,height:300,channels:3,background:tokens.paper[0]}})
  .composite([{input:await preview(false),left:0,top:0},{input:await preview(true),left:300,top:0}]).png().toFile('dist/g1/masks.png');
// Shanghai skyline from the Bund, Pxfuel / Wikimedia Commons, CC0. See src/cityPhotos.ts.
const photo=await sharp('assets/shanghai.jpg').resize(890,500).png().toBuffer();
const panel=svg(1024,500,`<defs><linearGradient id="dusk" x2=".9" y2="1"><stop stop-color="${tokens.deep[0]}"/><stop offset="1" stop-color="${tokens.accent[0]}"/></linearGradient></defs>
<path fill="url(#dusk)" d="M0 0H337Q303 136 344 268T315 500H0Z"/>
<text x="62" y="263" font-family="Segoe UI, sans-serif" font-weight="700" letter-spacing="-2" font-size="${size.title*2}" fill="${tokens.paper[0]}">China<tspan x="62" dy="72">Atlas</tspan></text>`);
const logo=await sharp(Buffer.from(mark)).resize(80).composite([{input:svg(80,80,`<rect width="80" height="80" rx="${radius.card}"/>`),blend:'dest-in'}]).png().toBuffer();
await sharp({create:{width:1024,height:500,channels:3,background:tokens.deep[0]}})
  .composite([{input:await sharp(photo).extract({left:0,top:0,width:830,height:500}).toBuffer(),left:194,top:0},{input:panel},{input:logo,left:66,top:96}]).removeAlpha().png().toFile(out+'feature.png');
