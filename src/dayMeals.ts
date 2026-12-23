import {cities,type CityId,type Dish} from './catalog';
import {diningGuide} from './diningGuide';
import categories from './dayDishKinds.json';
import {suitableDishes,type FoodNeed} from './travelPreferences';

export type DishKind='breakfast'|'light'|'main'|'snack'|'dessert';
export type Course='breakfast'|'lunch'|'dinner'|'break';
export type Choice=Pick<Dish,'name'|'chinese'|'pinyin'>&{kind:DishKind;common?:boolean};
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
// Keep regional choices tied to an actual local listing. Shenzhen's
// dining guide names the rice rolls also listed in nearby Guangzhou.
function regionalMenu(city:CityId,needs:FoodNeed[]):Choice[]{
  if(city!=='shenzhen')return [];
  const match=diningGuide[city].chinese;
  return suitableDishes(cities.guangzhou.dishes??[],needs).filter(d=>d.chinese===match)
    .map(d=>({...d,kind:dishKinds.guangzhou[d.chinese]!}));
}
const everyday=[
  dish('Fried rice','炒饭','chǎofàn','main'),dish('Stir-fried greens','清炒时蔬','qīngchǎo shíshū','light'),
  dish('Tomato and egg','番茄炒蛋','fānqié chǎo dàn','main'),dish('Noodle soup','汤面','tāngmiàn','main'),
  dish('Dumplings','水饺','shuǐjiǎo','main'),dish('Steamed egg','蒸蛋','zhēng dàn','light'),
  dish('Wonton soup','馄饨','húntun','main'),dish('Stir-fried shredded potatoes','炒土豆丝','chǎo tǔdòusī','light'),
];
export type MealLog={stayDays?:number;today:Set<string>;yesterday:Set<string>;counts:Map<string,number>};
export const mealLog=():MealLog=>({today:new Set(),yesterday:new Set(),counts:new Map()});
export function choices(city:CityId|undefined,course:Course,needs:FoodNeed[],log:MealLog,packed=false){
  const breakfast=course==='breakfast',snack=course==='break';
  const local=city?suitableDishes(cities[city].dishes??[],needs).map(d=>({...d,kind:dishKinds[city][d.chinese]!})):[];
  const portable=packed&&city&&!needs.length?packedFoods[city]??[]:[];
  const traditional=city&&!needs.length?specials[city]??[]:[];
  const localMenu:Choice[]=breakfast?[...local.filter(d=>d.kind==='breakfast'),...traditional]:
    snack?local.filter(d=>d.kind==='snack'||d.kind==='dessert'):local.filter(d=>d.kind==='main'||d.kind==='light');
  const regional=city&&!snack&&!breakfast?regionalMenu(city,needs):[];
  // Only catalogue entries carry dietary tags. Never infer them for a
  // common request, even when the dish sounds compatible.
  const common=needs.length||snack?[]:(breakfast?morning:everyday).map(d=>({...d,common:true}));
  const count=(d:Choice)=>log.counts.get(d.chinese)??0;
  const allowed=(d:Choice)=>!log.today.has(d.chinese)&&!log.yesterday.has(d.chinese);
  const result:Choice[]=[];
  function take(main:boolean){
    const eligible=(d:Choice)=>allowed(d)&&(!main||d.kind==='main');
    const byUse=(a:Choice,b:Choice)=>count(a)-count(b);
    const here=localMenu.filter(eligible).sort(byUse);
    // Spread scarce local mains over meals. In a city with just two
    // mains, using both today can leave no local option tomorrow.
    const mains=localMenu.filter(d=>d.kind==='main');
    const scarce=mains.length===2||(log.stayDays??0)>mains.length*2;
    const hold=course==='dinner'&&scarce&&!localMenu.some(d=>d.kind==='light')&&
      mains.some(d=>log.today.has(d.chinese));
    const save=hold||(!main&&(course==='lunch'||course==='dinner'&&mains.length>2)&&result.some(d=>localMenu.includes(d)));
    const first=save?here.filter(d=>d.kind==='light'):here;
    const options=[...portable.filter(eligible),...first,...regional.filter(eligible),
      ...common.filter(eligible).sort(byUse),...save?here.filter(d=>d.kind==='main'):[]];
    const next=options.find(d=>count(d)<2)??options[0];
    if(!next)return;
    log.today.add(next.chinese);log.counts.set(next.chinese,count(next)+1);result.push(next);
  }
  take(!breakfast&&!snack);
  if(!snack)take(false);
  return result;
}
