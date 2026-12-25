import {cities, type CityId, type Place} from './catalog';
import {estimateTrip} from './estimate';
import {staysFor} from './overnights';
import {buildTrip, templatePreferences, type RouteTemplate, type Trip, type Preferences} from './planner';
import type ids from './routeIds.json';
import {addedLocations} from './moreCityGuides';

type Cover=keyof typeof ids;
type Copy=readonly [audience:string,duration:string,pitfall:string];
type Localized<T>={en:T;zh:T};
const notes:Record<Cover,Localized<Copy>>={
  palace:{
    en:['For a first visit ending in Shanghai.',
      'Eight days gives you two full days in Beijing, one in Xi’an and one in Shanghai, with an evening on the Bund.',
      'Check the Palace Museum calendar first. Keep the Great Wall on a separate day and leave the long train days free.'],
    zh:['适合第一次来中国、从上海离开的游客。','8 天可在北京完整玩 2 天，西安和上海各玩 1 天，晚上还能逛外滩。','先查故宫开放日，长城另留一天。长途换城当天不要预订限时入场的景点。']
  },
  shantang:{
    en:['For short rail hops, canal walks and classical gardens.',
      'Six days works with a late return from Shanghai. Add the last night there if you fly out early.',
      'Suzhou and Suzhou North are different stations. Match the exact station on your ticket before calling a car.'],
    zh:['喜欢短途火车、运河漫步与古典园林。','6 天适合从上海较晚离境的游客。若搭早班机，建议提前一天回上海多住一晚。','苏州站与苏州北站不是同一站，叫车前要对照车票上的完整站名。']
  },
  'panda-base':{
    en:['For food lovers who want just one change of hotel.',
      'Six days leaves two full days in Chengdu. Give Chongqing another night if you want a slower river walk.',
      'In Chongqing a nearby pin can be several floors away. Ask the hotel for the street entrance and taxi drop-off point.'],
    zh:['主打美食，全程只需换一次酒店。','6 天能在成都玩足两天。想在重庆慢慢逛江边，可在当地加一晚。','重庆地图上的相邻两点可能相差好几层，先向酒店索要临街入口和打车下客点。']
  },
  wulingyuan:{
    en:['For hikers who can keep a day flexible for weather.',
      'Set aside a week. Keep one full day for each mountain area and treat the train to Guilin as a travel day.',
      'Wulingyuan and Tianmen Mountain have different entrances. Check the first gate and the last shuttle before choosing a hotel.'],
    zh:['愿意为天气留出弹性的徒步爱好者。','建议预留一周，两个山区各占完整一天，前往桂林当天专心赶路。','武陵源和天门山入口不同。订房前先确认首日进山口和末班接驳车。']
  },
  bell:{
    en:['For a short history trip with one long train ride.',
      'Six days leaves separate days for the Forbidden City and Great Wall, and a full day in Xi’an.',
      'The Terracotta Army is outside central Xi’an. Save the old town for the evening and avoid a tight train connection.'],
    zh:['适合时间有限、能接受一段长途火车的历史爱好者。','6 天可分两天游故宫和长城，在西安还有一个完整的游玩日。','兵马俑离西安市中心较远，古城留到傍晚，勿紧接着赶火车。']
  },
  'victoria-harbour':{
    en:['For dim sum, coastal paths and a harbour finale.',
      'Six days is a compact sampler. A seventh gives you a full day in Hong Kong before flying out.',
      'Check mainland and Hong Kong entry separately. Keep the crossing clear of timed activities and have a second way to pay.'],
    zh:['适合一路吃早茶、走海滨、看维港夜色。','6 天能快速体验三城。多一天可以在离境前完整游玩香港。','分别核对中国内地和香港的入境条件，过关当天别卡点预约，另备一种支付方式。']
  },
  'crescent-lake':{
    en:['For cave art and desert landscapes with two long journeys.',
      'Allow at least a week. Compare flights for each long leg and add a second full day in Dunhuang if possible.',
      'Choose the Mogao visit date before locking in travel. Confirm the meeting point on your booking, including the departure time for the shuttle.'],
    zh:['适合能接受两段长途转场的石窟与大漠爱好者。','至少留一周，长途两段都比较航班。时间允许可给敦煌再加一个整天。','先确认莫高窟参观日期，再锁定交通。核对预约单上的集合地点和接驳发车时间。']
  },
  'jade-dragon':{
    en:['For slow mornings and one mountain base.',
      'Five days keeps three clear days in Lijiang. Use the first afternoon for a short walk and leave a backup day for the mountain.',
      'Confirm the cableway and shuttle on your ticket. A park ticket alone may not cover the ride you want.'],
    zh:['适合慢节奏、住在一处细逛雪山与古镇。','5 天能留出 3 个完整白天。抵达午后只安排短途散步，给雪山留一个天气备选日。','核对订单里的索道线路和接驳项目，景区门票未必包含想坐的那一段。']
  },
  gulangyu:{
    en:['For museum mornings and a ferry ride to a quiet island.',
      'Seven days gives Xiamen a full day after the train. Add a night in Nanjing for museums and the city wall.',
      'Use the visitor ferry listed for your sailing. Check both piers and the last suitable return before you leave the hotel.'],
    zh:['适合上午逛博物馆、最后坐船上岛散步。','7 天可在列车抵达厦门后留出完整一天上岛。若想逛南京博物馆和城墙，在南京加一晚。','按班次核对游客码头，出酒店前查清往返两端的码头和合适的末班船。']
  },
  'saint-sophia':{
    en:['For a winter city break with a flexible indoor backup.',
      'A week gives Harbin two full days. Check the seasonal park calendar before choosing the week.',
      'Ice displays depend on the season and conditions. Keep a museum or a café nearby as a warm alternative.'],
    zh:['适合冬季城市游，并愿意准备室内替代方案。','一周能给哈尔滨留两个整天，选日期前先确认当季冰雪园区公告。','冰雪项目受季节与天气影响，附近留一家博物馆或咖啡馆作取暖备选。']
  },
  'li-river':{
    en:['For five cities with flights in and out of Beijing.',
      'Two weeks keeps the last night in Beijing. Add time in Guilin for cycling or in Chengdu for a slower food day.',
      'Confirm the Guilin to Shanghai connection before paying for the next hotel. Keep the return to Beijing a day ahead of your flight.'],
    zh:['从北京进出，想一次走完五座城市。','两周可以把最后一晚留在北京。想骑行可加在桂林，喜欢慢慢吃可加在成都。','订下一站不可退住宿前先确认桂林到上海的交通。国际航班前一天回到北京。']
  },
  yuyuan:{
    en:['For a first trip with time for neighbourhoods and long lunches.',
      'Ten days leaves breathing room in all three cities. Add an extra night in Shanghai for a nearby water town.',
      'Book only the visits that need a time slot. Keep one afternoon free after a long train, especially with children.'],
    zh:['初次来华，希望有时间逛街巷、慢慢吃午饭。','10 天给三座城市都留了余量。想去周边水乡可再给上海加一晚。','优先预约需要时段的景点。长途火车后留出半天休息，带孩子时尤其有用。']
  },
  'ls-potala':{
    en:['For travellers who can give their bodies time to adapt to the height.',
      'Eight days starts lower in Xining, then leaves slow first days in Lhasa. Add two nights for Everest Base Camp.',
      'Foreign visitors to Tibet need a permit and a guide arranged by a licensed agency. Start at least a month ahead, before buying the train ticket.'],
    zh:['适合愿意慢慢适应海拔的游客。',
      '8 天先在海拔较低的西宁适应，到拉萨后头几天放慢。想去珠峰大本营，再加两晚。',
      '外国游客进藏须由有资质的旅行社代办入藏函并安排导游。至少提前一个月办理，再买火车票。']
  },
  'km-stone-forest':{
    en:['For a first Yunnan trip with short train rides.',
      'Eight days gives a full day in each place and spare time by Erhai Lake. Fly into Kunming and out of Lijiang.',
      'Lijiang is higher than Dali. Leave the snow mountain until your second day there and book the cableway early.'],
    zh:['适合第一次去云南，火车路程都不长。',
      '8 天在每地都有完整的一天，洱海边也有空闲。从昆明进、丽江出最省路。',
      '丽江海拔比大理高，雪山留到第二天再去，索道票要早订。']
  },
  'dt-yungang':{
    en:['For travellers who love old buildings more than big cities.',
      'Nine days gives Datong two full days, one for the caves and one for the temple, and a full day inside Pingyao’s walls.',
      'The Hanging Temple limits how many people climb it. Buy that ticket separately and early, and check the wind forecast.'],
    zh:['适合比起大城市更爱古建筑的游客。',
      '9 天可在大同玩两整天，分别看石窟和悬空寺，再给平遥古城留一整天。',
      '悬空寺登临限制人数，需单独提前购票，并留意大风天气。']
  },
  'hs-mountain':{
    en:['For walkers who also want to make something by hand.',
      'Eight days keeps one full day for the mountain and one for the kilns. Swap them with the villages if cloud hides the peaks.',
      'Trains stop at Huangshan North, more than an hour from the mountain gate. Check the last cableway down before you climb.'],
    zh:['适合爱走路、也想亲手做点东西的游客。',
      '8 天给黄山和景德镇各留了完整的一天。遇到云雾天，可与古村那天对调。',
      '高铁停黄山北站，到景区还要一个多小时。上山前先查末班下山索道。']
  },
  'ly-longmen':{
    en:['For history and martial arts with one short train ride.',
      'Seven days gives Shaolin its own day. Without it, five or six days is enough.',
      'Shaolin Temple is a long day out from Luoyang. Check the last coach back or agree a return price with a driver first.'],
    zh:['适合喜欢历史和武术，全程只坐一趟短途高铁。',
      '7 天给少林寺单独留了一天。不去少林的话，五六天就够。',
      '少林寺离洛阳较远，要用一整天。先查末班回程车，或与司机谈好往返价格。']
  },
  'gy-huangguoshu':{
    en:['For summer travellers who want cool air and one hotel.',
      'Five days covers the waterfall and a Miao village as day trips. Sleep one night in the village if you can.',
      'Both big sights are long day trips. Leave Guiyang early and pack a rain jacket for the spray.'],
    zh:['适合夏天想避暑、只住一家酒店的游客。',
      '5 天可一日往返瀑布和苗寨。时间允许就在寨子里住一晚。',
      '两处都是较远的一日游，要早出发，瀑布边水雾大，带雨衣。']
  },
  'sy-bay':{
    en:['For winter sun, families and a slow end to a longer trip.',
      'Five days leaves two easy beach days. Four is enough if you skip the island.',
      'Swim only where lifeguards are on duty and check typhoon warnings from July to October. Ask for the price per 500 g before ordering seafood.'],
    zh:['适合冬天避寒、带孩子，或给长途旅行收尾。',
      '5 天能留出两天悠闲海滩。不上岛的话 4 天也够。',
      '只在有救生员的海滩下水，7 月到 10 月留意台风预警。点海鲜前先问清每斤价格。']
  },
  'mo-senado':{
    en:['For a short city break where English is widely used.',
      'Six days is comfortable, with a full day in Macao. Start here before the mainland if you want an easy landing.',
      'Each place checks passports separately. Entering the mainland afterwards is a new entry, so check that your visa or visa-free stay allows it.'],
    zh:['适合英语通行的短途城市游。',
      '6 天很从容，澳门也有完整的一天。想轻松入门，可以先来这里再去内地。',
      '两地分别查验护照。之后进入内地算一次新的入境，请先确认签证或免签条件允许。']
  },
  'kg-old-city':{
    en:['For travellers who have seen the big cities and want bazaars and mountains.',
      'Eight days fits Kashgar’s Sunday livestock market and one long day on the Karakoram road.',
      'Fly between the two cities. Carry your passport everywhere for checkpoints, and arrange the border permit for the Karakoram road through your hotel or agency.'],
    zh:['适合去过大城市、想看巴扎和雪山的游客。',
      '8 天能赶上喀什周日的牲畜市场，再走一天帕米尔公路。',
      '两城之间建议坐飞机。随身带护照过检查站，去帕米尔高原的边防证请酒店或旅行社代办。']
  }
};

export {findRoute, routeId} from './routeLookup';
export function guideCopy(template:RouteTemplate,zh:boolean){
  const [forWhom,length,watch]=notes[template.cover as Cover][zh?'zh':'en'];
  return {forWhom,length,watch};
}

const locationNotes:Record<CityId,Localized<string>>={
  beijing:{en:'Choose a metro entrance you can walk to with bags. Beijing West and Beijing South serve different trains.',zh:'带行李时选步行能到地铁口的住处。北京西站和北京南站车次不同。'},
  xian:{en:'Stay by the Bell Tower for evening food walks. Allow separate travel time for Xi’an North and the Terracotta Army.',zh:'钟楼附近方便晚间觅食；去西安北站和兵马俑分别预留路程。'},
  shanghai:{en:'Check which airport you use. A room near Hongqiao helps for an early train, less so for a Pudong flight.',zh:'先确认机场。虹桥附近方便赶早班高铁，去浦东机场则要另留时间。'},
  suzhou:{en:'Ask where a car can stop near the old lanes. A quiet room off the busiest canal is easier at night.',zh:'提前问好老巷附近的下客点，想睡得安静可避开最热闹的河岸。'},
  hangzhou:{en:'Pick the side of West Lake you plan to walk. Hubin is a practical starting point for a short stay.',zh:'根据游湖路线选择湖岸，短住可从湖滨出发。'},
  chengdu:{en:'A central base is handy for meals. Arrange the morning trip to the panda base separately.',zh:'市中心吃饭方便，另安排清晨去熊猫基地的交通。'},
  chongqing:{en:'Request the hotel’s Chinese street address and entrance level. Check the actual walking route for stairs.',zh:'向酒店索要中文街道地址与入口楼层，查看实际步行路线有无台阶。'},
  guilin:{en:'Check the cruise departure pier. A night in Yangshuo is easier after the cruise than before an early start in Guilin.',zh:'先查游船出发码头。清早从桂林出发，住阳朔更适合安排在下船后。'},
  zhangjiajie:{en:'Match the base to your first park gate. Wulingyuan works for the forest park, Yongding for Tianmen Mountain.',zh:'住宿跟着首日景区入口走。森林公园可住武陵源，天门山可住永定区。'},
  lijiang:{en:'Ask the host for the nearest vehicle drop-off and luggage help. Cobblestone lanes can be hard with a suitcase.',zh:'请房东发最近的下车点，确认能否帮忙接行李，石板路拉箱子费力。'},
  guangzhou:{en:'Liwan works for morning tea. Leave a transfer window to Guangzhou South when booking an early train.',zh:'荔湾适合吃早茶。预订早班车时要留出前往广州南站的时间。'},
  shenzhen:{en:'Check Futian versus Shenzhen North on your ticket. Pick a base on a direct metro line if leaving early.',zh:'对照车票确认福田站或深圳北站。早出发可选地铁直达的住处。'},
  hongkong:{en:'Check the final charge in HKD and the nearest lift exit with luggage. West Kowloon is useful for rail departures.',zh:'核对港币结算价与有电梯的地铁出口。若搭高铁离开，西九龙附近更方便。'},
  nanjing:{en:'Xinjiekou is a practical central base. Confirm whether you need Nanjing or Nanjing South before checking out.',zh:'新街口居中方便。退房前确认去南京站还是南京南站。'},
  xiamen:{en:'Stay on the mainland for a short visit. Check the visitor ferry terminal before choosing a waterfront hotel.',zh:'短途可住鼓浪屿对岸的厦门本岛，先核对游客码头再选海边酒店。'},
  harbin:{en:'Stay near your evening plans and ask about heating. Allow extra time for the ride back after the ice park.',zh:'尽量住在晚间活动附近，确认供暖。冰雪园区散场后留出回程时间。'},
  dunhuang:{en:'A central base works for the night market. Check pickup times for Mogao and your ride back from the dunes.',zh:'市区住处便于逛夜市，另确认莫高窟上车时间和沙丘返程车辆。'},
  urumqi:{en:'Confirm pickup times with the host in writing, including which time convention is used, before an early tour.',zh:'清晨跟团前，请酒店或接车方文字确认接送时间及所用时间标准。'},
  ...addedLocations,
};
export function areaTip(city:CityId,zh:boolean){return locationNotes[city][zh?'zh':'en'];}
export function connectionCaution(trip:Trip,zh:boolean){
  const last=trip.days.at(-1);
  if(last?.rail&&last.stops.length&&!trip.preferences.departureTime)return zh?'按晚上 21:30 离开预留时间。请核对班次和行李寄存，早走可填写离开时间。':'This plan assumes a 9:30 pm departure. Check tickets and bag storage, or enter an earlier departure time.';
  if(last?.rail&&trip.preferences.arrival!==trip.preferences.departure)return zh?'换城和离开在同一天，请核对接驳时间。':'You change cities on departure day. Check the connection before booking.';
  if(last?.rail)return zh?'返程换城和离境在同一天。建议在出发城市多住一晚。':'Your return train and onward travel share a day. Consider a night before flying out.';
  if(last&&trip.days.length>2&&!trip.days.some(d=>d.city===last.city&&d.kind==='explore'))
    return zh?cities[last.city].chinese+'没有完整的游玩日。若要赶早班机，建议多住一晚。':'No full day in '+cities[last.city].name+'. Add a night if you fly out early.';
}
// The Harbin guide gives a usual season, never a promised opening date.
export function winterNote(zh:boolean){
  return zh?'哈尔滨冰雪大世界是冬季景点，通常从 12 月底开放到次年 2 月。请先查看当季开放公告。':
    'Harbin Ice and Snow World is a winter sight, usually open from late December to February. Check the seasonal opening notice.';
}

export function seasonalWarning(template:RouteTemplate,trip:Trip,zh:boolean){
  if(template.cover==='saint-sophia'&&!trip.days.some(d=>d.stops.includes('ice-snow-world')))
    return winterNote(zh);
}
// A dated preview should never advertise an attraction that was left out.
export function scheduledCover(template:RouteTemplate,trip:Trip){
  const stops=trip.days.flatMap(d=>d.stops);
  const desired=template.cover==='palace'?['great-wall','palace']:[template.cover];
  return desired.find(id=>stops.includes(id))??stops[0]??null;
}

export function previewRoute(template:RouteTemplate,catalog:Place[],values:Partial<Pick<Preferences,'start'|'people'|'budget'>>={}){
  const preferences={...templatePreferences(template),...values};
  const trip=buildTrip(preferences,catalog);
  const estimate=estimateTrip(trip,catalog);
  const bases=staysFor(trip.days);
  const legs=trip.days.flatMap(d=>d.rail?[d.rail]:[]);
  return {template,trip,estimate,bases,legs,cover:scheduledCover(template,trip)};
}
export type RoutePreview=ReturnType<typeof previewRoute>;
