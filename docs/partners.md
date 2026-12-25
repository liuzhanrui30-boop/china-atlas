# 预订合作链接（M2）

目前没有合作账号。仓库中的编号和链接模板都留空，两个同价开关都为 `false`。空配置保留原有链接、排序和界面。不要把测试链接用于正式版本。

## 先向项目方核实

以下是候选项目，未联网核实。分别说明网站域名、iPhone 应用和 Android 应用、面向来华游客的中英文页面，以及点击后在系统浏览器打开链接的方式。保留项目方的书面回复和确认日期。

| 候选项目 | 逐项确认的内容 | 核对位置 |
| --- | --- | --- |
| Booking.com 联盟合作 | 是否接受网站、iPhone、Android 的酒店搜索流量，是否需要逐端登记。to be checked with the programme | Booking.com 官网的合作伙伴入口、申请地区的项目协议、渠道审核页 |
| Booking.com 联盟合作 | 公开推广编号、酒店搜索页域名、日期和人数参数、披露原文、允许使用的名称及同价条件。to be checked with the programme | 项目后台的链接生成器、品牌及披露规范、合作经理书面答复 |
| Trip.com 联盟合作 | 是否分别允许网站和两个应用的流量，酒店、景点门票、中国内地火车票和接机服务是否逐项获批。to be checked with the programme | Trip.com 官网的联盟合作入口、协议的流量来源和产品范围、后台渠道清单 |
| Trip.com 联盟合作 | 各品类的公开编号、链接格式、车站或城市写法、机场代码、门票商品对应的场馆与分馆、日期格式、披露和同价条件。to be checked with the programme | 后台商品页、深度链接生成器及参数说明、品牌规范、合作经理书面答复 |

逐端询问“用户从应用点按链接，在系统浏览器完成预订，是否属于允许的应用流量？”若只批准网站，只填网页编号。对需要转跳域名、签名密钥、脚本、像素、Cookie、设备标识或个人追踪码的方案，保持关闭。若要求额外披露或不同的链接格式，先完成对应修改和复测。

## 在哪里填写

只改 `src/publicConfig.json` 顶层的 `partners`。这是随应用和网页发布的公开配置，所有托管环境共用。不要填写密码、密钥、访问令牌、账号或旅客编号。

1. 在下表对应的字段粘贴项目方批准公开使用的推广编号。三个端互不继承。编号限 1 至 128 个英文字母、数字、点、下划线或短横线。
2. 将经项目方核实的直达链接填入相应模板。只开通已获批的品类。编号或模板缺失时，原有普通链接保持原样，不增加合作入口。
3. 核对合作方是否书面确认该编号覆盖的所有品类和渠道都同价。只有全部确认后，才可把该合作方的 `samePriceConfirmed` 改为 `true`。确认范围改变时立即改回 `false`。

| 用途 | Booking.com | Trip.com |
| --- | --- | --- |
| 网站编号 | `partners.booking.webId` | `partners.trip.webId` |
| iPhone 编号 | `partners.booking.iosId` | `partners.trip.iosId` |
| Android 编号 | `partners.booking.androidId` | `partners.trip.androidId` |
| 酒店 | `partners.booking.hotelTemplate` | `partners.trip.hotelTemplate` |
| 景点门票 | 不接入 | `partners.trip.ticketTemplates`，按景点 ID 逐条填写 |
| 城际火车 | 不接入 | `partners.trip.trainTemplate` |
| 接机 | 不接入 | `partners.trip.transferTemplate` |
| 同价声明 | `partners.booking.samePriceConfirmed` | `partners.trip.samePriceConfirmed` |

## 本应用接受的模板

下表是 China Atlas 的输入格式。各项目能否按此格式提供直达链接，须在对应项目后台的链接生成器和测试落地页核对（to be checked with the programme）。

只接受 `https://www.booking.com/` 或 `https://www.trip.com/` 下对应合作方的固定路径。参数名按项目方确认的写法填写。每个占位符必须独占一个查询参数值，且只能出现一次，如 `参数名={date}`。每条模板都要有 `{id}`，可选 `{screen}`。不支持嵌套网址、片段、重复参数、未知字段或在路径中插值。静态参数值仅支持英文字母、数字、点、下划线和短横线。

| 用途 | 另需的字段 | 说明 |
| --- | --- | --- |
| 酒店 | `{place}`、`{checkin}`、`{checkout}`、`{guests}`、`{rooms}` | 地点含所选片区和城市。全城搜索只用城市。Trip.com 城市搜索可另用 `{cityId}`，地区行程仅在住宿地能匹配城市时提供该编号。两家都有效时，酒店卡只给 Booking.com 搜索加合作标记。 |
| 门票 | `{date}` | 在 `ticketTemplates` 中用景点 ID 作键，例如 `panda-base`。值为该景点已确认的门票商品直达模板，可加 `{place}`。不把搜索结果当成已核实的门票商品。 |
| 火车 | `{from}`、`{to}`、`{date}` | 出发城市、到达城市和乘车日。先显示铁路 12306。 |
| 接机 | `{place}`、`{airport}`、`{date}` | 到达城市、机场三字码和抵达日。先显示公共交通或当地出行说明。 |

日期写作 `YYYY-MM-DD`，字段由应用编码。可选的来源值只会是 `hotel`、`ticket`、`train` 或 `transfer`。不传酒店地址、航班号、备注、偏好、订单号或用户身份。模板只在本机拼接，点按前不联系合作方。网页打开新标签页时不发送来源网址。

## 旅客看到的说明

- 每个合作按钮旁始终显示 “China Atlas may earn a commission.” 或“China Atlas 可能会获得佣金。”
- 同价开关开启后，才追加 “Your price stays the same.” 或“你支付的价格不变。”
- 披露是否符合各地及项目方用语要求，须在项目协议的披露条款和合作经理书面回复中逐项核对（to be checked with the programme）。
- 应用的“条款”和“隐私与素材来源”以及网页隐私政策另有说明。合作编号不参与酒店、片区或景点排序，也不进入小助手的建议。会员、订阅和旅行通行证不使用这些链接。

## 上线前核对与停用

1. 先用默认空配置核对旧链接。操作员在正常的 `dist/github-pages` 导出上运行 `node tests/partners-browser.mjs` 和 `node tests/partners-browser.mjs --webkit`。测试只在浏览器拦截的脚本中替换配置，并拦截外站请求。测试模板和编号只用于验证应用传参，不能证明合作方接受这些链接。
2. 经授权后，在各端的测试版本逐项打开已批准的真实链接，核对落地页、日期、人数、房间、机场、火车方向及门票商品。用中英文分别检查披露、官方入口和免费入场信息，不下单。核对点击前无合作方请求、点击后无用户标识、网页无 `Referer`。重新生成并检查两个语言版本的隐私政策。
3. 凡免费、包含在通票内、票种存疑、场馆与商品不一致，均不配置。不要用收费导览替代免费入场。不得因佣金调整推荐顺序。未确认的产品保持空白。
4. 停用一个渠道时清空对应编号。停用一个品类时清空模板，单个景点则删除对应键。重新构建相应版本。已安装的旧版本和离线缓存不会立即更新，紧急停用时同时联系项目方核查后台停用方式（to be checked with the programme，见项目后台渠道管理或合作支持）。
