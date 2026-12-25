import routes from './visitRoutes.json';
import locations from './regionLocations.json';
import {places} from './catalog';
import {related,regionalKey} from './visit';
import {hubForAddress,hubNotice} from './transport';

type Info={en:string;zh:string};
export type Gate=Info&{pin:string};
type Choice=Info&{pier?:boolean;source:string;list:Gate[]};
const gate=(pin:string,en:string,zh:string):Gate=>({pin,en,zh});
// Only match an exact public pin. A custom pickup or an address with extra
// details such as a room number must never be silently replaced by a venue.
export const ticketGates:Record<string,Choice>={
  fj0:{pier:true,
    en:'Match the departure pier on your ferry ticket. Sanqiutian and Neicuo’ao are on Gulangyu. Check your return separately.',
    zh:'按船票核对出发码头。三丘田、内厝澳在鼓浪屿岛上，返程请单独确认。',
    source:'https://m.xmferry.com/hxjpj/yk/index.htm',
    list:[
      gate('厦门东渡客运码头','Dongdu · 2 Donggang Road','东渡 · 东港路2号'),
      gate('厦门轮渡码头','Xiamen Ferry · 15 Lujiang Road','轮渡 · 鹭江道15号'),
      gate('厦门第一码头','First Pier · 599 Xidi Road','第一码头 · 西堤路599号'),
      gate('厦门嵩屿客运码头','Songyu · Haicang','嵩屿 · 海沧区'),
    ]},
  gx0:{pier:true,
    en:'Match the boarding pier on your cruise voucher. A hotel pickup may have a separate meeting point.',
    zh:'按游船凭证核对登船码头。酒店接送可能另有集合点。',
    source:'https://www.lijiangriver.com.cn/page/article/zxlj.tzgg/163',
    list:[gate('桂林磨盘山码头','Mopanshan Pier','磨盘山码头'),gate('桂林竹江码头','Zhujiang Pier','竹江码头')]},
  ah0:{
    en:'Confirm your mountain entrance and the transfer point first. The south and north approaches start in different towns.',
    zh:'先确认进山方向和换乘点。南、北门的出发地不同。',
    source:'https://wap.huangshan.com.cn/detail/strategy/fjqlyzx',
    list:[
      gate('黄山风景区南大门换乘点','South · Transfer stop','南大门换乘点'),
      gate('新国线黄山风景区汽车站','South · Bus station','南大门集散中心'),
      gate('黄山风景区北大门','North entrance','北大门'),
    ]},
  hn0:{
    en:'Match the forest park gate and entry time on your booking. A different gate can change your whole route.',
    zh:'按订单核对森林公园门票站和时段，换入口可能需要重排行程。',
    source:'https://whhlyt.hunan.gov.cn/whhlyt/wldh2022jt/202208/t20220823_27716245.html',
    list:[
      gate('张家界武陵源标志门','East · Wulingyuan','东门 · 武陵源标志门'),
      gate('张家界国家森林公园南门','South · Forest Park','南门 · 森林公园'),
      gate('张家界天子山门票站','North · Tianzi Mountain','北门 · 天子山'),
      gate('张家界梓木岗门票站','Southeast · Zimugang','东南门 · 梓木岗'),
      gate('张家界杨家界门票站','West · Yangjiajie','西门 · 杨家界'),
    ]},
  sc0:{
    en:'Match the entrance and shuttle. The south and west gates use different metro stops.',
    zh:'确认入园门和接驳车。南门、西门对应不同的地铁站。',
    source:'https://www.panda.org.cn/cn/service/transit/',
    list:[
      gate('成都大熊猫繁育研究基地南大门','South · Panda Avenue metro','南门 · 熊猫大道站'),
      gate('成都大熊猫繁育研究基地西大门','West · Military General Hospital metro','西门 · 军区总医院站'),
    ]},
  sh3:{
    en:'Check the exhibition venue. Use the Wusheng Road south entrance for People’s Square. The East Museum is across the river in Pudong.',
    zh:'先核对展览场馆。人民广场馆从武胜路南门入馆，东馆在浦东。',
    source:'https://www.shanghaimuseum.net/mu/frontend/pg/service/visit-west',
    list:[
      gate('上海博物馆 人民广场馆','People’s Square · Wusheng Road','人民广场馆 · 武胜路'),
      gate('上海博物馆东馆 浦东新区世纪大道1952号','East · 1952 Century Avenue','东馆 · 世纪大道1952号'),
    ]},
};
// A route only identifies a place. A ticket identifies the correct pier,
// entrance or museum branch. Never publish a default as a known booking.
export function gateKey(id:string){
  const key=id==='golden-whip'?'hn0':regionalKey(id)??id;
  return Object.hasOwn(ticketGates,key)?key:undefined;
}
export function gateOptions(id:string,zh:boolean){
  const key=gateKey(id);
  if(!key)return;
  const group=ticketGates[key]!;
  return (zh?group.zh:group.en)+' '+group.list.map(g=>g.pin).join(' / ');
}

export type Wayfinding={tip:string;source?:string;choice?:Choice;index?:number};
type Match={key:string;info:Info;index:number};
const pins=new Map<string,Match>();
for(const [region,rows] of Object.entries(routes)){
  rows.forEach((row,i)=>{
    const key=region+i,match={key,info:row,index:0};
    pins.set(row.pin,match);
    const place=places.find(p=>p.id===related[key]);
    if(place)pins.set(place.address,match);
    ticketGates[key]?.list.forEach(({pin},index)=>pins.set(pin,{...match,index}));
  });
}
const whip=places.find(p=>p.id==='golden-whip');
const forest=pins.get('张家界国家森林公园南门');
if(whip&&forest)pins.set(whip.address,forest);
const former=pins.get('厦门东渡客运码头');
if(former){
  pins.set('厦门邮轮中心厦鼓码头',former);
  pins.set('福建省厦门市湖里区东港路2号 邮轮中心厦鼓码头',former);
}
export function wayfinding(address:string,zh:boolean):Wayfinding|undefined{
  const match=pins.get(address);
  if(!match){
    const h=hubForAddress(address);
    const notice=h&&hubNotice(h,zh);
    return notice?{tip:notice.text,source:notice.source}:undefined;
  }
  const {key,info,index}=match;
  const choice=ticketGates[key];
  const detail=choice??info;
  return {
    tip:zh?detail.zh:detail.en,
    source:choice?.source??locations[key as keyof typeof locations]?.url,
    choice,index,
  };
}
