# 场馆信息复核记录

2026 年 12 月 18 日按游客到达和入场的实际顺序复核了以下 14 个地点的部分字段。地点名链接至场馆、客运方或属地政府。时间均按当地时间记录。来源为网页说明，未使用护照下单或完成现场入园。热门日期、展馆调整与节假日安排以当日官方通知为准。

| 参考来源 | 稳定 ID | 本次核对内容 |
| --- | --- | --- |
|[Palace Museum](<https://intl.dpm.org.cn/visit.html>)|`palace`|4 至 10 月 08:30–17:00，16:00 停止入场。11 至 3 月 08:30–16:30，15:30 停止入场。周一通常闭馆。 不售当日票。提前使用护照信息预约，携带原件从午门进入。节假日安排请再核对。|
|[Mutianyu Great Wall](<https://en.mutianyugreatwall.com/>)|`great-wall`|官网当前列出 08:00–17:30，16:30 停售，17:00 停检。出行前另查季节调整和索道末班。 先确认目的地是慕田峪，再分别核实门票、摆渡车和索道。登城前安排好返程。|
|[Terracotta Army](<https://www.bmy.com.cn/jingtai/bmyweb/ticketing.html>)|`army`|08:30 开始。3 月 16 日至 11 月 15 日 17:00 停售，11 月 16 日至次年 3 月 15 日 16:30 停售。以预约时段为准。 在博物院官网或官方微信实名预约。携带预约时使用的证件原件，提前 30 分钟到北门等候。|
|[Shanghai Museum, People’s Square](<https://www.shanghaimuseum.net/mu/frontend/pg/m/en/service/visit-west>)|`sh-museum`|人民广场馆日场 09:00–17:00，15:00 停止入场。通常周一闭馆，夜场另查安排。 先确认展览所在场馆。境外游客可通过 Trip.com 预约人民广场馆，携证件原件前往武胜路南门。东馆位于浦东。|
|[Chengdu Panda Base](<https://m.panda.org.cn/en/service/ticket/>)|`panda-base`|3 至 10 月入园时段为 07:30–12:00 或 12:00–17:00。11 至 2 月为 08:00–12:00 或 12:00–16:30。请选对场次。 可提前最多 14 天在官方微信渠道或 Trip.com 预约。携带护照原件。下午票中午后方可入园。|
|[Shaanxi History Museum](<https://www.sxhm.com/en/visit.html>)|`shaanxi-museum`|主馆和秦汉馆地址不同。境外游客可从下方官网的 Trip.com 链接进入主馆预约，最多提前 5 天查看。|
|[Gulangyu Island](<https://xmferry.com/wybm/wshlk/wlgpp/index.htm>)|`gulangyu`|可提前最多 15 天在屿见厦门查询。通过实名支付宝进入后，在「其他证件」下添加护照购票人。确认出发码头，刷证异常时到人工窗口核实。|
|[Mogao Caves](<https://www.dha.ac.cn/skxl/mgk.htm>)|`mogao`|4 至 11 月 08:00–18:00，当日检票至 16:10。12 至 3 月 09:00–17:00，售票至 15:10。请按预约时段抵达。 从敦煌研究院页面进入购票链接，核实讲解语言和票种。先到莫高窟数字展示中心检票换车，窟区不设售票处。|
|[Chengdu Museum](<https://www.cdmuseum.com/zhinan/>)|`chengdu-museum`|周二至周四及周日 09:00–17:00，16:30 停止入馆。周五、周六 09:00–20:30，20:00 停止入馆。通常周一闭馆。|
|[Yu Garden](<https://english.shanghai.gov.cn/en-ShanghaiMust-Visit/20261211/5cffe2a6dd6b4af3898c032af9229b37.html>)|`yuyuan`|可到两处入口售票处或使用官方「上海豫园」微信小程序购票。园林和周边商圈开放时间不同。|
|[Temple of Heaven](<https://english.beijing.gov.cn/travellinginbeijing/parks/202603/t20260320_4562532.html>)|`temple-heaven`|进殿请核对联票与殿宇开放时间。公园开放时殿宇也可能关闭。可查公园售票处或「畅游公园」微信渠道。|
|[Summer Palace](<https://english.beijing.gov.cn/travellinginbeijing/parks/202603/t20260320_4562531.html>)|`summer-palace`|公园入园时间 4 至 10 月 06:00–19:00，11 至 3 月 06:30–18:00。园中园提前关闭，周一可能不开放。|
|[Jingshan Park](<https://english.beijing.gov.cn/travellinginbeijing/parks/202603/t20260320_4562541.html>)|`jingshan`|4 至 10 月 06:00–21:00，20:30 停止入园。11 至 3 月 06:30–20:00，19:30 停止入园。|
|[Beihai Park](<https://english.beijing.gov.cn/specials/strollthroughbeijing/imperialgardens/202611/t20261109_4938654.html>)|`beihai`|4 至 10 月 06:00–21:00，20:30 停止入园。11 至 3 月 06:30–20:00，19:30 停止入园。部分园中景观周一可能不开放。|

## 下一批核对

- 优先处理出行成本高、容易走错入口、需要护照或限制参观人数的地点。查清开放、停止入场、收费区域、证件类型、外籍购票路径、休馆例外和轮椅通行条件。
- 管理后台的攻略编辑器可更新动态字段。可在 [场馆补丁](src/venueUpdates.ts) 查看随包分发的修改，在 [中文词典](src/zh.json) 维护对应文案。每条更新保留来源与日期。
- 其余 112 个可排程地点未计入本批复核。旧攻略日期只能说明已有记录，不代表近期实地检查。不得将“通常开放”推断为可预约或有余票。
- 首轮以官方网页、两种语言的展示结果及日期排程检查为准。下一轮邀请持外国护照的游客在允许的实际购票流程核对。不要在工单里收集证件图片、号码、支付资料。
