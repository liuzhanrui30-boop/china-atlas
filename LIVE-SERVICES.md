# China Atlas 服务验收与上线任务 · 2026-12-15

公开版 https://liuzhanrui30-boop.github.io/china-atlas/?v=d07336c 仅发布 Web 构建。源码和服务端在 [source 分支](https://github.com/liuzhanrui30-boop/china-atlas/tree/source)，本地数据库不上传。当前支持公开试用，未完成商店发布。

|功能|怎么验收|上线前待办|
|---|---|---|
|攻略|地图进入 34 地区，查看 136 张推荐卡。18 城 126 个可排程景点可查看同区域组合建议，候选为空时不展示|逐省扩充可排程库，记录官方出处、核查日、无障碍及末班交通|
|导航|景点 Navigate 选择公交等方式，核对地图中的目的地和出发地|接入境内路线服务，用境外设备实测定位、换乘和路线偏差|
|预约|景点 Check a date 输入日期，区分规则闭馆和待核实|逐场馆核实预约链接，接临时闭馆、余票和订单状态。未接通前不承诺开放|
|住宿|城市 Stay 选择预算、日期、人数，跳转后复核酒店和房型|签约库存及订单接口，验证外宾入住、取消、币种与税费|
|天气|Today 在预报范围内主动查询。降雨概率至少 60% 时，符合条件的日期可把整天换成一处室内景点，另存副本|签商业天气授权，增加分时预报和室内标签审核，实测无网和极端天气|
|翻译|Toolkit 选择语言并确认发送，服务限流可选择 Google Translate。不要输入证件或支付资料|接有保障的翻译服务，补充离线语言包、语音与更多界面语言|
|实景|景点或地区卡打开 Photos & videos，回到原始文件页核对拍摄地点与授权|为每个景点审核素材，记录作者、许可、归属、失效替换。搜索结果可能不相关|
|同步|本地 Trips → Transfer itinerary → Team sync，分别创建两个测试账号，保存私人密钥。甲上传，乙用一次性邀请加入，两人基于同一版本先后写入，后写者应遇到冲突。刷新后导入为新行程，最后撤销邀请权限并删除测试账号|部署和压测独立后端，建立备份恢复、滥用防护及数据删除流程|

## 本地复现

在原项目目录使用支持 node:sqlite 的 Node 版本和 pnpm，执行以下命令。预览启动后访问 http://127.0.0.1:8736/trips ，端口已在使用时先检查现有预览。

~~~powershell
pnpm typecheck
pnpm test
pnpm exec expo export --platform web --output-dir dist/local-live
node deploy/local-preview.mjs dist/local-live 8736
~~~

## 多人部署

非预览模式服务端 server/media.mjs 设置 ATLAS_ENABLE_SYNC=1。只经 HTTPS 网关开放 POST /api/sync，设置来源白名单、请求限流、账户配额和持久化存储，不记录请求正文。客户端构建前将 EXPO_PUBLIC_SYNC_URL 设置为包含 /api/sync 的完整 HTTPS 地址。不要在客户端放服务密钥。

目前每组一条共享路线，手动刷新和替换，仅含日期、偏好和站点。账号密钥丢失无法恢复。邀请有效期 24 小时。服务端采用 SQLite，尚未验证多实例并发。禁止将本地预览直接暴露到公网。

## 验收记录

类型检查及 89 项测试通过。549 次页面巡检无脚本错误或横向溢出。iOS 和 Android JavaScript 与资源导出完成，仍需签名构建、真机测试、隐私申报和商店审核。Open-Meteo 和 Commons 抽测成功，MyMemory 实测出现 HTTP 429，备用入口已用模拟限流验证。
