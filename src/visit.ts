import routes from './visitRoutes.json';
import {places} from './catalog';
import {addedStops} from './moreCities';
export const related:Record<string,string>={
 bj0:'palace',bj1:'shichahai',bj2:'great-wall',cq1:'liziba',cq3:'three-gorges-museum',fj0:'gulangyu',
 gs0:'mogao',gs1:'crescent-lake',gs3:'dunhuang-museum',gd0:'yongqing',gd1:'shenzhen-bay',gd3:'guangdong-museum',
 gx0:'li-river',gx1:'yulong-river',hl0:'central-street-hl',hl1:'ice-snow-world',hl3:'heilongjiang-museum',
 hn0:'wulingyuan',js0:'humble-garden',js1:'zhonghua-gate',sn0:'army',sn1:'wall',sh0:'bund',sh1:'wukang',
 sh2:'west-bund',sh3:'sh-museum',sc0:'panda-base',sc1:'chengdu-teahouse',xj0:'grand-bazaar',xj2:'tianchi',
 xj3:'xinjiang-museum',yn0:'lijiang-old-town',yn1:'erhai',zj0:'west-lake',zj1:'longjing',hk1:'victoria-peak',
 ...Object.fromEntries(Object.entries(addedStops).map(([place,stop])=>[stop,place])),
};
export const regionalKey=(id:string)=>Object.keys(related).find(k=>related[k]===id);
export function visit(id:string,index:number,cn:string){
 const guide=routes[id as keyof typeof routes][index]!;
 const key=id+index;
 const partner=places.find(p=>p.id===related[key]);
 return {...guide,key,pin:guide.pin||cn,partner};
}
export function destination(id:string,address:string){
 const key=regionalKey(id);
 if(!key||['gx0','fj0','sc0','hn0','gs0','sh3'].includes(key))return address;
 return routes[key.slice(0,2) as keyof typeof routes][Number(key[2])]!.pin||address;
}
export const amap=(point:string)=>'https://uri.amap.com/search?keyword='+encodeURIComponent(point)+'&src=ChinaAtlas&callnative=1';
export const apple=(point:string,mode:'walking'|'transit'|'driving'='transit',origin='')=>
 'https://maps.apple.com/directions?destination='+encodeURIComponent(point)+'&mode='+mode+
 (origin?'&source='+encodeURIComponent(origin):'');
export const plans:Record<string,[string,string]>={
 m:['Full day · Check the entrance, shuttle and last descent. Confirm whether lift tickets are separate.','建议全天 · 确认入口、接驳和末班下山时间，索道是否另购。'],
 t:['2–4 hours · Check the official visitor page for a timed slot. Select passport if available, match the name exactly and bring the original.','建议 2–4 小时 · 查官方预约时段，支持护照时按原件填写姓名，携原件到场。'],
 b:['Half day · Confirm both piers, the boarding window and return service with the operator. Save your booking offline.','建议半天 · 向运营方确认上下船码头、检票时间和返程班次，离线保存订单。'],
 v:['Half day · Confirm entry or activity fees before travel. Save the return pickup point in Chinese.','建议半天 · 先核实入场或体验费，保存中文返程集合点。'],
 w:['1–2 hours · Walk at your own pace. Check admission only for the interiors or activities you plan to visit.','建议 1–2 小时 · 自由漫步，入内参观或体验项另核门票。']
};
export const sourcesByKey:Record<string,string>={
 ah0:'https://www.xuancheng.gov.cn/Content/show/1219213.html',
 bj0:'https://young.dpm.org.cn/en/node/279',
 bj2:'https://en.mutianyugreatwall.com/article/4DlCYuBZ75h',
 gs0:'https://www.dha.ac.cn/info/1020/7498.htm',
 hn0:'https://whhlyt.hunan.gov.cn/whhlyt/wldh2022jt/202208/t20220823_27716245.html'
};
