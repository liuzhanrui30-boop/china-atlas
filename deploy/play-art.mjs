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
const [sky,distant,peak,slope,ridge,river]=mark.match(/<path\b[^>]+>/g);
const svg=(w,h,body,box='0 0 '+w+' '+h)=>Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="'+box+'">'+body+'</svg>');
const layer=body=>sharp(svg(1024,1024,defs+body,'0 0 100 100'));
// Anchor the landscape to the bottom and both sides. Leave clear sky around
// the moving sun by shifting the snow peak left while keeping its right edge.
const hills=`<g transform="translate(0 16) scale(1 .84)">
  ${distant}<g transform="translate(-12 0) scale(1.12 1)">${peak}${slope}</g>${ridge}${river}
</g>`;
await layer(sky+hills).removeAlpha().png().toFile(out+'background.png');
await layer('<circle cx="60" cy="38" r="7.25" fill="url(#sun)"/>').png().toFile(out+'foreground.png');
const silhouette='<circle cx="63" cy="35" r="7"/><path d="M21 61L39 34Q41 31 43 34L56 51Q31 55 47 62Q60 65 43 73Q32 71 21 61ZM56 51L69 46L79 61Q66 72 51 74Q71 63 54 59Q42 55 56 51Z"/>';
// Keep both tips and the sun inside the circular mask at full travel.
await layer('<g transform="translate(13.5 13.5) scale(.73)" fill="'+tokens.ink[0]+'">'+silhouette+'</g>').png().toFile(out+'monochrome.png');
await sharp(Buffer.from(mark)).resize(512).ensureAlpha().png().toFile(out+'icon.png');
// Inspect the actual PNGs. Columns show the bare 108 dp square, the usual
// 72 dp circle and rounded square, and a circle spanning the full layer.
const side=240, pitch=side+12;
const [fg,bg,mono]=await Promise.all(['foreground','background','monochrome'].map(name=>
  sharp(out+name+'.png').resize(side).png().toBuffer()));
const mask=shape=>svg(side,side,shape,'0 0 108 108');
const masks=[null,mask('<circle cx="54" cy="54" r="36"/>'),
  mask(`<rect x="18" y="18" width="72" height="72" rx="${radius.image}"/>`),
  mask('<circle cx="54" cy="54" r="54"/>')];
const tinted=await sharp(mono).flatten({background:tokens.deep[1]}).png().toBuffer();
const clip=(icon,input)=>sharp(icon).composite([{input,blend:'dest-in'}]).png().toBuffer();
const tiles=[fg,bg,mono,await clip(tinted,masks[1])];
const shift=side/10, diagonal=Math.round(shift/Math.SQRT2);
for(const [left,top] of [[0,0],[-shift,0],[shift,0],[0,-shift],[0,shift],
  [-diagonal,diagonal],[diagonal,-diagonal],[-diagonal,-diagonal],[diagonal,diagonal]]){
  const icon=await sharp(bg).composite([{input:fg,left,top}]).png().toBuffer();
  for(const input of masks)tiles.push(input?await clip(icon,input):icon);
}
await sharp({create:{width:pitch*4,height:pitch*tiles.length/4,channels:3,background:tokens.paper[0]}})
  .composite(tiles.map((input,i)=>({input,left:(i%4)*pitch+6,top:Math.floor(i/4)*pitch+6})))
  .png().toFile('dist/g1/masks.png');
// Shanghai skyline from the Bund, Pxfuel / Wikimedia Commons, CC0. See src/cityPhotos.ts.
const photo=await sharp('assets/shanghai.jpg').resize(890,500).png().toBuffer();
const panel=svg(1024,500,`<defs><linearGradient id="dusk" x2=".9" y2="1"><stop stop-color="${tokens.deep[0]}"/><stop offset="1" stop-color="${tokens.accent[0]}"/></linearGradient></defs>
<path fill="url(#dusk)" d="M0 0H337Q303 136 344 268T315 500H0Z"/>
<text x="62" y="263" font-family="Segoe UI, sans-serif" font-weight="700" letter-spacing="-2" font-size="${size.title*2}" fill="${tokens.paper[0]}">China<tspan x="62" dy="72">Atlas</tspan></text>`);
const logo=await sharp(Buffer.from(mark)).resize(80).composite([{input:svg(80,80,`<rect width="80" height="80" rx="${radius.card}"/>`),blend:'dest-in'}]).png().toBuffer();
await sharp({create:{width:1024,height:500,channels:3,background:tokens.deep[0]}})
  .composite([{input:await sharp(photo).extract({left:0,top:0,width:830,height:500}).toBuffer(),left:194,top:0},{input:panel},{input:logo,left:66,top:96}]).removeAlpha().png().toFile(out+'feature.png');
