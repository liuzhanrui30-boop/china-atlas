import {railLinks} from './partnerLinks';
import type {KnowId} from './knowHowIndex';
import type {Pair} from './entryCheck';

export type Article = {
  answer: Pair;           // The one thing to know, readable in five seconds.
  steps: readonly Pair[];
  say?: readonly (readonly [en: string, zh: string, pinyin: string])[];
  tool?: 'visa' | 'currency' | 'dietary' | 'emergency' | 'apps';
  links?: readonly (readonly [en: string, zh: string, url: string])[];
};
export const knowVerified = '2026-12-23';

export const knowHow: Record<KnowId, Article> = {
  'pay-setup': {
    answer: ['Install Alipay and WeChat, and link a bank card in both before you fly. Paying by phone is the normal way to pay almost everywhere.', '出发前安装支付宝和微信，两个都绑好银行卡。国内大多数地方首选手机支付。'],
    steps: [
      ['Download Alipay. Sign up with your own phone number, then open Account, Bank cards, and add a Visa, Mastercard, JCB, Diners Club or Discover card.', '下载支付宝，用自己的手机号注册，在“我的 → 银行卡”添加 Visa、Mastercard、JCB、大来或 Discover 卡。'],
      ['Do the passport check inside the app. It raises your limits and avoids blocks later.', '在应用内完成护照验证，可以提高限额，也避免之后被限制。'],
      ['Do the same in WeChat under Me, Services, Wallet. One app sometimes works when the other does not.', '在微信“我 → 服务 → 钱包”里同样操作一遍。一个不通时，另一个往往可用。'],
      ['Payments of ¥200 or less have no card fee. Above ¥200, a fee of about 3% applies to the whole amount.', '单笔 200 元及以下不收手续费，超过 200 元一般按全额收约 3%。'],
      ['Verified visitors can pay up to about US$5,000 at a time and US$50,000 a year. Your app or bank may set a lower limit.', '验证后单笔上限约 5,000 美元，一年约 5 万美元，应用或银行可能设得更低。'],
      ['Tell your bank you are travelling, and carry a second card plus ¥300 to ¥500 in cash.', '出行前告知银行，另备一张卡和 300 至 500 元现金。'],
    ],
    links: [['Official payment guide', '官方支付指南', 'https://english.www.gov.cn/2025special/bizexpatsinchina2025']],
  },
  internet: {
    answer: ['Google, Gmail, WhatsApp, Instagram, Facebook and YouTube do not open on Chinese Wi-Fi or a Chinese SIM. They usually work on roaming or a travel eSIM bought at home.', '在中国的 Wi-Fi 和本地 SIM 卡上打不开 Google、Gmail、WhatsApp、Instagram、Facebook 和 YouTube，用境外漫游或出发前买的旅行 eSIM 通常可以。'],
    steps: [
      ['Buy and install a travel eSIM before departure. Your phone must be unlocked and support eSIM. Many eSIM shops will not open once you are in China.', '出发前购买并安装旅行 eSIM，手机须无锁且支持 eSIM。许多 eSIM 商店入境后打不开。'],
      ['Keep your home SIM switched on for text messages. Travel eSIMs carry data only, and Alipay, DiDi and 12306 send codes by SMS.', '保留原 SIM 卡接收短信。旅行 eSIM 通常只有流量，而支付宝、滴滴和 12306 都要用短信验证码。'],
      ['Hotel Wi-Fi follows Chinese network rules, so switch to mobile data for blocked services.', '酒店 Wi-Fi 受国内网络限制，访问受限服务时请切回移动数据。'],
      ['Tell family how to reach you if messaging fails. WeChat works everywhere in China.', '提前告诉家人备用联系方式，微信在国内各地都能用。'],
      ['Use Amap or Apple Maps for directions. Google Maps is out of date in China and its pins can be hundreds of metres off.', '导航用高德地图或 Apple 地图。Google 地图在国内更新不及时，定位可能偏差几百米。'],
      ['A Chinese SIM is sold at carrier counters with your passport. Choose it if you need a local number for a longer stay.', '持护照可在运营商柜台办理本地 SIM 卡，停留较久、需要本地号码时再办。'],
    ],
    say: [['What is the Wi-Fi password?', '请问 Wi-Fi 密码是多少？', 'Qǐngwèn Wi-Fi mìmǎ shì duōshao?']],
  },
  'arrival-card': {
    answer: ['Fill in the free arrival card online in the days before you land. Visa-free visitors need it too.', '落地前几天在网上免费填写入境卡，免签旅客也要填。'],
    steps: [
      ['Use s.nia.gov.cn, the NIA 12367 app, or its mini program in Alipay or WeChat. Any site that asks for money is not official.', '使用 s.nia.gov.cn、移民局 12367 应用或其支付宝、微信小程序。要求付费的网站都不是官方渠道。'],
      ['Have your passport, flight number, first hotel address and departure plan ready.', '准备好护照、航班号、第一家酒店地址和离境安排。'],
      ['Save the confirmation. Paper cards and help desks are still available at the airport.', '保存确认页。机场仍有纸质卡和协助柜台。'],
      ['At the desk, hand over your passport, look at the camera and give fingerprints if asked. Answer simply: tourism, how long, and where you stay first.', '到柜台出示护照、配合拍照，按要求采集指纹。简单回答旅游、停留天数和第一站住哪里即可。'],
      ['Using 240-hour transit? Go to the transit counter, not the ordinary queue, and show your onward ticket.', '使用 240 小时过境免签时，请到过境免签柜台办理，并出示联程票。'],
    ],
    links: [['Official arrival card', '官方入境卡', 'https://s.nia.gov.cn/ArrivalCardFillingPC/']], tool: 'visa',
  },
  medicine: {
    answer: ['Bring your own medicines in the original boxes with a prescription. Ask the Chinese embassy first about strong painkillers, sedatives and ADHD medicines.', '自用药品保留原包装并带处方。强效止痛药、镇静药和多动症药物请先咨询中国使领馆。'],
    steps: [
      ['Carry a reasonable amount for your stay, plus a doctor’s letter in English. A Chinese translation helps.', '携带与停留时间相称的用量和英文医生证明，附中文翻译更好。'],
      ['Declare controlled medicines at customs. The amount is normally limited to one prescription.', '受管制药品须向海关申报，数量一般以一次处方量为限。'],
      ['Declare cash of ¥20,000 or more, or foreign cash worth US$5,000 or more.', '携带 2 万元及以上人民币现金，或等值 5,000 美元及以上外币须申报。'],
      ['You may bring 1.5 litres of alcohol over 12% and 400 cigarettes duty-free. Half that if you come from Hong Kong or Macao.', '可免税携带 12 度以上酒类 1.5 升和香烟 400 支，从港澳入境减半。'],
      ['Leave fresh fruit, meat, dairy and seeds at home.', '不要携带新鲜水果、肉类、奶制品和种子。'],
    ],
    links: [['Customs guide for passengers', '旅客通关指南', 'https://english.shanghai.gov.cn/en-CustomsImmigration/20231212/9a3c7f512d464e0798be3fc76c8dd6f2.html']],
  },
  pack: {
    answer: ['China uses 220 V, 50 Hz. Sockets take flat two-pin plugs and slanted three-pin plugs, so bring a small adapter.', '中国电压为 220V、50Hz，插座支持两脚扁插和三脚斜插，请带一个转换插头。'],
    steps: [
      ['US-style two-pin plugs without a ground pin usually fit. Check that your charger says 100–240 V.', '美式两脚扁插通常可以直接用，请确认充电器标有 100–240V。'],
      ['British, European and US three-pin plugs need an adapter. Hotels often lend one.', '英式、欧式和美式三脚插头需要转换器，酒店前台通常可以借。'],
      ['Bring a power bank with a clear 3C mark if you will fly inside China.', '要坐国内航班的话，请带有清晰 3C 标识的充电宝。'],
      ['Pack tissues, hand gel, comfortable shoes and a refillable bottle.', '带上纸巾、免洗洗手液、舒适的鞋和可续水的杯子。'],
      ['Keep your original passport with you every day. You need it for trains, hotels and many sights.', '护照原件每天随身带，坐火车、住酒店和进许多景点都要用。'],
      ['Save paper or offline copies of your passport, insurance and hotel addresses in Chinese.', '护照、保险和酒店中文地址各留一份纸质或离线副本。'],
    ],
  },
  seasons: {
    answer: ['Avoid Spring Festival, 1–5 May and 1–7 October if you can. Late April, late May, September and late October are the easiest weeks.', '尽量避开春节、5 月 1 日至 5 日和 10 月 1 日至 7 日。4 月下旬、5 月下旬、9 月和 10 月下旬最从容。'],
    steps: [
      ['In 2027, Spring Festival is 5–13 February, Labour Day 1–5 May and National Day 1–7 October.', '2027 年春节为 2 月 5 日至 13 日，劳动节 5 月 1 日至 5 日，国庆节 10 月 1 日至 7 日。'],
      ['Shorter 2027 breaks: 1–3 January, 3–5 April, 9 June and 15 September.', '2027 年短假：1 月 1 日至 3 日、4 月 3 日至 5 日、6 月 9 日和 9 月 15 日。'],
      ['If you travel then, book trains the minute they open, 15 days ahead, and stay longer in fewer cities.', '若必须在假期出行，提前 15 天车票一开售就订，少换城市、多住几晚。'],
      ['School holidays in July and August are hot and full of families. Start early and rest at midday.', '7 月和 8 月是暑假，天气热、家庭游客多，宜早出发、中午休息。'],
      ['Many museums close on Mondays, but often open on public holidays. Check the venue’s notice.', '许多博物馆周一闭馆，但遇法定节假日常照常开放，请看场馆公告。'],
    ],
    links: [['Official 2027 holiday notice (Chinese)', '2027 年放假安排', 'https://www.gov.cn/zhengce/content/202611/content_7085101.htm']],
  },
  airport: {
    answer: ['Follow signs for the metro or the official taxi queue. Never follow someone who offers you a ride in the hall.', '跟着地铁或正规出租车指示牌走，不要跟大厅里主动揽客的人走。'],
    steps: [
      ['Before you leave the terminal, connect to your eSIM or airport Wi-Fi and open your saved hotel address in Chinese.', '出航站楼前连上 eSIM 或机场 Wi-Fi，打开保存好的酒店中文地址。'],
      ['Metro or airport trains are cheapest and avoid traffic. Most stop at around 22:30 to 23:00.', '地铁和机场快线最便宜，也不堵车，多数在 22:30 至 23:00 左右停运。'],
      ['Official taxis use the meter and take phone payment or cash. Show the driver the Chinese address.', '正规出租车按表计价，可手机支付或付现金，把中文地址给司机看即可。'],
      ['For DiDi, go to the marked ride-hailing pick-up area and match the number plate.', '叫滴滴请到网约车上客区，核对车牌再上车。'],
      ['Landing late or with children? Book an airport transfer through your hotel in advance.', '深夜抵达或带孩子时，可提前请酒店安排接机。'],
    ],
    say: [['Please take me to this address.', '请送我到这个地址。', 'Qǐng sòng wǒ dào zhège dìzhǐ.'], ['Please use the meter.', '请打表。', 'Qǐng dǎbiǎo.']],
  },
  metro: {
    answer: ['Beijing, Shanghai, Chengdu, Guangzhou and Shenzhen let you tap a foreign contactless card at the gate. Everywhere else, use the ride code in Alipay.', '北京、上海、成都、广州和深圳的地铁闸机可直接刷境外非接触银行卡，其他城市用支付宝乘车码。'],
    steps: [
      ['In Guangzhou, use only the gates that show card logos. Tap the same card in and out.', '广州只有贴了卡组织标识的闸机可用。进出站请刷同一张卡。'],
      ['In Alipay, open Transport, choose the city, and get the metro code. Switch the city each time you move.', '支付宝打开“出行”，选择城市并领取乘车码，换城市时要重新选择。'],
      ['Ticket machines have an English button. Fares are usually ¥2 to ¥10.', '售票机有英文选项，票价一般为 2 至 10 元。'],
      ['Every station has a bag scan. Carry drinks where you can show them, and leave knives at the hotel.', '每个车站都有安检，饮料放在方便出示的位置，刀具请留在酒店。'],
      ['Avoid 7:30–9:30 and 17:00–19:00 with luggage. Last trains often leave between 22:30 and 23:30.', '带行李请避开 7:30 至 9:30 和 17:00 至 19:00，末班车多在 22:30 至 23:30 之间。'],
    ],
    say: [['Which exit should I take?', '请问走哪个出口？', 'Qǐngwèn zǒu nǎge chūkǒu?']],
  },
  ride: {
    answer: ['DiDi works in English with a foreign phone number and card. Open the DiDi app, or find it inside Alipay.', '滴滴有英文界面，支持境外手机号和银行卡，可用独立应用或在支付宝里打开。'],
    steps: [
      ['Paste your destination in Chinese. Check that the pin sits at the right gate or entrance.', '粘贴中文目的地，确认定位在正确的门或入口。'],
      ['Match the number plate before you get in. The driver may ask for the last four digits of your phone number.', '上车前核对车牌，司机可能会问手机尾号后四位。'],
      ['Drivers may call or message in Chinese. Use the in-app translation, or send “I am at the pick-up point”.', '司机可能用中文来电或发消息，可用应用内翻译，或发送“我在上车点”。'],
      ['Street taxis are fine too. Ask for the meter and pay by Alipay, WeChat or cash.', '也可以路边打车，请司机打表，用支付宝、微信或现金付款。'],
      ['Rush hour and rain mean long waits. The metro is often faster.', '早晚高峰和下雨时等待较久，地铁往往更快。'],
    ],
    say: [['I am at the pick-up point.', '我在上车点。', 'Wǒ zài shàngchē diǎn.'], ['Please stop here.', '请在这里停车。', 'Qǐng zài zhèlǐ tíngchē.']],
  },
  trains: {
    answer: ['Buy on 12306, the official railway app, in English with your passport. Tickets open 15 days ahead and there is no paper ticket to collect.', '用铁路官方应用 12306（有英文版）凭护照购票，提前 15 天开售，无需取纸质票。'],
    steps: [
      ['Register before you travel. Passport checks can be instant or take 3 to 5 working days. If it fails, a station ticket window can verify you.', '出发前先注册。护照核验可能即时通过，也可能需要 3 至 5 个工作日；未通过可到车站窗口核验。'],
      ['Type your name exactly as in the passport, including middle names. Trip.com also sells tickets, for a fee.', '姓名须与护照完全一致，包括中间名。Trip.com 也可代购，会收服务费。'],
      ['Check the station name. Beijing, Shanghai and most big cities have several stations far apart.', '核对车站名称，北京、上海等大城市有多个相距很远的车站。'],
      ['Arrive 45 to 60 minutes early for your first train. Boarding gates close about 5 minutes before departure.', '第一次乘车请提前 45 至 60 分钟到站，发车前约 5 分钟停止检票。'],
      ['Scan your original passport at the gate. If the reader fails, use the staffed gate at the side.', '在闸机刷护照原件，识别不了就走旁边的人工通道。'],
      ['Second class is comfortable for most trips. Large suitcases go behind the last row or by the doors.', '二等座已足够舒适，大行李可放在最后一排后面或车门旁。'],
    ],
    say: [['Where is the staffed gate?', '请问人工检票口在哪里？', 'Qǐngwèn réngōng jiǎnpiàokǒu zài nǎlǐ?']],
    links: [['12306 in English', '12306 英文版', railLinks.guide]],
  },
  flights: {
    answer: ['On flights inside China, a power bank needs a clear 3C mark, must be 100 Wh or less, and stays in your hand luggage. Others are taken away at security.', '国内航班只允许携带有清晰 3C 标识、100Wh 以内的充电宝，并须随身携带，不符合的会在安检被收走。'],
    steps: [
      ['100 Wh is about 27,000 mAh. Between 100 and 160 Wh you need the airline’s approval, and no more than two.', '100Wh 约等于 27,000 毫安时。100 至 160Wh 须航空公司同意，最多两个。'],
      ['Foreign power banks often have no 3C mark. Buy one in China for about ¥100, or rent one from a street stand.', '国外买的充电宝往往没有 3C 标识，可在国内花约 100 元买一个，或租用共享充电宝。'],
      ['Do not use or charge it during the flight.', '飞行途中不要使用或给充电宝充电。'],
      ['High-speed trains also limit power banks to 100 Wh with readable markings.', '高铁同样要求充电宝不超过 100Wh 且标识清楚。'],
      ['Lighters and matches are not allowed on planes at all.', '打火机和火柴完全不能带上飞机。'],
      ['Reach the airport two hours early and check in with your passport.', '提前两小时到机场，持护照办理登机。'],
    ],
  },
  luggage: {
    answer: ['Leave bags at your hotel before check-in or after check-out. It is free almost everywhere.', '入住前和退房后都可以把行李放在酒店，基本免费。'],
    steps: [
      ['Big railway stations have a left-luggage counter or lockers. Look for 行李寄存. Expect ¥10 to ¥40 a day.', '大火车站有寄存柜台或储物柜，标识为“行李寄存”，每天约 10 至 40 元。'],
      ['Lockers may need a Chinese phone number. The staffed counter is easier with a passport.', '储物柜可能需要国内手机号，用护照在人工柜台寄存更方便。'],
      ['Changing cities often? Ask the hotel to send a suitcase ahead with SF Express, usually next day or the day after.', '频繁换城市时，可请酒店用顺丰把行李寄到下一站，通常次日或隔日到。'],
      ['Do not send passports, power banks, medicines or valuables.', '不要寄送护照、充电宝、药品和贵重物品。'],
      ['Many museums and temples will not let suitcases in.', '许多博物馆和寺庙不允许带行李箱进入。'],
    ],
    say: [['Can I leave my luggage here?', '我可以把行李寄存在这里吗？', 'Wǒ kěyǐ bǎ xíngli jìcún zài zhèlǐ ma?']],
  },
  'pay-daily': {
    answer: ['Open Alipay or WeChat. Either scan the shop’s code, or show your own payment code to be scanned.', '打开支付宝或微信，扫商家的收款码，或出示自己的付款码。'],
    steps: [
      ['If a payment fails, try the other app, then a smaller amount, then cash. Check your bank messages before paying twice.', '付款失败时，先换另一个应用，再试较小金额，最后用现金。重复付款前先看银行通知。'],
      ['Shops must accept cash, though small ones may lack change. Keep ¥10 and ¥20 notes.', '商家应当接受现金，但小店可能找不开，请备些 10 元和 20 元。'],
      ['Withdraw yuan at ATMs of Bank of China, ICBC or other large banks that show your card’s logo. Limits are often ¥2,500 to ¥3,000 each time.', '在中国银行、工商银行等有你的卡组织标识的 ATM 取现，每次上限多为 2,500 至 3,000 元。'],
      ['When a machine offers to charge in your own currency, choose yuan.', '机器询问用本国货币还是人民币结算时，请选人民币。'],
      ['Foreign cards work at international hotels and big malls. Do not expect them in cafés, taxis or markets.', '国际酒店和大型商场可以刷外卡，小餐馆、出租车和市场通常不行。'],
      ['A real refund never needs you to scan a stranger’s code.', '真正的退款不会要求你扫陌生人的二维码。'],
    ],
    say: [['Can I pay in cash?', '可以付现金吗？', 'Kěyǐ fù xiànjīn ma?'], ['Please scan my code.', '请扫我的付款码。', 'Qǐng sǎo wǒ de fùkuǎnmǎ.']], tool: 'currency',
  },
  food: {
    answer: ['Point at pictures. Many tables have a QR code that opens the menu: scan it with WeChat or Alipay and pay there.', '看图点菜即可。许多餐桌上有二维码，用微信或支付宝扫码就能点餐付款。'],
    steps: [
      ['Take a photo of the menu and use translation in this app or your phone.', '拍下菜单，用本应用或手机翻译。'],
      ['Order one dish per person plus one to share, and rice separately.', '每人点一道菜，再多点一道一起吃，米饭另点。'],
      ['Locals eat lunch around 11:30–13:00 and dinner around 17:30–19:30. Many kitchens close by 21:00.', '当地午餐多在 11:30 至 13:00，晚餐在 17:30 至 19:30，许多厨房 21:00 前收工。'],
      ['Say “not spicy” clearly in Sichuan, Chongqing, Hunan and Guizhou. Mild there is still hot.', '在四川、重庆、湖南和贵州要明确说不要辣，那里的微辣依然很辣。'],
      ['Choose busy stalls that cook in front of you. Show an allergy card if you need one.', '选人多、现做的摊位，有过敏请出示中文过敏卡。'],
      ['Delivery apps such as Meituan are mostly in Chinese. Ask the hotel desk to order with you.', '美团等外卖应用以中文为主，可请酒店前台帮忙下单。'],
    ],
    say: [['Not spicy, please.', '请不要放辣。', 'Qǐng bú yào fàng là.'], ['I would like this one.', '我要这个。', 'Wǒ yào zhège.'], ['The bill, please.', '请结账。', 'Qǐng jiézhàng.']], tool: 'dietary',
  },
  water: {
    answer: ['Do not drink tap water. Boil it, or buy bottled water for about ¥2.', '不要直接喝自来水，请烧开后再喝，或花约 2 元买瓶装水。'],
    steps: [
      ['Hotel rooms have a kettle and usually free bottled water. Tap water is fine for brushing teeth.', '酒店房间有电热水壶，通常也提供免费瓶装水。自来水可以用来刷牙。'],
      ['Stations, airports and trains have free hot water taps. Bring a bottle that can take boiling water.', '车站、机场和火车上有免费开水，请带耐热的水杯。'],
      ['Restaurants serve hot water or tea by default. Ask for cold water if you want it.', '餐厅默认提供热水或茶，想喝凉的可以说明。'],
    ],
    say: [['Where can I get drinking water?', '请问哪里有饮用水？', 'Qǐngwèn nǎlǐ yǒu yǐnyòngshuǐ?'], ['Cold water, please.', '请给我冰水。', 'Qǐng gěi wǒ bīngshuǐ.']],
  },
  toilets: {
    answer: ['Public toilets are free and easy to find in metro stations, malls and parks. Always carry tissues.', '公共厕所免费，地铁站、商场和公园里都有，请随身带纸巾。'],
    steps: [
      ['Search 公共厕所 in Amap to see the nearest one.', '在高德地图搜索“公共厕所”查看最近的位置。'],
      ['Many are squat toilets. Malls, hotels and airports have seated ones, and the accessible cubicle is usually seated.', '许多是蹲便，商场、酒店和机场有马桶，无障碍隔间一般也是马桶。'],
      ['Put paper in the bin when there is a sign or a bin beside you.', '看到提示或旁边有纸篓时，请把纸扔进纸篓。'],
      ['男 means men. 女 means women.', '男厕标“男”，女厕标“女”。'],
    ],
    say: [['Where is the toilet?', '请问厕所在哪里？', 'Qǐngwèn cèsuǒ zài nǎlǐ?'], ['Do you have toilet paper?', '请问有卫生纸吗？', 'Qǐngwèn yǒu wèishēngzhǐ ma?']],
  },
  tipping: {
    answer: ['Do not tip in restaurants, taxis or hotels in mainland China. Nobody expects it.', '中国内地的餐厅、出租车和酒店都不需要给小费。'],
    steps: [
      ['Upmarket restaurants and hotels may add a 10% to 15% service charge to the bill.', '高档餐厅和酒店可能会在账单中加收 10% 至 15% 的服务费。'],
      ['Private guides and drivers who work with foreign visitors welcome a tip, but it is your choice.', '为外国游客服务的私人导游和司机会乐意接受小费，但并非必须。'],
      ['In Hong Kong, restaurants usually add 10%. Leaving small change is enough.', '香港餐厅通常已加一服务费，留些零钱即可。'],
      ['Bargain at souvenir markets, politely. Shops, malls and restaurants have fixed prices.', '纪念品市场可以礼貌讲价，商店、商场和餐厅明码标价。'],
    ],
    say: [['Can it be cheaper?', '可以便宜一点吗？', 'Kěyǐ piányi yìdiǎn ma?']],
  },
  sights: {
    answer: ['Reserve famous sights before you travel, with the same passport you will carry. Many sell no tickets at the door.', '热门景点请提前用随身携带的护照预约，许多地方现场不售票。'],
    steps: [
      ['Open the sight in this app to see how far ahead to book and the official link.', '在本应用打开景点页，可查看提前几天预约和官方入口。'],
      ['Mini programs in WeChat and Alipay often accept passports. Choose 护照 or “other documents” as the ID type.', '微信和支付宝小程序多数支持护照，证件类型选“护照”或“其他证件”。'],
      ['No Chinese phone number? Use the English website, Trip.com, or ask your hotel to book.', '没有国内手机号时，可用英文官网、Trip.com，或请酒店代订。'],
      ['Sold out? Check again the evening before, when cancelled places return.', '约满时可在前一晚再看，退票会重新放出。'],
      ['At the gate, foreign visitors often use the staffed lane. Bring the original passport.', '入场时外国游客常走人工通道，请带护照原件。'],
      ['Do not buy from people outside the gate.', '不要向门口的陌生人买票。'],
    ],
    say: [['I booked with my passport.', '我用护照预约了。', 'Wǒ yòng hùzhào yùyuē le.']],
  },
  manners: {
    answer: ['Be relaxed and polite. Ask before photographing people, and never film the military, police or border control.', '放松、礼貌即可。拍人前先问一声，不要拍摄军事设施、警察和边检。'],
    steps: [
      ['Some people may ask for a photo with you. Smile and say yes, or decline kindly.', '有人可能想和你合影，可以微笑答应，也可以礼貌拒绝。'],
      ['In temples, cover shoulders and knees, step over the threshold and do not point at statues.', '进寺庙请遮住肩膀和膝盖，跨过门槛，不要用手指佛像。'],
      ['Drones must be registered, and city centres and airports are no-fly zones. Leave yours at home unless you have checked.', '无人机须实名登记，市中心和机场禁飞，没有查清规定就不要带。'],
      ['Smoking is banned indoors in many cities. Look for signs.', '许多城市室内禁烟，请留意标识。'],
      ['Queues and crossings move quickly. Watch for silent electric scooters, even on the pavement.', '排队和过马路节奏较快，留意安静的电动车，人行道上也有。'],
      ['Avoid political debates with people you have just met.', '与初次见面的人尽量避免争论政治话题。'],
    ],
    say: [['May I take a photo of you?', '我可以给您拍张照吗？', 'Wǒ kěyǐ gěi nín pāi zhāng zhào ma?']],
  },
  hotel: {
    answer: ['Hotels should not turn you away for being foreign. A 2024 government notice says so. If one does, stay calm, show the message below, and call 12345.', '酒店不应以没有接待外宾资质为由拒绝外国旅客，2024 年已有政府通知明确。遇到时请冷静出示下方中文，或拨打 12345。'],
    steps: [
      ['Every guest shows an original passport. The desk copies it and registers you with the police.', '每位住客都要出示护照原件，前台会复印并向公安登记。'],
      ['A deposit of ¥100 to ¥500 is common. Keep the receipt.', '常见押金为 100 至 500 元，请保留收据。'],
      ['Before booking a small hotel, message them: “Can foreigners stay here?”', '预订小酒店前先发消息确认能否接待外国人。'],
      ['If the desk does not know how to register a passport, ask them to call the local police station. They can do it.', '前台不会登记护照时，请他们联系当地派出所，可以办理。'],
      ['Still refused? Contact the booking site for another hotel and a refund, and call 12345 or 12367.', '仍被拒绝时，请联系预订平台换酒店并退款，同时拨打 12345 或 12367。'],
    ],
    say: [['Can foreigners stay here?', '请问可以接待外国人入住吗？', 'Qǐngwèn kěyǐ jiēdài wàiguórén rùzhù ma?'],
      ['The rules let foreigners stay in hotels. Please help me register with my passport.', '按照国家规定，酒店不能以没有涉外资质为由拒绝接待外国人。请用护照帮我登记，谢谢。', 'Ànzhào guójiā guīdìng, jiǔdiàn bù néng yǐ méiyǒu shèwài zīzhì wéi yóu jùjué jiēdài wàiguórén. Qǐng yòng hùzhào bāng wǒ dēngjì, xièxie.']],
    links: [['The 2024 notice (Chinese)', '2024 年通知原文', 'https://www.gov.cn/zhengce/zhengceku/202407/content_6964443.htm']],
  },
  register: {
    answer: ['If you do not stay in a hotel, register your address with the police within 24 hours of arriving.', '不住酒店时，须在到达后 24 小时内向公安机关登记住宿。'],
    steps: [
      ['Go to the police station nearest the home with your passport and your host. It is free.', '带护照与房东或朋友一起到住处附近的派出所办理，不收费。'],
      ['Seven regions offer it online in a trial: Hebei, Liaoning, Zhejiang, Hubei, Guangxi, Chongqing and Sichuan.', '河北、辽宁、浙江、湖北、广西、重庆和四川已试点网上登记。'],
      ['For a rental flat, ask the host to confirm in writing that they accept foreign guests and will help you register.', '住民宿时，请房东书面确认接待外国客人并协助登记。'],
      ['Keep the slip. You may need it to extend your stay or replace a passport.', '保留登记单，延期或补办护照时可能用到。'],
    ],
    say: [['I need to register my temporary stay.', '我要办理临时住宿登记。', 'Wǒ yào bànlǐ línshí zhùsù dēngjì.']],
    links: [['Online registration trial', '网上登记试点', 'https://en.nia.gov.cn/n147418/n147463/c197328/content.html']],
  },
  pharmacy: {
    answer: ['For small problems, look for a green cross and 药店. For anything serious, call 120 or take a taxi to a large public hospital.', '小毛病找有绿十字和“药店”标识的药店，严重情况请拨打 120 或打车去大型公立医院。'],
    steps: [
      ['Show the pharmacist your symptoms in Chinese with Translation in this app. Bring the generic name of any medicine you take.', '用本应用的翻译把症状给药师看，常用药请带通用名。'],
      ['Hospitals ask for your passport and payment first. Go to registration, 挂号, then see the doctor.', '医院需先出示护照并缴费，先到“挂号”处，再去看医生。'],
      ['Beijing, Shanghai, Guangzhou and other big cities have international clinics with English-speaking staff. They cost more.', '北京、上海、广州等大城市有英语服务的国际诊所，费用更高。'],
      ['Keep every receipt and the medical report for your insurer. Buy travel insurance before you leave home.', '保留全部收据和病历供保险理赔，出发前请先买好旅行保险。'],
      ['An ambulance may not have English speakers. Ask hotel staff or a passer-by to call.', '救护车可能没有英语服务，可请酒店员工或路人帮忙拨打。'],
    ],
    say: [['I need to see a doctor.', '我需要看医生。', 'Wǒ xūyào kàn yīshēng.'], ['Where is the nearest pharmacy?', '请问最近的药店在哪里？', 'Qǐngwèn zuìjìn de yàodiàn zài nǎlǐ?']], tool: 'emergency',
  },
  numbers: {
    answer: ['Police 110, ambulance 120, fire 119. For visas and entry call 12367, which answers in English and four other foreign languages.', '报警 110，急救 120，火警 119。签证和出入境咨询拨打 12367，提供英语等五种外语服务。'],
    steps: [
      ['12367 is the national immigration line: Chinese, English, French, Russian, Japanese and Korean.', '12367 是国家移民管理局热线，提供中、英、法、俄、日、韩六种语言。'],
      ['12345 is the city help line for refunds, refused hotels and disputes. Large cities have English speakers.', '12345 是城市政务热线，可处理退款、酒店拒客和纠纷，大城市有英语服务。'],
      ['12306 is the railway line. Calls are easier from a Chinese number, so ask your hotel if yours does not connect.', '12306 是铁路客服。境外号码打不通时，可请酒店代拨。'],
      ['Save your embassy’s emergency number before you fly.', '出发前存好本国驻华使领馆的紧急电话。'],
    ],
    tool: 'emergency',
  },
  safety: {
    answer: ['Violent crime against visitors is rare and streets are busy late into the night. Watch for traffic and a few well-known tourist scams.', '针对游客的暴力犯罪很少，街上到深夜也很热闹。要留意的是交通和几种常见的游客骗局。'],
    steps: [
      ['Say no if a friendly stranger invites you to a tea house, an art show or a bar. The bill can reach thousands of yuan.', '陌生人热情邀请去茶馆、画展或酒吧，请直接谢绝，账单可能高达数千元。'],
      ['At airports and stations, ignore people offering a taxi. Use the official queue or DiDi, and check the plate.', '机场和车站不理会拉客的人，走正规出租车候车区或用滴滴，并核对车牌。'],
      ['Look both ways, even on a green light. Turning cars and silent electric scooters may not stop.', '绿灯时也要左右看，转弯的车和安静的电动车可能不会停。'],
      ['Keep your passport and phone in a front pocket in crowds, and carry a photo of the passport page.', '人多时把护照和手机放在前侧口袋，另存一张护照照片。'],
      ['Travelling alone is common, women included. Share your ride from the DiDi app and choose a hotel near a metro stop.', '独自旅行很常见，女性也一样。可在滴滴里分享行程，并选地铁站附近的酒店。'],
      ['Call 110 for the police. If you pay too much, keep the receipt and call 12345.', '报警拨 110。被多收钱请留好凭证，拨打 12345 投诉。'],
    ],
    say: [['No, thank you.', '不用了，谢谢。', 'Búyòng le, xièxie.'], ['Please call the police.', '请帮我报警。', 'Qǐng bāng wǒ bàojǐng.']],
    tool: 'emergency',
  },
  altitude: {
    answer: ['Lhasa is at 3,650 m. Rest on the first day, drink water, skip alcohol, and go down and see a doctor if you feel worse.', '拉萨海拔约 3,650 米。第一天多休息、多喝水、不喝酒，症状加重请下撤并就医。'],
    steps: [
      ['Ask your doctor before travelling if you have a heart or lung condition or are pregnant.', '有心肺疾病或怀孕，请先咨询医生。'],
      ['Climb slowly. Xining at 2,260 m or Lijiang at 2,400 m are good places to spend a night first.', '循序升高海拔，可先在西宁（2,260 米）或丽江（2,400 米）住一晚。'],
      ['Headache and poor sleep are common. Confusion, breathlessness at rest or a wet cough are emergencies: call 120.', '头痛和睡不好较常见。意识混乱、静息时气喘或咳痰带水声属于急症，请立即拨打 120。'],
      ['Every foreign visitor to Tibet needs a Tibet Travel Permit and a tour with a licensed agency. Apply 20 to 30 days ahead.', '外国旅客进藏须办理进藏函并由有资质的旅行社安排，请提前 20 至 30 天申请。'],
      ['Cable cars on Jade Dragon Snow Mountain reach about 4,500 m. Bring a warm layer and turn back if you feel dizzy.', '玉龙雪山索道可到约 4,500 米，请带保暖衣物，头晕就及时返回。'],
    ],
    say: [['I feel unwell from the altitude.', '我有高原反应。', 'Wǒ yǒu gāoyuán fǎnyìng.']],
  },
  accessible: {
    answer: ['Museums, metros and high-speed trains are mostly manageable with a wheelchair or pram. Old towns, temples and mountains have many steps.', '博物馆、地铁和高铁大多方便轮椅和婴儿车通行，古镇、寺庙和山区台阶较多。'],
    steps: [
      ['Children under 6 ride high-speed trains free without their own seat. From 6 to 13 they pay half. Bring each child’s passport.', '6 岁以下儿童不占座免费乘高铁，6 至 13 岁半价，请带好每个孩子的护照。'],
      ['Many sights are free or half price for children and people over 60 or 65. Show the passport at the staffed window.', '许多景点对儿童和 60 或 65 岁以上老人免费或半价，请在人工窗口出示护照。'],
      ['Ask at the station service desk for a wheelchair or boarding help, best a day ahead through 12306.', '可在车站服务台借轮椅或申请协助进站，最好提前一天通过 12306 预约。'],
      ['Choose hotels with a lift near a metro station with a lift. Ask for a photo of the bathroom.', '选择有电梯且靠近有电梯地铁站的酒店，并请酒店发浴室照片确认。'],
      ['Mother and baby rooms, 母婴室, are in airports, stations and malls.', '机场、车站和商场设有母婴室。'],
      ['Tell Helper “with my parents, not too tiring” to get a slower plan.', '可以告诉小助手“带父母，不要太累”，会排出更轻松的行程。'],
    ],
    say: [['Is there a lift?', '请问有电梯吗？', 'Qǐngwèn yǒu diàntī ma?'], ['Please lend me a wheelchair.', '请借我一辆轮椅。', 'Qǐng jiè wǒ yí liàng lúnyǐ.']],
  },
  refund: {
    answer: ['Spend ¥200 or more in one “Tax Free” shop on the same day and you can claim about 9% back when you leave.', '同一天在同一家“离境退税”商店消费满 200 元，离境时可退约 9%。'],
    steps: [
      ['You qualify if you have stayed in China no more than 183 days in a row.', '在中国连续停留不超过 183 天即可申请。'],
      ['Show your passport and ask for a tax refund form when you pay. Some shops refund on the spot against a card guarantee.', '付款时出示护照并索取退税申请单，部分商店可刷卡担保后当场退税。'],
      ['Keep the goods unused, and leave within 90 days of buying them. For an on-the-spot refund, leave within 28 days.', '商品须未使用，并在购买后 90 天内离境，即买即退须在 28 天内离境。'],
      ['At the airport, go to the customs refund desk before you check your bags. Bring the goods, form, receipt and passport.', '在机场先到海关退税柜台验货，再托运行李，并带好商品、申请单、发票和护照。'],
      ['Collect the money after security, by card, Alipay or cash. Cash is limited to ¥20,000. Allow an extra hour.', '安检后领取退款，可退到银行卡、支付宝或领取现金，现金上限 2 万元。请多留一小时。'],
    ],
    say: [['Do you offer tax refunds for foreigners?', '请问可以办理离境退税吗？', 'Qǐngwèn kěyǐ bànlǐ líjìng tuìshuì ma?']],
  },
  extend: {
    answer: ['Do not overstay. If you need more time, go to the local Exit-Entry office before your permitted stay ends.', '不要逾期停留。需要更多时间时，请在停留期满前到当地出入境管理部门办理。'],
    steps: [
      ['Count the days. Your entry stamp or sticker shows the last date. Overstaying brings fines and can affect later visits.', '算好天数，入境章或贴纸上有最后日期。逾期会被罚款，并可能影响以后入境。'],
      ['For a visa extension, apply at least 7 days before it ends. Bring your passport, hotel registration, photo and reason.', '签证延期至少提前 7 天申请，带护照、住宿登记、照片和理由说明。'],
      ['A 240-hour transit stay is not normally extended. If a flight is cancelled or you are ill, call 12367 at once and keep proof.', '240 小时过境免签一般不能延期。航班取消或生病时请立即拨打 12367，并保留证明。'],
      ['Leaving for Hong Kong or Macao ends your mainland stay. Coming back is a new entry with its own rules.', '前往香港或澳门即结束内地停留，返回时按新的入境重新审核。'],
    ],
    links: [['Immigration service', '移民管理局服务', 'https://en.nia.gov.cn/']],
  },
  departure: {
    answer: ['Be at the airport three hours early. Border control and tax refunds both take time.', '请提前三小时到机场，边检和退税都需要时间。'],
    steps: [
      ['The day before, check your terminal, book your ride, and finish hotel deposits and refunds.', '前一天确认航站楼、预约车辆，并办好酒店押金和各项退款。'],
      ['Claim a tax refund at customs before you check your bags.', '要退税请先到海关验核，再托运行李。'],
      ['Put power banks in your cabin bag. Pack liquids over 100 ml in your suitcase.', '充电宝放随身行李，超过 100 毫升的液体放托运行李。'],
      ['Spend or exchange leftover yuan. You can carry up to ¥20,000 in cash out without declaring it.', '用掉或兑换剩余人民币，携带 2 万元以内现金出境无需申报。'],
      ['Antiques and ivory need permits or are banned. Keep receipts for art and jewellery.', '文物须有许可，象牙禁止携带。艺术品和首饰请保留收据。'],
      ['Turn off automatic payments in DiDi and Alipay if you will not use them again.', '不再使用时，关闭滴滴和支付宝的自动扣款。'],
    ],
  },
};
