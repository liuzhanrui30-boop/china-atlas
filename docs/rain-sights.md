# Rain choices for landmark visits

The table covers every ranked sight in `src/signatures.ts`. These are planning choices inferred from the route in each sight’s own guide. They do not establish opening, safety or live weather conditions. “Covered” refers to the main visit. It can still involve an outdoor approach. “Fine with a rain jacket” denotes a mixed or open route retained in light rain. A jacket does not make an exposed route safe in a storm.

When the guide provides no useful evidence for the route or shelter, the sentence column says “not stated” and the planner uses “avoid in rain”. A boat, cable car or exposed mountain route also takes this cautious value. A transfer such as the Li River cruise cannot be silently removed. The plan flags the outdoor dates and asks the traveller to check operations.

The source gives the file, sight ID and English field. Each quoted sentence is checked against that field.

| City | Sight | Rain choice | Guide sentence | Source |
| --- | --- | --- | --- | --- |
| Beijing | Palace Museum | fine with a rain jacket | The courtyards shrink as you walk from a public seat of power into the emperor’s home. | `src/sightGuides/beijing.json` · `palace` · `why[0]` |
| Beijing | Mutianyu Great Wall | avoid in rain | Even with a ride up, the wall itself has steep flights and irregular treads. | `src/sightGuides/beijing.json` · `great-wall` · `access[0]` |
| Beijing | Temple of Heaven | fine with a rain jacket | The park avenues are easier on wheels than the stepped marble platforms. | `src/sightGuides/beijing.json` · `temple-heaven` · `access[0]` |
| Beijing | Summer Palace | fine with a rain jacket | A covered walkway links shifting views of Kunming Lake with painted stories overhead. | `src/sightGuides/beijing.json` · `summer-palace` · `why[0]` |
| Xi’an | Terracotta Army | covered | Now look behind it, all the way to the back of the hall. | `src/sightGuides/xian.json` · `army` · `why[0]` |
| Xi’an | City Wall at Yongning Gate | fine with a rain jacket | The brick paving on top is uneven. | `src/sightGuides/xian.json` · `wall` · `access[0]` |
| Xi’an | Grand Tang Ever-Bright City | fine with a rain jacket | The broad pedestrian route is mostly level. | `src/sightGuides/xian.json` · `tang-city` · `access[0]` |
| Xi’an | Giant Wild Goose Pagoda | fine with a rain jacket | The square is the gentler option. | `src/sightGuides/xian.json` · `pagoda` · `access[0]` |
| Xi’an | Shaanxi History Museum | covered | Galleries span several floors. | `src/sightGuides/xian.json` · `shaanxi-museum` · `access[0]` |
| Shanghai | The Bund | fine with a rain jacket | The promenade runs above street level. | `src/sightGuides/shanghai.json` · `bund` · `access[0]` |
| Shanghai | Yu Garden | fine with a rain jacket | Rockery passages have uneven steps. | `src/sightGuides/shanghai.json` · `yuyuan` · `access[0]` |
| Shanghai | Shanghai Museum, People’s Square | covered | You can see the shape again from inside, looking up through the atrium. | `src/sightGuides/shanghai.json` · `sh-museum` · `why[0]` |
| Shanghai | Lujiazui riverfront | fine with a rain jacket | The elevated walkways run above the promenade. | `src/sightGuides/shanghai.json` · `lujiazui` · `access[0]` |
| Shanghai | Shanghai Tower | covered | Let them look through the glass from well back. | `src/sightGuides/shanghai.json` · `tower` · `children[0]` |
| Suzhou | Humble Administrator’s Garden | fine with a rain jacket | Arched bridges and high door sills interrupt the pond circuit. | `src/sightGuides/suzhou.json` · `humble-garden` · `access[0]` |
| Suzhou | Pingjiang Road | fine with a rain jacket | Staying on the main canal bank cuts out most of the steep little bridge steps. | `src/sightGuides/suzhou.json` · `pingjiang` · `access[0]` |
| Suzhou | Shantang Street | fine with a rain jacket | Keep to one side of the canal for a shorter evening walk. | `src/sightGuides/suzhou.json` · `shantang` · `access[0]` |
| Hangzhou | West Lake at Hubin | fine with a rain jacket | The Hubin promenade is mostly flat. | `src/sightGuides/hangzhou.json` · `west-lake` · `access[0]` |
| Hangzhou | Longjing tea village | avoid in rain | A village tea stop cuts out the rougher hillside paths. | `src/sightGuides/hangzhou.json` · `longjing` · `access[0]` |
| Hangzhou | Bai Causeway | fine with a rain jacket | Between them the broad paved path is relatively level. | `src/sightGuides/hangzhou.json` · `bai` · `access[0]` |
| Chengdu | Chengdu Panda Base | fine with a rain jacket | The paths roll up and down wooded slopes. | `src/sightGuides/chengdu.json` · `panda-base` · `access[0]` |
| Chengdu | People’s Park and Heming Teahouse | fine with a rain jacket | Approach along the pond paths. | `src/sightGuides/chengdu.json` · `chengdu-teahouse` · `access[0]` |
| Chengdu | Wuhou Shrine | fine with a rain jacket | Stone thresholds interrupt the walk through the halls. | `src/sightGuides/chengdu.json` · `wuhou` · `access[0]` |
| Chengdu | Jinli old street | fine with a rain jacket | Look past the lanterns at how close the upper eaves come to touching over a narrow lane. | `src/sightGuides/chengdu.json` · `jinli` · `why[0]` |
| Chongqing | Hongyadong | fine with a rain jacket | Lift queues can be long, so choose just one street if stairs are difficult. | `src/sightGuides/chongqing.json` · `hongyadong` · `access[0]` |
| Chongqing | Yangtze River Cableway | avoid in rain | Even the big barges seem small from the cabin. | `src/sightGuides/chongqing.json` · `yangtze-cableway` · `why[0]` |
| Chongqing | Liziba train viewpoint | fine with a rain jacket | The track sits high above the viewpoint. | `src/sightGuides/chongqing.json` · `liziba` · `access[0]` |
| Chongqing | Ciqikou old town | fine with a rain jacket | A shorter stay on the main lane avoids the steepest ones. | `src/sightGuides/chongqing.json` · `ciqikou` · `access[0]` |
| Guilin | Li River cruise | avoid in rain | From the boat, two hills that seem joined slowly slide apart to reveal another row of peaks. | `src/sightGuides/guilin.json` · `li-river` · `why[0]` |
| Guilin | Yulong River countryside | fine with a rain jacket | Field lanes are uneven. | `src/sightGuides/guilin.json` · `yulong-river` · `access[0]` |
| Guilin | Elephant Trunk Hill | fine with a rain jacket | The bank walk avoids the hill stairs. | `src/sightGuides/guilin.json` · `elephant-hill` · `access[0]` |
| Zhangjiajie | Wulingyuan and Yuanjiajie | avoid in rain | At Yuanjiajie the path stays on top of the sandstone. | `src/sightGuides/zhangjiajie.json` · `wulingyuan` · `why[0]` |
| Zhangjiajie | Tianmen Mountain | avoid in rain | Higher up, the path clings to the outside of the cliff. | `src/sightGuides/zhangjiajie.json` · `tianmen` · `why[0]` |
| Zhangjiajie | Golden Whip Stream | avoid in rain | Expect rough paving and occasional steps. | `src/sightGuides/zhangjiajie.json` · `golden-whip` · `access[0]` |
| Zhangjiajie | Yellow Dragon Cave | avoid in rain | A boat glides through part of this cave system. | `src/sightGuides/zhangjiajie.json` · `yellow-dragon-cave` · `why[0]` |
| Lijiang | Lijiang Old Town | avoid in rain | Polished slabs get slippery after rain. | `src/sightGuides/lijiang.json` · `lijiang-old-town` · `access[0]` |
| Lijiang | Jade Dragon Snow Mountain | avoid in rain | The high glacier route still involves stairs above the cableway. | `src/sightGuides/lijiang.json` · `jade-dragon` · `access[0]` |
| Lijiang | Black Dragon Pool | fine with a rain jacket | Stay along the bank to avoid the stone bridge steps and the steeper hill paths. | `src/sightGuides/lijiang.json` · `black-dragon` · `access[0]` |
| Guangzhou | Chen Clan Ancestral Hall | fine with a rain jacket | Several halls have substantial wooden sills and stone steps at the porch. | `src/sightGuides/guangzhou.json` · `chen-clan` · `access[0]` |
| Guangzhou | Canton Tower | covered | A lift serves the indoor viewing levels. | `src/sightGuides/guangzhou.json` · `canton-tower` · `access[0]` |
| Guangzhou | Shamian Island | fine with a rain jacket | The island streets are quite flat. | `src/sightGuides/guangzhou.json` · `shamian` · `access[0]` |
| Shenzhen | Shenzhen Bay Park | fine with a rain jacket | The broad shore path is nearly level. | `src/sightGuides/shenzhen.json` · `shenzhen-bay` · `access[0]` |
| Shenzhen | OCT Loft | covered | Large workshop doors open onto small exhibition rooms at OCT Loft. | `src/sightGuides/shenzhen.json` · `oct-loft` · `why[0]` |
| Shenzhen | Lianhuashan Park | avoid in rain | The gradient continues almost to the top. | `src/sightGuides/shenzhen.json` · `lianhuashan` · `access[0]` |
| Shenzhen | Shenzhen Museum of History and Folk Culture | covered | Inside Shenzhen Museum, look at the tools a family used to earn a living in a village here. | `src/sightGuides/shenzhen.json` · `shenzhen-museum` · `why[0]` |
| Hong Kong | Victoria Harbour and Star Ferry | avoid in rain | Aboard the Star Ferry the skyline rises above the window frames. | `src/sightGuides/hongkong.json` · `victoria-harbour` · `why[0]` |
| Hong Kong | Victoria Peak | avoid in rain | A peak hidden from below can leave you looking into white mist at the top. | `src/sightGuides/hongkong.json` · `victoria-peak` · `avoid[0]` |
| Hong Kong | Ngong Ping and Big Buddha | avoid in rain | Wind can stop the cable cars. | `src/sightGuides/hongkong.json` · `ngong-ping` · `avoid[0]` |
| Hong Kong | M+ Museum | covered | Check the floor plan for lifts to the upper galleries. | `src/sightGuides/hongkong.json` · `m-plus` · `access[0]` |
| Nanjing | Sun Yat-sen Mausoleum | fine with a rain jacket | The shaded avenue below makes a shorter visit. | `src/sightGuides/nanjing.json` · `sun-yat-sen` · `access[0]` |
| Nanjing | Confucius Temple and Qinhuai lanes | fine with a rain jacket | You can watch from the bank without taking a cruise. | `src/sightGuides/nanjing.json` · `fuzimiao` · `why[0]` |
| Nanjing | Ming Xiaoling Mausoleum | fine with a rain jacket | The animal avenue has little climbing. | `src/sightGuides/nanjing.json` · `ming-xiaoling` · `access[0]` |
| Xiamen | Gulangyu Island | avoid in rain | If your boat lands at Neicuo’ao, start on that shore. | `src/sightGuides/xiamen.json` · `gulangyu` · `avoid[0]` |
| Xiamen | Nanputuo Temple | fine with a rain jacket | The pond is on the lower level. | `src/sightGuides/xiamen.json` · `nanputuo` · `access[0]` |
| Xiamen | Huandao Road coastal walk | fine with a rain jacket | The paved strand suits wheels better than the loose sand at the access points. | `src/sightGuides/xiamen.json` · `huandao` · `access[0]` |
| Harbin | Harbin Ice and Snow World | avoid in rain | Ice underfoot makes even level ground slippery. | `src/sightGuides/harbin.json` · `ice-snow-world` · `access[0]` |
| Harbin | Saint Sophia Square | fine with a rain jacket | The exterior circuit crosses open paving. | `src/sightGuides/harbin.json` · `saint-sophia` · `access[0]` |
| Harbin | Central Street | fine with a rain jacket | Central Street’s rounded paving stones are as distinctive as the façades. | `src/sightGuides/harbin.json` · `central-street-hl` · `why[0]` |
| Dunhuang | Mogao Caves | covered | Your guide follows the chambers available to the group that day. | `src/sightGuides/dunhuang.json` · `mogao` · `avoid[0]` |
| Dunhuang | Mingsha Mountain and Crescent Lake | avoid in rain | Deep loose sand makes the overlook a strenuous climb. | `src/sightGuides/dunhuang.json` · `crescent-lake` · `access[0]` |
| Dunhuang | Shazhou Night Market | fine with a rain jacket | The level paving is easy to cross with a pushchair early in the evening. | `src/sightGuides/dunhuang.json` · `shazhou-market` · `access[0]` |
| Dunhuang | Dunhuang Museum | covered | For a shorter indoor route, ask which level has the Silk Road displays before crossing between halls. | `src/sightGuides/dunhuang.json` · `dunhuang-museum` · `access[0]` |
| Ürümqi | Heavenly Lake of Tian Shan | avoid in rain | Change to the mountain shuttle at the Heavenly Lake visitor centre in Fukang. | `src/sightGuides/urumqi.json` · `tianchi` · `entry[0]` |
| Ürümqi | Xinjiang Regional Museum | covered | Ask for the step-free route to the textile displays first so you can skip a long circuit of the cases. | `src/sightGuides/urumqi.json` · `xinjiang-museum` · `access[0]` |
| Ürümqi | Xinjiang International Grand Bazaar | avoid in rain | not stated | `src/sightGuides/urumqi.json` · `grand-bazaar` |
| Tianjin | Hai River and Tianjin Eye | fine with a rain jacket | Road-level pavements avoid repeated descents. | `src/sightGuides/tianjin.json` · `tj-river` · `access[0]` |
| Tianjin | Five Great Avenues | fine with a rain jacket | The loop is broadly flat. | `src/sightGuides/tianjin.json` · `tj-avenues` · `access[0]` |
| Tianjin | Ancient Culture Street | fine with a rain jacket | Shop sills interrupt an otherwise level street. | `src/sightGuides/tianjin.json` · `tj-old-street` · `access[0]` |
| Qingdao | Badaguan villas and beach | fine with a rain jacket | The last villa streets in Badaguan run almost onto the sand. | `src/sightGuides/qingdao.json` · `qd-badaguan` · `why[0]` |
| Qingdao | Zhanqiao Pier and old town | fine with a rain jacket | The pier itself has little gradient. | `src/sightGuides/qingdao.json` · `qd-zhanqiao` · `access[0]` |
| Qingdao | May Fourth Square and Olympic Sailing Centre | fine with a rain jacket | A broad paved promenade follows the bay. | `src/sightGuides/qingdao.json` · `qd-may-fourth` · `access[0]` |
| Chengde | Chengde Mountain Resort | fine with a rain jacket | The lake banks offer a gentler alternative to hill trails. | `src/sightGuides/chengde.json` · `cd-resort` · `access[0]` |
| Chengde | Putuo Zongcheng Temple | avoid in rain | Long flights separate the upper court from the gate. | `src/sightGuides/chengde.json` · `cd-putuo` · `access[0]` |
| Chengde | Puning Temple | fine with a rain jacket | The rear part rises steeply and the hall has a high sill. | `src/sightGuides/chengde.json` · `cd-puning` · `access[0]` |
| Datong | Yungang Grottoes | fine with a rain jacket | The cliff walk is long and individual cave thresholds vary. | `src/sightGuides/datong.json` · `dt-yungang` · `access[0]` |
| Datong | Hanging Temple | avoid in rain | Steep stairs and narrow passages make the upper route unsuitable for wheels. | `src/sightGuides/datong.json` · `dt-hanging` · `access[0]` |
| Datong | Huayan Temple | fine with a rain jacket | Raised hall platforms and timber thresholds interrupt the courtyard walk. | `src/sightGuides/datong.json` · `dt-huayan` · `access[0]` |
| Pingyao | Pingyao city wall | avoid in rain | Getting onto the wall involves a steep ascent and worn paving continues along the top. | `src/sightGuides/pingyao.json` · `py-wall` · `access[0]` |
| Pingyao | Rishengchang old bank | covered | Narrow connecting doors and high sills slow progress between the bank rooms. | `src/sightGuides/pingyao.json` · `py-bank` · `access[0]` |
| Pingyao | Ming-Qing Street at night | fine with a rain jacket | The street is fairly level but gaps between stones can catch small front wheels after dark. | `src/sightGuides/pingyao.json` · `py-street` · `access[0]` |
| Hohhot | Xilamuren Grassland | avoid in rain | Wheels can sink into soft turf. | `src/sightGuides/hohhot.json` · `hh-grassland` · `access[0]` |
| Hohhot | Dazhao Temple | fine with a rain jacket | Expect steps at the hall entrance and a sill to cross once there. | `src/sightGuides/hohhot.json` · `hh-dazhao` · `access[0]` |
| Hohhot | Inner Mongolia Museum | covered | Locate the accessible lift on the building plan before moving between collections. | `src/sightGuides/hohhot.json` · `hh-museum` · `access[0]` |
| Luoyang | Longmen Grottoes | avoid in rain | A substantial stair climb leads to the main group. | `src/sightGuides/luoyang.json` · `ly-longmen` · `access[0]` |
| Luoyang | Luoyang old town and Lijing Gate | fine with a rain jacket | Street-level food stalls avoid the gate tower stairs. | `src/sightGuides/luoyang.json` · `ly-old-town` · `access[0]` |
| Luoyang | White Horse Temple | fine with a rain jacket | Beyond the old courtyards, newer halls reflect Buddhist architecture from other parts of Asia. | `src/sightGuides/luoyang.json` · `ly-white-horse` · `why[0]` |
| Luoyang | Luoyang Museum | covered | Even galleries on the same floor can be far apart. | `src/sightGuides/luoyang.json` · `ly-museum` · `access[0]` |
| Wuhan | Yellow Crane Tower | fine with a rain jacket | The approach through the hillside park still climbs. | `src/sightGuides/wuhan.json` · `wh-crane` · `access[0]` |
| Wuhan | Hubei Provincial Museum | covered | Galleries extend across floors. | `src/sightGuides/wuhan.json` · `wh-museum` · `access[0]` |
| Wuhan | Yangtze ferry | avoid in rain | The clock tower on the Hankou side grows clearer as the ferry approaches. | `src/sightGuides/wuhan.json` · `wh-ferry` · `why[0]` |
| Huangshan | Yellow Mountain | avoid in rain | Both cable cars still leave long flights of granite stairs, including steep descents followed by another climb. | `src/sightGuides/huangshan.json` · `hs-mountain` · `access[0]` |
| Huangshan | Hongcun village | fine with a rain jacket | The hump of the bridge and narrow stone alleys are harder on wheels than the outer lake path. | `src/sightGuides/huangshan.json` · `hs-hongcun` · `access[0]` |
| Huangshan | Tunxi Old Street | avoid in rain | A fairly flat shopping walk, with old flagstones that get slick in drizzle. | `src/sightGuides/huangshan.json` · `hs-tunxi` · `access[0]` |
| Huangshan | Huizhou Culture Museum | covered | Check the visitor map for a lift between display floors. | `src/sightGuides/huangshan.json` · `hs-museum` · `access[0]` |
| Jingdezhen | Imperial Kiln Museum | covered | The brick vaults recall the inside of a kiln. | `src/sightGuides/jingdezhen.json` · `jd-kiln` · `why[0]` |
| Jingdezhen | Taoxichuan ceramic district | fine with a rain jacket | The factory avenues offer more space to turn than the aisles formed by market tables. | `src/sightGuides/jingdezhen.json` · `jd-taoxichuan` · `access[0]` |
| Jingdezhen | China Ceramics Museum | covered | Ask for the shortest lift route between the historic ceramics and the figure displays. | `src/sightGuides/jingdezhen.json` · `jd-museum` · `access[0]` |
| Changsha | Hunan Museum | covered | Several floors tell one continuous story. | `src/sightGuides/changsha.json` · `cs-museum` · `access[0]` |
| Changsha | Yuelu Hill and Academy | avoid in rain | Behind it the sound of footsteps changes from covered paving to the open hill path. | `src/sightGuides/changsha.json` · `cs-yuelu` · `why[0]` |
| Changsha | Orange Isle | fine with a rain jacket | The route is long and mostly level. | `src/sightGuides/changsha.json` · `cs-orange` · `access[0]` |
| Guiyang | Huangguoshu waterfall | avoid in rain | Wet flights of steps separate the lower views. | `src/sightGuides/guiyang.json` · `gy-huangguoshu` · `access[0]` |
| Guiyang | Xijiang Miao village | fine with a rain jacket | For a gentler walk, stay beside the river. | `src/sightGuides/guiyang.json` · `gy-xijiang` · `access[0]` |
| Guiyang | Jiaxiu Pavilion | fine with a rain jacket | The view from the bank requires no tower climb. | `src/sightGuides/guiyang.json` · `gy-jiaxiu` · `access[0]` |
| Kunming | Stone Forest | avoid in rain | Steep, confined stairs lead to some overlooks. | `src/sightGuides/kunming.json` · `km-stone-forest` · `access[0]` |
| Kunming | Green Lake Park and Yunnan University | fine with a rain jacket | Causeways offer mostly level walking. | `src/sightGuides/kunming.json` · `km-green-lake` · `access[0]` |
| Kunming | Dounan Flower Market | covered | Flat hall floors can be wet from trimmed stems and buckets. | `src/sightGuides/kunming.json` · `km-flower` · `access[0]` |
| Dali | Erhai lakeside path at Longkan | fine with a rain jacket | The shore path is smoother than the stone approaches through the village. | `src/sightGuides/dali.json` · `dl-erhai` · `access[0]` |
| Dali | Dali ancient town | fine with a rain jacket | On Renmin Road the ground slopes gently towards Erhai Gate. | `src/sightGuides/dali.json` · `dl-town` · `why[0]` |
| Dali | Xizhou village | fine with a rain jacket | The market streets are manageable on wheels. | `src/sightGuides/dali.json` · `dl-xizhou` · `access[0]` |
| Sanya | Yalong Bay beach | avoid in rain | Firm paving ends above the beach. | `src/sightGuides/sanya.json` · `sy-yalong` · `access[0]` |
| Sanya | Wuzhizhou Island | avoid in rain | Boats arrive on one side of Wuzhizhou while the coast turns rocky on other stretches. | `src/sightGuides/sanya.json` · `sy-wuzhizhou` · `why[0]` |
| Sanya | Nanshan Temple and Guanyin | fine with a rain jacket | A broad crossing still involves considerable distance. | `src/sightGuides/sanya.json` · `sy-nanshan` · `access[0]` |
| Shenyang | Shenyang Imperial Palace | fine with a rain jacket | The open ground between them was part of the ceremonial space. | `src/sightGuides/shenyang.json` · `sys-palace` · `why[0]` |
| Shenyang | Marshal Zhang’s Mansion | covered | Upper rooms may involve stairs. | `src/sightGuides/shenyang.json` · `sys-marshal` · `access[0]` |
| Shenyang | Beiling Park and Zhao Mausoleum | fine with a rain jacket | Wide park roads give way to raised gates and steps in the tomb precinct. | `src/sightGuides/shenyang.json` · `sys-beiling` · `access[0]` |
| Yanji | Changbai Mountain north slope | avoid in rain | From the north slope you can see both the lake high on the mountain and the water tumbling down below, weather permitting. | `src/sightGuides/yanji.json` · `yj-changbai` · `why[0]` |
| Yanji | Yanji Water Market | avoid in rain | not stated | `src/sightGuides/yanji.json` · `yj-market` |
| Yanji | Korean Chinese folk village | fine with a rain jacket | For a visit without thresholds, view the wooden houses from the paths outside. | `src/sightGuides/yanji.json` · `yj-folk` · `access[0]` |
| Yanji | Yanbian University sign street | fine with a rain jacket | You can see the façade from pavement level without joining the crowd close to the shops. | `src/sightGuides/yanji.json` · `yj-university` · `access[0]` |
| Yinchuan | Western Xia Imperial Tombs | avoid in rain | not stated | `src/sightGuides/yinchuan.json` · `yc-tombs` |
| Yinchuan | Helan Mountain rock carvings | avoid in rain | Some views are from rocky stretches of the gorge. | `src/sightGuides/yinchuan.json` · `yc-rock` · `access[0]` |
| Yinchuan | Huaiyuan Night Market | avoid in rain | not stated | `src/sightGuides/yinchuan.json` · `yc-market` |
| Xining | Qinghai Lake | avoid in rain | Confirm the distance from drop-off to the water before choosing how much of the shore to cover. | `src/sightGuides/xining.json` · `xn-lake` · `access[0]` |
| Xining | Kumbum Monastery | avoid in rain | Hillside courtyards involve repeated slopes and stairs. | `src/sightGuides/xining.json` · `xn-kumbum` · `access[0]` |
| Xining | Tibetan Medicine and Culture Museum | covered | Ask where you can leave the gallery partway along. | `src/sightGuides/xining.json` · `xn-tibetan` · `access[0]` |
| Xining | Qinghai Provincial Museum | covered | If pictures are allowed, look down through the glass at an angle that includes the inside wall of a bowl. | `src/sightGuides/xining.json` · `xn-museum` · `photo[0]` |
| Lhasa | Potala Palace | avoid in rain | Many flights separate the street from the palace rooms. | `src/sightGuides/lhasa.json` · `ls-potala` · `access[0]` |
| Lhasa | Jokhang Temple | fine with a rain jacket | Ask the guide what you can see from courtyard level. | `src/sightGuides/lhasa.json` · `ls-jokhang` · `access[0]` |
| Lhasa | Barkhor pilgrim circuit | fine with a rain jacket | One familiar teahouse doorway can tell you when you have made a full circuit of the Jokhang. | `src/sightGuides/lhasa.json` · `ls-barkhor` · `why[0]` |
| Kashgar | Kashgar Old City | fine with a rain jacket | Before pushing a stroller down a narrow lane, check for room to turn around. | `src/sightGuides/kashgar.json` · `kg-old-city` · `access[0]` |
| Kashgar | Id Kah Mosque and square | fine with a rain jacket | Anyone who finds thresholds difficult can take in the whole entrance from the square. | `src/sightGuides/kashgar.json` · `kg-id-kah` · `access[0]` |
| Kashgar | Karakul Lake and Baisha Lake | avoid in rain | Walking down to the shore may be difficult. | `src/sightGuides/kashgar.json` · `kg-karakul` · `access[0]` |
| Macao | Senado Square and Ruins of St Paul’s | fine with a rain jacket | The approach climbs on patterned stones. | `src/sightGuides/macao.json` · `mo-senado` · `access[0]` |
| Macao | Taipa Village food streets | fine with a rain jacket | The pedestrian lane is nearly flat but tight. | `src/sightGuides/macao.json` · `mo-taipa` · `access[0]` |
| Macao | Cotai resort lights | fine with a rain jacket | Long detours to pedestrian crossings add up. | `src/sightGuides/macao.json` · `mo-cotai` · `access[0]` |
| Taipei | National Palace Museum, Taipei | covered | The galleries can be a long walk apart. | `src/sightGuides/taipei.json` · `tp-palace` · `access[0]` |
| Taipei | Taipei 101 | covered | From the indoor decks on floors 88 and 89, the ridge of Elephant Mountain looks surprisingly close to the streets of Xinyi. | `src/sightGuides/taipei.json` · `tp-101` · `why[0]` |
| Taipei | Shilin Night Market | avoid in rain | not stated | `src/sightGuides/taipei.json` · `tp-shilin` |
| Taipei | Jiufen hill town | avoid in rain | Steep stairs branch off the shopping lane. | `src/sightGuides/taipei.json` · `tp-jiufen` · `access[0]` |
