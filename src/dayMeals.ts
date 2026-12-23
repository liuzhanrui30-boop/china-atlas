import {cities,cityIds,type CityId,type Dish} from './catalog';
import categories from './dayDishKinds.json';
import {suitableDishes,type FoodNeed} from './travelPreferences';

export type DishKind='breakfast'|'light'|'main'|'snack'|'dessert';
export type Course='breakfast'|'lunch'|'dinner'|'break';
export type Choice=Pick<Dish,'name'|'chinese'|'pinyin'>&{kind:DishKind};
export const dishKinds=categories as Record<CityId,Record<string,DishKind>>;
const dish=(name:string,chinese:string,pinyin:string,kind:DishKind='breakfast'):Choice=>({name,chinese,pinyin,kind});
const specials:Partial<Record<CityId,Choice[]>>={
  beijing:[dish('Sesame flatbread','芝麻烧饼','zhīma shāobǐng'),dish('Soft tofu with gravy','豆腐脑','dòufunǎo')],
  xian:[dish('Sticky rice and date cake','甑糕','zènggāo'),dish('Millet porridge','小米粥','xiǎomǐ zhōu')],
  shanghai:[dish('Sticky rice roll','粢饭团','cífàntuán'),dish('Salty soy milk','咸豆浆','xián dòujiāng')],
  chengdu:[dish('Steamed buns with pickles','芽菜包','yácài bāo'),dish('Rice porridge','白粥','báizhōu')],
  chongqing:[dish('Plain noodle soup','清汤面','qīngtāng miàn')],
  guilin:[dish('Rice noodles in broth','汤米粉','tāng mǐfěn')],
  lhasa:[dish('Tsampa','糌粑','zānbā'),dish('Butter tea','酥油茶','sūyóuchá')],
};
const morning=[
  dish('Steamed vegetable buns','菜包子','cài bāozi'),dish('Soy milk','豆浆','dòujiāng'),
  dish('Rice congee','大米粥','dàmǐ zhōu'),dish('Steamed bread','馒头','mántou'),
  dish('Fried dough sticks','油条','yóutiáo'),dish('Boiled eggs','白煮蛋','báizhǔ dàn'),
  dish('Noodles in broth','汤面','tāngmiàn'),dish('Steamed corn','蒸玉米','zhēng yùmǐ'),
];
const packedFoods:Partial<Record<CityId,Choice[]>>={
  beijing:[dish('Beef in a sesame bun','烧饼夹牛肉','shāobǐng jiā niúròu','main')],
  xian:[dish('Baked flatbread','锅盔','guōkuī','light')],
  shanghai:[dish('Scallion flatbread','葱油饼','cōngyóubǐng','light')],
};
// Additional things to ask for, drawn from the existing menus. Never
// advertise a restaurant or imply these are local specialities.
const menus=cityIds.flatMap(c=>cities[c].dishes??[]);
const staples=['牛肉面','小笼包','葱油拌面','刀削面','卤肉饭','炸酱面','羊肉面片','牛肉汤','担担面','麻婆豆腐','肠粉','叉烧','莲藕排骨汤','锅包肉']
  .map(name=>menus.find(d=>d.chinese===name)!);
export type MealLog={today:Set<string>;counts:Map<string,number>};
export const mealLog=():MealLog=>({today:new Set(),counts:new Map()});
export function choices(city:CityId|undefined,course:Course,needs:FoodNeed[],log:MealLog,packed=false){
  const breakfast=course==='breakfast',snack=course==='break';
  const local=city?suitableDishes(cities[city].dishes??[],needs).map(d=>({...d,kind:dishKinds[city][d.chinese]!})):[];
  const additional:Choice[]=suitableDishes(staples,needs).map(d=>({...d,kind:'main'}));
  const portable=packed&&city&&!needs.length?packedFoods[city]??[]:[];
  const regional=city?specials[city]??[]:[];
  const alternate=!log.counts.has('菜包子')&&regional.some(d=>log.counts.get(d.chinese)===1);
  const foods=breakfast?[...local.filter(d=>d.kind==='breakfast'),...needs.length?[]:alternate?[...morning.filter(d=>!log.counts.has(d.chinese)),...regional,...morning]:[...regional,...morning]]:
    snack?local.filter(d=>d.kind==='snack'||d.kind==='dessert'):
    [...portable,...local.filter(d=>d.kind==='main'||d.kind==='light'),...additional];
  const result:Choice[]=[];
  const count=(d:Choice)=>log.counts.get(d.chinese)??0;
  function take(main:boolean){
    const candidates=foods.filter(d=>(!main||d.kind==='main')&&!log.today.has(d.chinese));
    const priority=(d:Choice)=>{
      if(breakfast||snack)return 0;
      if(portable.includes(d))return -1;
      // Keep a local main for the next meal when the city's menu is short.
      // The first meal still introduces two local dishes where possible.
      const regionalDish=local.some(v=>v.chinese===d.chinese);
      const saveMain=!main&&regionalDish&&d.kind==='main'&&local.some(v=>count(v)>0&&!log.today.has(v.chinese));
      return (saveMain?4:regionalDish?0:2)+count(d);
    };
    candidates.sort((a,b)=>priority(a)-priority(b));
    const next=candidates.find(d=>count(d)<2)??(!snack&&candidates.sort((a,b)=>count(a)-count(b))[0]);
    if(!next)return;
    log.today.add(next.chinese);log.counts.set(next.chinese,count(next)+1);result.push(next);
  }
  take(!breakfast&&!snack);
  if(!snack)take(false);
  return result;
}
