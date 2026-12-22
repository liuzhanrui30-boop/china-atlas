# China Atlas 海外游客体验与分区任务单
0.7.0 · 2026-12-22 · [公开预览](https://liuzhanrui30-boop.github.io/china-atlas/) · [路线比较](https://liuzhanrui30-boop.github.io/china-atlas/routes/)

## 本轮验收

以不读中文、首次来华、携带行李和网络不稳定的游客为场景。此处为浏览器走查和自动化测试，没有招募真人参与。未逐景点实地核验。

|游客任务与问题|已完成的修改|仍需提升|
|---|---|---|
|不知选哪里|按主题、可用天数、人数、预算和是否换酒店给出至多三条候选。地区推荐图来自本次实际选中的站点，短途重算天数和费用|上限按所选币种和区间高值筛选。缺价或缺换算依据时跳过，不计抵达路线和离开路线的大交通|
|今天该去哪家酒店|每天按中国日期找当晚对应的住宿。工具箱的打车卡可以主动放大出示本地保存的地址|同晚有多个候选或未填写地址时，请在具体行程内确认|
|在小屏上点不到小地区|地图可配合目录、拼音及中英文检索，地区图可切换范围和选择站点|继续核对多语别名和无障碍读屏|
|去错分馆或找不到入口|136 个游览点有中文导航名、当地资料和地图跳转。6 个易混淆地点可按票面选定 18 个入口、分馆或码头之一|行走路线、入口及换乘以地图服务和票面为准|
|不知道怎么安排日期和时间|改变顺序、自由日、抵离日和节奏，自动重排换城及住宿，按同一出行条件对比|班次、路况和票价无实时保证|
|担心预约和休馆|[35 个场馆提示](src/regionAccess.json)同步到每日详情、准备清单、打印卡和日历。常规闭馆提示只在规则适用期生效|临时通知和节假日可能不同，缺少稳定规则时只提示核实|
|跨城带行李、不清楚住哪里|[67 个住宿基地](src/regionArrivals.json)提供到达、步行和接驳建议。桂林游船按抵达阳朔处理|应独立核对行李、上下船点、末班车和酒店库存|
|断网或与旅伴分开|支持本机保存、离线包修复、双语图片、打印卡和行前提醒。团队版本可按天对比，地址、预订与支出不随行程发送|浏览器可能回收缓存，本机每区保存一份|
|想让助手帮忙修改|从已选地区向助手提问，在线发送需确认，可先看草案再决定是否应用|助手依赖账号、配额与网络。本地模式能力有限|

## 到达后验证

- 在地区的行程选项里进入离线页面，保存每日双语路线卡。切换日期或按票面选择地点后，确认图片里的文字。长行程可以逐日保存。未指定入口时，卡片明确提示核对。
- 预订记录只在本机保留，可填写航班、火车、景点或住宿的时间。完成行前清单后，再导出提醒，确保跳过已完成和过期项目。
- 34 区的行程、提醒和图片数据都在自动化检查中遍历。实地样本仍需优先覆盖入境、车站换乘、轮渡、异地还车和多入口场馆。天气来自第三方，在预报不完整时按实际情况调整。

## 逐区进度

点击地区打开可编辑行程，默认日期随当前时间更新。表中为 2027 年 1 月样例，按默认节奏、1 位成人、Comfort 档及所列住宿晚数生成。每个斜杠分隔一天，箭头表示转场。预算覆盖当地开支，不含前往和离开该区的大交通。西藏先向有资质的接待机构核实许可、线路和报价。

|地区|起始月日 · 天数|逐日安排|住宿片区 × 晚数|当地估算|其他可选|关键提醒|
|---|---|---|---|---|---|---|
|[安徽](https://liuzhanrui30-boop.github.io/china-atlas/journey/ah/)|01-09 · 6 天|抵达汤口 / 黄山风景区 / 汤口 → 屯溪 / 宏村 / 徽州古城 / 从屯溪离开|南大门换乘区 × 2、屯溪老街 × 3|CNY 3385–8395|中国徽州文化博物馆|黄山北是火车站。先安排到汤口的接驳，再查下山索道末班时间。|
|[北京](https://liuzhanrui30-boop.github.io/china-atlas/journey/bj/)|01-09 · 4 天|什刹海 / 故宫博物院 / 慕田峪长城 / 从北京离开|东城地铁沿线 × 3|CNY 2399–5378|首都博物馆|先看故宫开放日，从南侧前往午门，为入场查验留出时间。|
|[重庆](https://liuzhanrui30-boop.github.io/china-atlas/journey/cq/)|01-09 · 3 天|李子坝站 + 两江交汇 / 大足石刻 / 从重庆离开|解放碑临街入口附近 × 2|CNY 1430–3530|重庆中国三峡博物馆|同一酒店可能有多层入口，向酒店索取中文下车点和楼层。|
|[福建](https://liuzhanrui30-boop.github.io/china-atlas/journey/fj/)|01-09 · 4 天|抵达厦门 / 鼓浪屿 / 厦门 → 泉州 / 泉州古城|中山路 × 2、西街 × 1|CNY 1780–4015|南靖土楼、厦门市博物馆|核对船票的往返码头。南靖土楼在福建漳州，与江苏南京相距很远。|
|[甘肃](https://liuzhanrui30-boop.github.io/china-atlas/journey/gs/)|01-09 · 5 天|抵达敦煌 / 莫高窟 / 鸣沙山 / 敦煌 → 嘉峪关 / 嘉峪关关城|沙州市场 × 3、市中心 × 1|CNY 2613–5608|敦煌市博物馆|莫高窟按票面地点集合，进洞前给电影和接驳留出时间。|
|[广东](https://liuzhanrui30-boop.github.io/china-atlas/journey/gd/)|01-09 · 3 天|西关 + 广东省博物馆 / 广州 → 深圳 / 深圳湾公园|荔湾地铁沿线 × 1、福田 × 1|CNY 1471–3256|开平碉楼|务必查清出发站。老城住处去广州南站仍需预留较长车程。|
|[广西](https://liuzhanrui30-boop.github.io/china-atlas/journey/gx/)|01-09 · 4 天|抵达桂林 / 漓江 / 遇龙河 / 从阳朔离开|市中心 × 1、西街周边小巷 × 2|CNY 1945–4354|龙脊梯田、桂林博物馆|查清码头与下船地点。行李不能随船时提前安排寄送或寄存。|
|[贵州](https://liuzhanrui30-boop.github.io/china-atlas/journey/gz/)|01-10 · 3 天|贵阳老城 / 黄果树瀑布 / 贵州省博物馆|青云路 × 2|CNY 1270–3145|肇兴侗寨|黄果树与肇兴方向不同，换住宿基地再走下一段，别合成一日游。|
|[海南](https://liuzhanrui30-boop.github.io/china-atlas/journey/hi/)|01-09 · 3 天|骑楼老街 / 海口 → 三亚 / 三亚湾|骑楼老街 × 1、三亚湾 × 1|CNY 1205–2830|万宁海岸、海南省博物馆|用海滩位置反查火车站，下车到酒店可能还要打车。|
|[河北](https://liuzhanrui30-boop.github.io/china-atlas/journey/he/)|01-09 · 4 天|抵达承德 / 避暑山庄 / 金山岭长城 / 从承德离开|避暑山庄南侧 × 3|CNY 2020–4870|山海关、承德博物馆|上山前存好接车地点，确认下山时司机在哪个入口等。|
|[黑龙江](https://liuzhanrui30-boop.github.io/china-atlas/journey/hl/)|01-09 · 4 天|中央大街 / 黑龙江省博物馆 / 冰雪大世界 / 从哈尔滨离开|道里中央大街附近 × 3|CNY 1978–3728|五大连池风景区|先看当季冰雪园区公告再付款，开放受限时换成室内行程。|
|[河南](https://liuzhanrui30-boop.github.io/china-atlas/journey/ha/)|01-10 · 6 天|抵达洛阳 / 龙门石窟 / 洛阳博物馆 / 洛阳 → 开封 / 开封老城 / 从开封离开|老城地铁沿线 × 3、鼓楼周边 × 2|CNY 2735–6405|少林寺|去登封先落实回程车。洛阳龙门站与石窟入口仍有距离。|
|[湖北](https://liuzhanrui30-boop.github.io/china-atlas/journey/hb/)|01-09 · 5 天|抵达武汉 / 黄鹤楼 + 东湖 / 武汉 → 宜昌 / 长江三峡 / 从宜昌离开|武昌地铁沿线 × 2、沿江大道 × 2|CNY 2375–5705|湖北省博物馆|向船方索取书面上船码头和返程地点，名称相似的航线起点可能不同。|
|[湖南](https://liuzhanrui30-boop.github.io/china-atlas/journey/hn/)|01-09 · 4 天|长沙夜市 / 长沙 → 武陵源 / 武陵源 / 从武陵源离开|五一广场 × 1、东门附近 × 2|CNY 2002–4455|凤凰古城、湖南博物院|市区索道不是森林公园入口。核对门票入口、首班接驳和下山末班。|
|[吉林](https://liuzhanrui30-boop.github.io/china-atlas/journey/jl/)|01-09 · 5 天|抵达延吉 / 延吉市场 / 延吉 → 二道白河 / 长白山 / 从二道白河离开|水上市场周边 × 2、北坡集散区 × 2|CNY 2365–5445|伪满皇宫博物院、吉林省博物院|延吉早市请认准参花街新址，订接驳前看清长白山门票的坡向。|
|[江苏](https://liuzhanrui30-boop.github.io/china-atlas/journey/js/)|01-09 · 4 天|抵达苏州 / 苏州园林 + 苏州博物馆 / 苏州 → 南京 / 南京城墙|姑苏老城 × 2、新街口 × 1|CNY 1825–4070|扬州运河|区分苏州站与苏州北站。苏州博物馆也要核对馆址与日期。|
|[江西](https://liuzhanrui30-boop.github.io/china-atlas/journey/jx/)|01-09 · 5 天|抵达景德镇 / 陶瓷工坊 / 景德镇 → 婺源 / 婺源古村 / 从婺源离开|陶溪川 × 2、县城 × 2|CNY 2235–5315|三清山、景德镇中国陶瓷博物馆|烧制可能晚于离开日期，付款前确认取件或国际寄送。|
|[辽宁](https://liuzhanrui30-boop.github.io/china-atlas/journey/ln/)|01-09 · 4 天|抵达沈阳 / 沈阳故宫 / 沈阳 → 大连 / 滨海路|中街 × 2、中山广场 × 1|CNY 1705–4000|鸭绿江畔、辽宁省博物馆|大连滨海路很长，去程发具体观景点，回程约好上车处。|
|[内蒙古](https://liuzhanrui30-boop.github.io/china-atlas/journey/nm/)|01-10 · 5 天|抵达呼和浩特 / 大召寺 / 内蒙古博物院 / 呼和浩特周边草原 / 从呼和浩特离开|大召附近 × 4|CNY 2430–5930|鄂尔多斯沙漠|先问清报价是否含往返、餐饮和体验，偏远地点提前约好回程。|
|[宁夏](https://liuzhanrui30-boop.github.io/china-atlas/journey/nx/)|01-09 · 5 天|抵达银川 / 西夏陵 / 银川 → 中卫 / 沙坡头 / 从中卫离开|金凤区 × 2、鼓楼周边 × 2|CNY 2605–6385|贺兰山东麓酒庄、宁夏博物馆|先核对酒庄全名和入口，品鉴前约好返程司机，镇中心定位可能离酒庄很远。|
|[青海](https://liuzhanrui30-boop.github.io/china-atlas/journey/qh/)|01-09 · 4 天|西宁夜市 / 塔尔寺 / 青海湖 / 从西宁离开|莫家街附近 × 3|CNY 2050–5075|青海省博物馆|明确湖边下车和接客点。出城前查当地天气及道路公告。|
|[陕西](https://liuzhanrui30-boop.github.io/china-atlas/journey/sn/)|01-09 · 4 天|抵达西安 / 西安城墙 / 秦始皇帝陵博物院 / 从西安离开|钟楼 × 3|CNY 1854–3719|华山、西安博物院|核对华山回程山门与索道，给前往车站的接驳留足时间。|
|[山东](https://liuzhanrui30-boop.github.io/china-atlas/journey/sd/)|01-09 · 4 天|八大关 / 青岛 → 泰安 / 泰山 / 从泰安离开|八大关附近 × 1、泰山脚下 × 2|CNY 1825–4315|曲阜三孔、青岛市博物馆|每段车票都要区分泰安站和泰山站，叫车前核对登山入口。|
|[上海](https://liuzhanrui30-boop.github.io/china-atlas/journey/sh/)|01-09 · 3 天|徐汇街区 + 西岸滨江 / 外滩 / 从上海离开|人民广场或静安 × 2|CNY 1416–2916|上海博物馆|上海博物馆有不同馆舍，过江前核对展览和地址。|
|[山西](https://liuzhanrui30-boop.github.io/china-atlas/journey/sx/)|01-09 · 4 天|抵达大同 / 云冈石窟 / 大同 → 平遥 / 平遥古城|古城内外 × 2、古城门附近 × 1|CNY 1735–4285|应县木塔、大同市博物馆|车票区分平遥站与平遥古城站，古城内住宿还需确认下车点。|
|[四川](https://liuzhanrui30-boop.github.io/china-atlas/journey/sc/)|01-09 · 4 天|人民公园 / 成都大熊猫繁育研究基地 / 乐山大佛 / 从成都离开|人民公园地铁站附近 × 3|CNY 1835–4120|四川博物院|按熊猫基地的票面选入口。到乐山站前先想好步行下栈道还是坐船远观。|
|[天津](https://liuzhanrui30-boop.github.io/china-atlas/journey/tj/)|01-09 · 2 天|五大道 + 海河 / 古文化街|小白楼地铁站附近 × 1|CNY 650–1520|天津博物馆|天津站、天津西站和天津南站相距较远。叫车前核对车票上的中文站名。|
|[西藏](https://liuzhanrui30-boop.github.io/china-atlas/journey/xz/)|01-09 · 3 天|抵达拉萨 / 八廓街 / 布达拉宫|车辆可达的老城外围 × 2|联系旅行社|羊卓雍措、西藏博物馆|外国游客通常需提前办理入藏手续并由旅行社组织出行。付款前按所持护照核实最新要求，湖区设为备选。|
|[新疆](https://liuzhanrui30-boop.github.io/china-atlas/journey/xj/)|01-09 · 5 天|抵达乌鲁木齐 / 新疆维吾尔自治区博物馆 + 新疆国际大巴扎 / 天山天池 / 乌鲁木齐 → 喀什 / 喀什古城|友好商圈 × 3、古城东门 × 1|CNY 2755–6630|—|比较航班和长途列车。过夜车另留时间，与司机核对用时标准，增加支线前先确认通行要求。|
|[云南](https://liuzhanrui30-boop.github.io/china-atlas/journey/yn/)|01-09 · 6 天|抵达昆明 / 石林 / 昆明 → 大理 / 洱海 / 大理 → 丽江 / 丽江古城|昆明站地铁沿线 × 2、古城东门 × 2、古城北门外 × 1|CNY 3160–7555|云南省博物馆|大理站在下关，去古城要留接驳时间。提前问丽江住宿方车辆能在哪个路口放行李。|
|[浙江](https://liuzhanrui30-boop.github.io/china-atlas/journey/zj/)|01-09 · 4 天|西湖 / 龙井村 / 杭州 → 宁波 / 天一阁|龙翔桥地铁站附近 × 2、月湖周边 × 1|CNY 1735–4085|浙江省博物馆|预约后确认博物馆馆区。湖边遇到交通调整时换公交或步行。|
|[香港](https://liuzhanrui30-boop.github.io/china-atlas/journey/hk/)|01-09 · 3 天|抵达香港 / 天星小輪 + 九龍街市 / 山頂環迴步行徑|尖沙咀港铁站附近 × 2|HKD 2510–5300|香港藝術館|这段从尖沙咀码头出发。回程看清码头，赶尾班船前查服务公告。|
|[澳门](https://liuzhanrui30-boop.github.io/china-atlas/journey/mo/)|01-09 · 2 天|議事亭前地 + 媽閣廟 / 路環村|议事亭前地附近 × 1|MOP 1230–3010|澳門博物館|外港码头和氹仔码头在不同区域。出发前先对照船票确认码头。|
|[台湾](https://liuzhanrui30-boop.github.io/china-atlas/journey/tw/)|01-09 · 6 天|抵达台北 / 國立故宮博物院 + 台北夜市 / 台北 → 嘉义 / 阿里山 / 嘉义 → 台南 / 台南古蹟|中山捷运站 × 2、台铁嘉义站附近 × 2、中西区 × 1|TWD 17570–37770|—|高铁嘉义站和台铁嘉义站是两个地方。选对应的上山班车，出发前确认末班下山车。|

## 调研依据和限制

- [Reddit 来华旅行复盘](https://www.reddit.com/r/travelchina/comments/1owvy8j/5_mistakes_i_made_on_my_first_china_trip/)涉及行程过满、支付准备和调整成本。仅当作问题线索。
- [YouTube 列车出行主题](https://www.youtube.com/watch?v=5WiusQpibhA)和[出发前应用准备](https://www.youtube.com/watch?v=Er_KM79YCeQ)取自公开标题和描述，未逐帧观看。小红书、X 未取得足够可复核的攻略，Facebook 群组抓取受限。未采集私人资料或复制帖子。
- [中国政府英文服务指南](https://english.www.gov.cn/2025special/bizexpatsinchina2025)用于复核常见旅行准备主题。[全国博物馆名录](https://app.gjzwfw.gov.cn/jmopen/webapp/html5/gjwwjqgbwgmlcxpc/index.html)可供后续逐馆复核。[徽州文化博物馆资料](https://you.ctrip.com/sight/huangshancity120061/5063393.html)用于名称校正。
- [各点资料与地图依据](src/regionLocations.json)和[场馆说明](src/regionAccess.json)记录对应来源。以发布时能查到的场馆和政府公告为先，部分辅助信息来自当地媒体。示例见[首都博物馆公告](https://www.capitalmuseum.org.cn/news/cbb64af0464d4738bca4ef6b1930497c)、[沈阳冬季分馆安排](https://www.shenyang.gov.cn/zwgk/zwdt/bxgz/202610/t20261014_5102851.html)、[苏州博物馆预约](https://english.suzhou.gov.cn/szsenglish/News/202606/90d39ca8cca84d409d08a0c233d0b10c.shtml)。
- 行前信息可复核[铁路购票](https://www.12306.cn/en/faq.html?item=1)、[移动支付](https://english.shanghai.gov.cn/en-Individuals-BankingandPayments-Payments/20260920/4fc94c2f0e6b47e7939969415e5feb04.html)、[香港交通](https://www.discoverhongkong.com/eng/plan/traveller-info/getting-around.html)、[澳门交通](https://www.macaotourism.gov.mo/en/travelessential/before-you-travel/local-transportation)、[阿里山交通](https://www.ali-nsa.net/en/traffic/transport)及[西藏出行提示](https://www.gov.uk/foreign-travel-advice/china/regional-risks)。
- [排程测试](tests/regionalPlans.test.ts)覆盖 34 区各 64 种非空顺序，共 2,176 种。逐项检查加休息日、酒店晚数和地图交互范围。[浏览器测试](tests/region-browser.mjs)覆盖 34 个地区 × 3 个视口，点击 408 次游览点，并检查导航、住宿日期和清单恢复。详情见[服务验收](LIVE-SERVICES.md)。

