import type {CityId,Dish} from './catalog';
import categories from './dayDishKinds.json';
import local from './localDishes.json';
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
// Existing regional breakfasts and food to take on the train use the
// same descriptions and ingredient hints as the city menus.
function staple(name:string,chinese:string,pinyin:string,usual:Mark[],en:string,zh:string,kind:DishKind='breakfast'):Choice{
  return {...dish(name,chinese,pinyin,kind),usual,note:[en,zh]};
}
const specials:Partial<Record<CityId,Choice[]>>={
  beijing:[
    staple('Sesame flatbread','芝麻烧饼','zhīma shāobǐng',['gluten'],'Flaky flatbread with a sesame crust, ask for one fresh from the oven','烧饼外面裹满芝麻，挑个刚出炉的'),
    staple('Soft tofu with gravy','豆腐脑','dòufunǎo',['gluten'],'Silky tofu under a savoury gravy, ask what goes into the gravy','嫩豆腐浇咸卤，先问卤里放了什么'),
  ],
  xian:[
    staple('Sticky rice and date cake','甑糕','zènggāo',[],'Rice steamed with dates and beans, ask for a small scoop','糯米夹着红枣和豆子蒸，先要一小勺'),
    staple('Millet porridge','小米粥','xiǎomǐ zhōu',[],'Yellow millet cooked to a soft porridge, order a small bowl','小米熬成稠粥，要一小碗'),
  ],
  shanghai:[
    staple('Sticky rice roll','粢饭团','cífàntuán',['pork','gluten'],'Sticky rice around a fried dough stick, ask for the savoury filling with pork floss','糯米包着油条，咸口的可以加肉松'),
    staple('Salty soy milk','咸豆浆','xián dòujiāng',['seafood','gluten'],'Hot soy milk with savoury toppings, ask whether it comes with dried shrimp','热豆浆冲进咸料里，先问放不放虾皮'),
  ],
  chengdu:[staple('Steamed buns with pickles','芽菜包','yácài bāo',['pork','gluten'],'Steamed buns filled with preserved mustard greens, ask whether the filling includes pork','芽菜做馅的包子，先问有没有肉末')],
  chongqing:[staple('Plain noodle soup','清汤面','qīngtāng miàn',['gluten'],'Wheat noodles in clear broth, ask for greens and no chilli oil','清汤煮面，加点青菜，不放红油')],
  lhasa:[
    staple('Tsampa','糌粑','zānbā',['gluten'],'Roasted barley flour mixed with tea, ask for a small bowl','青稞炒熟磨成粉，加茶拌着吃，先要一小碗'),
    staple('Butter tea','酥油茶','sūyóuchá',[],'Tea churned with butter and salt, ask for a cup to try','茶汤加酥油和盐打匀，先要一杯尝尝'),
  ],
};
const morning=[
  dish('Steamed vegetable buns','菜包子','cài bāozi'),dish('Soy milk','豆浆','dòujiāng'),
  dish('Rice congee','大米粥','dàmǐ zhōu'),dish('Steamed bread','馒头','mántou'),
  dish('Fried dough sticks','油条','yóutiáo'),dish('Boiled eggs','白煮蛋','báizhǔ dàn'),
  dish('Twisted steamed bun','花卷','huājuǎn'),dish('Steamed yam','蒸山药','zhēng shānyao'),
];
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
  const unrestricted=city&&!needs.length;
  const traditional=unrestricted?specials[city]??[]:[];
  // Keep the portable breakfast at the origin for an early transfer.
  const morningMenu=traditional.filter(d=>!log.packNext||log.transfer||!['豆腐脑','粢饭团'].includes(d.chinese));
  const portable=unrestricted&&packed?packedFoods[city]??[]:[];
  const canPack=(d:Choice)=>d.portable||riceBox.has(d.chinese);
  const suitableMains=here.filter(d=>d.kind==='main'&&(!packed||canPack(d)));
  // Keep one cooked, packable main for the journey out. Do not spend
  // the only remaining main or the first full evening's signature on it.
  const saved=!packed&&log.packNext&&log.end-log.index<3&&suitableMains.length>1?
    suitableMains.slice().reverse().find(d=>canPack(d)&&d!==signature):undefined;
  const mains=suitableMains.filter(d=>d!==saved);
  const light=here.filter(d=>d.kind==='light'&&(!packed||d.portable||riceBox.has(d.chinese)));
  const byUse=(a:Choice,b:Choice)=>count(a)-count(b);
  const reserve=Math.min(3,Math.max(0,log.end-log.index))*2+(dinner?0:1);
  const early=here.find(d=>d.morning&&(d.kind==='light'||mains.includes(d)&&mains.length>reserve+1));
  const candidates=breakfast?[...here.filter(d=>d.kind==='breakfast'),...morningMenu,
    ...(early?[{...early,kind:'breakfast' as const}]:[])]:
    [...portable.filter(d=>d.kind==='main'),...mains.sort(byUse)];
  const localFirst=candidates.find(available);
  const common=(options:Choice[])=>options.filter(available).sort(byUse).map(d=>({...d,common:true}));
  // No dietary certification is inferred from a dish name. A halal request
  // without a local candidate goes directly to the waiter card.
  const fallback=needs.includes('halal')?[]:common(breakfast?morning:everyday);
  const primary=localFirst??fallback[0];
  if(!primary)return [];
  const result=[take(primary)];
  // Reserve a local main for every remaining meal inside the rolling
  // window before using another as an alternative today.
  const spare=mains.filter(available);
  const secondaries=breakfast?candidates:[...portable,...light,...(spare.length>reserve?spare:[])];
  // Offer something different alongside a seafood dish when possible.
  if(primary.usual?.includes('seafood'))secondaries.sort((a,b)=>
    Number(!!a.usual?.includes('seafood'))-Number(!!b.usual?.includes('seafood')));
  const side=secondaries.find(available)??(needs.includes('halal')?undefined:
    common(breakfast?morning:packed?sides.slice(-2):sides)[0]??fallback.find(available));
  if(side)result.push(take(side));
  return result;
}
