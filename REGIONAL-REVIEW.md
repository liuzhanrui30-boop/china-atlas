# China Atlas 海外游客体验与分区任务单
2026-12-15 · [发布提交 2212560](https://github.com/liuzhanrui30-boop/china-atlas/commit/22125601a14091608504aa767e5a6516b16ff9db)

## 本轮验收

从外国游客任务出发做场景走查。没有招募真人参与。下表“完成”限于本轮功能与数据结构，未做逐景点实地核验。

|游客任务与问题|已完成的修改|仍需提升|
|---|---|---|
|第一次来华，地图上的小地区不易点击|搜索框内增加 34 地区目录，精确搜规划城市也能打开所属地区|拼写容错、更多外语别名|
|搜中文景点或当地菜名却找不到地区|扩展 136 个地点的中英文索引及已有特色食物搜索|地点去重、口语及多语检索|
|不知道一趟旅行哪些地方值得组合|34 条地区独立取舍建议，按天选重点，可换序、删除、双语复制|地区路线目前是独立草案，未接入城市级交通耗时和日期排程|
|临时下雨或临时闭馆|每区一个室内候选，支持替换任意已选日|不保证同城、当天开放或有票。优先补城市内备选，验证分馆和接驳|
|不会用中文向当地人问路|可出示中文问路卡，复制中文名；实测发现从已保存路线点名称无响应，已修复|地名卡不能作为精确导航地址|
|换页或刷新丢失行程|本机保存，在 Trips 恢复，并纳入清除本机数据流程|跨设备同步、冲突处理|
|线上旅行问答|静态发布包含离线问答和行程规划|在线 DeepSeek 仍需独立服务、密钥和配额。GitHub Pages 不托管服务端|

## 逐区进度

每行链接可直接打开地区页。每区 3 个游览重点和 1 个室内选项。下一轮逐点核实官方中英文名、地点坐标、开放及预约、公共交通末班时间、外籍购票路径，记录来源、核验日期及失效时间。未核实前不显示为实时数据。

|地区|游览重点|室内候选|行程取舍|本轮功能|现场和动态信息|
|---|---|---|---|---|---|
|[安徽](https://liuzhanrui30-boop.github.io/china-atlas/region/ah/)|黄山风景区、宏村、徽州古城|中国徽州文化博物馆|爬山住汤口，村落另排一天。|完成|待核|
|[北京](https://liuzhanrui30-boop.github.io/china-atlas/region/bj/)|故宫博物院、什刹海、慕田峪长城|首都博物馆|长城单排一天，故宫之后视体力逛湖边。|完成|待核|
|[重庆](https://liuzhanrui30-boop.github.io/china-atlas/region/cq/)|两江交汇、李子坝站、大足石刻|重庆中国三峡博物馆|江景放在主城日，大足另排一天。|完成|待核|
|[福建](https://liuzhanrui30-boop.github.io/china-atlas/region/fj/)|鼓浪屿、南靖土楼、泉州古城|厦门市博物馆|厦门看海岛，短途延伸在土楼和泉州中二选一。|完成|待核|
|[甘肃](https://liuzhanrui30-boop.github.io/china-atlas/region/gs/)|莫高窟、鸣沙山、嘉峪关关城|敦煌市博物馆|围绕洞窟预约安排敦煌，嘉峪关另作一站。|完成|待核|
|[广东](https://liuzhanrui30-boop.github.io/china-atlas/region/gd/)|西关、深圳湾公园、开平碉楼|广东省博物馆|广州起步，城市漫步选深圳，村落选开平。|完成|待核|
|[广西](https://liuzhanrui30-boop.github.io/china-atlas/region/gx/)|漓江、遇龙河、龙脊梯田|桂林博物馆|先查游船终点再选住宿，龙脊单排一天。|完成|待核|
|[贵州](https://liuzhanrui30-boop.github.io/china-atlas/region/gz/)|黄果树瀑布、肇兴侗寨、贵阳老城|贵州省博物馆|以贵阳为起点，周末只选一个外围目的地。|完成|待核|
|[海南](https://liuzhanrui30-boop.github.io/china-atlas/region/hi/)|三亚湾、骑楼老街、万宁海岸|海南省博物馆|海滩住三亚，老城住海口，避免每天跨岛折返。|完成|待核|
|[河北](https://liuzhanrui30-boop.github.io/china-atlas/region/he/)|避暑山庄、金山岭长城、山海关|承德博物馆|承德起步，去长城前先安排返程车。|完成|待核|
|[黑龙江](https://liuzhanrui30-boop.github.io/china-atlas/region/hl/)|中央大街、冰雪大世界、五大连池风景区|黑龙江省博物馆|哈尔滨起步，冰雪项目等当季公告确认再排。|完成|待核|
|[河南](https://liuzhanrui30-boop.github.io/china-atlas/region/ha/)|龙门石窟、少林寺、开封老城|洛阳博物馆|石窟住洛阳，登封和开封分别预留转场。|完成|待核|
|[湖北](https://liuzhanrui30-boop.github.io/china-atlas/region/hb/)|东湖、黄鹤楼、长江三峡|湖北省博物馆|武汉市内集中玩，去宜昌前确认码头。|完成|待核|
|[湖南](https://liuzhanrui30-boop.github.io/china-atlas/region/hn/)|武陵源、长沙夜市、凤凰古城|湖南博物院|按入口选山下住宿，从长沙转场当天不排整日徒步。|完成|待核|
|[吉林](https://liuzhanrui30-boop.github.io/china-atlas/region/jl/)|长白山、延吉市场、伪满皇宫博物院|吉林省博物院|先查山门和接驳再订住宿，延吉另作一站。|完成|待核|
|[江苏](https://liuzhanrui30-boop.github.io/china-atlas/region/js/)|苏州园林、南京城墙、扬州运河|苏州博物馆|苏州先选一座园林，再去下一城过夜。|完成|待核|
|[江西](https://liuzhanrui30-boop.github.io/china-atlas/region/jx/)|陶瓷工坊、婺源古村、三清山|景德镇中国陶瓷博物馆|围绕陶艺课安排景德镇，再选村落或山景。|完成|待核|
|[辽宁](https://liuzhanrui30-boop.github.io/china-atlas/region/ln/)|沈阳故宫、滨海路、鸭绿江畔|辽宁省博物馆|历史选沈阳，短线只加一个滨水城市。|完成|待核|
|[内蒙古](https://liuzhanrui30-boop.github.io/china-atlas/region/nm/)|大召寺、呼和浩特周边草原、鄂尔多斯沙漠|内蒙古博物院|呼市安排市区日，草原出发前确认接送。|完成|待核|
|[宁夏](https://liuzhanrui30-boop.github.io/china-atlas/region/nx/)|西夏陵、贺兰山东麓酒庄、沙坡头|宁夏博物馆|银川看陵区和酒庄，中卫另作一站。|完成|待核|
|[青海](https://liuzhanrui30-boop.github.io/china-atlas/region/qh/)|青海湖、塔尔寺、西宁夜市|青海省博物馆|西宁首日放缓，湖边先定具体落点和回程。|完成|待核|
|[陕西](https://liuzhanrui30-boop.github.io/china-atlas/region/sn/)|秦始皇帝陵博物院、西安城墙、华山|西安博物院|住城墙附近，华山和兵马俑分开安排。|完成|待核|
|[山东](https://liuzhanrui30-boop.github.io/china-atlas/region/sd/)|八大关、曲阜三孔、泰山|青岛市博物馆|海滨选青岛，人文线选曲阜和泰安，两线之间预留转场。|完成|待核|
|[上海](https://liuzhanrui30-boop.github.io/china-atlas/region/sh/)|外滩、徐汇街区、西岸滨江|上海博物馆|徐汇与西岸一起走，晴朗傍晚再看外滩。|完成|待核|
|[山西](https://liuzhanrui30-boop.github.io/china-atlas/region/sx/)|云冈石窟、平遥古城、应县木塔|大同市博物馆|从大同开始，带行李转场平遥，避免连夜折返。|完成|待核|
|[四川](https://liuzhanrui30-boop.github.io/china-atlas/region/sc/)|成都大熊猫繁育研究基地、人民公园、乐山大佛|四川博物院|成都看熊猫喝茶，乐山另排一天并查返程车。|完成|待核|
|[天津](https://liuzhanrui30-boop.github.io/china-atlas/region/tj/)|海河、五大道、古文化街|天津博物馆|先逛五大道，傍晚看海河桥景。|完成|待核|
|[西藏](https://liuzhanrui30-boop.github.io/china-atlas/region/xz/)|布达拉宫、八廓街、羊卓雍措|西藏博物馆|预订前核对准入及路线要求，湖区行程留弹性。|完成|待核|
|[新疆](https://liuzhanrui30-boop.github.io/china-atlas/region/xj/)|新疆国际大巴扎、喀什古城、天山天池|新疆维吾尔自治区博物馆|乌鲁木齐配天池，喀什单独安排一段。|完成|待核|
|[云南](https://liuzhanrui30-boop.github.io/china-atlas/region/yn/)|丽江古城、洱海、石林|云南省博物馆|按抵达航班决定顺序，大理和丽江分别住宿。|完成|待核|
|[浙江](https://liuzhanrui30-boop.github.io/china-atlas/region/zj/)|西湖、龙井村、天一阁|浙江省博物馆|茶山和杭州一起玩，宁波另排一天。|完成|待核|
|[香港](https://liuzhanrui30-boop.github.io/china-atlas/region/hk/)|天星小輪、山頂環迴步行徑、九龍街市|香港藝術館|先看能见度再上山，渡轮与九龙漫步串联。|完成|待核|
|[澳门](https://liuzhanrui30-boop.github.io/china-atlas/region/mo/)|議事亭前地、媽閣廟、路環村|澳門博物館|半岛景点集中走，路环另留半天。|完成|待核|
|[台湾](https://liuzhanrui30-boop.github.io/china-atlas/region/tw/)|台北夜市、台南古蹟、阿里山|國立故宮博物院|台北或台南选一处为基地，阿里山另排接驳。|完成|待核|

## 调研依据和限制

- [Reddit 来华旅行复盘](https://www.reddit.com/r/travelchina/comments/1owvy8j/5_mistakes_i_made_on_my_first_china_trip/)涉及行程过满、支付准备和调整成本。仅当作问题线索。
- [YouTube 列车出行主题](https://www.youtube.com/watch?v=5WiusQpibhA)和[出发前应用准备](https://www.youtube.com/watch?v=Er_KM79YCeQ)取自公开标题和描述，未逐帧观看。小红书、X 未取得足够可复核的攻略，Facebook 群组抓取受限。未采集私人资料或复制帖子。
- [中国政府英文服务指南](https://english.www.gov.cn/2025special/bizexpatsinchina2025)用于复核常见旅行准备主题。[全国博物馆名录](https://app.gjzwfw.gov.cn/jmopen/webapp/html5/gjwwjqgbwgmlcxpc/index.html)可供后续逐馆复核。[徽州文化博物馆资料](https://you.ctrip.com/sight/huangshancity120061/5063393.html)用于名称校正。
- 内容主要来自项目已有攻略和本轮编辑建议。测试覆盖 84 项自动化检查、34 个地区页面及安徽路线替换、刷新恢复、中文出示和山西搜索。未做所有跨城组合、真实订票、万人压力或原生真机验收。

