// Offline cartography tool. Node with sharp & @napi-rs/canvas. See MAP-SOURCES.md.
const {createCanvas, Path2D} = require('@napi-rs/canvas');
const sharp = require('sharp');
const path = require('node:path');
const fs = require('node:fs');
const atlas = require('../assets/map.json');
const source = file => path.join(process.argv[2], file);
const dest = file => path.join(__dirname, '..', 'assets', file);
const radians = Math.PI / 180;
const proj = ([lon, lat]) => {
  const r = Math.sqrt(1332423.38 - 1174718.2 * Math.sin(lat * radians));
  const a = (lon - 105) * 0.01007142714;
  return [369.3 + r * Math.sin(a), r * Math.cos(a) - 598.5];
};
// Inverse of the conic projection used to draw the existing region hit areas.
function grid(x, y) {
  const lon = 105 + Math.atan2(x - 369.3, y + 598.5) / 0.01007142714;
  const sin = (1332423.38 - (x - 369.3)**2 - (y + 598.5)**2) / 1174718.2;
  const lat = Math.asin(Math.max(-1, Math.min(1, sin))) / radians;
  return [(180 + lon) * 30 - .5, (90 - lat) * 30 - .5];
}
const factor = 2.5, left = -334, top = -228, width = 1390, height = 856;
const W = width * factor, H = height * factor;
const features = name => JSON.parse(fs.readFileSync(source(name + '.json'))).features;
function outline(f) {
  const p = new Path2D();
  function trace(arr) {
    if (!arr?.length) return;
    if (typeof arr[0][0] !== 'number') return arr.forEach(trace);
    p.moveTo(...proj(arr[0]));
    for (const point of arr.slice(1)) p.lineTo(...proj(point));
    if (f.geometry.type.includes('Polygon')) p.closePath();
  }
  trace(f.geometry.coordinates);
  return p;
}
const canvas = createCanvas(W,H), ctx = canvas.getContext('2d');
const land = features('land').map(outline);
const inside = new Path2D(Object.values(atlas.regions).join(' '));
const lerp = (a,b,t) => a + t * (b - a);
const clamp = x => Math.max(0, Math.min(1,x));
const pixels = canvas.getContext('2d').createImageData(W, H);
// Project only the nearby watersheds. At national scale an edge is a fraction
// of a screen pixel. Keep bends to 0.08 map units for the closest route views.
function waters(){
  const out={lakes:'',rivers:'',minor:''};
  function simplify(points){
    if(points.length<3)return points;
    const [x,y]=points[0],[u,v]=points.at(-1),dx=u-x,dy=v-y;
    let best=.08**2,index=0;
    for(let i=1;i<points.length-1;i++){
      const [a,b]=points[i];
      const t=clamp(((a-x)*dx+(b-y)*dy)/(dx*dx+dy*dy||1));
      const d=(a-x-t*dx)**2+(b-y-t*dy)**2;
      if(d>best){index=i;best=d;}
    }
    return index?[...simplify(points.slice(0,index+1)).slice(0,-1),...simplify(points.slice(index))]:[points[0],points.at(-1)];
  }
  const trace=(lines,key)=>{
    if(!lines?.length)return;
    if(typeof lines[0][0]!=='number')return lines.forEach(segment=>trace(segment,key));
    if(!lines.some(([lon,lat])=>lon>=68&&lon<=142&&lat>=11&&lat<=57))return;
    const line=simplify(lines.map(proj));
    if(line.length<(key==='lakes'?4:2))return;
    out[key]+='M'+line.map(point=>point.map(n=>+n.toFixed(2)).join(',')).join('L')+(key==='lakes'?'Z':'');
  };
  for(const f of features('lakes'))trace(f.geometry.coordinates,'lakes');
  for(const f of features('rivers_lake_centerlines')){
    const rank=f.properties.scalerank;
    if(rank<=6)trace(f.geometry.coordinates,rank<4?'rivers':'minor');
  }
  fs.writeFileSync(dest('water.json'),JSON.stringify(out)+'\n');
}
async function render() {
  waters();
  const hill = await sharp(source('relief/SR_50M.tif')).greyscale().raw().toBuffer();
  const tint = fs.existsSync(source('relief/HYP_50M_SR.tif')) ?
    await sharp(source('relief/HYP_50M_SR.tif')).removeAlpha().toColourspace('srgb').raw().toBuffer() : null;
  if (hill.length !== 10800*5400 || (tint && tint.length !== 10800*5400*3)) throw Error('Unexpected source resolution');
  const domestic = createCanvas(W,H), other = createCanvas(W,H);
  const pale = ctx.createImageData(W,H);
  for(let j=0;j<H;j++) for(let i=0;i<W;i++){
    const [u,v] = grid(i/factor+left,j/factor+top);
    const x=Math.max(0,Math.min(10798,u|0)), y=Math.max(0,Math.min(5398,v|0));
    const off=x+10800*y, p=(j*W+i)*4;
    const light = lerp(lerp(hill[off],hill[off+1],u-x),lerp(hill[off+10800],hill[off+10801],u-x),v-y);
    const k = (light-210) / 62;
    const arid = tint ? clamp((tint[off*3] - tint[off*3+1] + 8)/22) : clamp((v-1710)*-.003);
    const high = tint ? clamp((tint[off*3+2] - 196) / 51) : 0;
    const rgb = [lerp(lerp(179,239,arid),247,high),lerp(lerp(221,224,arid),242,high),lerp(lerp(181,188,arid),233,high)];
    for(let c=0;c<3;c++){
      pixels.data[p+c]=rgb[c] + k * [38,31,25][c];
      pale.data[p+c]=[239,241,230][c] + k * 12 + Math.min(0,rgb[c]-220)*.12;
    }
    pixels.data[p+3] = pale.data[p+3] = 255;
  }
  domestic.getContext('2d').putImageData(pixels,0,0);
  other.getContext('2d').putImageData(pale,0,0);
  ctx.scale(factor,factor);
  ctx.translate(-left,-top);
  const sea = ctx.createLinearGradient(450,75,610,470);
  sea.addColorStop(0,'#bcdfea'); sea.addColorStop(1,'#96d2ef');
  ctx.fillStyle=sea;ctx.fillRect(left,top,width,height);
  ctx.lineJoin='round';ctx.lineCap='round';
  const outlineLand = new Path2D();
  land.forEach(p=>outlineLand.addPath(p));
  ctx.save();ctx.clip(outlineLand,'evenodd');ctx.drawImage(other,left,top,width,height);ctx.restore();
  ctx.save();
  ctx.shadowColor='rgba(47,95,100,.22)';ctx.shadowBlur=13;ctx.shadowOffsetY=6;
  ctx.fillStyle='#8ab9a1'; ctx.fill(inside);ctx.restore();
  ctx.save();ctx.clip(inside);ctx.drawImage(domestic,left,top,width,height);ctx.restore();
  // Boundaries and fresh water are now resolution-independent SVG paths.
  // Transition off-map margins to the same ocean tint on wider devices.
  const margin = ctx.createLinearGradient(820, 0, left+width, 0);
  margin.addColorStop(0, 'rgba(173,217,237,0)');margin.addColorStop(1,'#ADD9ED');
  ctx.fillStyle = margin;ctx.fillRect(820,top,left+width-820,height);
  const out = await sharp(canvas.toBuffer('image/png')).jpeg({quality:90,mozjpeg:true}).toFile(dest('terrain.jpg'));
  console.log('Terrain',out.width,out.height,out.size);
}
render().catch(e=>{console.error(e);process.exitCode=1});
