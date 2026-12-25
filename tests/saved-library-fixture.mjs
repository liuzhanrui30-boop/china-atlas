// Frozen IDs from catalog, regions, routeIds.json and regionPlan in both a779e3b and eb70767.
// These lists were identical. Never derive old favourites from the current catalogue.
const ids={
  "sights": {
    "suzhou": "humble-garden pingjiang lion-grove lingering shantang jinji",
    "hangzhou": "west-lake bai hefang imperial-street longjing gongchen",
    "beijing": "palace jingshan beihai great-wall temple-heaven qianmen summer-palace old-summer-palace shichahai drum-tower 798 olympic",
    "xian": "army wall bell muslim-quarter drum shaanxi-museum pagoda tang-city qujiang-park huaqing calligraphy small-pagoda",
    "shanghai": "bund yuyuan sh-museum nanjing-road xintiandi fuxing wukang west-bund lujiazui tower postal jingan",
    "chengdu": "panda-base chengdu-teahouse wuhou jinli dufu chengdu-museum",
    "chongqing": "hongyadong liziba yangtze-cableway ciqikou three-gorges-museum longmenhao",
    "guilin": "li-river elephant-hill reed-flute yulong-river xingping west-street",
    "zhangjiajie": "wulingyuan golden-whip tianmen zhangjiajie-canyon baofeng yellow-dragon-cave",
    "lijiang": "jade-dragon lijiang-old-town black-dragon baisha dali-old-town erhai",
    "guangzhou": "chen-clan shamian canton-tower yongqing yuexiu guangdong-museum",
    "shenzhen": "shenzhen-bay oct-loft nantou lianhuashan dafen shenzhen-museum",
    "hongkong": "victoria-harbour victoria-peak ngong-ping central-market m-plus dragon-back",
    "nanjing": "sun-yat-sen ming-xiaoling nanjing-museum fuzimiao zhonghua-gate xuanwu-lake",
    "xiamen": "gulangyu nanputuo xiamen-botanic zhongshan-road-xm hulishan huandao",
    "harbin": "ice-snow-world central-street-hl saint-sophia sun-island heilongjiang-museum harbin-opera",
    "dunhuang": "mogao crescent-lake dunhuang-museum shazhou-market yumen-pass yangguan",
    "urumqi": "grand-bazaar xinjiang-museum red-hill tianchi shuimogou xinjiang-ich",
    "tianjin": "tj-avenues tj-porcelain tj-river tj-old-street tj-museum tj-italian",
    "qingdao": "qd-badaguan qd-zhanqiao qd-beer qd-laoshan qd-may-fourth qd-museum",
    "chengde": "cd-resort cd-putuo cd-puning cd-jinshanling cd-museum cd-luohe",
    "datong": "dt-yungang dt-hanging dt-yingxian dt-huayan dt-wall dt-museum",
    "pingyao": "py-wall py-bank py-county py-street py-shuanglin py-qiao",
    "hohhot": "hh-grassland hh-dazhao hh-saishang hh-museum hh-zhaojun hh-horqin",
    "luoyang": "ly-longmen ly-shaolin ly-old-town ly-museum ly-yingtian ly-white-horse",
    "wuhan": "wh-crane wh-hubu wh-ferry wh-museum wh-east-lake wh-tanhualin",
    "huangshan": "hs-mountain hs-hongcun hs-xidi hs-huizhou hs-tunxi hs-museum",
    "jingdezhen": "jd-taoxichuan jd-workshop jd-kiln jd-taoyangli jd-museum jd-wuyuan",
    "changsha": "cs-museum cs-yuelu cs-orange cs-pozi cs-taiping cs-xiejiaping",
    "guiyang": "gy-huangguoshu gy-xijiang gy-jiaxiu gy-qingyun gy-museum gy-qianling",
    "kunming": "km-stone-forest km-green-lake km-flower km-western-hills km-museum km-old-street",
    "dali": "dl-erhai dl-xizhou dl-town dl-pagodas dl-cangshan dl-shuanglang",
    "sanya": "sy-yalong sy-rainforest sy-wuzhizhou sy-nanshan sy-bay sy-market",
    "shenyang": "sys-palace sys-marshal sys-zhongjie sys-museum sys-beiling sys-industry",
    "yanji": "yj-changbai yj-market yj-folk yj-museum yj-university yj-river",
    "yinchuan": "yc-tombs yc-rock yc-wine yc-zhenbeibu yc-museum yc-market",
    "xining": "xn-lake xn-kumbum xn-museum xn-tibetan xn-mojia xn-dongguan",
    "lhasa": "ls-potala ls-jokhang ls-barkhor ls-yamdrok ls-sera ls-museum",
    "kashgar": "kg-old-city kg-id-kah kg-bazaar kg-livestock kg-karakul kg-tomb",
    "macao": "mo-senado mo-fortress mo-ama mo-taipa mo-coloane mo-cotai",
    "taipei": "tp-palace tp-shilin tp-101 tp-longshan tp-jiufen tp-beitou"
  },
  "browse": "Chengdu Chongqing Guangzhou Shenzhen Hangzhou Suzhou Nanjing Guilin Kunming Harbin Ürümqi Lhasa Huangshan Yangshuo Guiyang Sanya Haikou Chengde Luoyang Zhengzhou Wuhan Yichang Changsha Changchun Yanji Jingdezhen Wuyuan Shenyang Dalian Hohhot Yinchuan Xining Qingdao Qufu Datong Pingyao Leshan Tianjin Kashgar Dali Ningbo Macao Taipei Tainan",
  "routes": "classic-china jiangnan-gardens chengdu-chongqing peaks-and-rivers ancient-capitals greater-bay silk-road lijiang canals-to-coast winter-north grand-china easy-china lhasa-by-rail yunnan-classic shanxi-heritage yellow-mountain central-plains guizhou sanya-beach hong-kong-macao kashgar",
  "regions": "ah bj cq fj gs gd gx gz hi he hl ha hb hn jl js jx ln nm nx qh sn sd sh sx sc tj xz xj yn zj hk mo tw"
};

export const historicalSights=Object.entries(ids.sights).flatMap(([city,list])=>list.split(' ').map(id=>[id,city]));
const date=i=>'2030-05-'+(20+i);
const updatedAt='2030-04-01T10:00:00.000Z';
const day=(i,city,kind,stops=[],rail)=>({date:date(i),city,kind,stops,...(rail&&{rail})});
const row=(id,name,trip,extra={})=>({id:'trip-'+id,name,updatedAt,trip,...extra});

// Both versions use bookingDays' slash-separated keys and spending's integer minor units.
// Include a finished booking, a time without an end, a range and an overnight crossing.
function wallet(dayKey,title){
  const titles=[title,"Xi'an flight","Traveler's lunch","Team route","City Center","Night train"];
  const bookings=['entry','flight','meal','other','stay','train'].map((kind,i)=>({
    id:'b-'+kind,date:date(1),time:['08:10','10:00','12:00','13:00','17:00','23:30'][i],
    kind,dayKey,title:titles[i],
    ...(!i&&{address:'景山前街 · 故宫博物院',done:true}),
    ...(i===2&&{end:'12:45'}),...(i===5&&{end:'05:30',overnight:true}),
  }));
  const entries=['food','transport','stay','sight','shopping','other'].map((category,i)=>({
    id:'e-'+category,category,date:date(1),amount:100+i,payer:i%2+1,members:i?[2,1]:[1],
    ...(i===3&&{title:"Traveler's Favorites · 故宫"}),
    ...(i<3&&{original:{amount:20+i,currency:['USD','EUR','HKD'][i],source:['entered','manual','2030-05-19'][i]}}),
  }));
  return {bookings,spending:{limit:50000,entries}};
}

// src/planner.ts, rail.ts and tripsStore.ts. Stop IDs, rail labels and personal text
// are input data. In particular a user's title is never a translation lookup.
const preferences={start:date(0),days:7,cities:['beijing','xian','shanghai'],arrival:'beijing',departure:'shanghai',
  budget:'Comfort',pace:'Balanced',interests:['History','Food','Nature','Modern city'],people:4,
  allocation:[3,2,2],excluded:['summer-palace']};
const west='Beijing West · 北京西站',north='Xi’an North · 西安北站',guilin='Guilin West · 桂林西站';
const needs={children:2,seniors:1,wheelchair:false,lessWalking:true,rain:true,foodNeeds:['vegetarian'],interests:['History']};
function classic(recent){
  const trip={
    preferences:{...preferences},days:[
      day(0,'beijing','arrival',['beihai']),
      {...day(1,'beijing','explore',['palace','jingshan']),
        custom:[{id:'note-old-1',title:'The first-timer’s classic',note:"Don't change Xi'an · 故宫博物院"},
          {id:'note-old-2',title:'Favorites'},
          {id:'note-old-3',title:'AI Planner',note:'Curated routes · Traveler toolkit · 旅行工具箱'}],
        agent:{hour:9,startTime:'09:30',original:['jingshan','palace'],note:'初访中国经典线 · 需预约'}},
      {...day(2,'beijing','explore',['great-wall']),agent:{hour:9,original:['great-wall']}},
      day(3,'xian','rail',[],{from:'beijing',to:'xian',leaving:west,arriving:north,estimate:'about 4–6 hours',long:true}),
      day(4,'xian','explore',['army']),
      day(5,'shanghai','rail',[],{from:'xian',to:'shanghai',leaving:north,arriving:'Shanghai Hongqiao · 上海虹桥站',estimate:'about 6–8 hours',long:true}),
      day(6,'shanghai','departure',['bund']),
    ],
    checked:['book-palace','rail-2030-05-23'],mustSee:['palace'],visited:['beihai','palace'],
    stays:{beijing:"Traveler's Hotel",xian:"Xi'an Center",shanghai:'上海 · 自己的备注'},
    costs:{children:2,seniors:1,rooms:2,lodging:900,tickets:55,intercity:420,other:77,fixed:['lodging','intercity','tickets']},
  };
  if(recent){
    // eb70767 added guided answers, per-item edits and one-level saved schedules.
    const {stays,...base}=structuredClone(trip);
    Object.assign(trip.preferences,{childAges:[null,7],seniors:1,mobility:'limited',
      foodNeeds:['vegetarian','halal','allergies','noSpice'],startTime:'09:00',arrivalTime:'16:00',departureTime:'12:00',
      arrivalPoint:'PEK',departurePoint:'Shanghai Center',hotel:'Premium',flexible:true,month:'2030-05',
      defaults:['party','pace','budget','arrival','departure']});
    Object.assign(trip.days[1],{editedStops:true,timing:{'visit:palace':{at:570,minutes:135,first:true},rest:{omitted:true}}});
    Object.assign(trip,{fillGaps:true,firstVisit:true,helper:{areas:{[date(0)]:'Imperial centre'},needs,
      valuePlan:true,frozen:{dates:[date(2)],base:{trip:base,areas:{[date(0)]:'Southern centre'},valuePlan:true}}}});
  }
  return trip;
}

function roundTrip(recent){
  const rail={estimate:'allow a full travel day and check connections',long:true,compareFlights:true};
  const trip={preferences:{start:date(0),days:8,cities:['guilin','beijing'],arrival:'guilin',departure:'guilin',
      allocation:[3,2,3],budget:'Value',pace:'Full',interests:['Nature']},checked:[],
    days:[day(0,'guilin','arrival',['elephant-hill']),day(1,'guilin','explore',['li-river']),
      day(2,'guilin','explore',['west-street']),day(3,'beijing','rail',[],{...rail,from:'guilin',to:'beijing',leaving:guilin,arriving:west}),
      day(4,'beijing','explore',['palace']),day(5,'guilin','rail',[],{...rail,from:'beijing',to:'guilin',leaving:west,arriving:guilin}),
      day(6,'guilin','explore',['yulong-river']),day(7,'guilin','departure')],
    stays:{guilin:'桂林老店',beijing:'北京', 'guilin-return':'桂林新店'},costs:{tickets:0,intercity:0,other:0}};
  if(recent){
    trip.firstVisit=true;
    trip.days[6].stops=['li-river'];
    trip.days[1].stops=['yulong-river'];
    trip.days[2].stops=['reed-flute'];
    trip.stays={guilin:'桂林老店',beijing:'北京','guilin-return-1':'回程第一晚','guilin-return-2':'回程第二晚'};
  }
  return trip;
}

const crossing=(rail,stop)=>({
  preferences:{start:date(0),days:5,cities:[rail.from,rail.to],arrival:rail.from,departure:rail.to,
    budget:'Premium',pace:'Relaxed',interests:['Food']},checked:[],
  days:[day(0,rail.from,'arrival'),day(1,rail.from,'explore'),day(2,rail.to,'rail',[],rail),
    day(3,rail.to,'explore',[stop]),day(4,rail.to,'departure')],
});

// src/regionPlan.ts, regionStore.ts and regionTasks.ts. The same base can have
// more than one stay. Keys contain both dates, even when the city is the same.
function regions(recent){
  const plan={id:'bj',start:date(0),order:[0,1,2,3],people:4,budget:'Value',edges:'both',relaxed:true,extra:[1]};
  const bj={plan,updated:101,done:['entry-2030-05-202030-05-264','rooms-bj-0-2030-05-20-2030-05-26-4',
      'rides-2030-05-20-2030-05-26-0123-4-both-1-1','stop-0-2030-05-21-4','connect-2030-05-204','offline-2030-05-20-2030-05-26-0123-4-both-1-1'],
    visits:['2030-05-21/0','2030-05-25/3'],addresses:{'0/2030-05-20/2030-05-26':'我的酒店 · 北京'},
    ...wallet('region/bj/0/0/visit/0','The Palace Museum’s central axis')};
  if(recent)Object.assign(bj,{name:'初访中国经典线',customName:true,retainedAddresses:{'0/2030-05-17/2030-05-19':'以前的地址'},
    times:{[date(1)]:{'visit:bj0':{minutes:180,at:550},lunch:{first:false}}},
    helper:{areas:{[date(0)]:'Beijing'},needs,dayPace:'Relaxed',frozen:{dates:[date(1)],base:{plan,dayPace:'Balanced'}}}});
  const records={bj,gx:{plan:{...plan,id:'gx',order:[0,1,2],budget:'Premium',edges:'smart',relaxed:false,extra:[]},
    updated:102,done:[],addresses:{'0/2030-05-20/2030-05-21':'桂林','1/2030-05-21/2030-05-23':'阳朔','0/2030-05-23/2030-05-25':'桂林回程'}}};
  for(const id of ['hk','mo','tw'])records[id]={plan:{...plan,id,edges:'none',order:[0,2],extra:[],relaxed:false},
    updated:103,done:[],addresses:{},spending:{limit:10000,entries:[]}};
  return records;
}

export function savedLibrary(commit){
  const recent=commit==='eb70767';
  const main=row('classic',recent?'The first-timer’s classic':'Beijing → Xi’an → Shanghai',classic(recent),
    {...wallet('city/beijing/explore//palace/jingshan','Palace Museum'),...(recent&&{customName:true})});
  const items=[
    row('solo','Beijing',{preferences:{start:date(0),days:1,cities:['beijing'],arrival:'beijing',departure:'beijing',
      budget:'Value',pace:'Balanced',interests:[]},checked:[],days:[day(0,'beijing','explore',['palace'])]}),
    main,row('return','Guilin → Beijing → Guilin',roundTrip(recent)),
    row('sea','Hong Kong → Macao',crossing({from:'hongkong',to:'macao',leaving:'Hong Kong Macau Ferry Terminal · 香港上環港澳碼頭',
      arriving:'Macao Outer Harbour Ferry Terminal · 澳門外港客運碼頭',estimate:'about 1–2 hours by ferry or bridge bus',long:false,ferry:true},'mo-senado')),
    row('air','Beijing → Taipei',crossing({from:'beijing',to:'taipei',leaving:west,arriving:'Taipei Taoyuan Airport · 台北桃園機場',
      estimate:'about 1½–4 hours by air, plus airport time',long:true,compareFlights:true},'tp-palace')),
  ];
  items.push(row('copy','Beijing (2)',structuredClone(items[0].trip)));
  if(recent){
    const split=roundTrip(false);
    split.firstVisit=true;
    split.preferences.mobility='wheelchair';
    split.stays={'guilin-1':'Old Center','guilin-2':"Traveler's favorite",beijing:'北京','guilin-return':'回程'};
    items.push(row('split','Palace Museum',split,{customName:true}));
  }
  const library={
    'trips-v2':{items,activeId:main.id},'region-plans-v1':regions(recent),
    'favorites-v1':{cities:[...Object.keys(ids.sights),...ids.browse.split(' ')],places:historicalSights.map(([id])=>id)},
    'travel-library-v1':{saved:[...ids.routes.split(' '),...ids.regions.split(' ').map(id=>'region-'+id)],
      recent:['/route/classic-china','/city/beijing','/city/Dalian','/place/palace','/region/bj','/journey/bj'],enabled:true},
    'regional-days-v1':{bj:[3,0,2,1],gx:[1,0]},'starred-phrases-v1':[0,7,31],
    'trip-focus-v1':{key:recent?'region/bj':'city/trip-classic',date:date(1)},
  };
  if(recent){
    const answers={...preferences,pins:['palace']};
    library['guided-plans-v1']=[
      {key:'new',flow:{step:1,answers:{cities:[],pins:[]},quiz:{question:1,choices:[1]}}},
      {key:'place/palace',flow:{step:6,answers,beforeEdit:{...answers,pins:[]}}},
      {key:'city/beijing',flow:{step:2,answers:{cities:['beijing'],pins:[]}}},
      {key:'route/classic-china',flow:{step:7,answers,routeId:'classic-china'}},
    ];
  }
  return library;
}

// Both transfer.ts revisions wrote these public fields in this order. Personal
// fields must stay in local storage when a trip is shared.
export function oldShare(v){
  const stops=[['beihai'],['palace','jingshan'],['great-wall'],[],['army'],[],['bund']];
  const {start,days,cities,arrival,departure,budget,pace,interests,people,allocation,excluded}=preferences;
  return '#trip='+encodeURIComponent(JSON.stringify({
    v,preferences:{start,days,cities,arrival,departure,budget,pace,interests,people,allocation,excluded},
    stops,mustSee:['palace'],...(v===2&&{times:[null,'09:30',null,null,null,null,null]}),
  }));
}
