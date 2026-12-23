import {cities,type CityId} from './catalog';
import {regions} from './regions';
import {toChinese} from './language';

// Plain-language clues that a word-for-word city match cannot catch.

export type Pair=readonly [en:string,zh:string];

// Guide cities to use when a traveler names a whole province or region.
const regionCities:Record<string,readonly CityId[]>={
  ah:['huangshan'],fj:['xiamen'],gs:['dunhuang'],gd:['guangzhou','shenzhen'],gx:['guilin'],gz:['guiyang'],hi:['sanya'],
  he:['chengde'],hl:['harbin'],ha:['luoyang'],hb:['wuhan'],hn:['changsha','zhangjiajie'],jl:['yanji'],js:['suzhou','nanjing'],
  jx:['jingdezhen'],ln:['shenyang'],nm:['hohhot'],nx:['yinchuan'],qh:['xining'],sn:['xian'],sd:['qingdao'],sx:['datong','pingyao'],
  sc:['chengdu'],xz:['lhasa'],xj:['urumqi','kashgar'],yn:['kunming','dali','lijiang'],zj:['hangzhou'],tw:['taipei'],
};
const extraNames:Record<string,string>={xz:'xizang|西藏',tw:'臺灣|台灣',nm:'nei mongol|内蒙',sc:'szechuan|sichuan province',mo:'macau'};
const latin=(name:string)=>/^[a-z]/i.test(name);
const word=(name:string)=>latin(name)?'(?<![a-z])'+name.replace(/[’']/g,'[’\']?')+'(?![a-z])':name;
const regionPatterns=regions.filter(region=>regionCities[region.id]).map(region=>({
  id:region.id,cities:regionCities[region.id]!,en:region.name,zh:region.chinese,
  match:new RegExp([region.name,region.chinese,...(extraNames[region.id]?.split('|')??[])].map(word).join('|'),'iu'),
}));
// Towns with a short regional guide but no day-by-day guide of their own.
const guided=new Set(Object.values(cities).map(city=>city.name));
const towns=regions.flatMap(region=>region.cities.filter(name=>!guided.has(name)&&regionCities[region.id])
  .map(name=>({name,base:regionCities[region.id]![0]!,match:new RegExp([name,toChinese(name)].map(word).join('|'),'iu')})));

export type RegionHit={index:number;cities:readonly CityId[];label:Pair;town:boolean};
export function regionsNamed(query:string):RegionHit[]{
  return [
    ...regionPatterns.map(item=>({index:query.search(item.match),cities:item.cities,label:[item.en,item.zh] as Pair,town:false})),
    ...towns.map(item=>({index:query.search(item.match),cities:[item.base],label:[item.name,toChinese(item.name)] as Pair,town:true})),
  ].filter(item=>item.index>=0).sort((a,b)=>a.index-b.index);
}

// “Fly into Kunming, out of Lijiang” or “北京进，上海出”.
const enter=/(?:\b(?:fly(?:ing)?|land(?:ing)?|arriv(?:e|ing)|start(?:ing)?|begin(?:ning)?|enter(?:ing)?|com(?:e|ing))\s+(?:my trip |our trip |the trip )?(?:in ?to|in|at|from|through|via)|\binto|\bstart(?:ing)? point(?: is)?)\s+(?:the\s+)?$/iu;
const leave=/(?:\b(?:leav(?:e|ing)|depart(?:ing)?|exit(?:ing)?)(?:\s+(?:from|via|through|china from))?|\b(?:fly(?:ing)?|go(?:ing)?|head(?:ing)?)\s+(?:home|back|out)(?:\s+(?:from|of|via))?|\b(?:end(?:ing)?|finish(?:ing)?)\s+(?:my trip |our trip |the trip )?(?:in|at|up in)|\bout\s+(?:of|from|via))\s+(?:the\s+)?$/iu;
const enterAfter=/^\s*(?:入境|进(?!行|去)|落地|抵达|开始|出发)/u,enterBefore=/(?:从|自|在)?(?:落地|抵达|飞到|飞抵|入境)\s*$/u;
const leaveAfter=/^\s*(?:出境|离境|离开|回国|返程|结束|出(?!发|去|行))/u,leaveBefore=/(?:最后从|最后在|离开)\s*$/u;
export function endpoints(query:string,patterns:Record<CityId,RegExp>,selected:readonly CityId[]){
  const find=(before:RegExp[],after:RegExp)=>selected.find(city=>{
    const every=new RegExp(patterns[city].source,'giu');
    return Array.from(query.matchAll(every)).some(m=>{
      const lead=query.slice(Math.max(0,m.index-45),m.index),tail=query.slice(m.index+m[0].length);
      return before.some(rule=>rule.test(lead))||after.test(tail);
    });
  });
  return {arrival:find([enter,enterBefore],enterAfter),departure:find([leave,leaveBefore],leaveAfter)};
}

// “Not too tiring” describes the pace. It is not a sight to leave out.
const gentle=/太累|太赶|太紧|太急|太满|太多(?:景点|行程|地方)?|走太多|赶路|赶时间|赶场|爬山|爬坡|早起|累|\b(?:rush(?:ed|ing)?|tiring|tired|exhaust(?:ed|ing)|hectic|packed|overpacked|too much|too many|long walks?|early (?:starts?|mornings?)|stress(?:ful)?)\b/iu;
const softer=/(?:不要|别|不想|不用|不能|避免)\s*(?:安排)?(?:得)?(?:太|走太|赶)|轻松一点|悠闲|慢慢(?:玩|逛|走)|\b(?:not (?:too|so) (?:tiring|rushed|packed|busy|hectic|fast)|no rush|don['’]?t want to rush|without rushing|take it easy|slow travel|easy pace|gentle)\b/iu;
const comfort=/(?:人太多|人多|人群|拥挤|排队|高峰|太贵|太热|太冷|购物(?:店|团)?|\b(?:crowds?|queues?|lines?|tourist traps?|shopping|heat|cold|traffic|stairs?|hills?|expensive)\b)/iu;
export const paceOnly=(part:string)=>gentle.test(part)||comfort.test(part);
export const wantsGentle=(query:string,skipped:readonly string[])=>softer.test(query)||skipped.some(part=>gentle.test(part));

export type Theme={id:string;match:RegExp;title:Pair;picks:readonly {city:CityId;why:Pair}[]};
export const themes:readonly Theme[]=[
  {id:'snow',match:/snow(?:y|[- ]?capped)? (?:mountains?|peaks?)|himalaya|雪山/iu,title:['Snow mountains','看雪山'],picks:[
    {city:'lijiang',why:['Jade Dragon Snow Mountain rises right above the old town, with a cable car to 4,500 m.','玉龙雪山就在古城旁，索道可到海拔 4,500 米。']},
    {city:'dali',why:['The Cangshan range above a wide lake, with an easier altitude.','苍山倚着洱海，海拔更容易适应。']},
    {city:'urumqi',why:['Heavenly Lake sits below the snows of Tianshan.','天池背后就是天山雪峰。']},
    {city:'lhasa',why:['The highest scenery of all. You need a permit and a guided tour.','风景最壮阔，但须办进藏函并跟团。']}]},
  {id:'beach',match:/\b(?:beach(?:es)?|seaside|snorkel(?:ling|ing)?|surf(?:ing)?|tropical|island holiday)\b|海滩|沙滩|海边|看海|海岛|潜水|冲浪/iu,title:['Beaches and the sea','海滩与大海'],picks:[
    {city:'sanya',why:['Warm sea and resort bays, best from November to April.','海水温暖，度假海湾集中，11 月到次年 4 月最好。']},
    {city:'xiamen',why:['A relaxed port with a car-free island and a coastal cycle path.','悠闲的海港，有鼓浪屿和环岛骑行道。']},
    {city:'qingdao',why:['Summer beaches, old German streets and fresh beer.','夏天海滩、德式老街和鲜啤酒。']}]},
  {id:'winter',match:/\b(?:ice festival|ice sculptures?|skiing|ski|snow festival|winter wonderland)\b|冰雪|滑雪|冰雕|看雪/iu,title:['Ice and snow','冰雪'],picks:[
    {city:'harbin',why:['Giant ice sculptures, usually from late December to February.','大型冰雕，一般 12 月底到 2 月开放。']},
    {city:'yanji',why:['Changbai Mountain snow and hot springs, with Korean food.','长白山雪景和温泉，还有朝鲜族美食。']}]},
  {id:'desert',match:/\b(?:deserts?|dunes?|camels?|silk road)\b|沙漠|沙丘|骆驼|丝绸之路|丝路/iu,title:['Desert and Silk Road','沙漠与丝路'],picks:[
    {city:'dunhuang',why:['Painted caves and dunes around a crescent-shaped lake.','莫高窟壁画和沙丘环抱的月牙泉。']},
    {city:'kashgar',why:['A living old city and bazaars at the edge of the Pamirs.','帕米尔边缘的古城和巴扎。']},
    {city:'yinchuan',why:['Imperial tombs, rock art and wineries near the desert.','沙漠边的西夏陵、岩画和酒庄。']}]},
  {id:'grassland',match:/\b(?:grasslands?|prairie|horse riding|yurts?)\b|草原|骑马|蒙古包/iu,title:['Grassland','草原'],picks:[
    {city:'hohhot',why:['Grassland trips and a yurt night, best from June to September.','草原和蒙古包，6 到 9 月最好。']},
    {city:'xining',why:['Qinghai Lake and high pastures in summer.','夏天的青海湖和高山草场。']}]},
  {id:'peaks',match:/\b(?:mountains?|hiking|hike|trekking|landscapes?|scenery|karst|nature)\b|名山|爬山|徒步|山水|风景|自然风光/iu,title:['Mountains and scenery','山水风光'],picks:[
    {city:'zhangjiajie',why:['Sandstone pillars and glass walkways above the forest.','森林中的石柱群和高空玻璃栈道。']},
    {city:'guilin',why:['Karst peaks along the Li River and easy cycling in Yangshuo.','漓江喀斯特山水和阳朔骑行。']},
    {city:'huangshan',why:['Granite peaks above the clouds and white-walled villages.','云海中的奇峰和白墙古村。']},
    {city:'lijiang',why:['A snow mountain and an old town in one trip.','雪山和古城一次看完。']}]},
  {id:'villages',match:/\b(?:ethnic|minorit(?:y|ies)|villages?|rural|countryside|off the beaten (?:path|track)|less touristy|hidden gems?|authentic)\b|少数民族|古村|村寨|乡村|小众|人少的地方/iu,title:['Villages and quieter places','村寨与小众目的地'],picks:[
    {city:'guiyang',why:['Miao villages, waterfalls and sour soup.','苗寨、瀑布和酸汤。']},
    {city:'huangshan',why:['Hongcun and Xidi, two living Huizhou villages.','宏村和西递两座徽州古村。']},
    {city:'pingyao',why:['A complete walled town where you can sleep in a courtyard.','完整的古城，可以住进老院子。']},
    {city:'jingdezhen',why:['Porcelain workshops you can join for a day.','可以亲手做瓷的千年瓷都。']}]},
  {id:'history',match:/\b(?:ancient|history|historic(?:al)?|imperial|dynast(?:y|ies)|temples?|buddhis[tm]|grottoes|culture)\b|历史|古迹|古都|寺庙|石窟|佛教|文化/iu,title:['History and ancient China','历史与古迹'],picks:[
    {city:'beijing',why:['The Forbidden City and the Great Wall.','故宫和长城。']},
    {city:'xian',why:['The Terracotta Army and a complete city wall.','兵马俑和完整的古城墙。']},
    {city:'luoyang',why:['Longmen Grottoes, with Shaolin Temple a day trip away.','龙门石窟，还可去少林寺一日游。']},
    {city:'datong',why:['Yungang caves and a temple hanging on a cliff.','云冈石窟和悬空寺。']}]},
  {id:'food',match:/\b(?:foodie|food|street food|cuisine|eat(?:ing)?|noodles|dim sum|spicy)\b|美食|好吃的|小吃|吃货|夜市/iu,title:['Food','美食'],picks:[
    {city:'chengdu',why:['Sichuan cooking, teahouses and pandas.','川菜、茶馆和熊猫。']},
    {city:'guangzhou',why:['Dim sum mornings and Cantonese roast meats.','早茶和粤式烧味。']},
    {city:'xian',why:['Hand-pulled noodles and lamb in the Muslim Quarter.','回民街的面食和羊肉。']},
    {city:'changsha',why:['Late-night stalls and fiery Hunan dishes.','深夜小吃和火辣湘菜。']}]},
  {id:'modern',match:/\b(?:modern|skyline|skyscrapers?|futuristic|cyberpunk|shopping|nightlife|big cit(?:y|ies))\b|现代|摩天|夜景|购物|赛博朋克|夜生活|大城市/iu,title:['Skylines and city life','都市与夜景'],picks:[
    {city:'shanghai',why:['The Bund, art districts and the easiest city for first-timers.','外滩、艺术区，第一次来最容易适应。']},
    {city:'chongqing',why:['Trains through buildings and a layered night skyline.','穿楼轻轨和层层叠叠的夜景。']},
    {city:'shenzhen',why:['New towers, design districts and the sea.','新城、设计园区和海湾。']},
    {city:'hongkong',why:['Harbour views, hikes and markets. It has its own entry rules.','维港、山径和街市，入境规定独立。']}]},
  {id:'gardens',match:/\b(?:gardens?|canals?|water towns?|tea(?: (?:culture|fields?|plantations?))?|lakes?)\b|园林|水乡|茶园|湖/iu,title:['Gardens, canals and tea','园林、水乡与茶'],picks:[
    {city:'suzhou',why:['Classical gardens and canal streets.','古典园林和水巷。']},
    {city:'hangzhou',why:['West Lake and the Longjing tea hills.','西湖和龙井茶山。']},
    {city:'dali',why:['Cycling beside Erhai Lake.','洱海边骑行。']}]},
  {id:'easy',match:/\b(?:parents|elderly|grandparents|seniors|relax(?:ed|ing)?|slow|easy|quiet|gentle)\b|父母|爸妈|老人|长辈|轻松|悠闲|不(?:要)?太累|安静/iu,title:['Easy, unhurried trips','轻松不赶路'],picks:[
    {city:'hangzhou',why:['Flat lakeside walks, boats and tea gardens.','湖边平路、游船和茶园。']},
    {city:'suzhou',why:['Small gardens and canals, all close together.','园林和水巷都不远。']},
    {city:'guilin',why:['See the scenery from a boat, with little walking.','坐船就能看山水，走路少。']},
    {city:'chengdu',why:['Teahouses, parks and pandas at a slow pace.','茶馆、公园和熊猫，节奏慢。']}]},
  {id:'family',match:/\b(?:famil(?:y|ies)|kids?|children|toddlers?)\b|亲子|带孩子|带娃|小孩/iu,title:['With children','亲子出行'],picks:[
    {city:'chengdu',why:['Pandas in the morning, parks in the afternoon.','上午看熊猫，下午逛公园。']},
    {city:'shanghai',why:['Easy metro, short distances and indoor choices.','地铁方便，室内选择多。']},
    {city:'guilin',why:['Bamboo rafts and flat cycling in Yangshuo.','阳朔竹筏和平路骑行。']}]},
];
// For “where should I go?” with nothing else to work from.
export const firstTrip:Theme={id:'first',match:/$^/u,title:['Good first stops in China','第一次来中国可以这样选'],picks:[
  {city:'beijing',why:['The Forbidden City and the Great Wall.','故宫和长城。']},
  {city:'xian',why:['The Terracotta Army and old city food.','兵马俑和古城小吃。']},
  {city:'shanghai',why:['Skyline, cafés and an easy metro.','天际线、咖啡馆和方便的地铁。']},
  {city:'chengdu',why:['Pandas, teahouses and Sichuan food.','熊猫、茶馆和川菜。']},
  {city:'guilin',why:['River scenery and quiet countryside.','漓江山水和安静的乡村。']}]};
export const findTheme=(query:string)=>themes.find(theme=>theme.match.test(query));
export const asksWhere=(query:string)=>/\b(?:where (?:should|can|could|do|would|to|are|is) (?:the best|i|we|you|go|visit|travel|start|see|find)|which (?:city|cities|place|places|part|region)|what (?:city|cities|places)|recommend|suggest(?:ion)?s?|best (?:place|places|city|cities)|any ideas?|ideas for)\b|去哪|哪里(?:好|玩|适合|可以)|哪个城市|哪些(?:城市|地方)|推荐|建议去|适合去/iu.test(query);
export function themeReply(theme:Theme,zh:boolean){
  const pick=theme.picks[0]!,i=zh?1:0,label=(id:CityId)=>zh?cities[id].chinese:cities[id].name;
  return [theme.title[i],...theme.picks.map(item=>label(item.city)+' · '+item.why[i]),
    zh?'告诉我天数就能排行程，例如“'+label(pick.city)+' 5 天，轻松一点”。':'Tell me how long you have and I’ll plan it. For example, “5 relaxed days in '+label(pick.city)+'”.'].join('\n');
}
