import geography from './discoverGeography';
import { cityIds, type CityId } from './catalogTypes';
import { cityPoint, markerKey } from './mapCities';

export type Box = [originX: number, originY: number, viewWidth: number, viewHeight: number];
export const national: Box = [100, 5, 490, 400];
export const focusAreas: { label: string; box: Box }[] = [
  { label: 'All China', box: national },
  { label: 'North', box: [331, 92, 183, 155] },
  { label: 'East', box: [423, 157, 122, 181] },
  { label: 'Southwest', box: [195, 188, 219, 170] },
  { label: 'South', box: [391, 274, 118, 125] },
  { label: 'Northwest', box: [103, 52, 329, 205] },
  { label: 'Northeast', box: [437, 16, 151, 160] },
];
export const markerNames = {
  beijing: 'Beijing', xian: 'Xi’an', shanghai: 'Shanghai', chengdu: 'Chengdu', guangzhou: 'Guangzhou',
  harbin: 'Harbin', urumqi: 'Ürümqi', lhasa: 'Lhasa', lijiang: 'Lijiang', dunhuang: 'Dunhuang',
  zhangjiajie: 'Zhangjiajie', guilin: 'Guilin', qingdao: 'Qingdao', xiamen: 'Xiamen',
  'hong-kong': 'Hong Kong', chongqing: 'Chongqing', kashgar: 'Kashgar', sanya: 'Sanya',
  hangzhou: 'Hangzhou', nanjing: 'Nanjing', suzhou: 'Suzhou', shenzhen: 'Shenzhen', kunming: 'Kunming', dali: 'Dali',
  tianjin: 'Tianjin', chengde: 'Chengde', datong: 'Datong', pingyao: 'Pingyao', hohhot: 'Hohhot', luoyang: 'Luoyang', wuhan: 'Wuhan', huangshan: 'Huangshan', jingdezhen: 'Jingdezhen', changsha: 'Changsha', guiyang: 'Guiyang', shenyang: 'Shenyang', yanji: 'Yanji', yinchuan: 'Yinchuan', xining: 'Xining', macao: 'Macao', taipei: 'Taipei',
} satisfies Record<keyof typeof geography.markers, string>;
const featured = new Set(cityIds.map(markerKey));
const markers = Object.entries(markerNames).map(([key, name], priority) => {
  const id = key as keyof typeof markerNames;
  return { id, name, point: geography.markers[id], featured: featured.has(id), priority };
});

export function routeBounds(points: [number, number][]): Box {
  const xs = points.map(point => point[0]);
  const ys = points.map(point => point[1]);
  const left = Math.min(...xs);
  const top = Math.min(...ys);
  const width = Math.max(...xs) - left;
  const height = Math.max(...ys) - top;
  const margin = Math.max(14, width * .42, height * .42);
  return [left - margin, top - margin, width + margin * 2, height + margin * 2];
}

export function fit(box: Box, width: number, height: number): Box {
  if (!width || !height) return box;
  const [x, y, w, h] = box;
  const fittedWidth = Math.max(w, h * width / height);
  const fittedHeight = Math.max(h, w * height / width);
  return [x - (fittedWidth - w) / 2, y - (fittedHeight - h) / 2, fittedWidth, fittedHeight];
}

export function limit(box: Box): Box {
  const [x, y, w, h] = box;
  const centerX = Math.min(585, Math.max(110, x + w / 2));
  const centerY = Math.min(400, Math.max(12, y + h / 2));
  return [centerX - w / 2, centerY - h / 2, w, h];
}

// Keep a guard band around the already overscanned SVG. A nearby pan or
// zoom can reuse the same complete detail paths, including the coastline.
// Shrink the set again after a large zoom so it stays local to the view.
export function detailCoverage([x, y, w, h]: Box, previous?: Box): Box {
  if (previous) {
    const [l, t, width, height] = previous;
    if (width <= w * 2.5 && height <= h * 2.5 && x >= l && y >= t &&
      x + w <= l + width && y + h <= t + height) return previous;
  }
  return [x - w / 4, y - h / 4, w * 1.5, h * 1.5];
}

type Rect = { x: number; y: number; w: number; h: number };
export const phoneControls = {maxWidth: 640, side: 12, lift: 58, sheetInset: 8, button: 46, gap: 8};
const controlsTop=(height:number)=>height-phoneControls.sheetInset-phoneControls.lift;

export function routeBend([u,v]:[number,number],[x,y]:[number,number]):[number,number] {
  return [(x+u)/2+(y-v)*.14,(y+v)/2-(x-u)*.14];
}

// The plane starts below Search but extends behind the controls. Fit the
// curve's convex hull between the two, then extend the viewport downward
// without recentering the artwork under the buttons.
export function fitPhoneTrip(points:[number,number][],width:number,height:number):Box {
  const bounds=routeBounds(points);
  if (!width || !height) return bounds;
  const hull=points.concat(points.slice(1).map((point,i)=>routeBend(points[i]!,point)));
  const xs=hull.map(p=>p[0]), ys=hull.map(p=>p[1]);
  const left=Math.min(...xs), right=Math.max(...xs), top=Math.min(...ys), bottom=Math.max(...ys);
  const available=controlsTop(height)-4;
  // Leave a full 44-point pin target where possible, and at least the
  // painted pin plus a gap on short screens. Retain the usual zoom limit.
  const inset=Math.max(14,Math.min(24,available/5));
  const unit=Math.max(bounds[2]/width,bounds[3]/height,
    (right-left)/Math.max(1,width-2*inset),(bottom-top)/Math.max(1,available-2*inset));
  return [(left+right-width*unit)/2,(top+bottom-available*unit)/2,width*unit,height*unit];
}

// The map plane extends slightly under the sheet at its middle detent. The
// control row is centred on tablets and the translated button sizes to its text.
export function phoneMapReservations(width: number, height: number, regionsWidth: number, reset: boolean): Rect[] {
  const {maxWidth, side, button, gap, sheetInset} = phoneControls;
  const left = Math.max(0, (width - maxWidth) / 2) + side;
  const top = controlsTop(height);
  return [
    {x: width - 106, y: height - 34, w: 106, h: 34},
    {x: left - 4, y: top - 4, w: regionsWidth + (reset ? gap + button : 0) + 8, h: button + 8},
    {x: left - side - 1, y: height - sheetInset - 1, w: Math.min(width, maxWidth) + 2, h: sheetInset + 1},
  ];
}

export function desktopMapReservations(width:number,height:number,bottom:number,full:boolean):Rect[]{
  return [
    {x:full?width-330:0,y:height-(full?bottom+31:55),w:240,h:65},
    {x:width-62,y:height-108,w:68,h:150},
    {x:width-62,y:0,w:70,h:62},
  ];
}

// Frame the whole map a little higher if a stop would land behind a control.
export function clearMapControls(box:Box, points:[number,number][], width:number, height:number, blocks:Rect[]):Box {
  if(!width||!height)return box;
  const factor=width/box[2];
  let lift=0, headroom=height;
  for(const [u,v] of points){
    const x=(u-box[0])*factor,y=(v-box[1])*factor;
    headroom=Math.min(headroom,y-radius);
    for(const r of blocks)if(r.y>0&&x+radius>r.x&&x-radius<r.x+r.w)lift=Math.max(lift,y+radius-r.y);
  }
  if(lift<.01)return box;
  if(lift>headroom)return fitPhoneTrip(points,width,height);
  return [box[0],box[1]+lift/factor,box[2],box[3]];
}

function intersects(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
// The 44px buttons can overlap. Their centred 24px ::after squares share
// z-index 1, so a one-pixel hit at a touching edge can pick the later one.
// Leave one CSS pixel plus one layout unit for rounding the two insets.
const radius = 12, clearance = 1 + 1/64;
function markerBlock(x: number, y: number, w = 0, h = 0): Rect {
  const min = 2 * (radius + clearance);
  // Preserve the existing space for the painted part of longer labels.
  w = Math.max(min, w - 8);
  h = Math.max(min, h - 8);
  return {x:x-w/2, y:y-h/2, w, h};
}
function freeCentre(blocks: Rect[], x: number, y: number) {
  return !blocks.some(r=>x>r.x-radius&&x<r.x+r.w+radius&&y>r.y-radius&&y<r.y+r.h+radius);
}
type Centre = {x:number; y:number};
const spacing = 2*radius + clearance;
const maxShift = 6 - 2/64; // allow for rounding the two CSS insets

// Hit squares, like labels, are laid out once when the camera settles.
// The closest free point is either the projection, an edge or a corner.
function nearestTarget(p:Centre, width:number, height:number, blocks:Rect[], limit=Infinity) {
  const x=Math.max(radius,Math.min(width-radius,p.x));
  const y=Math.max(radius,Math.min(height-radius,p.y));
  if(freeCentre(blocks,x,y))return Math.hypot(x-p.x,y-p.y)<=limit ? {x,y} : undefined;
  const xs=[x],ys=[y];
  for(const r of blocks){
    for(const a of [r.x-radius,r.x+r.w+radius])if(Math.abs(a-p.x)<=limit)xs.push(a);
    for(const b of [r.y-radius,r.y+r.h+radius])if(Math.abs(b-p.y)<=limit)ys.push(b);
  }
  let best=limit*limit, target:Centre|undefined;
  for(const a of xs)for(const b of ys){
    if(a<radius||b<radius||a>width-radius||b>height-radius)continue;
    const d=(a-p.x)**2+(b-p.y)**2;
    if(d<=best&&freeCentre(blocks,a,b)){target={x:a,y:b};best=d}
  }
  return target;
}

// Share the clearance between neighbouring stops. If even two 6px shifts
// cannot do it, only the transparent hit squares spread apart. The dots
// stay at their projections and carry their numbers in the adjacent names.
function stopTargets(stops:Centre[], width:number, height:number, blocks:Rect[]) {
  const targets:Centre[]=[];
  for(const [i,p] of stops.entries()){
    if(targets[i])continue;
    const next=stops.findIndex((q,j)=>j>i&&!targets[j]&&Math.max(Math.abs(q.x-p.x),Math.abs(q.y-p.y))<spacing);
    if(next>=0){
      const q=stops[next]!;
      const axis=Math.abs(q.x-p.x)>=Math.abs(q.y-p.y)?'x':'y';
      const shift=(spacing-Math.abs(q[axis]-p[axis]))/2*(q[axis]<p[axis]?-1:1);
      const a={x:p.x,y:p.y},b={x:q.x,y:q.y};
      a[axis]-=shift;
      b[axis]+=shift;
      if([a,b].every(({x,y})=>x>=radius&&x<=width-radius&&y>=radius&&y<=height-radius&&freeCentre(blocks,x,y))){
        targets[i]=a;targets[next]=b;
        blocks.push(markerBlock(a.x,a.y),markerBlock(b.x,b.y));
        continue;
      }
    }
    const target=nearestTarget(p,width,height,blocks)??{x:p.x,y:p.y};
    targets[i]=target;
    blocks.push(markerBlock(target.x,target.y));
  }
  const dots=stops.map(({x,y},i)=>{
    const target=targets[i]!;
    return Math.hypot(target.x-x,target.y-y)<=maxShift ? {x:target.x,y:target.y} : {x,y};
  });
  return dots.map(({x,y},i)=>{
    const distance=Math.min(...dots.map((q,j)=>i===j?Infinity:Math.hypot(q.x-x,q.y-y)));
    return {x,y,target:targets[i]!,diameter:distance<24?Math.max(1,Math.min(12,distance-1)):undefined};
  });
}

export function nearestStop<T extends Centre & {rank:number}>(pins:readonly T[], x:number,y:number) {
  let best=radius*radius, stop:T|undefined;
  for(const p of pins)if(p.rank){
    const d=(x-p.x)**2+(y-p.y)**2;
    if(d<best||d===best&&p.rank<(stop?.rank??Infinity)){stop=p;best=d}
  }
  return stop;
}

export function labelLeader(p:Centre & {rank:number; label?:Rect}, quiet:boolean) {
  const a=p.label;
  if(!a||!p.rank)return;
  const dx=Math.max(a.x+8,Math.min(p.x,a.x+a.w-8))-p.x;
  const dy=Math.max(a.y+5,Math.min(p.y,a.y+a.h-5))-p.y;
  const line=Math.hypot(dx,dy);
  if(line>=(quiet?40:17))return {dx,dy,line};
}

// The SVG draws a 7 px casing around the blue route. Subdivide only the
// pieces whose control hull can reach the name, down to subpixel precision.
function crossesLabel(r:Rect, ax:number,ay:number,cx:number,cy:number,bx:number,by:number):boolean {
  const left=Math.min(ax,cx,bx),top=Math.min(ay,cy,by);
  const right=Math.max(ax,cx,bx),bottom=Math.max(ay,cy,by);
  if(right<r.x-3.5||bottom<r.y-3.5||left>r.x+r.w+3.5||top>r.y+r.h+3.5)return false;
  if(right-left<=.5&&bottom-top<=.5)return true;
  const u=(ax+cx)/2,v=(ay+cy)/2,x=(cx+bx)/2,y=(cy+by)/2;
  const mx=(u+x)/2,my=(v+y)/2;
  return crossesLabel(r,ax,ay,u,v,mx,my)||crossesLabel(r,mx,my,x,y,bx,by);
}

export type MapStop={id:string;name:string;point:[number,number];rank:number;approximate?:boolean};
export function markerLayout(box: Box, width: number, height: number, route: readonly CityId[],
  t: (value: string) => string, reserved: Rect[], scale = 1, stops:readonly MapStop[] = [], quiet = false, drawRoute = !stops.some(s=>s.approximate)) {
  if (!width || !height) return [];
  const factor = width / box[2];
  const routeMarkers = route.map(markerKey);
  const path = !drawRoute ? [] : stops.length ? stops.map(s=>s.point) : route.map(cityPoint);
  const segments = path.slice(1).map((b,i)=>{
    const a=path[i]!, c=routeBend(a,b);
    return [a,c,b].map(([x,y])=>[(x-box[0])*factor,(y-box[1])*factor] as const);
  });
  const zoom = fit(national, width, height)[2] / box[2];
  const mobile = width < 540;
  const geographic=markers.filter(marker=>!stops.some(s=>s.name===t(marker.name)))
    .map(marker=>({...marker,rank:routeMarkers.indexOf(marker.id)+1,regional:false}));
  const special=stops.map(s=>({...s,featured:true,priority:-1,regional:true}));
  const points = [...geographic,...special].map(marker => ({
    ...marker, x: (marker.point[0]! - box[0]) * factor, y: (marker.point[1]! - box[1]) * factor,
  })).filter(p => p.x >= 5 && p.x < width - 5 && p.y >= 5 && p.y < height - 5)
    .sort((a,b) => (a.rank || 99) - (b.rank || 99) || a.priority - b.priority);
  const occupied = [...reserved];
  const targets = [...reserved];
  const active = points.filter(p=>p.rank);
  const stopsOnMap = stopTargets(active,width,height,targets);
  const pin = quiet ? 12 : 10;
  const pins = stopsOnMap.map(p => {
    const size=p.diameter ? p.diameter/2+1 : pin;
    return {x:p.x-size,y:p.y-size,w:size*2,h:size*2};
  });
  const results = points.flatMap((point,index) => {
    const isStop = !!point.rank;
    if (!isStop && zoom < 1.25 && point.priority >= (quiet ? 8 : mobile ? 11 : 18)) return [];
    const stop=stopsOnMap[index];
    const target=stop?.target ?? nearestTarget(point,width,height,targets,maxShift);
    if(!target)return [];
    const p={...point, x:stop?.x??target.x, y:stop?.y??target.y, target, diameter:stop?.diameter};
    const dot = { x: p.x-5, y: p.y-5, w: 10, h: 10 };
    if (!isStop && [...pins, ...occupied].some(r => intersects(r, dot))) return [];
    if(!isStop)targets.push(markerBlock(p.x,p.y));
    const text = p.regional?p.name:t(p.name);
    const fontSize = Math.round((mobile ? (isStop ? 13 : 12) : (isStop ? 15 : 14)) * Math.min(1.4,scale));
    const caption=quiet&&p.diameter?p.rank+' '+text:text;
    const textWidth = [...caption].reduce((sum, ch) => sum + (ch.charCodeAt(0) > 500 && ch !== '’' ? 1.04 :
      'ilIjt’'.includes(ch) ? .34 : 'mwMWHQ'.includes(ch) ? .86 : .6),0) * fontSize;
    const pill = isStop && !quiet;
    const h = pill ? fontSize + 15 : Math.max(22,fontSize + 9);
    const w = Math.max(22,Math.min(p.regional?Math.floor(width*.65):width,Math.ceil(textWidth) + (pill ? h + 10 : 6)));
    const gap = Math.max(isStop && quiet ? 13 : 8, spacing-w/2);
    const offset = Math.max(spacing,h/2+(isStop && quiet ? 12 : 7));
    const left = Math.max(4,Math.min(width-w-4,p.x-w/2));
    const right = [p.x + gap, p.y-h/2], west = [p.x-w-gap, p.y-h/2];
    const above = [left, p.y-h/2-offset], below = [left,p.y+offset-h/2];
    const preferWest = ['xian','chengdu','lhasa','chongqing','lijiang','urumqi','guilin'].includes(p.id);
    const sides = preferWest ? [west,right] : [right,west];
    const choices = pill ? [above,...sides,below] : [...sides,above,below];
    if (isStop && width < 375) choices.push([width-w-4,p.y-h-6], [width-w-4,p.y+5],[p.x-w+12,p.y+7]);
    if (isStop) for(let n=1; n<=4; n++) choices.push([left,p.y+8+n*h], [left,p.y-8-(n+1)*h],
      [p.x+8,p.y-h/2+n*h], [p.x-8-w,p.y-h/2-n*h]);
    const fits=(r:Rect)=>
      r.x >= 3 && r.y >= 2 && r.x + r.w <= width - 3 && r.y + r.h <= height - 3 &&
      !occupied.some(other => intersects(other,r)) &&
      freeCentre(targets, r.x + r.w/2, r.y + r.h/2) &&
      !pins.some(other => intersects(other,r)) &&
      (isStop || !segments.some(([a,c,b])=>crossesLabel(r,...a!,...c!,...b!)));
    let label=choices.map(([x,y])=>({x:x!,y:y!,w,h})).find(fits);
    // A name can still sit beside a low dot if it slides up just enough
    // to clear the sheet. Keep the dot within the height of the name.
    if (!label) for (const r of reserved) {
      const y = r.y - h/2 - Math.max(radius, h/2);
      if (y >= p.y-h/2 || y+h < p.y) continue;
      label = sides.map(([x]) => ({x:x!, y, w, h})).find(fits);
      if (label) break;
    }
    if(!label&&isStop){
      // A short route can have four points almost on top of one another.
      // Try the edges of already occupied space, nearest to the anchor first.
      const blocks=[...occupied,...pins,...targets];
      const spaces=(start:number,end:number,values:number[])=>[...new Set([start,end,...values.filter(v=>v>start&&v<end)])];
      // On short screens first keep as much of the name as fits.
      // The button always retains the complete accessible name.
      for(const span of new Set([w,Math.min(w,116),Math.min(w,88),Math.min(w,64),Math.min(w,h+11)])){
        const xs=spaces(4,width-span-4,[p.x-span/2,...blocks.flatMap(b=>[b.x-span-3,b.x+b.w+3])]);
        const ys=spaces(3,height-h-3,[p.y-h/2,...blocks.flatMap(b=>[b.y-h-3,b.y+b.h+3])]);
        let score=Infinity;
        for(const x of xs)for(const y of ys){
          const distance=(x+span/2-p.x)**2+(y+h/2-p.y)**2;
          if(distance>=score||!fits({x,y,w:span,h}))continue;
          score=distance;label={x,y,w:span,h};
        }
        if(label)break;
      }
    }
    if (!isStop && !label && (segments.length || zoom < 1.6 || !p.featured)) { targets.pop(); return []; }
    if (label) {
      occupied.push({x:label.x-2,y:label.y-2,w:label.w+4,h:h+4});
      targets.push(markerBlock(label.x + label.w/2, label.y + label.h/2, label.w, label.h));
    }
    occupied.push(dot);
    return [{ ...p, text, caption, label, fontSize }];
  });
  return results.reverse();
}
