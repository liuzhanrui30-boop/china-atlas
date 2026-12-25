import type {AddedCityId,City,CityId,Dish,Hotel} from './catalogTypes';
import {bookingSearch} from './partnerLinks';

type DishRow = [Dish['name'], Dish['chinese'], Dish['pinyin'], Dish['description'], Dish['spice']];
type HotelRow = [Hotel['area'], Hotel['example'], Hotel['detail']];
const tiers = ['Value', 'Comfort', 'Premium'] as const;

function guide(bestSeason: string, vibe: string[], insiderTips: string[], dishes: DishRow[], hotels: [HotelRow, HotelRow, HotelRow]) {
  return {
    bestSeason, vibe, insiderTips,
    dishes: dishes.map(([name, chinese, pinyin, description, spice]) => ({ name, chinese, pinyin, description, spice })),
    hotels: hotels.map(([area, example, detail], index) => ({
      tier: tiers[index]!, area, example, detail, url: bookingSearch(example),
    })),
  };
}

export const cityGuide = {
  beijing: guide("April–May or September–October", ["Hutongs","Palaces","Great Wall"], [
    "Book the Palace Museum the week before and build the day around the Meridian Gate entry.",
    "Walk from the Drum Tower towards Shichahai before the dinner crowd arrives.",
    "Give Mutianyu its own day and book the ride back while planning the outbound trip.",
  ], [
    ["Peking duck","北京烤鸭","běijīng kǎoyā","Crisp duck skin and sliced meat, wrapped with scallions and sweet bean sauce.","None"],
    ["Zhajiang noodles","炸酱面","zhájiàngmiàn","Wheat noodles tossed with fermented bean and minced pork sauce and cucumber.","None"],
    ["Copper-pot lamb","铜锅涮羊肉","tóngguō shuàn yángròu","Thin lamb slices cooked at the table and dipped in sesame paste.","None"],
  ], [
    ["Dongcheng","Ibis Beijing Tiantandongmen Hotel","Metro access for the Temple of Heaven."],
    ["Wangfujing","Novotel Beijing Peace","Central for the imperial sights."],
    ["Wangfujing","The Peninsula Beijing","A central base with staffed concierge support."],
  ]),
  xian: guide("March–May or September–November", ["Ancient capital","Hand-pulled noodles","City walls"], [
    "Start at Pit 1 early, then slow down around the smaller pits and galleries.",
    "Explore Dapiyuan around breakfast before the main Muslim Quarter lane fills.",
    "Walk one stretch of the wall at sunset and exit at a gate near dinner.",
  ], [
    ["Roujiamo","肉夹馍","ròujiāmó","Braised chopped meat stuffed into a toasted wheat bun. Ask whether it is pork or beef.","None"],
    ["Biangbiang noodles","油泼扯面","yóupō chěmiàn","Wide wheat ribbons tossed with hot oil, chilli and garlic.","Spicy"],
    ["Lamb paomo","羊肉泡馍","yángròu pàomó","Torn flatbread and glass noodles simmered in lamb broth.","None"],
  ], [
    ["Bell Tower","Holiday Inn Express Xi’an Bell Tower","Walk to old-city food lanes."],
    ["Bell Tower","Novotel Xi’an The Bell Tower","Useful metro access for cross-town trips."],
    ["Qujiang","The Westin Xi’an","Walk to Tang-style evening promenades."],
  ]),
  shanghai: guide("April–May or October–November", ["Skyline","Lane houses","Local snacks"], [
    "Walk north of Waibaidu Bridge for more space and a view back towards the Bund.",
    "Ride a regular river ferry around dusk for changing skyline views.",
    "Double-check which Shanghai Museum building has your exhibition.",
  ], [
    ["Soup dumplings","小笼包","xiǎolóngbāo","Steamed dumplings with pork and hot broth inside.","None"],
    ["Pan-fried pork buns","生煎包","shēngjiānbāo","Juicy pork buns with a crisp skillet-fried base.","None"],
    ["Scallion-oil noodles","葱油拌面","cōngyóu bànmiàn","Wheat noodles tossed in caramelised scallion oil and soy sauce.","None"],
  ], [
    ["Huangpu","Campanile Shanghai Bund Hotel","Walk to the Bund and Yu Garden area."],
    ["People’s Square","Radisson Blu Hotel Shanghai New World","Convenient metro interchange."],
    ["Jing’an","The Portman Ritz-Carlton Shanghai","Good for cafés and west-side neighbourhoods."],
  ]),
  suzhou: guide("March–May or October–November", ["Canals","Classical gardens","Broth noodles"], [
    "Choose one major garden at opening and leave time to sit by the pond.",
    "Turn off Pingjiang Road onto a small bridge before the café queues build.",
    "Use Suzhou Railway Station for the old town when your train offers it.",
  ], [
    ["Squirrel-cut mandarin fish","松鼠桂鱼","sōngshǔ guìyú","Cross-cut mandarin fish fried crisp and glazed with sweet-sour sauce.","None"],
    ["Suzhou red-broth noodles","苏式红汤面","sūshì hóngtāng miàn","Fine noodles in soy-tinted stock with your choice of topping.","None"],
    ["Suzhou sweet fermented rice cakes","酒酿饼","jiǔniàng bǐng","Pan-cooked wheat cakes leavened with sweet fermented rice, often with a sweet filling.","None"],
  ], [
    ["Gusu","ibis Suzhou Guanqian Street Hotel","Base yourself by the old-town food streets."],
    ["Gusu","Pan Pacific Suzhou","Stay near Panmen and check the garden access details."],
    ["Jinji Lake","W Suzhou","Good for planned lakeside evenings."],
  ]),
  hangzhou: guide("March–May or October–November", ["West Lake","Tea hills","Canal walks"], [
    "Walk Bai Causeway before breakfast when the lake is quiet.",
    "Ask the price per pot before sitting down for tea in Longjing.",
    "Visit Gongchen Bridge for a quieter half-day when West Lake is packed.",
  ], [
    ["Dongpo pork","东坡肉","dōngpōròu","Slow-braised pork belly with soy sauce and Shaoxing wine.","None"],
    ["Longjing prawns","龙井虾仁","lóngjǐng xiārén","Peeled river shrimp stir-fried with fragrant Longjing tea leaves.","None"],
    ["Pian’er chuan noodles","片儿川","piànrchuān","Broth noodles with sliced pork, bamboo shoots and pickled greens.","None"],
  ], [
    ["West Lake","Holiday Inn Express Hangzhou Westlake East","Handy for metro and Hangzhou Railway Station."],
    ["Hubin","Canopy by Hilton Hangzhou West Lake","Walk to the east shore and dining streets."],
    ["Hubin","Grand Hyatt Hangzhou","Lakeside base for early walks."],
  ]),
  chengdu: guide("March–May or September–November", ["Pandas","Teahouses","Sichuan spice"], [
    "Take the first Panda Base slot and ask at the gate which pandas are out.",
    "Order one cup of tea and linger at a shaded table in People’s Park.",
    "Ask for a pot split between plain and spicy broth on your first hotpot night.",
  ], [
    ["Mapo tofu","麻婆豆腐","mápó dòufu","Soft tofu with fermented chilli bean paste, peppercorn and often minced beef.","Spicy"],
    ["Dan dan noodles","担担面","dàndànmiàn","Wheat noodles with minced pork, preserved greens and chilli oil.","Spicy"],
    ["Brown-sugar ice jelly","红糖冰粉","hóngtáng bīngfěn","Chilled plant-seed jelly in brown-sugar syrup with optional nuts or raisins.","None"],
  ], [
    ["Chunxi Road","Holiday Inn Express Chengdu Gulou","A practical downtown base with quick access to food."],
    ["Chunxi Road","Grand Hyatt Chengdu","Convenient for central metro lines and shopping."],
    ["Taikoo Li","The Temple House","Stay near the historic Daci Temple courtyard."],
  ]),
  chongqing: guide("March–May or October–November", ["Hotpot","River views","Hillside lanes"], [
    "Photograph Hongyadong from the opposite bank or the lower riverside pavement.",
    "Use the official Liziba viewing deck across the street for the train shot.",
    "For riverside photos pick a clear evening and bring a layer for the wind.",
  ], [
    ["Chongqing hotpot","重庆火锅","chóngqìng huǒguō","Dunk meat and vegetables in bubbling beef-tallow broth fragrant with chilli and peppercorn.","Spicy"],
    ["Chongqing small noodles","重庆小面","chóngqìng xiǎomiàn","Thin wheat noodles tossed with chilli oil, garlic and greens.","Spicy"],
    ["Sweet glutinous rice cakes","红糖糍粑","hóngtáng cíbā","Fried sticky rice bars with brown sugar syrup and soybean powder.","None"],
  ], [
    ["Jiefangbei","Holiday Inn Express Chongqing Jiefangbei","Compare the pedestrian approach with your luggage plan."],
    ["Jiefangbei","Marriott Executive Apartments Chongqing","Central for several Yuzhong outings."],
    ["Chaotianmen","InterContinental Chongqing Raffles City","Check river-view room categories separately."],
  ]),
  guilin: guide("April–May or September–November", ["Karst peaks","River cruises","Country lanes"], [
    "Check river levels before committing to a bamboo raft day.",
    "Ride along the Yulong River early and lock your return transport before sunset.",
    "Plan a night in Yangshuo or Xingping if you want photos before the day tours arrive.",
  ], [
    ["Guilin rice noodles","桂林米粉","guìlín mǐfěn","Rice noodles with savoury marinade, sliced meat and optional pickled toppings.","Mild"],
    ["Yangshuo beer fish","阳朔啤酒鱼","yángshuò píjiǔyú","River fish braised with beer, tomatoes and peppers, usually bone-in.","Mild"],
    ["Lipu taro and pork","荔浦芋头扣肉","lìpǔ yùtou kòuròu","Alternating slices of taro and pork belly steamed together.","None"],
  ], [
    ["Guilin centre","Holiday Inn Express Guilin City Center","Handy for the downtown night strolls."],
    ["Yangshuo","Yangshuo Mountain Retreat","Good for a riverside stay with a planned car transfer."],
    ["Yangshuo","Banyan Tree Yangshuo","Rural riverside base with longer drives to town."],
  ]),
  zhangjiajie: guide("April–May or September–October", ["Sandstone peaks","Shuttle trails","Mountain mist"], [
    "Keep a second forest morning free in case mist hides the peaks.",
    "Put Tianmen Mountain and Wulingyuan on different days and verify each gate.",
    "Download a picture of the park shuttle map before heading up.",
  ], [
    ["Tujia three-pot stew","土家三下锅","tǔjiā sānxiàguō","A spicy skillet of mixed meats, sometimes including offal, with aromatics.","Spicy"],
    ["Tujia smoked pork","土家腊肉","tǔjiā làròu","Smoked cured pork often wok-fried with peppers or garlic shoots.","Mild"],
    ["Sour cornmeal stir-fry","酸鲊鱼","suān zhǎyú","Fish fermented with seasoned rice or cornmeal and cooked with chilli.","Spicy"],
  ], [
    ["Wulingyuan","Destination Youth Hostel Wulingyuan","Useful if your forest entry uses the east gate."],
    ["Wulingyuan","Neodalle Zhangjiajie Wulingyuan","Good for multiple forest mornings."],
    ["Yongding","Hampton by Hilton Zhangjiajie Tianmen Mountain","Near the city cableway station. Check where your mountain route starts."],
  ]),
  lijiang: guide("March–May or October–November", ["Snow mountains","Naxi culture","Erhai lakeside"], [
    "Save your first highland day for old-town walks and move slowly at higher elevations.",
    "Ask your guesthouse which stone-paved lane a taxi can reach.",
    "Choose one side of Erhai for a morning, with time to stop by the water.",
  ], [
    ["Naxi chickpea jelly","鸡豆凉粉","jīdòu liángfěn","Slices of local chickpea jelly served cold or pan-fried, with a chilli dressing.","Mild"],
    ["Cured rib hotpot","腊排骨火锅","là páigǔ huǒguō","Salt-cured pork ribs simmered with vegetables in a savoury broth.","None"],
    ["Yunnan rose pastry","鲜花饼","xiānhuābǐng","Flaky pastry with a sweet edible-rose filling.","None"],
  ], [
    ["Lijiang Old Town","Lijiang Gemmer Hotel","Ask about the nearest taxi drop-off."],
    ["Lijiang Old Town","Hotel Indigo Lijiang Ancient Town","Courtyard base near the south entrance."],
    ["Shuhe","Banyan Tree Lijiang","Quiet villa base with mountain views in clear weather."],
  ]),
  guangzhou: guide("October–December or March–April", ["Dim sum","Arcade streets","Pearl River"], [
    "Ask the teahouse for a queue number before wandering nearby.",
    "Walk from Yongqing Fang towards quieter Enning Road arcade shops.",
    "Shoot Canton Tower from Huacheng Square when the sky turns blue.",
  ], [
    ["Shrimp dumplings","虾饺","xiājiǎo","Steamed shrimp dumplings in a translucent starch wrapper.","None"],
    ["Char siu","叉烧","chāshāo","Sweet-glazed Cantonese roast pork, sliced and often served with rice.","None"],
    ["Rice noodle rolls","肠粉","chángfěn","Steamed rice sheets rolled around shrimp, beef or other fillings with soy dressing.","None"],
  ], [
    ["Liwan","Holiday Inn Express Guangzhou Liwan","Stay close to the old west-side neighbourhoods."],
    ["Shamian","White Swan Hotel","Walk around Shamian from your doorstep."],
    ["Zhujiang New Town","Four Seasons Hotel Guangzhou","Fast access to Huacheng Square and the river."],
  ]),
  shenzhen: guide("October–December", ["Design","Coastal walks","Modern skyline"], [
    "Pick a few kilometres of Shenzhen Bay and plan your exit metro stop first.",
    "Go to OCT Loft on a weekday afternoon to browse studio shops.",
    "For Hong Kong, compare Futian and Shenzhen North and carry your passport.",
  ], [
    ["Hakka stuffed tofu","客家酿豆腐","kèjiā niàng dòufu","Tofu stuffed with minced meat, pan-fried then braised.","None"],
    ["Shajing oysters","沙井生蚝","shājǐng shēngháo","Local oysters often grilled in the shell with finely chopped garlic.","None"],
    ["Hakka salt-baked chicken","客家盐焗鸡","kèjiā yánjújī","Tender chicken cooked with salt and fragrant spices.","None"],
  ], [
    ["Luohu","Holiday Inn Express Shenzhen Luohu","Useful for central metro and east-side districts."],
    ["Futian","Hilton Shenzhen Futian","Central base for Civic Center and rail links."],
    ["OCT","The OCT Harbour Shenzhen Marriott Executive Apartments","Stay near coastal parks and OCT galleries."],
  ]),
  hongkong: guide("October–December", ["Harbour","Trams","Cantonese food"], [
    "Take Star Ferry upstairs just before dusk and sit facing the skyline.",
    "Pick up or top up Octopus at an MTR station and keep some HK dollars for snacks.",
    "Check Hong Kong entry and any mainland re-entry separately. At West Kowloon allow time for both border controls.",
  ], [
    ["Roast goose","燒鵝","shāo’é","Cantonese roast goose with crisp skin, often served over rice with plum sauce.","None"],
    ["Pineapple bun with butter","菠蘿油","bōluóyóu","A warm bun with a crackly sugar crust and a slice of cold butter.","None"],
    ["Hong Kong milk tea","港式奶茶","gǎngshì nǎichá","Strong strained black tea softened with evaporated milk.","None"],
  ], [
    ["Sheung Wan","ibis Hong Kong Central and Sheung Wan","Handy for trams and the west side of Central."],
    ["Tsim Sha Tsui","The Salisbury YMCA of Hong Kong","Walk to the ferry and waterfront."],
    ["West Kowloon","The Ritz-Carlton Hong Kong","Convenient for the high-speed rail station and waterfront museums."],
  ]),
  nanjing: guide("March–May or October–November", ["Ming walls","Purple Mountain","Duck dishes"], [
    "Start the mausoleum steps early and pair them with only one other mountain stop.",
    "Go from Laomendong to Zhonghua Gate on foot while the lanes are still quiet.",
    "Use the park-side exit at Nanjing Railway Station for a first lake view.",
  ], [
    ["Nanjing salted duck","南京盐水鸭","nánjīng yánshuǐyā","Brined duck poached with aromatics, sliced bone-in and served cool.","None"],
    ["Duck-blood vermicelli soup","鸭血粉丝汤","yāxiě fěnsītāng","Duck broth with glass noodles, duck-blood cubes and often offal.","None"],
    ["Beef potstickers","牛肉锅贴","niúròu guōtiē","Pan-crisped dumplings filled with seasoned beef and hot juices.","None"],
  ], [
    ["Fuzimiao","Holiday Inn Express Nanjing Fuzimiao","Practical for the Qinhuai evening walks."],
    ["Xinjiekou","Jinling Hotel","Metro interchange and easy central dining."],
    ["Gulou","InterContinental Nanjing","A central high-rise near the Drum Tower and lake."],
  ]),
  xiamen: guide("March–May or October–November", ["Island lanes","Seafood","Coastal cycling"], [
    "Save a screenshot of your ferry pier name and ticket before leaving Wi-Fi.",
    "Walk west from Sanqiutian into residential lanes after the first photo stop.",
    "Buy seafood by an agreed weight and price per unit before the kitchen starts.",
  ], [
    ["Satay noodles","沙茶面","shāchámiàn","Wheat noodles in a savoury satay broth with optional seafood or tofu.","Mild"],
    ["Oyster omelette","海蛎煎","hǎilìjiān","Small oysters fried with egg, starch and scallions, with a dipping sauce.","None"],
    ["Xiamen peanut soup","花生汤","huāshēngtāng","Sweet hot soup with peanuts simmered until soft, sometimes with egg.","None"],
  ], [
    ["Zhongshan Road","ibis Styles Xiamen Zhongshan Road","Walk to the old shopping and snack lanes."],
    ["Old port","Swiss Grand Xiamen","Handy for evening waterfront walks."],
    ["Lujiang waterfront","Hotel Indigo Xiamen Harbour","Ask which rooms overlook the harbour."],
  ]),
  harbin: guide("Late December–February for ice, June–August for walks", ["Ice sculptures","Russian-era streets","Northeast cooking"], [
    "Check seasonal opening before buying nonrefundable flights for the ice park.",
    "Pack insulated boots, mittens and spare phone power close to your body.",
    "Go into the ice park before dusk to see both clear and illuminated sculptures.",
  ], [
    ["Crispy sweet-sour pork","锅包肉","guōbāoròu","Battered pork slices fried crisp and tossed in a sharp sweet vinegar glaze.","None"],
    ["Harbin red sausage","哈尔滨红肠","hā’ěrbīn hóngcháng","Smoked garlic sausage, usually made with pork and sometimes beef.","None"],
    ["Chicken and mushroom stew","小鸡炖蘑菇","xiǎojī dùn mógu","Chicken stewed with dried mushrooms and sometimes glass noodles.","None"],
  ], [
    ["Daoli","Ibis Harbin Central Street Airport Bus Hotel","Check the closest bus stop and winter walking time."],
    ["Daoli","Harbin Central Street Habsburg Hotel","Good for walking the heritage quarter."],
    ["Songbei","Shangri-La Songbei Harbin","Useful for the seasonal ice parks."],
  ]),
  dunhuang: guide("April–May or September–October", ["Buddhist caves","Dunes","Silk Road"], [
    "Buy Mogao first on the official reservation site and build your dates around its slot.",
    "Put sunglasses and water in your bag before visiting the dunes late in the day.",
    "Start the west-route drive early and ask the driver about your return time.",
  ], [
    ["Donkey meat and yellow noodles","驴肉黄面","lǘròu huángmiàn","Chewy yellow wheat noodles with gravy and sliced braised donkey meat on the side.","None"],
    ["Lamb braised with dough sheets","胡羊焖饼","húyáng mènbǐng","Lamb braised with thin layered dough that soaks up the juices.","Mild"],
    ["Apricot peel drink","杏皮水","xìngpíshuǐ","Sweet-tart chilled drink made by simmering dried apricots.","None"],
  ], [
    ["Shazhou","Dunhuang Hotel","Practical for the centre and local restaurants."],
    ["Shazhou","Dunhuang Grand Soluxe Hotel","Stay central for early excursions."],
    ["Mingsha Mountain","Dunhuang Silk Road Hotel","Desert-edge rooms with short transfers to the dunes."],
  ]),
  urumqi: guide("May–June or September for day trips", ["Bazaars","Tian Shan","Grilled lamb"], [
    "Confirm whether a host quotes Beijing time or local informal time before arranging pickups.",
    "Allow extra security time and keep your original passport accessible.",
    "Compare direct flights for Kashgar and check which airport your itinerary uses.",
  ], [
    ["Uyghur polo","新疆抓饭","xīnjiāng zhuāfàn","Rice cooked with carrot, onion and lamb, sometimes with raisins.","None"],
    ["Lamb skewers","烤羊肉串","kǎo yángròuchuàn","Charcoal-grilled lamb and fat seasoned with cumin and chilli.","Mild"],
    ["Hand-pulled laghman","拉条子","lātiáozi","Chewy wheat noodles mixed with stir-fried vegetables and beef or lamb.","Mild"],
  ], [
    ["Saybag","Holiday Inn Express Urumqi Station","Useful for early train departures."],
    ["City centre","Grand Mercure Urumqi Hualing","Compare location with your bazaar and museum days."],
    ["Hongguangshan","Hilton Urumqi","Good for the convention district and car transfers."],
  ]),
} satisfies Record<Exclude<CityId, AddedCityId>, Pick<City, 'bestSeason' | 'vibe' | 'insiderTips' | 'dishes' | 'hotels'>>;
