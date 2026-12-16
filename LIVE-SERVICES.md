# China Atlas 服务验收与上线任务 · 2026-12-16

公开版 https://liuzhanrui30-boop.github.io/china-atlas/ 通过 GitHub Pages 提供前端，账号、团队行程和助手网关运行于云端。源码和服务端在 [source 分支](https://github.com/liuzhanrui30-boop/china-atlas/tree/source)，本地数据库不上传。当前支持公开试用，未完成商店发布。

|功能|怎么验收|上线前待办|
|---|---|---|
|攻略|地图进入 34 地区，查看 136 张推荐卡。18 城 126 个可排程景点可查看同区域组合建议，候选为空时不展示|逐省扩充可排程库，记录官方出处、核查日、无障碍及末班交通|
|导航|景点 Navigate 选择公交等方式，核对地图中的目的地和出发地|接入境内路线服务，用境外设备实测定位、换乘和路线偏差|
|预约|景点 Check a date 输入日期，区分规则闭馆和待核实|逐场馆核实预约链接，接临时闭馆、余票和订单状态。未接通前不承诺开放|
|住宿|城市 Stay 选择预算、日期、人数，跳转后复核酒店和房型|签约库存及订单接口，验证外宾入住、取消、币种与税费|
|天气|Today 在预报范围内主动查询。降雨概率至少 60% 时，符合条件的日期可把整天换成一处室内景点，另存副本|签商业天气授权，增加分时预报和室内标签审核，实测无网和极端天气|
|翻译|Toolkit 支持 16 种外语与中文互译。每种含 6 条离线短语，可放大出示、复制，支持的浏览器可朗读中文。其他文本确认后发送，服务限流可选择 Google Translate。不要输入证件或支付资料|接有保障的翻译服务，补充离线语言包、语音与更多界面语言|
|实景|新增 43 张地区照片、3 段短片。景点或地区卡打开 Photos & videos，回到原始文件页核对拍摄地点与授权|为每个景点审核素材，记录作者、许可、归属、失效替换。搜索结果可能不相关|
|同步|线上 Trips → Transfer itinerary → Team sync，分别创建两个测试账号，保存私人密钥。甲上传，乙用一次性邀请加入，两人基于同一版本先后写入，后写者应遇到冲突。刷新后导入为新行程，最后撤销邀请权限并删除测试账号|压测服务并演练备份恢复，评估账号找回与数据保留方案|

## 管理实拍素材

1. 打开 [管理后台](https://china-atlas-trip.liuzhanrui30.chatgpt.site/manage)，使用站点所有者账号登录。选择已获许可的 JPEG、PNG 或 MP4，单个文件上限 64 MB。请自行清除位置等不宜公开的元数据。
2. 录入城市、标题和摄影者署名，勾选授权，先上传到邀请相册。受邀者可见。已上传的旧文件不会自动在公开版出现。
3. 在预览下选择景点，再点“公开到景点与旅行相册”并确认。公开版在该景点的 Photos & videos 和旅行相册读取。取消公开后保留邀请版，删除文件则同时撤下。已下载副本无法收回。
4. 公开素材使用 /public/media，团队登录与行程数据独立。媒体标签由 server/mediaTags.json 维护，部分地区卡和城市景点共用同一标签。

[实景来源和许可](MEDIA-CREDITS.md) · [景点定位及游览提示](src/visitRoutes.json)

## 本地复现

在原项目目录使用支持 node:sqlite 的 Node 版本和 pnpm，执行以下命令。预览启动后访问 http://127.0.0.1:8736/trips ，端口已在使用时先检查现有预览。

~~~powershell
pnpm typecheck
pnpm test
pnpm exec expo export --platform web --output-dir dist/local-live
node deploy/local-preview.mjs dist/local-live 8736
~~~

## 线上服务

服务地址为 https://china-atlas-trip.liuzhanrui30.chatgpt.site 。根页面仍保留原体验邀请限制。游客从 [Trips](https://liuzhanrui30-boop.github.io/china-atlas/trips/) 使用公开版，已有行程时先打开行程选项。

- 生产环境使用 Cloudflare Worker 和 D1。新表见 `sites/china-atlas-cloud/drizzle/0001_trips.sql`。每个账号保存一个自己的行程，可切换到旅伴的共享行程。离开后回到自己的行程。邀请码 24 小时有效，生成新码会使旧码失效。撤销后，已导入到对方本机的副本仍在。
- 账号采用随机 256 位密钥，服务端只保存其摘要。浏览器刷新后需要重新登录，请将密钥保存在密码管理器。共享内容包含日期、偏好、必去项与每天的景点。酒店地址、个人备注、聊天记录和进度不随路线上传。导入会新建本地副本，修改后需手动发布并由成员刷新。
- 线上密钥与本地测试账号相互独立。账号删除会删除其自有路线并将旅伴移回各自团队，操作无法撤回。读写冲突返回 409，用户需刷新核对。
- 在 Sites 的生产密文中设置 `DEEPSEEK_API_KEY`，保留现有管理和邀请配置。默认 `deepseek-flash`。服务端按 UTC 日限制每个账号最多 20 次、全站默认 100 次模型调用，单轮含工具追问最多 5 次。浏览器只有在 [状态接口](https://china-atlas-trip.liuzhanrui30.chatgpt.site/api/plan/status) 返回 enabled 为 true 且账号已登录并确认发送时才提交聊天。状态仅代表配置就绪，仍需真实问答和生成行程验证余额、模型与延迟。只转发问题、近期消息和行程草案，账号令牌不向模型转发。
- 本次线上验证使用两个独立浏览器会话，覆盖注册、登录、发布、一次性邀请、版本冲突、刷新、移除、退出及删除。2026-12-16 在正式网页使用临时账号验证 DeepSeek。三次请求均返回 HTTP 200，完成问路翻译、成都四日行程生成、第二天午餐建议修改及本地保存。验收后已删除测试账号。未做大规模并发压测。

在 PowerShell 构建连接生产服务的 GitHub Pages 前端时使用以下命令。两项公开 URL 必须指向同一个服务，不得包含密钥。

~~~powershell
$env:EXPO_PUBLIC_SYNC_URL="https://china-atlas-trip.liuzhanrui30.chatgpt.site/api/sync"
$env:EXPO_PUBLIC_MEDIA_URL="https://china-atlas-trip.liuzhanrui30.chatgpt.site"
$env:EXPO_PUBLIC_PLANNER_URL="https://china-atlas-trip.liuzhanrui30.chatgpt.site/api/plan"
$env:EXPO_PUBLIC_PAGES_BASE='/china-atlas'
pnpm export:pages
~~~

## 独立 Node 服务备选部署

非预览模式服务端 server/media.mjs 设置 ATLAS_ENABLE_SYNC=1。只经 HTTPS 网关开放 POST /api/sync，设置来源白名单、请求限流、账户配额和持久化存储，不记录请求正文。客户端构建前将 EXPO_PUBLIC_SYNC_URL 设置为包含 /api/sync 的完整 HTTPS 地址。不要在客户端放服务密钥。

目前每组一条共享路线，手动刷新和替换，仅含日期、偏好和站点。账号密钥丢失无法恢复。邀请有效期 24 小时。服务端采用 SQLite，尚未验证多实例并发。禁止将本地预览直接暴露到公网。

## 验收记录

类型检查及 94 项测试通过。上一版完成 549 次页面巡检无脚本错误或横向溢出。iOS 和 Android JavaScript 与资源导出完成，仍需签名构建、真机测试、隐私申报和商店审核。Open-Meteo 和 Commons 抽测成功，MyMemory 实测出现 HTTP 429，备用入口已用模拟限流验证。
