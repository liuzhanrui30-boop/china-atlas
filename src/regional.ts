import {regions} from './regions';
import {normalize} from './sightNames';
import {read,write} from './storage';
import {storedObject} from './localFields';

const data: Record<string,string[]> = {
  ah: ["黄山风景区 黄山市","宏村 黟县","徽州古城 歙县","Huizhou Culture Museum 中国徽州文化博物馆","Stay near Tangkou for mountain access. Move village visits to separate days.","爬山住汤口，村落另排一天。"],
  bj: ["故宫博物院 北京","什刹海 北京","慕田峪长城 北京","Capital Museum 首都博物馆","Keep the Wall on its own day. Leave the lakeside walk flexible after the palace.","长城单排一天，故宫之后视体力逛湖边。"],
  cq: ["两江交汇 朝天门","李子坝站 重庆","大足石刻 大足","Three Gorges Museum 重庆中国三峡博物馆","Group river views with central Chongqing. Set aside another day for Dazu.","江景放在主城日，大足另排一天。"],
  fj: ["鼓浪屿 厦门","南靖土楼 漳州","泉州古城 泉州","Xiamen Museum 厦门市博物馆","Base in Xiamen for the island. Pick either tulou or Quanzhou for a short extension.","厦门看海岛，短途延伸在土楼和泉州中二选一。"],
  gs: ["莫高窟 敦煌","鸣沙山 敦煌","嘉峪关关城 嘉峪关","Dunhuang Museum 敦煌市博物馆","Start in Dunhuang around your cave booking. Treat Jiayuguan as a separate base.","围绕洞窟预约安排敦煌，嘉峪关另作一站。"],
  gd: ["西关 广州","深圳湾公园 深圳","开平碉楼 开平","Guangdong Museum 广东省博物馆","Start with Guangzhou. Choose Shenzhen for skyline walks or Kaiping for villages.","广州起步，城市漫步选深圳，村落选开平。"],
  gx: ["漓江 桂林","遇龙河 阳朔","龙脊梯田 龙胜","Guilin Museum 桂林博物馆","Confirm where the river trip ends before choosing a hotel. Reserve a separate day for Longji.","先查游船终点再选住宿，龙脊单排一天。"],
  gz: ["黄果树瀑布 安顺","肇兴侗寨 黎平","贵阳老城 贵阳","Guizhou Provincial Museum 贵州省博物馆","Start in Guiyang. Choose one outlying destination if you have only a weekend.","以贵阳为起点，周末只选一个外围目的地。"],
  hi: ["三亚湾 三亚","骑楼老街 海口","万宁海岸 万宁","Hainan Museum 海南省博物馆","Choose a beach base in Sanya or an old-town base in Haikou. Avoid daily cross-island returns.","海滩住三亚，老城住海口，避免每天跨岛折返。"],
  he: ["避暑山庄 承德","金山岭长城 滦平","山海关 秦皇岛","Chengde Museum 承德博物馆","Start with Chengde. Arrange the ride back from the Wall before leaving town.","承德起步，去长城前先安排返程车。"],
  hl: ["中央大街 哈尔滨","冰雪大世界 哈尔滨","五大连池风景区 五大连池","Heilongjiang Museum 黑龙江省博物馆","Start in Harbin. Keep the ice park optional until its winter dates are confirmed.","哈尔滨起步，冰雪项目等当季公告确认再排。"],
  ha: ["龙门石窟 洛阳","少林寺 登封","开封老城 开封","Luoyang Museum 洛阳博物馆","Use Luoyang for the grottoes. Allow separate transfers for Dengfeng and Kaifeng.","石窟住洛阳，登封和开封分别预留转场。"],
  hb: ["东湖 武汉","黄鹤楼 武汉","长江三峡 宜昌","Hubei Provincial Museum 湖北省博物馆","Keep Wuhan city sights together. Verify the cruise pier before transferring to Yichang.","武汉市内集中玩，去宜昌前确认码头。"],
  hn: ["武陵源 张家界","长沙夜市 长沙","凤凰古城 凤凰","Hunan Museum 湖南博物院","Choose a mountain base near your planned entrance. Do not count the transfer from Changsha as a hiking day.","按入口选山下住宿，从长沙转场当天不排整日徒步。"],
  jl: ["长白山 长白山景区","延吉市场 延吉","伪满皇宫博物院 长春","Jilin Provincial Museum 吉林省博物院","Confirm the mountain entrance and transport before booking a base. Keep Yanji as a separate stop.","先查山门和接驳再订住宿，延吉另作一站。"],
  js: ["苏州园林 苏州","南京城墙 南京","扬州运河 扬州","Suzhou Museum 苏州博物馆","Pick one garden in Suzhou first. Sleep in the next city instead of rushing back for a second garden.","苏州先选一座园林，再去下一城过夜。"],
  jx: ["陶瓷工坊 景德镇","婺源古村 婺源","三清山 上饶","China Ceramics Museum 景德镇中国陶瓷博物馆","Anchor Jingdezhen around a workshop. Pick villages or mountain trails for the extension.","围绕陶艺课安排景德镇，再选村落或山景。"],
  ln: ["沈阳故宫 沈阳","滨海路 大连","鸭绿江畔 丹东","Liaoning Provincial Museum 辽宁省博物馆","Choose Shenyang for history. For a short trip, add only one waterfront city.","历史选沈阳，短线只加一个滨水城市。"],
  nm: ["大召寺 呼和浩特","呼和浩特周边草原 呼和浩特","鄂尔多斯沙漠 鄂尔多斯","Inner Mongolia Museum 内蒙古博物院","Use Hohhot for city time. Confirm grassland pickup and return details before leaving.","呼市安排市区日，草原出发前确认接送。"],
  nx: ["西夏陵 银川","贺兰山东麓酒庄 宁夏","沙坡头 中卫","Ningxia Museum 宁夏博物馆","Base in Yinchuan for tombs and vineyards. Plan Zhongwei as another stop.","银川看陵区和酒庄，中卫另作一站。"],
  qh: ["青海湖 青海","塔尔寺 西宁","西宁夜市 西宁","Qinghai Provincial Museum 青海省博物馆","Start with a light Xining day. Choose a specific lakeside stop and check return transport.","西宁首日放缓，湖边先定具体落点和回程。"],
  sn: ["秦始皇帝陵博物院 西安","西安城墙 西安","华山 华阴","Xi’an Museum 西安博物院","Base inside or near the wall. Keep Huashan separate from the warriors.","住城墙附近，华山和兵马俑分开安排。"],
  sd: ["八大关 青岛","曲阜三孔 曲阜","泰山 泰安","Qingdao Museum 青岛市博物馆","Choose a coastal trip or pair Qufu with Tai’an. Budget a transfer day between the two routes.","海滨选青岛，人文线选曲阜和泰安，两线之间预留转场。"],
  sh: ["外滩 上海","徐汇街区 上海","西岸滨江 上海","Shanghai Museum 上海博物馆","Explore Xuhui and West Bund together. Save the Bund skyline for a clear evening.","徐汇与西岸一起走，晴朗傍晚再看外滩。"],
  sx: ["云冈石窟 大同","平遥古城 平遥","应县木塔 应县","Datong Museum 大同市博物馆","Start with Datong. Transfer to Pingyao with luggage rather than returning overnight.","从大同开始，带行李转场平遥，避免连夜折返。"],
  sc: ["成都大熊猫繁育研究基地 成都","人民公园 成都","乐山大佛 乐山","Sichuan Museum 四川博物院","Use Chengdu for pandas and tea. Give Leshan its own day and check the return train.","成都看熊猫喝茶，乐山另排一天并查返程车。"],
  tj: ["海河 天津","五大道 天津","古文化街 天津","Tianjin Museum 天津博物馆","Walk Five Great Avenues first. Keep the river bridges for evening light.","先逛五大道，傍晚看海河桥景。"],
  xz: ["布达拉宫 拉萨","八廓街 拉萨","羊卓雍措 西藏","Tibet Museum 西藏博物馆","Confirm access and itinerary requirements before booking. Keep the lake excursion flexible.","预订前核对准入及路线要求，湖区行程留弹性。"],
  xj: ["新疆国际大巴扎 乌鲁木齐","喀什古城 喀什","天山天池 阜康","Xinjiang Museum 新疆维吾尔自治区博物馆","Pair Ürümqi with the lake. Treat Kashgar as a separate trip segment.","乌鲁木齐配天池，喀什单独安排一段。"],
  yn: ["丽江古城 丽江","洱海 大理","石林 昆明","Yunnan Provincial Museum 云南省博物馆","Choose the route direction from your inbound flight. Change bases for Dali and Lijiang.","按抵达航班决定顺序，大理和丽江分别住宿。"],
  zj: ["西湖 杭州","龙井村 杭州","天一阁 宁波","Zhejiang Provincial Museum 浙江省博物馆","Group tea hills with Hangzhou. Leave a separate day for Ningbo.","茶山和杭州一起玩，宁波另排一天。"],
  hk: ["天星小輪 香港","山頂環迴步行徑 香港","九龍街市 香港","Hong Kong Museum of Art 香港藝術館","Check visibility before the Peak. Link the ferry to your Kowloon walk.","先看能见度再上山，渡轮与九龙漫步串联。"],
  mo: ["議事亭前地 澳門","媽閣廟 澳門","路環村 澳門","Macao Museum 澳門博物館","Keep the peninsula sights together and allow a separate half day for Coloane.","半岛景点集中走，路环另留半天。"],
  tw: ["台北夜市 台北","台南古蹟 台南","阿里山 嘉義","National Palace Museum 國立故宮博物院","Choose Taipei or Tainan as a base. Arrange Alishan transfers separately.","台北或台南选一处为基地，阿里山另排接驳。"],
};
export function regionIdeas(region:typeof regions[number]){
  const info=data[region.id]!;
  const indoor=info[3]!.split(' ');
  const chinese=indoor.pop()!;
  const choices=region.highlights.map((name,i)=>({name,chinese:info[i]!.split(' ')[0]!}));
  choices.push({name:indoor.join(' '),chinese});
  return {choices, advice:info[4]!,zh:info[5]!};
}
export function regionHit(region:typeof regions[number],query:string){
  if(!query)return;
  return regionIdeas(region).choices.find(item=>[item.name,item.chinese].some(name=>normalize(name).includes(normalize(query))));
}
export const listKey='regional-days-v1';
export function savedDays():Record<string,number[]>{
  try {
    const raw=JSON.parse(read(listKey)??'{}');
    const out:Record<string,number[]>={};
    for(const {id} of regions){
      const days=raw[id];
      if(Array.isArray(days)&&days.length&&days.length<=4&&new Set(days).size===days.length&&days.every(n=>Number.isInteger(n)&&n>=0&&n<4)) out[id]=days;
    }
    return out;
  }catch{return {}}
}
export function saveDays(id:string,days:number[]){
  write(listKey,JSON.stringify({...storedObject(read(listKey)),[id]:days}));
}
