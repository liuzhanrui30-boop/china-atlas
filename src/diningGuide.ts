import type {AddedCityId,CityId} from './catalogTypes';
import {cities} from './catalog';
import {addedDining} from './moreCityGuides';
import {amap} from './visit';

// Street-level meeting points, not claims about a particular vendor or live proximity.
// Allowances are per diner for a meal in the area, not the price of a single dish.
function stop(id:number|null,name:string,zh:string,area:string,district:string,address:string,
              dish:string,chinese:string,low:number,high:number){
 return {id,name,zh,area,district,address,dish,chinese,low,high,currency:'CNY'};
}
const local:Partial<Record<CityId,string>>={hongkong:'HKD',macao:'MOP',taipei:'TWD'};
// Prices and review sites differ outside the mainland.
export const abroadMaps=(city:CityId)=>!!local[city];
const added=Object.fromEntries(Object.entries(addedDining).map(([city,row])=>
 [city,{...stop(null,...row),currency:local[city as CityId]??'CNY'}])) as Record<AddedCityId,ReturnType<typeof stop>>;
export const diningGuide:Record<CityId,ReturnType<typeof stop>>={
 ...added,
 beijing:stop(2,'Qianmen Street','前门大街','Dongcheng','东城区','北京市东城区前门大街','Peking duck','北京烤鸭',100,220),
 xian:stop(17,'Beiyuanmen','北院门','Lianhu','莲湖区','西安市莲湖区北院门回民街','Lamb soup with flatbread','羊肉泡馍',30,65),
 shanghai:stop(1,'Yuyuan Bazaar','豫园商城','Huangpu','黄浦区','上海市黄浦区豫园商城','Soup dumplings','小笼包',35,90),
 suzhou:stop(6,'Guanqian Street','观前街','Gusu','姑苏区','苏州市姑苏区观前街','Sweet and sour mandarin fish','松鼠桂鱼',90,180),
 hangzhou:stop(3,'Hefang Street','河坊街','Shangcheng','上城区','杭州市上城区河坊街','Dongpo pork','东坡肉',50,110),
 chengdu:stop(8,'Kuanzhai Alleys','宽窄巷子','Qingyang','青羊区','成都市青羊区宽窄巷子','Dan dan noodles','担担面',25,65),
 chongqing:stop(9,'Bayi Food Street','八一路好吃街','Yuzhong','渝中区','重庆市渝中区八一路好吃街','Chongqing noodles','重庆小面',20,50),
 guilin:stop(226,'East and West Alleys','东西巷','Xiufeng','秀峰区','桂林市秀峰区解放东路东西巷','Guilin rice noodles','桂林米粉',15,40),
 zhangjiajie:stop(198,'Xibu Street','溪布街','Wulingyuan','武陵源区','张家界市武陵源区溪布街','Tujia mixed hotpot','土家三下锅',50,100),
 lijiang:stop(279,'Sifang Square','四方街','Dayan Old Town','大研古城','丽江市古城区大研古城四方街','Chickpea jelly','鸡豆凉粉',25,60),
 guangzhou:stop(4,'Shangxiajiu Pedestrian Street','上下九步行街','Liwan','荔湾区','广州市荔湾区上下九步行街','Steamed rice rolls','肠粉',25,65),
 shenzhen:stop(7,'Dongmen Old Street','东门老街','Luohu','罗湖区','深圳市罗湖区东门老街','Steamed rice rolls','肠粉',25,65),
 hongkong:{...stop(null,'Yung Kee Restaurant','鏞記酒家','Central','中環','香港中環威靈頓街32–40號鏞記酒家','Roast goose','燒鵝',250,550),currency:'HKD'},
 nanjing:stop(5,'Gongyuan Street','贡院街','Confucius Temple','夫子庙','南京市秦淮区夫子庙贡院街','Duck blood and vermicelli soup','鸭血粉丝汤',25,60),
 xiamen:stop(15,'Zhongshan Road','中山路步行街','Siming','思明区','厦门市思明区中山路步行街','Shacha noodles','沙茶面',25,65),
 harbin:stop(79,'Central Street','中央大街','Daoli','道里区','哈尔滨市道里区中央大街','Harbin red sausage','哈尔滨红肠',40,90),
 dunhuang:stop(2103,'Shazhou Night Market','沙州夜市','Shazhou','沙州镇','敦煌市沙州镇沙州夜市','Yellow noodles with donkey meat','驴肉黄面',35,80),
 urumqi:stop(325,'Xinjiang International Grand Bazaar','新疆国际大巴扎','Tianshan','天山区','乌鲁木齐市天山区解放南路新疆国际大巴扎','Lamb skewers','烤羊肉串',35,85),
};
// Dianping addresses need its own city number. Without one, search a map for the dish instead.
export function diningSearch(city:CityId,dish=diningGuide[city].chinese){
 const word=dish.trim()||diningGuide[city].chinese,keyword=encodeURIComponent(word),{id}=diningGuide[city];
 if(city==='hongkong')return {label:'OpenRice',zh:'OpenRice',url:'https://www.openrice.com/en/hongkong/restaurants?what='+keyword};
 if(id!==null)return {label:'Dianping',zh:'大众点评',url:'https://www.dianping.com/search/keyword/'+id+'/0_'+keyword};
 return abroadMaps(city)?{label:'Google Maps',zh:'谷歌地图',url:nearbySearch(city,diningGuide[city].district+' '+word)}:
   {label:'Search Amap',zh:'高德搜索',url:nearbySearch(city,cities[city].chinese+' '+word)};
}
export function nearbySearch(city:CityId,word:string){
 return abroadMaps(city)?'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(word):amap(word);
}
