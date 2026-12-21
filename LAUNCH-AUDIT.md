# China Atlas 上线与商业化评审

**0.5.0 · 2026 年 12 月 21 日**
[产品预览](https://liuzhanrui30-boop.github.io/china-atlas/) · [管理与验收](LIVE-SERVICES.md) · [场馆复核](VENUE-REVIEW.md) · [地图来源](MAP-SOURCES.md) · [图片许可](PHOTO-SOURCES.md)

## 决策

**适合免费、小规模、有人跟进的游客试用。暂缓公开收费、大规模投放和提交商店。** 拿到真实行程的游客，在第一次打开应用后能看到什么、去哪儿和怎么行动，这是目前最重要的检验。优先服务首次来华、使用英语、准备自由行 5 至 10 天的旅客，先打通北京、西安、上海与成都示范行程。

现有产品支持从选城市、看攻略、比较、保存、出发准备到当日出行。高风险缺口集中在场馆信息时效、境内可达性、信任与履约、分发资质和经济性。没有真实用户访谈、留存、成交或付费意愿样本。下文为产品走查、工程验证和试点假设。

## 一个新游客的六个判断

| 实际疑问 | 原先的摩擦 | 这版怎么处理 | 仍需验证 |
| --- | --- | --- | --- |
| 我第一次去，去哪合适 | 省份、城市、路线概念容易混淆 | 保持地图首屏。按地区与路线定位，输入错拼或支付、上网等关键词可直达 | 用英语、非英语母语旅客分别观察首次任务 |
| 两条路线哪条更轻松 | 只看景点数量，漏算换城和返程 | 统一抵达日期、人数和预算，逐行对照转场、预约、游览时长。选 A 或 B 延续选择 | 访谈核对用户能否理解估算与实际购票差别 |
| 我只想打个草稿 | 过早追问资料、默认条件太多 | 不登录可规划。日期、城市先行，节奏、兴趣、必去点按需展开。助手在发送前说明具体数据 | 记录第一次保存耗时、阻塞步骤和放弃原因 |
| 到了现场，我下一步做什么 | 网址、地址、翻译和交通散在不同页面 | 行程按天显示首站、准备进度和当天入口。大字中文、地图、已到访与撤销靠近目的地 | 在实际车站、网约车、酒店和航空模式验证 |
| 看不懂对方回复怎么办 | 逐层退出后才能换方向 | 常用语点击即放大，一键切换给对方回复。涉及第三方时确认。保留本地功能 | 先请西语、法语、日语和阿语母语者复核，禁将自动结果作为医疗判断 |
| 我和朋友改成了两个版本 | 本地副本和云端共用版本容易混淆 | 一次性邀请、手动发布、冲突保护、另存、撤销。游客凭私密回执查客服回复 | 账号密钥丢失无法恢复。观察真实旅伴能否分清登录密钥和邀请码 |

## 美国 App Store 对照

依据公开产品页的功能说明。没有据此推断安装量、收入或真实留存。

| 参考 | 启发 | 已在本产品验证的落点 |
| --- | --- | --- |
| [Wanderlog](https://apps.apple.com/us/app/wanderlog-travel-planner/id1476732439) | 地图与日程协同、同行编辑及预算 | 日期一致的对比，手动旅伴同步，预算和离线导出。旅伴协作仍需显式刷新 |
| [China Travel Offline](https://apps.apple.com/us/app/china-travel-offline/id6784087102) | 没网时的地址出示、短语和旅行准备 | 大字地址、随身短语、按需缓存照片、日历与打印版，离线保留基本行动能力 |
| [ChinaTravel Help](https://apps.apple.com/us/app/chinatravel-help/id6736710631) | 就地获取实用指南与离线信息 | 工具区区分“旅途中”和“行前准备”，翻译、求助和紧急信息可直接找到 |

差异化方向是让“一个具体的今天”真正可执行。用户应能理解预约条件，知道去哪个入口，叫车时可以直接出示中文，遇雨后可以留住原方案。信息源优先场馆、交通和政府，社交内容只能作为寻找问题的线索。无授权转载、受限平台批量爬取和虚构打卡均不进入内容库。

## P0 · 收费或提交前必须排除的风险

| 风险 | 本版已处理 | 放行证据 |
| --- | --- | --- |
| 运营责任和响应 | 已有中英帮助、隐私、回执、回复、删除，未填写虚构单位或邮箱 | 确认可公开运营人、联系方式、客服值班、删除与投诉流程。用外部设备完成一次咨询闭环。主体名称及值守邮箱是项目自设检查项。Apple 要求可联系的支持渠道。[审核指南 1.5](https://developer.apple.com/app-store/review/guidelines/#safety) |
| 商业托管 | 公开仓库保留免费演示，密钥与用户库留在服务端 | 商用站点迁至有明确许可、监控、备份和数据条款的托管服务。GitHub Pages 对商业网站用途设限，软带宽限制为每月 100 GB。[GitHub Pages 限制](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits) |
| 地图与素材 | 可核查地形、逐张许可和素材上下架。用户可见的地点与示意路线分开 | 核对目标市场、边界表达、审图及互联网地图服务适用性，必要时采用合规供应方。逐文件核实名称、署名、许可、修改、肖像及再分发条件。公共领域数据不等于已完成审图。[地图管理条例](https://xzfg.moj.gov.cn/front/law/detail?LawID=421) · [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) · [Commons 复用说明](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia) |
| 数据、账号与第三方 AI | 主动授权、敏感格式提示、私密字段剔除、账号删除、反馈回执。未加入广告追踪 | 轮换曾通过对话传递的密钥。核验运营者、模型和托管服务商的处理地区、保留、备份、跨境规则、删除及日志。按真实数据流完成隐私申报、SDK 清单和审查访问。[Apple 隐私披露](https://developer.apple.com/app-store/app-privacy-details/) · [审核指南 5.1](https://developer.apple.com/app-store/review/guidelines/#privacy) · [删除账号](https://developer.apple.com/support/offering-account-deletion-in-your-app/) · [个人信息保护法](https://www.samr.gov.cn/zw/zfxxgk/fdzdgknr/bgt/art/2023/art_f374e8245320413181742e6d1baf4366.html) |
| 行程可信度 | 34 地区 136 个游览点和 67 个过夜基地支持按日排程，35 个场馆有入馆说明。另有 18 城 126 个可排程地点。预约和酒店采用外部指引 | 开放付费行程的每一站须有日期、官方来源、外籍证件路径、末次入场、交通入口、替代方案和复核负责人。覆盖数量不能替代实地核验。先限制售卖路线，避免把静态规则当成实时票况 |
| 原生版和审核 | 完成代码、图标、iOS 与 Android 资源导出、无账号核心流程和 App 内删除 | 确认开发者账户、Bundle ID、签名、实际系统版本、TestFlight、真机语音和辅助功能。准备可用的审核账号或完整演示模式。核对 Xcode 和 SDK 门槛。[当前提交要求](https://developer.apple.com/support/upcoming-requirements/) · [审核指南 2.1 与 4.2](https://developer.apple.com/app-store/review/guidelines/) |
| 收款与履约 | 未启用付费、分销、自动发信或代订。帮助页只收需求 | 区分数字功能和线下真实服务。按经营地、发行商店及商品类型确认支付路径。数字功能先按应用内购买评估，核对当地例外、价格、退款、恢复购买和收据验证。真实酒店或交通由提供方结算。开展行程代订或包价游前先核实相关资质和责任。[Apple 审核指南第 3 节](https://developer.apple.com/app-store/review/guidelines/#business) |

## P1 · 放量前的产品和技术工作

1. **稳定性。** 用境外手机卡、漫游、境内网络、弱网与飞行模式检查首次加载及二次打开。网站、云端、支付、地图、酒店、微信小程序分别测试。受限服务保留中文目的地、复制和离线行程。实测延迟后再定义承诺。
2. **容量与恢复。** 测试环境按读取、缓存未命中、账号写入、共享版本冲突和大图上传分别压测。对模型使用模拟提供方。在安全预算下做少量真实校准。演练恢复和回滚，验证备份、故障降级、限流、错误追踪与告警。未进行千万用户负载验证。
3. **内容运行。** 有闭馆风险或需预约的景点按周复核，节假日前复查。后台录入更新、校对双语、再发布。数据冲突时优先给官方页和最后核查日期。先补最常被咨询的城市，再扩展自动规划。照片以授权原作和本人上传为主。
4. **语言与无障碍。** 16 个语对不等于 16 套界面。测量外语游客能否独立完成操作。做屏幕阅读器、大字体、高对比度、键盘和阿拉伯语阅读顺序的真机检查。需要当地人处理的帮助和过敏提示应由母语人员审校。
5. **运营。** 明确丢失密钥的处理方式与无法恢复的风险，评估可恢复的登录方案。旅伴导入仍需手动，误操作与求助率决定是否投资自动同步和历史版本。

## 商业化试验

先保持选路线、保存、基础离线、地址出示和求助免费。用帮助页的行程复核、多人协作和离线需求分类收集**主动反馈**。按旅程周期评估一次性数字旅行包，例如更细的多版本对比和行程调整。开发前先做不收款的价格访谈，避免用虚构稀缺、付费墙或夸大的覆盖宣传制造转化。无签约酒店分销账户时，外部搜索跳转的收入一律按零计。

**单位经济示例，仅作假设。** 使用 [DeepSeek 公开价格](https://api-docs.deepseek.com/quick_start/pricing) 中 Flash 的峰时、缓存未命中单价作为演算输入，每百万输入 token 0.30 美元，每百万输出 token 1.20 美元。价格和模型会变化，应以实际账单重算。

| 输入假设 | 结果 | 该结果没有说明什么 |
| --- | --- | --- |
| 每次模型请求 8,000 输入、1,000 输出 | 每次约 0.0036 美元，5 次约 0.018 美元 | 工具返回、长上下文、重试和翻译可能改变消耗 |
| 10,000 个已激活用户平均各用 5 次模型 | 模型成本约 180 美元 | 该规模远超当前试用配额，未实际发起 |
| 假想一次购买 4.99 美元，10,000 人中 1% 购买 | 100 笔，毛流水 499 美元，减去示例模型成本余 319 美元 | 未计平台、税费、退款、托管、版权、客服和获客，不能视作利润 |
| 同样客群只转化 0.3% | 30 笔，毛流水 149.70 美元，低于示例模型成本 30.30 美元 | 免费调用预算与转化率需要一起观测 |

模型默认全站日限 100 次提供方调用。单轮可能包含多次调用。没有商业承载量承诺。天气经城市缓存，按上游的缓存及流量要求设计，放量前复核最新要求。[MET Norway 条款](https://api.met.no/doc/TermsOfService)

## 30 天验证单

| 周期 | 负责人角色 | 任务与建议判断门槛 |
| --- | --- | --- |
| 第 1 至 7 天 | 产品、研究 | 招募 10 位真实首次来华游客。不给教学，要求选路线、加必去项、保存、找到入境准备。目标至少 8 人在 5 分钟独立完成。记录时间、卡点和放弃原因 |
| 第 8 至 14 天 | 内容、服务 | 覆盖示范路线所有入场与转场节点，重点测试外籍证件和语言障碍。至少 3 位在途用户使用司机卡、酒店地址、常用语和纠错反馈。高影响错误优先修复 |
| 第 15 至 21 天 | 移动端、基础设施 | 完成 iPhone 与 iPad 真机、小屏、大字体、断网重启、账号删除、恢复演练。按目标地区实测可用性。任何数据丢失、串号或错误目的地都阻断扩大范围 |
| 第 22 至 30 天 | 运营、合规、财务 | 进行单次购买与免费功能的价格访谈。用实测调用量、人工分钟、支持成本和获客成本重算贡献毛利。所有 P0 具备证据后才决定付费试点 |

试用期间可通过自愿观察、匿名访谈和工单做记录。指标分母要先约定。激活用“首次独立保存人数 ÷ 开始规划人数”，现场价值用“在旅途中独立完成地址出示、导航或翻译人数 ÷ 有对应任务的人数”。当前后台只有服务总量，不能从这些数字推导转化或留存。后续如添加统计，先更新披露，避免采集具体位置、聊天、旅馆地址和证件。

## 0.5.0 验收证据

- 143 项代码测试、类型检查、iOS 与 Android 资源导出通过。四档主流程、102 次地区行程、408 次站点点击、隔离双设备共享、离线冷启动与缓存删除通过。详见[逐区任务单](REGIONAL-REVIEW.md)。
- 复核时间为 2026 年 12 月 21 日。真实运营者与客服邮箱仍为空，保持免费预览。无真机、百万级容量或付费结论。

## 0.3.0 历史验收记录

- 109 项代码测试、TypeScript 和 Expo 20 项环境检查通过。锁文件冻结安装成功。依赖审计在本次运行未报已知漏洞。另有 [浏览器回归](tests/browser.mjs) 覆盖 320、390、768、1366 像素和纽约时区。检查连接等待时不会自动提交，双向离线翻译无需写请求。
- 12 条路线在 365 个起始日的规则测试通过。另在 4 档屏幕检查了地图站点文字和交互。在 Edge 本地模拟 503，已有缓存的页面可打开，照片重试一次，持续不可用时显示临时插画，恢复后可读取实景。首次未安装缓存的页面仍依赖网络。136 张地区卡有可读取照片与许可资料，125 个排程点有实景图，龙门浩暂用插画。部分照片跨两类目录共用。只有少量短片。
- [网页](https://liuzhanrui30-boop.github.io/china-atlas/) 的 13 个入口实际返回 HTTP 200。云端临时账号、旅伴冲突保护、删除、反馈、翻译、成都四日行程和 18 城预报已验证。详见 [验证范围及复现方法](LIVE-SERVICES.md)。
- `pnpm release:check --online` 仍报告运营者名称和客服邮箱两项未配置。即使后续通过脚本，也需要完成上述独立核验、商店申报和真机验收。

## International account access · proposed / 国际登录演进建议

Keep anonymous keys and offline access. Start with email magic links, then add Google and Apple via a hosted OpenID Connect provider using authorization code and PKCE. Bind verified provider and subject pairs to the existing account ID after reauthentication. Never merge accounts by email alone. Preserve team membership and quotas. Support revocation, recovery, Apple relay addresses and deletion. Test delivery and provider reachability in each launch market before rollout.

保留匿名密钥和离线功能。先上线邮箱一次性登录链接，再通过托管的 OpenID Connect 服务接入 Google 和 Apple，使用授权码与 PKCE。重新验证原账号后按身份提供方和用户唯一标识绑定，禁止仅凭同名邮箱合并。延续团队关系和额度，支持撤销、恢复、Apple 隐藏邮箱及删除。分市场验证邮件送达与服务可达性后再上线。

## Traveler feedback checks · 2026-12-21 / 游客反馈复核

- Trip.com · Edge at 1366 and 390 px retained Wangfujing, the two dates, three adults and two rooms. Reopening with the location and four-diamond filters showed both selected. A keyword by itself also returned other districts. Recheck these platform-owned filters before launch. Booking.com returned HTTP 202 to the automated browser, so confirm the dated search manually before release. Neither platform guarantees results.
- 住宿 · 两种宽度的 Edge 均保留王府井、起止日期、三位成人和两间房。重开带筛选的链接后确认王府井与四钻均选中。关键词本身可能跨区。上线前复核第三方筛选。Booking.com 对自动化浏览器返回 HTTP 202，仍需人工复核落地页，不承诺有房。
- Dining · Street prices are editorial meal budgets. Recheck addresses, prices and hours before travel. Examples include [Guanqian Street](https://visitsz.wglj.suzhou.com.cn/news-detail.aspx?id=305), [Yung Kee](https://yungkee.com.hk/) and [the Grand Bazaar](https://xj.people.com.cn/n2/2023/0920/c186332-40577927.html).
- 用餐 · 街区人均为规划参考，出行前复核地址、价格与营业时间。上方列出观前街、鏞記酒家和大巴扎的核对来源。
