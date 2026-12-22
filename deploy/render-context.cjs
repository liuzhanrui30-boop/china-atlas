// Rebuild offline detail from the public-domain Natural Earth 1:10m GeoJSON
// files described in MAP-SOURCES.md. No runtime tiles, tracking or network.
const fs=require('node:fs');
const path=require('node:path');
const source=process.argv[2];
const dest=path.join(__dirname,'..','assets','mapDetail.json');
const box=[58,-39,687,466];
const layers={land:[],urban:[],lakes:[],river:[],roads:[]};

function project([lon,lat]){
  const r=Math.sqrt(1332423.38-1174718.2*Math.sin(lat*Math.PI/180));
  const a=(lon-105)*.01007142714;
  return [369.3+r*Math.sin(a),r*Math.cos(a)-598.5];
}

function crop(poly,[left,top,right,bottom]){
  for(const [axis,k,sign] of [[0,left,1],[1,top,1],[0,right,-1],[1,bottom,-1]]){
    if(!poly.length)return poly;
    const next=[];
    let last=poly.at(-1);
    for(const p of poly){
      const inside=(p[axis]-k)*sign>=0;
      if(inside!==((last[axis]-k)*sign>=0)){
        const t=(k-last[axis])/(p[axis]-last[axis]);
        next.push([last[0]+t*(p[0]-last[0]),last[1]+t*(p[1]-last[1])]);
      }
      if(inside)next.push(p);
      last=p;
    }
    poly=next;
  }
  return poly;
}

// Iterative Douglas–Peucker keeps coastline detail at the largest useful zoom.
function simplify(line,tol){
  if(line.length<3)return line;
  const keep=new Uint8Array(line.length);
  const work=[[0,line.length-1]];
  keep[0]=keep[line.length-1]=1;
  while(work.length){
    const [first,last]=work.pop();
    const [x,y]=line[first],dx=line[last][0]-x,dy=line[last][1]-y;
    let best=tol*tol,index=0;
    for(let i=first+1;i<last;i++){
      const a=line[i][0]-x,b=line[i][1]-y;
      const f=Math.min(1,Math.max(0,(a*dx+b*dy)/(dx*dx+dy*dy||1)));
      const dist=(a-f*dx)**2+(b-f*dy)**2;
      if(dist>best){index=i;best=dist}
    }
    if(index){keep[index]=1;work.push([first,index],[index,last])}
  }
  return line.filter((_,i)=>keep[i]);
}

function pack(points,layer,closed){
  const fine=layer==='land'||layer==='lakes';
  const line=simplify(points,fine ? .047 : layer==='river' ? .067 : .089);
  if(line.length<(closed?4:2))return;
  let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity,dx=0,dy=0,d='';
  for(const pt of line){
    const x=Math.round(pt[0]*100),y=Math.round(pt[1]*100);
    if(x===dx&&y===dy&&d)continue;
    if(!d)d='M'+x+' '+y+'l';
    else d+=(x-dx)+' '+(y-dy)+' ';
    dx=x;dy=y;
    l=Math.min(l,x);t=Math.min(t,y);r=Math.max(r,x);b=Math.max(b,y);
  }
  if(Math.max(r-l,b-t)<(fine?9:17)||d.endsWith('l'))return;
  layers[layer].push({l,t,r,b,d:d.trimEnd()+(closed?'Z':'')});
}

function addLine(points,layer){
  let chunk=[];
  function flush(){if(chunk.length>1)pack(chunk,layer,false);chunk=[]}
  for(const p of points){
    const q=project(p);
    if(q[0]<box[0]||q[0]>box[2]||q[1]<box[1]||q[1]>box[3]){flush();continue}
    chunk.push(q);
    if(chunk.length>=160){flush();chunk.push(q)}
  }
  flush();
}

function load(file,layer,accept=()=>true){
  const data=JSON.parse(fs.readFileSync(path.join(source,file+'.geojson'),'utf8'));
  for(const f of data.features){
    if(!f.geometry||!accept(f.properties))continue;
    const {type,coordinates}=f.geometry;
    if(type==='LineString')addLine(coordinates,layer);
    if(type==='MultiLineString')coordinates.forEach(r=>addLine(r,layer));
    if(type==='Polygon'||type==='MultiPolygon'){
      for(const rings of type==='Polygon'?[coordinates]:coordinates){
        for(const ring of rings){
          if(!ring.some(p=>p[0]>=54&&p[0]<=160&&p[1]>=1&&p[1]<=67))continue;
          const clipped=crop(crop(ring,[54,1,160,67]).map(project),box);
          if(clipped.length>=3)pack([...clipped,clipped[0]],layer,true);
        }
      }
    }
  }
}
load('land','land');
load('lakes','lakes');
load('urban_areas','urban',p=>p.area_sqkm>=72);
load('rivers_lake_centerlines','river',p=>p.scalerank<=6);
load('roads','roads',p=>['Major Highway','Beltway'].includes(p.type));

const result={};
for(const [key,paths] of Object.entries(layers)){
  const groups=new Map();
  for(const {l,t,r,b,d} of paths){
    const tile=Math.max(r-l,b-t)>4500?'broad':Math.floor(l/2500)+','+Math.floor(t/2500);
    const existing=groups.get(tile);
    groups.set(tile,existing?{l:Math.min(l,existing.l),t:Math.min(t,existing.t),r:Math.max(r,existing.r),b:Math.max(b,existing.b),d:existing.d+d}:{l,t,r,b,d});
  }
  result[key]=[...groups.values()];
  console.log(key,paths.length,groups.size,JSON.stringify(result[key]).length);
}
fs.writeFileSync(dest,JSON.stringify(result)+'\n');
