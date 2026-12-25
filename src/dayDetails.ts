import {durationText} from './durationText';
import {admissionText} from './notices';
import {choices,mealLog,type Choice,type MealLog} from './dayMeals';
import {type DayModel,type Mode,type Stop,scale} from './dayModel';
import {type Language,toChinese} from './language';
import type {Band} from './estimate';
import {money} from './regionBudget';
import type {FoodNeed} from './travelPreferences';
import {gateOptions} from './wayfinding';
import type {Pair} from './sightGuides';

export type Info={label:string;value:string;personal?:boolean};
export const line=(label:string,value?:string):Info[]=>value?[{label,value}]:[];
export const clock=(m:number)=>{
  const local=(m%1440+1440)%1440;
  return String(Math.floor(local/60)).padStart(2,'0')+':'+String(local%60).padStart(2,'0')+(m<0?' (−1)':m>=1440?' (+1)':'');
};
export const minute=(v:string)=>Number(v.slice(0,2))*60+Number(v.slice(3));
export {durationText as min} from './durationText';
export const modes:Record<Mode,Pair>={
  check:['Check the route in your map app','请在地图应用中确认路线'],walk:['Walk','步行'],metro:['Metro','地铁'],taxi:['Taxi','出租车'],bus:['Bus','巴士'],
  train:['Train','火车'],flight:['Flight','航班'],ferry:['Ferry','渡船'],
};
const requests:Record<FoodNeed,Pair>={
  vegetarian:['Vegetarian · check stock and cooking oil','我吃素，请确认不用肉类、鱼虾、荤油或肉汤。'],
  halal:['Halal · check certification and preparation','我需要清真餐，请确认清真资质、食材和做法。'],
  allergies:['Allergy · check ingredients and cross-contact','我有食物过敏，请帮我确认食材和交叉接触风险。'],
  noSpice:['No chilli','请不要放辣椒。'],
};
export type Meal='breakfast'|'lunch'|'dinner';
const marks={
  pork:['pork','猪肉'],beef:['beef','牛肉'],seafood:['fish or shellfish','鱼或其他水产'],
  peanuts:['peanuts','花生'],gluten:['gluten','麸质'],verySpicy:['very spicy','很辣'],
};
export function dishInfo(d:Choice,z:boolean){
  const tags=d.usual?.filter(m=>m!=='verySpicy').map(m=>marks[m][+z]).join(z?'、':', ');
  return line(z?d.chinese:d.name+' · '+d.chinese,[
    d.pinyin,d.common?(z?'各地常见':'Common everywhere'):undefined,d.note?.[+z],
    tags?(z?'通常含'+tags:'Usually contains '+tags):undefined,
    d.usual?.includes('verySpicy')?(z?'通常很辣':'Usually very spicy'):undefined,
  ].filter(Boolean).join(' · '));
}
export function mealDetails(day:DayModel,kind:Meal,area:string,lang:Language,packed=false,log:MealLog=mealLog()){
  const z=lang==='zh',needs=day.answers.foodNeeds??[];
  const dishes=choices(day.city,kind,needs,log,packed);
  const preferences:Record<FoodNeed,string>={
    vegetarian:'素食 · 确认汤底和配料',halal:'清真 · 确认食材和做法',
    allergies:'食物过敏 · 确认食材和交叉接触风险',noSpice:'不放辣椒',
  };
  const note=needs.map(n=>z?preferences[n]:requests[n][0]).join(' · ');
  const order=dishes.length?'请问有'+dishes.map(d=>d.chinese).join('或')+'吗？'+(packed?'请帮我打包。':''):'请帮我看看菜单。';
  const waiter=[...needs.map(n=>requests[n][1]),order].join('\n');
  const cost=day.costs?scale(day.costs.meals,kind==='breakfast'?.2:.4):undefined;
  return {cost,waiter,order,dishes,packed,details:[
    ...line(z?'用餐区域':'Area',area),
    ...dishes.flatMap(d=>dishInfo(d,z)),
    ...line(z?'每人餐费预算':'Meal budget per person',cost&&money(day.currency,cost,z,day.printing)),
    {label:z?'饮食需求':'Food needs',value:note||(z?'做法各异，点餐前请确认配料与辣度':'Recipes vary · check ingredients and heat before ordering'),personal:!!needs.length},
  ]};
}
export function visitDetails(stop:Stop,lang:Language,duration:number,date?:string,printing=false){
  const z=lang==='zh',g=stop.guide,p=stop.place;
  const tr=(s?:string)=>s&&z?toChinese(s):s;
  const label=(v:Pair)=>v[z?1:0];
  const lines:Info[]=[...line(stop.en,stop.zh)];
  if(stop.id==='gy-jiaxiu'&&stop.night)return lines.concat(
    line(z?'看点':'Visit',stop.night),line(z?'地址':'Address',stop.pin));
  if(g){
    lines.push(...line(z?'看点':'Why stop here',label(g.why)),...line(z?'入口':'Start at',label(g.entry)));
    // Keep the guide's ID check intact when scaling the walk between pits.
    const entrance=g.steps[0]!;
    const gate=p?.id==='army'&&/ID check|north entrance/i.test(entrance.name[0])&&duration>=2*entrance.minutes?entrance.minutes:0;
    const total=g.steps.slice(gate?1:0).reduce((n,s)=>n+s.minutes,0);
    // Round cumulative times so five-minute stops still add up exactly.
    const unit=gate&&duration%5===0?5:1;
    const elapsed=(minutes:number)=>unit*Math.round(minutes*(duration-gate)/(total*unit));
    let done=0;
    const walk=g.steps.map((step,i)=>{
      if(gate&&i===0)return '1 · '+label(step.name)+' · '+durationText(gate,z,printing);
      const start=elapsed(done);
      done+=step.minutes;
      return (i+1)+' · '+label(step.name)+' · '+durationText(elapsed(done)-start,z,printing);
    });
    lines.push(...line(z?'游览顺序':'Walking order',walk.join('\n')));
  }else{
    const note=stop.id==='gy-jiaxiu'&&stop.night?stop.night:p?.id==='west-street'?label(['Walk to the river end first, then explore the side lanes.','先走到江边，再拐进小巷逛逛。']):
      p?.id==='jinli'?label(['Try a snack on the main street, then explore the side streets.','在主街尝样小吃，再走进旁边的小巷。']):stop.note;
    const tip=tr(p?.insiderTip);
    lines.push(...line(z?'看点':'Visit',note),...line(z?'路线':'Route',tip===stop.note||tip===note?undefined:tip));
  }
  const rule=p?.reservation??p?.bookingTip;
  // Keep common entry requirements as short facts. Venue-specific
  // exceptions and instructions remain in the catalog's own translation.
  const facts:Record<string,Pair>={
    'The main museum and Qin-Han branch have different locations. International visitors can follow the main museum’s Trip.com link below. Check up to five days ahead.':
      ['Check Trip.com up to five days ahead for the main museum. The Qin-Han branch is at a different address.','主馆可提前最多五天在携程国际版查票。秦汉馆在别处，订票时请核对馆址。'],
    'Reserve a free or timed slot on the museum’s official channel. Bring your passport.':
      ['Official museum booking · free or timed slot · bring passport','博物馆官方渠道预约 · 免费或分时段名额 · 携带护照'],
    'No ticket needed for the public route.':['Public walk · no ticket','公共路线免票'],
    'Walk in. Book a performance only if you want seats.':['Walk-in · reserve seats for a performance','自由进入 · 看演出可订座'],
    'Walk in. Check menus and confirm fish prices by weight before ordering.':['Walk-in · confirm the price by weight before ordering fish','自由进入 · 点鱼前确认计价单位和单价'],
    'Walk in. No ticket is needed.':['Walk-in · no ticket','直接进入 · 免票'],
    'Usually sold at the entrance. Bring your passport.':['Usually at the entrance · bring passport','通常入口购票 · 携带护照'],
    'Book with your passport on the official channel or Trip.com, and bring the original.':
      ['Official channel or Trip.com · book with passport · bring original','官方渠道或携程国际版 · 护照预约 · 携带原件'],
    'Check individual exhibition tickets, not a district admission ticket.':
      ['Free district access · check tickets for each exhibition','园区免票 · 各展览单独核票'],
    'Check official performance times; they change with weather.':
      ['Official performance times · subject to weather','演出时间以官方为准 · 可能因天气调整'],
  };
  const booking=rule&&Object.hasOwn(facts,rule)?label(facts[rule]!):tr(rule)?.replace('. Bring your passport.',' · Bring your passport');
  const outdoor=p?.hours==='Public outdoor route; shops and venues keep their own hours.';
  const seasonal=(p?.id==='jingshan'||p?.id==='beihai')&&stop.open!==undefined&&stop.close!==undefined;
  const rawHours=outdoor?(z?'户外路线 · 商铺和场馆另有开放时间':'Outdoors · separate shop and venue hours'):tr(p?.hours);
  // The closed weekday already has its own row below.
  const hours=p?.closure===1?rawHours?.replace(/\s*(?:Usually closed Mondays\.|通常周一闭馆。|周一通常闭馆。|; usually closed Mon|，一般周一闭馆)$/, ''):rawHours;
  const exceptions=seasonal?hours?.match(/[^.。]+[.。]?/g)?.filter(s=>!s.includes(':')).join(' ').trim():undefined;
  const admission=p&&tr(admissionText(p,date,z));
  // The bare English tower names otherwise pick up Xi’an’s city prefix.
  lines.push(...line(z?'门票':'Admission',z&&p?.id==='drum-tower'?admission?.replaceAll('西安',''):admission),
    ...line(z?'预约':'Booking',booking),...line(z?'入场':'Access',stop.access),
    ...line(z?'开放时间':'Hours',seasonal?clock(stop.open!)+'–'+clock(stop.close!):hours),
    ...line(z?'停止入园':'Last entry',seasonal&&stop.entry!==undefined?clock(stop.entry):undefined),
    ...line(z?'园内景点':'Inside the park',exceptions));
  if(p?.closure!==undefined)lines.push(...line(z?'通常闭馆':'Usually closed',z?'周'+'日一二三四五六'[p.closure]:
    ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][p.closure]));
  if(g?.passport!==undefined)lines.push(...line(z?'护照':'Passport',g.passport?(z?'带护照原件':'Bring the original'):(z?'公共步行路线无需出示':'Not needed for the public walk')));
  if(g)lines.push(...line(z?'拍照位置':'Photo spot',label(g.photo)),...line(z?'容易出错的地方':'Common mistake',label(g.avoid)));
  return lines.concat(line(z?'核对入口':'Match your ticket',gateOptions(stop.id,z)),line(z?'地址':'Address',p?.id==='yulong-river'?stop.pin:p?.address??stop.pin));
}

export function shortRideNote(reason:'mobility'|'toddler'|undefined,z:boolean){
  return line(z?'短途用车':'Short taxi ride',reason==='mobility'?(z?'减少步行距离':'Less walking for limited mobility'):
    reason==='toddler'?(z?'有不满三岁的幼儿同行':'Travelling with a child under three'):undefined).map(l=>({...l,personal:true}));
}

export function estimateText(minutes:number,band:Band|undefined,currency:string,z:boolean,printing=false){
  return [z?'估算':'Estimate',durationText(minutes,z,printing),band&&money(currency,band,z,printing)].filter(Boolean).join(' · ');
}
