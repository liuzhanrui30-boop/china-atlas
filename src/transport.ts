import raw from './transportIndex.json';
export type HubKind='air'|'rail'|'metro'|'pier';
export type Hub={kind:HubKind;zh:string;en:string;code:string;keys:string[]};
const trad:Record<string,string>={臺:'台',鐵:'铁',東:'东',國:'国',車:'车',機:'机',場:'场',廣:'广',門:'门',烏:'乌',
  亞:'亚',頭:'头',環:'环',碼:'码',運:'运',義:'义',雲:'云',龍:'龙',灣:'湾',樓:'楼',遊:'游',廈:'厦',長:'长',飛:'飞',
  橋:'桥',滬:'沪',萬:'万',臨:'临',縣:'县',達:'达',寧:'宁'};
const aliases:Record<string,string>={
  PEK:'Peking|Beijing Shoudu|BJS',PKX:'BJS',SHA:'Shanghai Hong Qiao',CAN:'Canton|Guangzhou Baiyun International',
  PVG:'Pudong',TFU:'Chengdu Tianfu',CTU:'Chengdu Shuangliu',TPE:'Taipei|Taoyuan|台北桃园',
  MFM:'Macao',WUX:'Suzhou Wuxi|无锡硕放',HKG:'Chek Lap Kok|赤鱲角',XMN:'Gaoqi',URC:'Diwopu|乌鲁木齐地窝堡|Wulumuqi',
  HET:'Baita|白塔|Huhehaote',XIY:'Xian',KHG:'Kashi',LXA:'Lasa',DIG:'Shangrila',JMU:'Jiamusi Dongjiao|佳木斯东郊',
  '厦门翔安国际机场':'XMN|Xiamen', '香港西九龙站':'West Kowloon|香港西九龍|Hong Kong|Xianggangxijiulong',
  '福田站':'Shenzhen Futian|深圳福田','武汉站':'Wuhan Railway','汉口站':'Wuhan Hankou|武汉汉口','武昌站':'Wuhan Wuchang|武汉武昌',
  '南京站':'Jiangsu Nanjing|江苏南京', '南靖站':'Fujian Nanjing|福建南靖|Zhangzhou Nanjing|漳州南靖',
  '清河站':'Beijing Qinghe|北京清河','北京站':'Peking Railway','郑州航空港站':'Zhengzhou Airport','华山北站':'Mount Hua North',
  '厦门东渡客运码头':'Gulangyu|鼓浪屿|Xiagu|Xiamen Ferry|厦门邮轮中心厦鼓码头|Xiamen International Cruise Terminal|厦门邮轮中心',
  '厦门轮渡码头':'Gulangyu|鼓浪屿|Xiamen Lundu|Xiamen Ferry',
  '厦门第一码头':'Gulangyu|鼓浪屿|Diyi|Xiamen Ferry','厦门嵩屿客运码头':'Gulangyu|鼓浪屿|Songgu|嵩鼓码头|Xiamen Ferry',
  '桂林磨盘山码头':'漓江|Li River|Guilin Cruise','桂林竹江码头':'漓江|Li River|Guilin Cruise',
  '澳門氹仔客運碼頭':'Taipa|Macao Taipa|Macau Taipa',
  '澳門外港客運碼頭':'Macao Outer Harbour|Macau Ferry','香港中環站':'Hong Kong Central','香港尖沙咀站':'Hong Kong Tsim Sha Tsui',
  '臺北車站':'Taipei|Taipei TRA','臺南車站':'Tainan TRA','嘉義車站':'Chiayi TRA','高鐵台北站':'Taipei HSR',
  '高鐵嘉義站':'Chiayi HSR','高鐵台南站':'Tainan HSR','高鐵左營站':'Kaohsiung HSR','高鐵桃園站':'Taoyuan HSR',
  '高鐵台中站':'Taichung HSR','深圳机场站':'Shenzhen Airport Rail','上海虹桥站':'Shanghai Hongqiao Railway',
};
const fold=(value:string)=>value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'')
  .toLowerCase().replace(/[\u3400-\u9fff]/g,c=>trad[c]??c).replace(/[^a-z0-9\u3400-\u9fff]/g,'');
export const directory:Hub[]=raw.map(row=>{
  const [kind,zh,en,code]=row as [HubKind,string,string,string];
  const core=zh.replace(/(?:国际|國際)?(?:機場|机场|車站|站)$/,'');
  const extra=aliases[kind==='air'&&code?code:zh]??'';
  const keys=[zh,en,core,code,...extra.split('|')].map(fold).filter(Boolean);
  return {kind,zh,en,code,keys:[...new Set(keys)]};
});
export const byChinese=new Map(directory.map(h=>[h.zh,h]));
export function hubForAddress(address:string){
  const base=address.replace(/ T[1-9][A-E]?航站楼$/,'');
  return byChinese.get(base);
}

export function terminalFrom(query:string){
  const input=query.normalize('NFKC').trim().toUpperCase();
  return input.match(/(?:^|[\s,.-]|^[A-Z]{3})(?:T|TERMINAL\s*)([1-9][A-E]?)(?:\s*航站[楼樓])?$/)?.[1]??
    input.match(/([1-9][A-E]?)号?航站[楼樓]$/)?.[1];
}
export function airportLabel(hub:Hub,zh:boolean){
  return zh?hub.zh+'（'+hub.code+'）':hub.en+' ('+hub.code+')';
}
export function hubLabel(hub:Hub,terminal?:string){
  return hub.zh+(hub.kind==='air'&&terminal&&/^[1-9][A-E]?$/.test(terminal)?' T'+terminal+'航站楼':'');
}
const popular=['PEK','北京南站','PVG','上海虹桥站','TFU','西安北站','CAN','香港西九龙站','HKG','TPE','MFM','深圳北站'];
export function findHubs(query:string,mode:HubKind|'other'|'all'='all',preferred:string[]=[]){
  const text=query.normalize('NFKC').trim().slice(0,90);
  const term=terminalFrom(text);
  const station=/railway|train station|(?:beijing|shanghai|xian|chengdu|guangzhou) station$|火车|火車|高铁|高鐵|车站|車站|(?:機場|机场)[东西南北東]?站$|airport.*station/i.test(text);
  const clean=term?text.replace(/(?:terminal\s*|t)?[1-9][a-e]?(?:号?航站[楼樓])?$/i,''):text;
  const literal=fold(clean);
  const airport=!station&&(!!term||/airport|机场/.test(literal));
  const key=literal
    .replace(/(?:international)?airport|国际机场|机场/g,station?'$&':'')
    .replace(/highspeedrail|railwaystation|railroadstation|trainstation|railway|station|火车站|车站|地铁站|航站楼/g,'')
    .replace(/(?:站|市)$/,'');
  const direct=/^[a-z]{3}$/.test(key)&&!station&&directory.some(h=>h.kind==='air'&&h.code.toLowerCase()===key);
  const favorites=[...preferred.filter(Boolean),...popular];
  const matchAll=!text||!key&&(station||airport||/^(rail|station|all|地铁站|站)$/i.test(text));
  const ranked:{hub:Hub;rank:number}[]=[];
  for(const hub of directory){
    if((mode==='other'?hub.kind!=='metro'&&hub.kind!=='pier':mode!=='all'&&mode!==hub.kind)||station&&hub.kind!=='rail')continue;
    const exact=!!literal&&hub.keys.includes(literal);
    if(airport&&hub.kind!=='air'&&!exact)continue;
    if(direct&&mode==='all'&&hub.kind!=='air')continue;
    const fav=favorites.findIndex(k=>k===hub.zh||k===hub.code);
    const boost=fav<0?0:Math.max(1,favorites.length-fav);
    if(matchAll){ranked.push({hub,rank:boost});continue}
    if(!key)continue;
    if(direct&&(mode==='all'||mode==='air')&&hub.code.toLowerCase()!==key&&!(key==='xmn'&&hub.zh.startsWith('厦门翔安')))continue;
    let score=0;
    if(hub.kind==='air'&&hub.code.toLowerCase()===key)score=600;
    else if(exact)score=airport&&hub.kind!=='air'?380:560;
    else if(hub.keys.includes(key))score=520;
    else if(hub.keys.some(x=>x.startsWith(key)))score=360;
    else if(hub.keys.some(x=>x.includes(key)))score=200;
    else if(key.length>3&&hub.keys.includes(key.replace(/(?:hsr|thsr|tra|mtr)$/,''))&&
      (/thsr|hsr/.test(key)&&hub.code.includes('HSR')||/tra/.test(key)&&hub.code.includes('TRA')||/mtr/.test(key)&&hub.kind==='metro'))score=470;
    if(!score)continue;
    if(airport&&hub.kind==='air')score+=250;
    if(!airport&&hub.kind==='rail'&&hub.code===key)score+=110;
    if(!station&&!airport&&/站$/.test(text)&&hub.kind==='rail')score+=150;
    ranked.push({hub,rank:score+boost});
  }
  const exact=ranked.some(v=>v.rank>=500);
  return ranked.filter(v=>!exact||v.rank>=300)
    .sort((a,b)=>b.rank-a.rank||a.hub.en.localeCompare(b.hub.en,'en')).map(x=>x.hub);
}

export const xiamenNotice='https://jtyst.fj.gov.cn/zwgk/jtyw/mtsy/202612/t20261215_7267256.htm';
export function hubNotice(h:Hub,zh:boolean){
  const t=(en:string,cn:string)=>zh?cn:en;
  if(h.kind==='pier'&&/^(厦门|鼓浪屿)/.test(h.zh))return {advice:true,
    text:h.zh.startsWith('鼓浪屿')?t('This pier is on Gulangyu. Check your return pier and sailing time.','此码头位于鼓浪屿岛上。请核对返程码头和航班时间。'):
      t('Check the departure pier printed on your ticket. Sanqiutian and Neicuo’ao are on Gulangyu.','请按船票核对出发码头。三丘田和内厝澳在鼓浪屿岛上。'),
    source:'https://m.xmferry.com/hxjpj/yk/index.htm'};
  if(h.zh==='南京站'||h.zh==='南靖站')return {
    text:t('南京 (Jiangsu) and 南靖 (Fujian) share the spelling Nanjing. Check the Chinese characters and province before leaving.',
      '南京站在江苏，南靖站在福建。拼音相同，请核对车票上的汉字和省份。')};
  if(h.kind==='air'&&h.zh.startsWith('厦门'))return {
    text:t('The move from Gaoqi to Xiang’an is planned for 21 Jan 2027. Check the airport named by your airline for your travel date.',
      '厦门计划于 2027 年 1 月 21 日从高崎转场至翔安。以出行日期对应的航司通知为准。'),source:xiamenNotice};
  if(h.code==='HET')return {text:t('Hohhot moved from Baita to Shengle in November 2026. Check your flight before choosing a pickup.',
    '呼和浩特已于 2026 年 11 月从白塔转场至盛乐，请按航班核对接送地点。'),source:'https://www.mot.gov.cn/xinwen/tupianxinwen/202611/t20261127_4228594.html'};
  if(h.code==='CAN')return {text:t('Airline terminals have changed. Check today’s departure terminal with your airline.',
    '航站楼分配有调整，请向航司核实当日出发航站楼。'),source:'https://www.eguangzhou.gov.cn/gzlatest/content/post_43024.html'};
  if(h.code==='SHA'||h.zh==='上海虹桥站')return {advice:true,text:t('The railway station and airport have different entrances. Match your flight or train ticket.',
    '虹桥火车站和机场的入口不同，请核对机票或火车票。'),source:'https://english.shanghai.gov.cn/en-Transportation/20250126/484b92f86eeb49d7b26086d25010d782.html'};
}
