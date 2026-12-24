import type {CityId,Dish} from './catalog';
import categories from './dayDishKinds.json';
import local from './localDishes.json';
import breakfasts from './localBreakfasts.json';
import type {FoodNeed} from './travelPreferences';
import type {DayModel,DaySource} from './dayModel';

export type DishKind='breakfast'|'light'|'main'|'snack'|'dessert';
export type Course='breakfast'|'lunch'|'dinner'|'break';
type Mark='pork'|'beef'|'seafood'|'peanuts'|'gluten'|'verySpicy';
export type Choice=Pick<Dish,'name'|'chinese'|'pinyin'>&{
  kind:DishKind;note?:string[];usual?:Mark[];vegetarian?:boolean;halalStyle?:boolean;
  onRequest?:boolean;chilli?:boolean;portable?:boolean;morning?:boolean;common?:boolean;
};
const dishes=local.dishes as Record<string,Choice>;
const menus=new Map<CityId,Choice[]>();
export function localMenu(city:CityId){
  const existing=menus.get(city);
  if(existing)return existing;
  const menu=local.menus[city].map(key=>{
    const dish=dishes[key]!;
    // The same recipe can be a side in another city's original menu.
    const kind=dishKinds[city][key];
    return kind&&kind!==dish.kind?{...dish,kind}:dish;
  });
  menus.set(city,menu);
  return menu;
}
export const dishKinds=categories as Record<CityId,Record<string,DishKind>>;
const dish=(name:string,chinese:string,pinyin:string,kind:DishKind='breakfast'):Choice=>({name,chinese,pinyin,kind});
// Packed lunches that supplement the city menu.
function staple(name:string,chinese:string,pinyin:string,usual:Mark[],en:string,zh:string,kind:DishKind='breakfast'):Choice{
  return {...dish(name,chinese,pinyin,kind),usual,note:[en,zh]};
}
const breakfastDishes=breakfasts.dishes as Record<string,Choice>;
export function breakfastMenu(city:CityId){
  const shared=localMenu(city).filter(d=>d.kind==='breakfast'||d.morning);
  return [...shared,...breakfasts.menus[city].map(k=>breakfastDishes[k]!)];
}
const morning=[
  dish('Soy milk','豆浆','dòujiāng'),dish('Steamed vegetable buns','菜包子','cài bāozi'),
  dish('Boiled eggs','白煮蛋','báizhǔ dàn'),dish('Rice congee','大米粥','dàmǐ zhōu'),
  dish('Fried dough sticks','油条','yóutiáo'),dish('Steamed bread','馒头','mántou'),
  dish('Twisted steamed bun','花卷','huājuǎn'),dish('Steamed yam','蒸山药','zhēng shānyao'),
].map(d=>({...d,portable:!['豆浆','大米粥'].includes(d.chinese)}));
const packedFoods:Partial<Record<CityId,Choice[]>>={
  beijing:[staple('Beef in a sesame bun','烧饼夹牛肉','shāobǐng jiā niúròu',['beef','gluten'],'Sliced cooked beef in a sesame bun, ask for it wrapped to go','烧饼夹熟牛肉片，请店家单独包好','main')],
  xian:[staple('Baked flatbread','锅盔','guōkuī',['gluten'],'A thick baked wheat bread, ask for a wedge to take away','厚实的烙饼，切一角带走','light')],
  shanghai:[staple('Scallion flatbread','葱油饼','cōngyóubǐng',['gluten'],'Layered bread fried with scallions, ask for one cut in half','葱油饼煎得层层酥脆，要一个对半切开','light')],
};

// Dry cooked dishes can go in a rice box. Keep the original menu entry
// (and its ingredients) rather than treating the rice box as another dish.
const riceBox=new Set(['土家腊肉','小炒黄牛肉','辣椒炒肉','回锅肉','宫保鸡丁','鱼香肉丝','东坡肉','龙井虾仁',
  '过油肉','卤肉饭','本帮红烧肉','白斩鸡','孜然牛肉','手抓羊肉','葫芦鸡','孜然炒肉夹馍']);
const sides=[
  dish('Stir-fried greens','清炒时蔬','qīngchǎo shíshū','light'),dish('Steamed egg','蒸蛋','zhēng dàn','light'),
  dish('Shredded potatoes','炒土豆丝','chǎo tǔdòusī','light'),dish('Tofu with vegetables','素烧豆腐','sùshāo dòufu','light'),
  dish('Steamed pumpkin','蒸南瓜','zhēng nánguā','light'),dish('Stir-fried mushrooms','清炒蘑菇','qīngchǎo mógu','light'),
  dish('Garlic aubergine','蒜蓉茄子','suànróng qiézi','light'),dish('Stir-fried cauliflower','清炒菜花','qīngchǎo càihuā','light'),
  dish('Corn on the cob','煮玉米','zhǔ yùmǐ','light'),dish('Steamed sweet potato','蒸红薯','zhēng hóngshǔ','light'),
];
const everyday=[
  dish('Vegetable fried rice','蔬菜炒饭','shūcài chǎofàn','main'),dish('Tomato and egg','番茄炒蛋','fānqié chǎo dàn','main'),
  dish('Vegetable noodle soup','素汤面','sù tāngmiàn','main'),dish('Vegetable dumplings','素馅水饺','sùxiàn shuǐjiǎo','main'),
  dish('Mushroom rice','香菇饭','xiānggū fàn','main'),dish('Tofu with rice','豆腐盖饭','dòufu gàifàn','main'),
  dish('Stir-fried vegetable noodles','素炒面','sù chǎomiàn','main'),dish('Rice with potatoes','土豆焖饭','tǔdòu mènfàn','main'),
];

type Ledger={today:Set<string>;yesterday:Set<string>;recent:Map<string,number>};
export type MealLog=Ledger&{
  index:number;signatureDay:number;end:number;counts:Map<string,number>;city?:CityId;
  transfer?:boolean;quarter?:boolean;packNext?:boolean;
};
export const mealLog=():MealLog=>({today:new Set(),yesterday:new Set(),counts:new Map(),recent:new Map(),index:0,signatureDay:0,end:0});

// Travel breakfast and a packed lunch belong to the previous city. Share
// the daily and rolling history, but count each stay's menu separately.
export function beginMeals(log:MealLog,source:DaySource,day:DayModel){
  const {city,index}=day;
  log.index=index;
  log.yesterday=log.today;
  log.today=new Set();
  log.transfer=!!day.leg;
  if(log.city===city&&index>0)return log;
  let end=index,signatureDay=index;
  if('trip' in source){
    const days=source.trip.days;
    while(end+1<days.length&&days[end+1]!.city===city)end++;
    const full=days.findIndex((d,i)=>i>=index&&i<=end&&d.kind==='explore'&&!d.rail);
    if(full>=0)signatureDay=full;
  }else if(day.kind==='arrival'||day.kind==='travel'){
    signatureDay=index+1;
    end=day.count-1;
  }
  const packNext='trip' in source&&!!source.trip.days[end+1]?.rail;
  return {...log,city,signatureDay,end,packNext,counts:new Map<string,number>(),transfer:false,quarter:false};
}

function suitable(d:Choice,needs:FoodNeed[]){
  return !d.onRequest&&needs.every(n=>{
    if(n==='noSpice')return !d.chilli&&!d.usual?.includes('verySpicy');
    if(n==='vegetarian')return d.vegetarian&&!d.usual?.some(m=>m==='pork'||m==='beef'||m==='seafood');
    if(n==='halal')return d.halalStyle&&!d.usual?.includes('pork');
    return false;
  });
}
export function choices(city:CityId|undefined,course:Course,needs:FoodNeed[],log:MealLog,packed=false){
  if(needs.includes('allergies'))return [];
  const breakfast=course==='breakfast',snack=course==='break',dinner=course==='dinner';
  const menu=city?localMenu(city):[];
  const key=(d:Choice)=>city+'/'+d.chinese;
  const available=(d:Choice)=>!log.today.has(d.chinese)&&!log.yesterday.has(d.chinese)&&
    (log.recent.get(key(d))??-4)<=log.index-4;
  const count=(d:Choice)=>log.counts.get(d.chinese)??0;
  const take=(d:Choice)=>{
    log.today.add(d.chinese);log.recent.set(key(d),log.index);log.counts.set(d.chinese,count(d)+1);
    return d;
  };
  const local=menu.filter(d=>available(d)&&suitable(d,needs));
  const signature=dinner&&log.index===log.signatureDay?menu[0]:undefined;
  const here=local.filter(d=>(d!==menu[0]||d===signature||log.index>log.signatureDay)&&
    (!dinner||!log.quarter||d.halalStyle));
  if(snack){
    const choice=here.find(d=>d.kind==='snack'||d.kind==='dessert');
    return choice?[take(choice)]:[];
  }
  const packedLunch=packed&&!breakfast;
  const canPack=(d:Choice)=>d.portable||riceBox.has(d.chinese);
  const suitableMains=here.filter(d=>d.kind==='main'&&(!packedLunch||canPack(d)));
  // Keep one cooked, packable main for the journey out. Do not spend
  // the only remaining main or the first full evening's signature on it.
  const saved=!packedLunch&&log.packNext&&log.end-log.index<3&&suitableMains.length>1?
    suitableMains.slice().reverse().find(d=>canPack(d)&&d!==signature):undefined;
  const mains=suitableMains.filter(d=>d!==saved);
  const byUse=(a:Choice,b:Choice)=>count(a)-count(b);
  const remaining=Math.min(3,Math.max(0,log.end-log.index));
  const reserve=remaining*2+(dinner?0:1);
  const common=(options:Choice[])=>options.filter(available).sort(byUse).map(d=>({...d,common:true}));
  if(breakfast){
    const menuForMorning=city?breakfastMenu(city):[];
    const options=menuForMorning.filter(d=>suitable(d,needs)&&available(d)&&(!packed||d.portable));
    // Leave the signature and any mains needed for lunches, dinners and the train untouched.
    const shared=options.find(d=>here.includes(d)&&(d.kind==='light'||mains.includes(d)&&mains.length>reserve+1));
    const dedicated=options.filter(d=>d.kind==='breakfast').sort(byUse);
    const travel=log.packNext&&!log.transfer&&remaining<3?dedicated.find(d=>d.portable):undefined;
    const localChoices=dedicated.filter(d=>d!==travel);
    const extras=needs.includes('halal')?[]:common(morning.filter(d=>!packed||d.portable));
    const first=shared??localChoices[0]??travel??options.find(d=>here.includes(d)&&d!==saved)??extras[0];
    if(!first)return [];
    const result=[take({...first,kind:'breakfast' as const})];
    // Save one local breakfast per remaining morning before offering two today.
    const spare=localChoices.filter(available);
    // Prefer a different style of breakfast over two buns or two porridges.
    const similar=[/包子?$/, /粥$|面茶|油茶|稀饭|豆浆|豆腐脑/].find(pattern=>pattern.test(first.chinese));
    const different=(d:Choice)=>available(d)&&!similar?.test(d.chinese)&&
      !(d.chinese==='豆浆'&&menuForMorning.some(o=>o.chinese.endsWith('豆浆')));
    const other=(spare.length>remaining?spare.find(different):undefined)??extras.find(different)??extras.find(available);
    if(other)result.push(take(other));
    return result;
  }
  const portable=city&&!needs.length&&packedLunch?packedFoods[city]??[]:[];
  const light=here.filter(d=>d.kind==='light'&&(!packedLunch||canPack(d)));
  const candidates=[...portable.filter(d=>d.kind==='main'),...mains.sort(byUse)];
  const localFirst=candidates.find(available);
  // No dietary certification is inferred from a dish name. A halal request
  // without a local candidate goes directly to the waiter card.
  const fallback=needs.includes('halal')?[]:common(everyday);
  const primary=localFirst??fallback[0];
  if(!primary)return [];
  const result=[take(primary)];
  // Reserve a local main for every remaining meal inside the rolling
  // window before using another as an alternative today.
  const spare=mains.filter(available);
  const secondaries=[...portable,...light,...(spare.length>reserve?spare:[])];
  // Offer something different alongside a seafood dish when possible.
  if(primary.usual?.includes('seafood'))secondaries.sort((a,b)=>
    Number(!!a.usual?.includes('seafood'))-Number(!!b.usual?.includes('seafood')));
  const side=secondaries.find(available)??(needs.includes('halal')?undefined:
    common(packed?sides.slice(-2):sides)[0]??fallback.find(available));
  if(side)result.push(take(side));
  return result;
}
