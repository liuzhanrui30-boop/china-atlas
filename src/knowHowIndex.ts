import {normalize} from './sightNames';

// Titles and search words only. The articles load when one is opened.
type Row = readonly [id: string, group: KnowGroup, icon: string, en: string, zh: string, keys: string];
export type KnowGroup = 'before' | 'move' | 'daily' | 'stay' | 'health' | 'leave';
export const knowGroups: readonly [KnowGroup, string, string][] = [
  ['before', 'Before you fly', '出发之前'], ['move', 'Getting around', '交通出行'], ['daily', 'Every day', '每天都会用到'],
  ['stay', 'Hotels and stays', '酒店住宿'], ['health', 'Health and help', '健康与求助'], ['leave', 'Going home', '离境回国'],
];
export const knowIndex = [
  ['pay-setup', 'before', 'wallet', 'Set up Alipay and WeChat Pay', '开通支付宝和微信支付', 'alipay|wechat pay|how can i pay|how do i pay|can i pay|怎么付钱|怎么付款|怎么支付|link card|foreign card|visa card|mastercard|payment limit|fee|支付宝|微信支付|绑卡|外卡|手续费|限额'],
  ['internet', 'before', 'phone', 'Google, WhatsApp and staying online', '上网、Google 与 WhatsApp', 'vpn|google|whatsapp|instagram|facebook|gmail|youtube|chatgpt|blocked|firewall|esim|sim card|wifi|wi-fi|internet|翻墙|网络|上网|流量|被墙|热点'],
  ['arrival-card', 'before', 'file', 'Arrival card and border control', '入境卡与边检', 'arrival card|entry card|immigration form|border control|fingerprint|入境卡|边检|入境登记|指纹'],
  ['medicine', 'before', 'kit', 'Bring medicines and pass customs', '携带药品与海关申报', 'medicine|medication|prescription|adhd|customs|declare|duty free|alcohol limit|药品|处方|海关|申报|免税'],
  ['pack', 'before', 'checklist', 'Plugs, voltage and what to pack', '插头、电压与行李准备', 'plug|adapter|adaptor|voltage|outlet|socket|charger|pack|packing|converter|插头|转换|电压|插座|充电器|行李清单|带什么'],
  ['seasons', 'before', 'calendar', 'Holidays and busy weeks', '节假日与高峰', 'holiday|golden week|spring festival|chinese new year|lunar new year|national day|crowd|busy season|labour day|labor day|when to go|best time|节假日|春节|国庆|黄金周|五一|人多|高峰|几月去'],
  ['airport', 'move', 'plane', 'From the airport to your hotel', '从机场到酒店', 'airport|landed|arrive at night|晚上能不能|晚上出门|airport taxi|airport train|机场|落地|接机|机场大巴'],
  ['metro', 'move', 'train', 'Ride the metro', '乘坐地铁', 'metro|subway|underground|tap card|contactless|transport code|地铁|乘车码|刷卡进站'],
  ['ride', 'move', 'navigate', 'Taxis and DiDi', '出租车与滴滴', 'didi|taxi|uber|cab|ride hailing|grab|打车|滴滴|出租车|网约车'],
  ['trains', 'move', 'ticket', 'Buy and board high-speed trains', '购买和乘坐高铁', '12306|train|high speed|railway|bullet train|rail pass|gaotie|火车|高铁|动车|车票|退票|改签'],
  ['flights', 'move', 'plane', 'Power banks and domestic flights', '充电宝与国内航班', 'power bank|powerbank|battery|3c|domestic flight|liquids|lighter|充电宝|锂电池|国内航班|安检|打火机'],
  ['luggage', 'move', 'trip', 'Store or send your luggage', '寄存和寄送行李', 'luggage|left luggage|baggage storage|locker|suitcase|store bags|sf express|ship|寄存|行李寄|储物柜|顺丰|寄行李'],
  ['pay-daily', 'daily', 'qr', 'Pay, use cash and find an ATM', '付款、现金与取现', 'cash|atm|withdraw|change money|exchange money|card declined|credit card accepted|信用卡|刷卡|qr code|scan to pay|现金|取款|取现|换钱|刷不了|扫码'],
  ['food', 'daily', 'food', 'Order food without Chinese', '不会中文也能点餐', 'order food|menu|~restaurant|qr menu|meituan|delivery|street food|~spicy|breakfast|点餐|菜单|~餐馆|外卖|美团|小吃|早餐'],
  ['water', 'daily', 'help', 'Drinking water', '饮用水', 'tap water|drink water|drinking water|boiled water|bottled water|自来水|喝水|饮用水|开水|矿泉水'],
  ['toilets', 'daily', 'help', 'Find and use a toilet', '找厕所与用厕所', 'toilet|toilets|bathroom|restroom|squat|toilet paper|wc|washroom|厕所|卫生间|洗手间|蹲便|卫生纸'],
  ['tipping', 'daily', 'cash', 'Tipping and bargaining', '小费与砍价', 'tip|tips|tipping|service charge|bargain|haggle|小费|砍价|讲价|服务费'],
  ['sights', 'daily', 'landmark', 'Book sights with a passport', '用护照预约景点', 'book tickets|reserve|reservation|sold out|passport ticket|museum booking|mini program|scalper|预约|门票|约满|抢票|小程序|黄牛'],
  ['manners', 'daily', 'people', 'Manners, photos and drones', '礼仪、拍照与无人机', 'etiquette|manners|customs and culture|photograph|photo of people|drone|smoking|temple dress|queue|tattoo|礼仪|拍照|无人机|吸烟|禁忌|着装'],
  ['hotel', 'stay', 'bed', 'Check in, and if a hotel refuses you', '办理入住与被拒怎么办', 'hotel refuse|refused|foreigners not allowed|not accept foreigners|check in|check-in|deposit|酒店拒|不接待外宾|不能住|办理入住|押金'],
  ['register', 'stay', 'pin', 'Staying with friends or in a rental', '住朋友家或民宿', 'airbnb|friend house|stay with friends|police registration|register with police|homestay|rental apartment|民宿|朋友家|临时住宿登记|住宿登记|派出所登记'],
  ['pharmacy', 'health', 'plus', 'Pharmacies and seeing a doctor', '药店与看病', 'pharmacy|drugstore|chemist|hospital|clinic|doctor|sick|fever|dentist|insurance|ill|药店|医院|看病|发烧|生病|牙医|保险|买药'],
  ['numbers', 'health', 'phone', 'Numbers to call, and who speaks English', '求助电话与语言服务', 'hotline|phone number|12367|12345|12301|complaint|embassy|call police|热线|电话|投诉|大使馆|领事馆'],
  ['safety', 'health', 'alert', 'Safety, scams and traffic', '安全、骗局与交通', 'safe|safety|dangerous|scam|scams|crime|pickpocket|solo female|woman alone|women alone|at night|tea house|fake taxi|安全|危险|骗局|被骗|小偷|治安|女生独自|一个人安全|茶托|宰客'],
  ['altitude', 'health', 'alert', 'High altitude: Tibet, Qinghai and Yunnan', '高原反应：西藏、青海与云南', 'altitude|altitude sickness|oxygen|high elevation|tibet permit|高原|高反|缺氧|进藏函'],
  ['accessible', 'health', 'people', 'Children, older travellers and wheelchairs', '带孩子、老人与轮椅出行', 'wheelchair|accessible|disabled|stroller|pram|~kids|~children|elderly|seniors|~baby|轮椅|无障碍|婴儿车|带孩子|老人|母婴'],
  ['refund', 'leave', 'wallet', 'Get your sales tax back', '离境退税', 'tax refund|vat|tax free|refund tax|shopping refund|退税|离境退税|免税店'],
  ['extend', 'leave', 'calendar', 'Stay longer or change your exit date', '延长停留或更改离境时间', 'extend visa|visa extension|overstay|overstayed|stay longer|missed flight|extend stay|延期|续签|逾期|超期|误机'],
  ['departure', 'leave', 'plane', 'Your last day in China', '离开中国的最后一天', 'departure|leaving china|leave china|last day|go home|going home|fly home|离境|回国|离开中国|最后一天|出境'],
] as const satisfies readonly Row[];
export type KnowId = typeof knowIndex[number][0];
export const isKnowId = (id: string): id is KnowId => knowIndex.some(row => row[0] === id);

// A short word like "tip" must stand alone. Longer ones and Chinese can sit inside a sentence.
const latin = (key: string) => new RegExp('(?:^|[^a-z0-9])' + key.replace(/[-\s]+/g, '[-\\s]*') + '(?:s|es|ing)?(?=$|[^a-z0-9])', 'i');
const compiled = knowIndex.map(row => ({row, keys: row[5].split('|').map(entry => {
  // “~restaurant” is a weak hint: it appears in questions about tipping, menus and more.
  const weak = entry.startsWith('~'), key = weak ? entry.slice(1) : entry;
  return /^[\x00-\x7f]+$/.test(key) ? {length: weak ? 2 : key.length, test: latin(key)} : {length: weak ? 2 : key.length * 2.5, test: key};
})}));
/** The best articles for a question, strongest first. */
export function findKnowHow(text: string, limit = 4) {
  const q = text.normalize('NFKC').toLowerCase();
  if (q.trim().length < 2) return [];
  const typed = normalize(q);
  return compiled.map(({row, keys}) => {
    const hits = keys.filter(({test}) => typeof test === 'string' ? q.includes(test) : test.test(q)).map(k => k.length);
    // While someone is still typing, match the start of a title.
    const title = typed.length >= 3 && (normalize(row[3]).includes(typed) || normalize(row[4]).includes(typed)) ? 4 : 0;
    return {id: row[0] as KnowId, icon: row[2], title: [row[3], row[4]] as const, score: hits.length ? Math.max(...hits) + hits.length : title};
  }).filter(item => item.score > 0).sort((a, b) => b.score - a.score).slice(0, limit);
}
