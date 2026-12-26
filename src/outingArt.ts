import {tokens} from './themeTokens';

// A small poster drawn in a 320 × 180 coordinate space. The SVG and the
// exporter's scan-line rasterizer consume exactly the same filled outlines.
type Polygon={fill:string;points:number[]};
const c=(key:keyof typeof tokens)=>tokens[key][0];
const ink=c('deep'),gold=c('chart2'),sand=c('warningPale'),sun=c('warning'),light=c('paper'),
  mist=c('mapSea'),foam=c('tealPale'),pine=c('mapDot'),fir=c('teal'),sea=c('chart3'),
  sky=c('infoPale'),hill=c('mapCoast'),blue=c('mapRiver'),lake=c('accent'),stone=c('soft');

export function outingArt(id:string){
  const shapes:Polygon[]=[];
  const poly=(fill:string,...points:number[])=>{shapes.push({fill,points})};
  const rect=(fill:string,x:number,y:number,w:number,h:number)=>poly(fill,x,y,x+w,y,x+w,y+h,x,y+h);
  function oval(fill:string,x:number,y:number,w:number,h=w){
    const points:number[]=[];
    for(let i=0;i<48;i++){
      const a=i*Math.PI/24;
      points.push(x+w*Math.cos(a),y+h*Math.sin(a));
    }
    poly(fill,...points);
  }
  function beam(fill:string,x:number,y:number,a:number,b:number,w=2){
    const l=Math.hypot(a-x,b-y),dx=(b-y)*w/l/2,dy=(x-a)*w/l/2;
    poly(fill,x+dx,y+dy,a+dx,b+dy,a-dx,b-dy,x-dx,y-dy);
  }
  function pineTree(x:number,y:number,h:number,fill=ink){
    rect(fill,x-h*.035,y-h/2,h*.07,h/2);
    for(const [i,k] of [.5,.68,.87].entries()){
      const w=h*(.14+i*.038);
      poly(fill,x-w,y-h+k*h,x,y-h+i*h*.15,x+w,y-h+k*h);
    }
  }
  function pavilion(x:number,y:number,w:number){
    rect(sun,x-w*.33,y-w*.4,w*.66,w*.4);
    for(let i=-2;i<=2;i++)rect(gold,x+i*w*.125-w*.024,y-w*.27,w*.048,w*.27);
    poly(ink,x-w/2,y-w*.45,x-w*.24,y-w*.46,x,y-w*.68,x+w*.24,y-w*.46,x+w/2,y-w*.45,x+w*.37,y-w*.32,x-w*.37,y-w*.32);
  }
  function ripples(y:number,fill=foam){
    for(let i=0;i<17;i++)rect(fill,(89*i)%314,y+((i*13)%31),6+i%5*5,1.45);
  }
  function wheel(x:number,y:number,r:number,n:number){
    for(const sign of [-1,1])beam(ink,x,y,x+sign*r*.56,y+r*1.4,5);
    oval(ink,x,y,r);oval(sky,x,y,r-3);
    for(let i=0;i<n;i++){
      const a=i*2*Math.PI/n,px=x+r*Math.cos(a),py=y+r*Math.sin(a);
      beam(ink,x,y,px,py,1.6);
      oval(ink,px,py,6);oval(i%2?gold:sand,px,py,4);
    }
    oval(ink,x,y,7);oval(gold,x,y,4);
  }
  const warm=['zhangye-danxia','badaling','tiananmen-square','chimelong-safari','zhujiajiao'].includes(id);
  const sunset=['wuzhen','hong-kong-disneyland','mount-emei','ocean-park'].includes(id);
  rect(warm?sand:sunset?c('orangePale'):sky,0,0,320,180);
  const sx=warm||sunset?220:93;
  oval(gold,sx,sunset?55:43,sunset?27:21);
  for(const x of [42,168,252]){
    const y=x===168?27:50;
    oval(light,x,y,21,3);oval(light,x+6,y-3,10,4);
  }
  poly(mist,0,84,33,64,62,79,107,56,153,78,187,62,214,76,259,54,320,77,320,180,0,180);
  poly(hill,0,81,56,101,105,76,143,90,191,85,224,100,281,72,320,82,320,180,0,180);
  poly(fir,0,102,72,94,143,115,237,95,289,105,320,90,320,180,0,180);
  switch(id){
    case 'badaling': {
      poly(pine,0,102,62,85,112,116,172,92,230,60,320,130,320,180,0,180);
      const path=[[20,155],[82,100],[127,120],[168,91],[203,86],[226,61],[276,101],[320,83]] as const;
      for(let i=1;i<path.length;i++){
        const [x,y]=path[i-1]!,[a,b]=path[i]!;
        const count=Math.ceil(Math.hypot(x-a,y-b)/8);
        poly(stone,x,y,a,b,a,b+16,x,y+16);
        beam(sand,x,y,a,b,5);
        for(let j=0;j<count;j++)rect(sand,x+(a-x)*j/count-2,y+(b-y)*j/count-5,4,5);
      }
      for(const [x,y,w] of [[82,100,30],[168,91,24],[226,61,17]] as const){
        rect(ink,x-w/2,y-w*.79,w,w*1.12);
        rect(sand,x-w/2-2,y-w*.79,w+4,4);
        for(let i=-1;i<=1;i++){
          rect(ink,x+i*w*.39-w*.12,y-w,w*.24,5);
          rect(gold,x+i*w*.27-w*.06,y-w*.48,w*.12,w*.19);
        }
      }
      break;
    }
    case 'tiananmen-square':
      rect(sand,0,106,320,74);
      for(let x=-60;x<=380;x+=44)beam(hill,158,103,x,180,1);
      for(const y of [115,132,158])rect(hill,0,y,320,1);
      rect(sun,66,85,188,23);
      for(let x=94;x<240;x+=33){oval(ink,x,104,6,10);rect(ink,x-6,101,12,7)}
      pavilion(160,85,76);pavilion(160,65,56);
      rect(stone,134,121,52,5);rect(light,139,116,42,5);
      poly(stone,151,116,154,58,166,58,169,116);
      poly(sand,151,116,154,58,162,58,163,116);
      break;
    case 'ming-tombs':
      poly(sand,150,81,170,81,256,180,64,180);
      rect(stone,144,66,5,20);rect(stone,171,66,5,20);rect(stone,141,65,38,4);
      for(const k of [-1,1])for(let i=0;i<4;i++){
        const x=160+k*(23+i*i*7),y=92+i*i*7,h=13+i*i*4;
        pineTree(x+k*h*.58,y,h*1.9,pine);
        rect(stone,x-h*.13,y-h,h*.26,h);rect(sand,x-h*.12,y-h,h*.13,h);
        rect(stone,x-h*.2,y-h,h*.4,3);oval(stone,x,y-h-3,h*.14);
      }
      break;
    case 'mount-emei':case 'mount-qingcheng':{
      const emei=id==='mount-emei',x=emei?174:126,y=emei?61:91;
      poly(pine,10,152,x-38,y+2,x+27,y,305,160);
      pavilion(x,y+1,emei?48:61);
      if(emei){
        for(let i=0;i<6;i++)oval(i%2?foam:light,31+i*56,91+(i%3)*10,58,11);
        poly(fir,0,116,88,98,189,141,269,111,320,120,320,180,0,180);
      }else{
        for(let i=0;i<10;i++)rect(sand,x+i*4-10-i,95+i*6,20+i*2,3);
      }
      for(const px of [25,55,82,227,268,300])pineTree(px,148,50+px%47);
      break;
    }
    case 'jiuzhaigou':
      poly(pine,46,105,130,31,174,67,205,44,284,109);
      poly(light,96,61,130,31,163,58,140,50,134,55,119,48);
      for(let i=0;i<26;i++)pineTree(i*13,108,16+i*7%24,i%3?fir:ink);
      rect(sea,0,107,320,73);ripples(112);
      poly(sand,0,139,92,119,134,119,60,146,0,160);
      break;
    case 'huanglong':
      for(let i=0;i<15;i++)pineTree(i*23,110,27+i*9%32,pine);
      for(let i=0;i<5;i++){
        const x=160+(i%2?26:-29),y=91+i*16,w=66+i*15;
        oval(gold,x,y+5,w,16);oval(sand,x,y,w,16);oval(i%2?sea:blue,x,y,w-6,12);
      }
      break;
    case 'zhangye-danxia':
      for(let i=0;i<11;i++){
        const y=40+i*10;
        poly([c('chart5'),gold,sun,sand,c('chart7')][i%5]!,0,y+22,44,y-1,118,y+37,189,y-9+i*1.2,278,y+31,320,y+6,320,180,0,180);
      }
      break;
    case 'dujiangyan':
      poly(blue,0,92,144,72,283,88,320,130,320,180,0,180);
      poly(sea,0,103,152,82,116,122,177,180,0,180);
      poly(pine,78,180,144,99,174,86,199,104,200,143,249,180);
      poly(hill,93,180,146,103,174,86,185,95,150,135,142,180);
      for(let i=0;i<9;i++)beam(sand,70+i*9,124-i*4,78+i*9,132-i*4,5);
      ripples(118);break;
    case 'wuzhen':case 'zhouzhuang':case 'zhujiajiao':{
      rect(id==='wuzhen'?pine:blue,0,101,320,79);
      for(let i=0;i<8;i++){
        const x=i*42,y=64+(i*7)%16;
        rect(i%2?sand:light,x,y,41,104-y);
        poly(ink,x-4,y+3,x+9,y-8,x+32,y-8,x+45,y+3);
        for(let j=0;j<3;j++)rect(i%2?stone:pine,x+6+j*11,y+8,6,13);
        if(id==='wuzhen')rect(gold,x+8,y+11,3,7);
      }
      const arches=id==='zhujiajiao'?3:id==='zhouzhuang'?2:1;
      const w=arches===3?53:arches===2?66:96;
      for(let i=0;i<arches;i++){
        const x=160+w*(i-(arches-1)/2);
        oval(stone,x,122,w*.61,40);oval(sand,x,124,w*.61,39);
        oval(ink,x,123,w*.42,28);oval(blue,x,125,w*.41,26);
      }
      rect(id==='wuzhen'?pine:blue,0,122,320,58);ripples(127);
      const x=id==='wuzhen'?170:id==='zhouzhuang'?116:215;
      poly(ink,x-34,128,x+37,128,x+26,136,x-24,136);
      oval(gold,x,126,15,7);rect(stone,x-15,126,30,4);break;
    }
    case 'chimelong-safari':
      poly(gold,0,100,112,112,228,92,320,111,320,180,0,180);
      for(const [x,y,h] of [[70,118,36],[180,138,67],[260,105,31]] as const){
        beam(ink,x,y,x-3,y-h,h*.085);
        for(const k of [-1,1]){
          beam(ink,x,y-h*.46,x+k*h*.45,y-h*.89,3.5);
          oval(pine,x+k*h*.42,y-h*.9,h*.51,h*.15);
        }
        oval(fir,x-4,y-h,h*.67,h*.16);
      }
      for(let i=0;i<18;i++)pineTree(i*19,159,8+i*13%19,pine);
      break;
    case 'ocean-park':case 'chimelong-ocean-kingdom':{
      const marine=id==='chimelong-ocean-kingdom';
      if(marine)rect(mist,0,69,320,50);
      for(let i=0;i<6;i++){
        const a:number[]=[];
        for(let x=0;x<=320;x+=4)a.push(x,84+i*14+Math.sin(x/16+i*4)*(marine?9:5));
        poly([lake,blue,foam,sea,fir,ink][i]!,...a,320,180,0,180);
      }
      if(marine){
        for(let i=0;i<3;i++){
          const x=112+i*45,y=76-i*3;
          poly(light,x-2,y,x-23,y,x-2,y-26-i*6);poly(sand,x+1,y,x+14,y,x+1,y-18);
          poly(ink,x-25,y+2,x+17,y+2,x+10,y+8,x-15,y+8);
        }
      }else{
        beam(ink,0,13,320,72);
        for(const x of [88,164,240]){
          const y=13+x*59/320;
          rect(ink,x-1,y,2,9);rect(ink,x-9,y+8,18,14);rect(sand,x-7,y+10,14,7);
        }
      }
      ripples(116);break;
    }
    case 'universal-beijing':
      // A film reel and blank frames. No proprietary skyline or wordmark.
      oval(ink,147,83,57);oval(stone,147,83,53);oval(sand,147,83,8);
      for(let i=0;i<6;i++)oval(sand,147+Math.cos(i*Math.PI/3)*33,83+Math.sin(i*Math.PI/3)*33,13);
      rect(ink,159,105,161,35);
      for(let i=0;i<6;i++)rect(i%2?gold:sky,164+30*i,110,26,25);
      break;
    case 'shanghai-disneyland':case 'hong-kong-disneyland':{
      const hk=id==='hong-kong-disneyland';
      if(hk){rect(sea,0,120,320,60);ripples(127)}
      wheel(hk?135:181,hk?74:80,hk?42:51,hk?9:12);
      for(const x of hk?[202,238]:[74,110]){
        poly(gold,x-18,113,x,84,x+18,113);
        rect(sand,x-14,113,28,22);
        rect(sun,x-5,117,10,18);
      }
      break;
    }
    case 'chimelong-paradise': {
      let last=0;
      for(let x=0;x<=320;x+=4){
        const y=90+36*Math.sin((x+48)/31)-x/15;
        if(x%20===0)beam(pine,x,y,x,144,4);
        if(x){beam(ink,x-4,last,x,y,5);beam(gold,x-4,last-5,x,y-5,3)}
        last=y;
      }
      for(let x=88;x<=116;x+=14){
        const y=(v:number)=>90+36*Math.sin((v+48)/31)-v/15-11;
        beam(sun,x,y(x),x+12,y(x+12),8);
      }
      break;
    }
    default:throw Error('Missing illustration for '+id);
  }
  poly(ink,0,144,49,152,118,164,192,160,253,148,320,138,320,180,0,180);
  return shapes;
}
